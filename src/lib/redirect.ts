"use client";

import { supabase } from "./supabase";

/** Où envoyer un utilisateur juste connecté : son espace boutique, la création de boutique, ou l'espace Super Admin. */
export async function homeFor(userId: string): Promise<string> {
  const sb = supabase();
  const [{ data: members }, { data: isAdmin }] = await Promise.all([
    sb.from("company_members").select("company_id").eq("user_id", userId).eq("is_active", true).limit(1),
    sb.rpc("is_platform_admin"),
  ]);
  if (members && members.length > 0) return "/app/";
  if (isAdmin) return "/admin/";
  return "/demarrage/";
}
