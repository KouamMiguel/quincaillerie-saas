"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { MEDIA_BUCKET } from "@/config/app";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient<Database> | null = null;

export function supabase(): SupabaseClient<Database> {
  if (!client) {
    if (!url || !key) {
      throw new Error(
        "Configuration Supabase manquante : définissez NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
      );
    }
    client = createClient<Database>(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    });
  }
  return client;
}

/** URL publique d'un fichier du bucket média (photos produits, logos). */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase().storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}
