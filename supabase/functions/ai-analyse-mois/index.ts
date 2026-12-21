// Fonction serveur : analyse du résultat du mois par Claude.
// - Vérifie l'utilisateur (JWT) et ses droits finances (via les fonctions SQL, appelées en son nom).
// - Vérifie le quota mensuel de l'entreprise.
// - Envoie à Claude uniquement les chiffres agrégés du mois et du mois précédent (aucune donnée client nominative).
// - Enregistre l'analyse (clé service_role, uniquement côté serveur).
// Clé requise : secret ANTHROPIC_API_KEY (Edge Functions → Secrets) ou, à défaut, Vault « anthropic_api_key ».
import Anthropic from "npm:@anthropic-ai/sdk@1.23.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const MODEL = "claude-opus-5-5";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

const SYSTEM = `Tu es le conseiller financier de COMPTABLE, une application de gestion pour quincailleries au Cameroun et en Afrique.
Tu analyses le résultat mensuel d'une quincaillerie pour son propriétaire, qui n'est pas comptable.

Règles :
- Écris en français simple, phrases courtes, tutoiement interdit (vouvoiement).
- Montants en FCFA, écrits comme « 125 000 FCFA ».
- Utilise uniquement les chiffres fournis. N'invente aucun chiffre, aucune cause certaine : si tu supposes une cause, dis « peut-être » ou « à vérifier ».
- Compare avec le mois précédent quand c'est utile (hausse, baisse, en % si pertinent).
- Les achats de marchandises ne sont pas une charge du mois (ils vont en stock) : ne les présente jamais comme une perte.
- Si des articles ont été vendus sans prix d'achat, signale que la marge est surestimée.
- Si des paiements Mobile Money sont seulement déclarés, rappelle de les vérifier.
- Si le mois n'a presque pas de ventes, dis-le simplement sans tirer de conclusions.
- Conseils concrets et réalistes pour une quincaillerie (prix, stock, dépenses, crédit client, encaissement), au maximum 4.
- Ne parle pas de TVA ni d'impôts.`;

const SCHEMA = {
  type: "object",
  properties: {
    resume: { type: "string", description: "2 à 3 phrases : le bilan du mois." },
    points_forts: { type: "array", items: { type: "string" } },
    points_faibles: { type: "array", items: { type: "string" } },
    conseils: { type: "array", items: { type: "string" } },
    alertes: { type: "array", items: { type: "string" }, description: "Données incomplètes ou à vérifier. Liste vide si rien." },
  },
  required: ["resume", "points_forts", "points_faibles", "conseils", "alertes"],
  additionalProperties: false,
};

type Analysis = { resume: string; points_forts: string[]; points_faibles: string[]; conseils: string[]; alertes: string[] };

function isAnalysis(x: unknown): x is Analysis {
  const o = x as Record<string, unknown>;
  const arr = (v: unknown) => Array.isArray(v) && v.every((s) => typeof s === "string");
  return !!o && typeof o.resume === "string" && arr(o.points_forts) && arr(o.points_faibles) && arr(o.conseils) && arr(o.alertes);
}

const CATEGORY: Record<string, string> = {
  rent: "Loyer", salaries: "Salaires", transport: "Transport et livraison", utilities: "Eau et électricité",
  telecom: "Téléphone et internet", taxes: "Impôts et taxes", supplies: "Fournitures", maintenance: "Entretien et réparations",
  marketing: "Publicité", bank_fees: "Frais bancaires et Mobile Money", purchases: "Achats de marchandises", other: "Autres",
};

/** Présente le résultat avec des libellés français, pour que Claude lise des postes clairs. */
function describe(r: Record<string, unknown>) {
  const n = (k: string) => Number(r[k] ?? 0);
  const cats = Object.fromEntries(
    Object.entries((r.expenses_by_category ?? {}) as Record<string, unknown>)
      .filter(([c]) => c !== "purchases")
      .map(([c, v]) => [CATEGORY[c] ?? c, Number(v)]),
  );
  return {
    mois: r.month,
    nombre_de_ventes: n("sales_count"),
    chiffre_affaires: n("revenue"),
    remises_accordees: n("discounts"),
    cout_des_marchandises_vendues: n("cogs"),
    marge_brute: n("gross_margin"),
    depenses_par_categorie: cats,
    total_depenses_fonctionnement: n("operating_expenses"),
    pertes_de_stock: n("stock_losses"),
    benefice_net: n("net_result"),
    hors_resultat: {
      achats_de_marchandises: n("merchandise_purchases"),
      ventes_a_credit_accordees: n("credit_granted"),
      dettes_clients_encaissees: n("debt_collected"),
      ventes_annulees: { nombre: n("cancelled_count"), montant: n("cancelled_amount") },
    },
    donnees_a_verifier: {
      lignes_vendues_sans_prix_achat: n("lines_without_cost"),
      ca_de_ces_lignes: n("revenue_without_cost"),
      pertes_non_valorisees: n("stock_losses_uncosted"),
      mobile_money_declare_non_verifie: n("momo_unverified"),
    },
  };
}

