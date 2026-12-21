// Fonction serveur : inviter un employé par email.
// 1. Enregistre l'invitation au nom de l'utilisateur (droits, limites de l'offre et magasins vérifiés en base).
// 2. Si l'adresse n'a pas encore de compte confirmé, Supabase Auth envoie l'email d'invitation (clé service_role, côté serveur uniquement).
//    Sinon, la personne verra l'invitation à sa prochaine connexion.
import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DEFAULT_ORIGIN = "https://quincaillerie-saas.netlify.app";

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

function safeOrigin(o: string | null) {
  if (!o) return DEFAULT_ORIGIN;
  try {
    const u = new URL(o);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname.endsWith(".netlify.app")) return u.origin;
  } catch { /* ignoré */ }
  return DEFAULT_ORIGIN;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, { error: "Méthode non autorisée." });

  const auth = req.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u, error: ue } = await userDb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (ue || !u?.user) return reply(401, { error: "Session expirée. Reconnectez-vous." });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "Requête invalide." }); }
  const storeIds = Array.isArray(body.store_ids) && body.store_ids.length ? body.store_ids.map(String) : null;

  const { data, error } = await userDb.rpc("invite_member", {
    p_company: String(body.company_id ?? ""), p_email: String(body.email ?? ""), p_role: String(body.role ?? ""), p_store_ids: storeIds,
  });
  if (error) return reply(400, { error: error.message });
  const inv = data as { invitation_id: string; email: string; user_exists: boolean; company_name: string };

  if (inv.user_exists) return reply(200, { ...inv, email_sent: false });

  const svc = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { error: me } = await svc.auth.admin.inviteUserByEmail(inv.email, {
    redirectTo: `${safeOrigin(req.headers.get("Origin"))}/auth/confirmation/`,
    data: { invited_company: inv.company_name },
  });
  if (me) {
    console.error("team-invite", me.message);
    const limited = /rate|limit|too many/i.test(me.message);
    return reply(200, {
      ...inv,
      email_sent: false,
      email_error: limited
        ? "Limite d'envoi d'emails atteinte. Partagez le lien d'invitation à la place, ou réessayez plus tard."
        : "L'email n'a pas pu être envoyé. Partagez le lien d'invitation à la place.",
    });
  }
  return reply(200, { ...inv, email_sent: true });
});
