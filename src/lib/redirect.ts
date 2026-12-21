"use client";

import { supabase } from "./supabase";

/** Où envoyer un utilisateur juste connecté : ses invitations en attente, son espace boutique, la création de boutique, ou l'espace Super Admin. */
export async function homeFor(userId: string): Promise<string> {
  const sb = supabase();
  const [{ data: members }, { data: isAdmin }, { data: invitations }] = await Promise.all([
    sb.from("company_members").select("company_id").eq("user_id", userId).eq("is_active", true).limit(1),
    sb.rpc("is_platform_admin"),
    sb.rpc("my_invitations"),
  ]);
  // Une invitation d'équipe en attente passe en premier (employé invité par email).
  if (Array.isArray(invitations) && invitations.length > 0) return "/invitation/";
  if (members && members.length > 0) return "/app/";
  if (isAdmin) return "/admin/";
  return "/demarrage/";
}