function prevMonth(d: string) {
  const [y, m] = d.split("-").map(Number);
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, { error: "Méthode non autorisée." });

  const auth = req.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userDb = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });

  const { data: u, error: ue } = await userDb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (ue || !u?.user) return reply(401, { error: "Session expirée. Reconnectez-vous." });

  let body: { company_id?: string; month?: string; store_id?: string | null };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Requête invalide." });
  }
  const company = body.company_id;
  const month = body.month && /^\d{4}-\d{2}$/.test(body.month) ? `${body.month}-01` : null;
  const store = body.store_id || null;
  if (!company || !month) return reply(400, { error: "Entreprise ou mois manquant." });

  // Droits + quota (fonctions SQL exécutées au nom de l'utilisateur)
  const q = await userDb.rpc("ai_quota_status", { p_company: company });
  if (q.error) return reply(403, { error: q.error.message });
  const quota = q.data as { used: number; limit: number; can_write: boolean; allowed: boolean };
  if (!quota.can_write) return reply(403, { error: "Abonnement inactif : l'analyse IA est indisponible." });
  if (!quota.allowed) return reply(429, { error: `Quota atteint : ${quota.used}/${quota.limit} analyses ce mois-ci.`, quota });

  const args = (m: string) => ({ p_company: company, p_month: m, ...(store ? { p_store: store } : {}) });
  const [cur, prev] = await Promise.all([userDb.rpc("monthly_result", args(month)), userDb.rpc("monthly_result", args(prevMonth(month)))]);
  if (cur.error || prev.error) return reply(403, { error: (cur.error ?? prev.error)!.message });

  const svc = createClient(url, service, { auth: { persistSession: false } });
  // Clé : secret Edge Functions, sinon coffre chiffré de la base (Vault, nom « anthropic_api_key »).
  let apiKey = Deno.env.get("ANTHROPIC_API_KEY")?.trim() || null;
  if (!apiKey) {
    const v = await svc.rpc("_ai_api_key");
    if (v.error) console.error("vault", v.error.message);
    apiKey = typeof v.data === "string" && v.data.trim() ? v.data.trim() : null;
  }
  if (!apiKey) {
    // Diagnostic (journaux serveur uniquement) : noms des variables proches, jamais leurs valeurs.
    const near = Object.keys(Deno.env.toObject()).filter((k) => /anthrop|claude|api_?key/i.test(k));
    console.error("Clé IA absente (secret et Vault). Variables proches :", near.length ? near.join(", ") : "aucune");
    return reply(503, { error: "L'IA n'est pas encore configurée sur le serveur (clé API manquante)." });
  }

  const { data: co } = await svc.from("companies").select("name, city").eq("id", company).single();
  let storeName: string | null = null;
  if (store) storeName = (await svc.from("stores").select("name").eq("id", store).single()).data?.name ?? null;

  const payload = {
    entreprise: co?.name ?? "Quincaillerie",
    ville: co?.city ?? null,
    perimetre: storeName ? `Magasin : ${storeName}` : "Tous les magasins",
    mois_analyse: describe(cur.data as Record<string, unknown>),
    mois_precedent: describe(prev.data as Record<string, unknown>),
  };

  const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 120_000 });
  let analysis: Analysis;
  let usage = { input_tokens: 0, output_tokens: 0 };
  let servedModel = MODEL;
  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Voici le résultat du mois (montants en FCFA). Analyse-le pour le propriétaire.\n\n${JSON.stringify(payload, null, 2)}`,
        },
      ],
    });
    if (res.stop_reason === "refusal") return reply(502, { error: "L'IA n'a pas pu analyser ce mois. Réessayez plus tard." });
    if (res.stop_reason === "max_tokens") return reply(502, { error: "Réponse de l'IA incomplète. Réessayez." });
    // deno-lint-ignore no-explicit-any
    const text = (res.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("");
    const parsed = JSON.parse(text);
    if (!isAnalysis(parsed)) throw new Error("format");
    analysis = parsed;
    usage = { input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens };
    servedModel = res.model ?? MODEL;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return reply(503, { error: "Clé API de l'IA invalide. Contactez l'administrateur." });
    if (e instanceof Anthropic.RateLimitError) return reply(429, { error: "L'IA est très sollicitée. Réessayez dans une minute." });
    if (e instanceof Anthropic.APIError) {
      console.error("anthropic", e.status, e.message);
      return reply(502, { error: "Le service d'IA est momentanément indisponible. Réessayez plus tard." });
    }
    console.error("analyse", e);
    return reply(502, { error: "Réponse de l'IA illisible. Réessayez." });
  }

  const { data: saved, error: se } = await svc
    .from("ai_analyses")
    .insert({
      company_id: company,
      store_id: store,
      month,
      content: analysis,
      model: servedModel,
      input_tokens: usage.input_tokens,
      output_tokens: usage.output_tokens,
      created_by: u.user.id,
    })
    .select("id, created_at")
    .single();
  if (se) console.error("save", se.message);

  return reply(200, { analysis, id: saved?.id ?? null, created_at: saved?.created_at ?? null, quota: { used: quota.used + 1, limit: quota.limit } });
});
