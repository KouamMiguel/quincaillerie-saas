// Fonction serveur : paiement de l'abonnement COMPTABLE par Mobile Money via SasPay (page de paiement hébergée).
// Actions (JWT requis) :
//  - checkout { company_id, plan_id } : crée (ou réutilise) une session de paiement et renvoie checkout_url.
//  - check    { payment_id }          : interroge SasPay et met à jour le paiement.
// Règle : un paiement n'est confirmé que si SasPay renvoie SUCCESS sur GET /payments/{id}/verify/
// avec le bon montant et la devise XAF. La redirection de retour ne prouve rien.
// La clé secrète SasPay reste côté serveur (Vault « saspay_secret_key »).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.1";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DEFAULT_ORIGIN = "https://quincaillerie-saas.netlify.app";

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

type Config = { mode: "sandbox" | "live"; secret_key: string | null; webhook_secret: string | null };

function baseUrl(mode: string) {
  return mode === "live" ? "https://api.saspay.me/api/v1" : "https://sandbox-api.saspay.me/api/v1";
}

/** Appel à l'API SasPay ; renvoie l'objet utile (enveloppe { success, data } dépliée). */
async function saspay(cfg: Config, method: string, path: string, body?: unknown) {
  const res = await fetch(baseUrl(cfg.mode) + path, {
    method,
    headers: { Authorization: `Bearer ${cfg.secret_key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = JSON.parse(text); } catch { /* réponse non JSON */ }
  if (!res.ok || json.success === false) {
    const err = (json.error ?? {}) as Record<string, unknown>;
    const msg = typeof err.message === "string" ? err.message : typeof json.detail === "string" ? json.detail : `HTTP ${res.status}`;
    throw new Error(`SasPay : ${msg}`);
  }
  return (json.data && typeof json.data === "object" ? json.data : json) as Record<string, unknown>;
}

function safeOrigin(o: string | null) {
  if (!o) return DEFAULT_ORIGIN;
  try {
    const u = new URL(o);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname.endsWith(".netlify.app")) return u.origin;
  } catch { /* ignoré */ }
  return DEFAULT_ORIGIN;
}

/** Interroge SasPay pour un paiement en attente et applique le résultat vérifié. */
async function reconcile(svc: SupabaseClient, cfg: Config, p: { id: string; provider_session_id: string | null }) {
  if (!p.provider_session_id) return "pending";
  const st = await saspay(cfg, "GET", `/checkout-sessions/${encodeURIComponent(p.provider_session_id)}/status/`);
  const sessionStatus = String(st.status ?? "PENDING").toUpperCase();
  const txId = st.transaction_id ? String(st.transaction_id) : null;
  let status = "PENDING", ref: string | null = null, amount: number | null = null, currency: string | null = null;
  if (txId) {
    const tx = await saspay(cfg, "GET", `/payments/${encodeURIComponent(txId)}/verify/`);
    const txStatus = String(tx.status ?? "PENDING").toUpperCase();
    ref = tx.reference ? String(tx.reference) : null;
    amount = tx.requested_amount != null ? Number(tx.requested_amount) : null;
    currency = tx.currency ? String(tx.currency) : null;
    if (txStatus === "SUCCESS") status = "SUCCESS";
    // Un échec de transaction alors que la session reste ouverte : le client peut réessayer sur la même page.
    else if (sessionStatus !== "PENDING" && txStatus === "FAILED") status = "FAILED";
  }
  if (status === "PENDING" && (sessionStatus === "EXPIRED" || sessionStatus === "CANCELLED")) status = sessionStatus;
  const { data, error } = await svc.rpc("_saspay_apply", {
    p_payment: p.id, p_status: status, p_transaction_id: txId, p_transaction_ref: ref,
    p_amount: amount, p_currency: currency,
  });
  if (error) throw new Error(error.message);
  return String(data);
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

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "Requête invalide." }); }
  const action = body.action;

  const svc = createClient(url, service, { auth: { persistSession: false } });
  const { data: cfgData, error: ce } = await svc.rpc("_saspay_config");
  const cfg = cfgData as Config | null;
  if (ce || !cfg?.secret_key) return reply(503, { error: "Le paiement en ligne n'est pas encore configuré." });

  try {
    if (action === "checkout") {
      const company = String(body.company_id ?? ""), plan = String(body.plan_id ?? "");
      const { data: s, error: se } = await userDb.rpc("start_subscription_checkout", { p_company: company, p_plan: plan });
      if (se) return reply(400, { error: se.message });
      const start = s as Record<string, unknown>;
      if (start.reused && start.checkout_url) return reply(200, { payment_id: start.payment_id, checkout_url: start.checkout_url });

      const origin = safeOrigin(req.headers.get("Origin"));
      const paymentId = String(start.payment_id);
      let session: Record<string, unknown>;
      try {
        session = await saspay(cfg, "POST", "/checkout-sessions/", {
          amount: `${Number(start.amount_xaf)}.00`,
          currency: "XAF",
          country: "CM",
          description: `Abonnement COMPTABLE – ${start.plan_name}`.slice(0, 200),
          customer_email: start.email,
          customer_name: String(start.company_name ?? "Client COMPTABLE").slice(0, 100),
          return_url: `${origin}/app/abonnement/?paiement=${paymentId}`,
          metadata: { payment_id: paymentId, company_id: company },
        });
      } catch (e) {
        await svc.rpc("_saspay_apply", { p_payment: paymentId, p_status: "CANCELLED", p_transaction_id: null, p_transaction_ref: null, p_amount: null, p_currency: null });
        throw e;
      }
      const checkoutUrl = String(session.checkout_url ?? "");
      if (!session.id || !checkoutUrl.startsWith("https://")) throw new Error("Réponse SasPay inattendue.");
      const { error: ae } = await svc.rpc("_saspay_attach_session", { p_payment: paymentId, p_session_id: String(session.id), p_checkout_url: checkoutUrl });
      if (ae) throw new Error(ae.message);
      return reply(200, { payment_id: paymentId, checkout_url: checkoutUrl });
    }

    if (action === "check") {
      const paymentId = String(body.payment_id ?? "");
      // Lecture au nom de l'utilisateur : la règle RLS vérifie qu'il a le droit de voir ce paiement.
      const { data: p } = await userDb.from("subscription_payments")
        .select("id, status, method, provider_session_id").eq("id", paymentId).maybeSingle();
      if (!p || p.method !== "saspay") return reply(404, { error: "Paiement introuvable." });
      const status = p.status === "pending" ? await reconcile(svc, cfg, p) : p.status;
      return reply(200, { payment_id: paymentId, status });
    }

    return reply(400, { error: "Action inconnue." });
  } catch (e) {
    console.error("saspay", action, e instanceof Error ? e.message : e);
    return reply(502, { error: e instanceof Error ? e.message : "Erreur SasPay." });
  }
});
