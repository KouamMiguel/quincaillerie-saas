"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { Tables } from "@/lib/database.types";
import type { SubscriptionState } from "@/lib/subscription";
import { canWrite } from "@/lib/subscription";
import { useAuth } from "./providers";
import { FullPageSpinner, Alert, Button } from "./ui";
import { humanError } from "@/lib/errors";
import { kvGet, kvSet } from "@/lib/offline/idb";
import { startAutoSync } from "@/lib/offline/outbox";

type Company = Tables<"companies">;
type Subscription = Tables<"subscriptions"> & { plans: Tables<"plans"> | null };

type CompanyCtx = {
  company: Company;
  subscription: Subscription | null;
  state: SubscriptionState;
  writable: boolean;
  role: string;
  permissions: Set<string>;
  can: (permission: string) => boolean;
  stores: Tables<"stores">[];
  /** Magasins actifs auxquels l'utilisateur a accès (restriction par membre). */
  myStores: Tables<"stores">[];
  /** Magasin de travail courant (mémorisé sur l'appareil). */
  activeStore: Tables<"stores"> | null;
  setActiveStore: (id: string) => void;
  refresh: () => Promise<void>;
  /** true si les informations viennent de la copie enregistrée sur l'appareil (pas de réseau). */
  fromCache: boolean;
};

type Snapshot = Omit<CompanyCtx, "can" | "refresh" | "myStores" | "activeStore" | "setActiveStore" | "permissions" | "fromCache"> & {
  permissions: string[];
  storeIds: string[] | null;
};

function isNetworkError(e: { message?: string; code?: string } | null | undefined): boolean {
  if (!e) return false;
  return (typeof navigator !== "undefined" && !navigator.onLine) || !e.code || /Failed to fetch|NetworkError|Load failed/i.test(e.message ?? "");
}

const Ctx = createContext<CompanyCtx | null>(null);

export function useCompany(): CompanyCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCompany doit être utilisé dans <CompanyProvider>");
  return v;
}

export function CompanyProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<(Omit<CompanyCtx, "can" | "refresh" | "myStores" | "activeStore" | "setActiveStore"> & { storeIds: string[] | null }) | null>(null);
  const [activeStoreId, setActiveStoreId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applySnapshot = useCallback(
    async (err: { message?: string; code?: string }) => {
      if (!user) return;
      const snap = isNetworkError(err) ? await kvGet<Snapshot>(`ctx:${user.id}`).catch(() => undefined) : undefined;
      if (!snap) return setError(humanError(err));
      setError(null);
      setData({ ...snap, permissions: new Set(snap.permissions), fromCache: true });
    },
    [user],
  );

  const load = useCallback(async () => {
    if (!user) return;
    const sb = supabase();
    const { data: members, error: mErr } = await sb
      .from("company_members")
      .select("company_id, role, store_ids")
      .eq("user_id", user.id)
      .eq("is_active", true);
    if (mErr) return applySnapshot(mErr);
    if (!members || members.length === 0) {
      router.replace("/demarrage/");
      return;
    }
    let activeId: string | null = null;
    try {
      activeId = localStorage.getItem("active_company");
    } catch {}
    const member = members.find((m) => m.company_id === activeId) ?? members[0];
    try {
      localStorage.setItem("active_company", member.company_id);
    } catch {}

    const [companyRes, subRes, stateRes, permRes, storesRes] = await Promise.all([
      sb.from("companies").select("*").eq("id", member.company_id).single(),
      sb.from("subscriptions").select("*, plans(*)").eq("company_id", member.company_id).maybeSingle(),
      sb.rpc("subscription_state", { p_company: member.company_id }),
      sb.from("role_permissions").select("permission").eq("role", member.role),
      sb.from("stores").select("*").eq("company_id", member.company_id).order("created_at"),
    ]);
    const firstErr = companyRes.error || subRes.error || stateRes.error || permRes.error || storesRes.error;
    if (firstErr) return applySnapshot(firstErr);

    const state = (stateRes.data ?? "none") as SubscriptionState;
    const snap: Snapshot = {
      company: companyRes.data,
      subscription: subRes.data as Subscription | null,
      state,
      writable: canWrite(state),
      role: member.role,
      permissions: (permRes.data ?? []).map((p) => p.permission),
      stores: storesRes.data ?? [],
      storeIds: member.store_ids,
    };
    kvSet(`ctx:${user.id}`, snap).catch(() => undefined);
    setError(null);
    setData({ ...snap, permissions: new Set(snap.permissions), fromCache: false });
  }, [user, router, applySnapshot]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/connexion/");
      return;
    }
    load();
  }, [authLoading, user, load, router]);

  // Retour du réseau : on recharge les informations à jour.
  const fromCache = data?.fromCache ?? false;
  useEffect(() => {
    if (!fromCache) return;
    window.addEventListener("online", load);
    return () => window.removeEventListener("online", load);
  }, [fromCache, load]);

  // Envoi automatique des ventes enregistrées hors ligne.
  const hasData = data !== null;
  useEffect(() => {
    if (!hasData) return;
    return startAutoSync();
  }, [hasData]);

  const setActiveStore = useCallback((id: string) => {
    setActiveStoreId(id);
    try {
      localStorage.setItem("active_store", id);
    } catch {}
  }, []);

  const value = useMemo<CompanyCtx | null>(() => {
    if (!data) return null;
    const { storeIds, ...rest } = data;
    const myStores = data.stores.filter((s) => s.is_active && (storeIds === null || storeIds.includes(s.id)));
    let wanted = activeStoreId;
    if (!wanted) {
      try {
        wanted = localStorage.getItem("active_store");
      } catch {}
    }
    const activeStore = myStores.find((s) => s.id === wanted) ?? myStores[0] ?? null;
    return {
      ...rest,
      myStores,
      activeStore,
      setActiveStore,
      can: (p: string) => data.permissions.has("*") || data.permissions.has(p),
      refresh: load,
    };
  }, [data, load, activeStoreId, setActiveStore]);

  if (error) {
    return (
      <div className="mx-auto max-w-md p-6">
        <Alert tone="danger" title="Impossible de charger votre boutique" action={<Button size="sm" variant="secondary" onClick={load}>Réessayer</Button>}>
          {error}
        </Alert>
      </div>
    );
  }
  if (!value) return <FullPageSpinner label="Chargement de votre boutique…" />;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
