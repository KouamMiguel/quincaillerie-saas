// Webhook SasPay (sans JWT : appelé par SasPay). URL à coller dans le tableau de bord SasPay :
//   https://mydhnuvslagthafrdplc.supabase.co/functions/v1/saspay-webhook
// Sécurité :
//  - signature X-Webhook-Signature = HMAC-SHA256 hex de `${timestamp}.${corps brut}` avec le secret de signature,
//    comparée en temps constant ; horodatage refusé s'il a plus de 5 minutes d'écart ;
//  - le contenu du webhook n'est jamais cru : il déclenche seulement une revérification auprès de l'API SasPay
//    (statut de session puis GET /payments/{id}/verify/) des paiements en attente récents.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.1";

type Config = { mode: "sandbox" | "live"; secret_key: string | null; webhook_secret: string | null };
const TOLERANCE_S = 300;

function baseUrl(mode: string) {
  return mode === "live" ? "https://api.saspay.me/api/v1" : "https://sandbox-api.saspay.me/api/v1";
}

async function saspay(cfg: Config, path: string) {
  const res = await fetch(baseUrl(cfg.mode) + path, {
    headers: { Authorization: `Bearer ${cfg.secret_key}`, Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok || json.success === false) throw new Error(`SasPay HTTP ${res.status}`);
  return (json.data && typeof json.data === "object" ? json.data : json) as Record<string, unknown>;
}

async function reconcile(svc: SupabaseClient, cfg: Config, p: { id: string; provider_session_id: string | null }) {
  if (!p.provider_session_id) return "pending";
  const st = await saspay(cfg, `/checkout-sessions/${encodeURIComponent(p.provider_session_id)}/status/`);
  const sessionStatus = String(st.status ?? "PENDING").toUpperCase();
  const txId = st.transaction_id ? String(st.transaction_id) : null;
  let status = "PENDING", ref: string | null = null, amount: number | null = null, currency: string | null = null;
  if (txId) {
    const tx = await saspay(cfg, `/payments/${encodeURIComponent(txId)}/verify/`);
    const txStatus = String(tx.status ?? "PENDING").toUpperCase();
    ref = tx.reference ? String(tx.reference) : null;
    amount = tx.requested_amount != null ? Number(tx.requested_amount) : null;
    currency = tx.currency ? String(tx.currency) : null;
    if (txStatus === "SUCCESS") status = "SUCCESS";
    else if (sessionStatus !== "PENDING" && txStatus === "FAILED") status = "FAILED";
  }
  if (status === "PENDING" && (sessionStatus === "EXPIRED" || sessionStatus === "CANCELLED")) status = sessionStatus;
  const { data, error } = await svc.rpc("_saspay_apply", {
    p_payment: p.id, p_status: status, p_transaction_id: txId, p_transaction_ref: ref, p_amount: amount, p_currency: currency,
  });
  if (error) throw new Error(error.message);
  return String(data);
}

function hex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function equalConstantTime(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function validSignature(secret: string, timestamp: string, raw: string, signature: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${raw}`));
  return equalConstantTime(hex(mac), signature.trim().toLowerCase());
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await req.text();
  const timestamp = req.headers.get("X-Webhook-Timestamp") ?? "";
  const signature = req.headers.get("X-Webhook-Signature") ?? "";

  const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data } = await svc.rpc("_saspay_config");
  const cfg = data as Config | null;
  if (!cfg?.webhook_secret || !cfg.secret_key) return new Response("Not configured", { status: 503 });

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > TOLERANCE_S) return new Response("Stale", { status: 401 });
  if (!signature || !(await validSignature(cfg.webhook_secret, timestamp, raw, signature))) return new Response("Bad signature", { status: 401 });

  let event = "";
  try { event = String((JSON.parse(raw) as Record<string, unknown>).event ?? ""); } catch { return new Response("Bad JSON", { status: 400 }); }
  if (!event.startsWith("transaction.")) return new Response(JSON.stringify({ ok: true, ignored: event }), { status: 200 });

  // Le webhook ne contient pas l'identifiant de session : on revérifie les paiements SasPay en attente des 72 dernières heures.
  const since = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
  const { data: pending } = await svc.from("subscription_payments")
    .select("id, provider_session_id").eq("method", "saspay").eq("status", "pending")
    .not("provider_session_id", "is", null).gte("created_at", since).order("created_at", { ascending: false }).limit(50);
  const results: Record<string, string> = {};
  for (const p of pending ?? []) {
    try { results[p.id] = await reconcile(svc, cfg, p); } catch (e) {
      console.error("saspay-webhook", p.id, e instanceof Error ? e.message : e);
      results[p.id] = "error";
    }
  }
  return new Response(JSON.stringify({ ok: true, event, checked: Object.keys(results).length }), { status: 200, headers: { "Content-Type": "application/json" } });
});
