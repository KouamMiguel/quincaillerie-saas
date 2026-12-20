"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabase";
import { humanError } from "../errors";
import type { Product, ProductUnit, Unit } from "../stock";
import type { CashSession, Customer } from "../sales";
import { kvGet, kvSet } from "./idb";

/**
 * Copie locale de ce qu'il faut pour vendre sans Internet :
 * articles actifs, conditionnements, unités, stock du magasin, clients.
 */
export type SaleCatalog = {
  companyId: string;
  storeId: string;
  products: Product[];
  productUnits: ProductUnit[];
  units: Unit[];
  levels: Record<string, number>;
  customers: Customer[];
  savedAt: string;
};

const PAGE = 1000;

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export async function fetchSaleCatalog(companyId: string, storeId: string): Promise<SaleCatalog> {
  const sb = supabase();
  const [products, productUnits, units, levels, customers] = await Promise.all([
    fetchAll<Product>((a, b) => sb.from("products").select("*").eq("company_id", companyId).eq("status", "active").order("name").range(a, b)),
    fetchAll<ProductUnit>((a, b) => sb.from("product_units").select("*").eq("company_id", companyId).order("id").range(a, b)),
    fetchAll<Unit>((a, b) => sb.from("units").select("*").order("sort_order").order("name").range(a, b)),
    fetchAll<{ product_id: string; quantity: number }>((a, b) =>
      sb.from("stock_levels").select("product_id, quantity").eq("store_id", storeId).order("product_id").range(a, b),
    ),
    fetchAll<Customer>((a, b) => sb.from("customers").select("*").eq("company_id", companyId).eq("is_active", true).order("name").range(a, b)),
  ]);
  const catalog: SaleCatalog = {
    companyId,
    storeId,
    products,
    productUnits,
    units,
    levels: Object.fromEntries(levels.map((l) => [l.product_id, Number(l.quantity)])),
    customers,
    savedAt: new Date().toISOString(),
  };
  await kvSet(`catalog:${companyId}:${storeId}`, catalog).catch(() => undefined);
  return catalog;
}

export function loadCachedCatalog(companyId: string, storeId: string): Promise<SaleCatalog | undefined> {
  return kvGet<SaleCatalog>(`catalog:${companyId}:${storeId}`).catch(() => undefined);
}

/** Catalogue de vente : réseau d'abord, copie locale si pas de connexion. */
export function useSaleCatalog(companyId: string, storeId: string | undefined) {
  const [catalog, setCatalog] = useState<SaleCatalog | null>(null);
  const [source, setSource] = useState<"network" | "cache" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!storeId) return;
    setLoading(true);
    try {
      const fresh = await fetchSaleCatalog(companyId, storeId);
      setCatalog(fresh);
      setSource("network");
      setError(null);
    } catch (e) {
      const cached = await loadCachedCatalog(companyId, storeId);
      if (cached) {
        setCatalog(cached);
        setSource("cache");
        setError(null);
      } else {
        setError(humanError(e));
      }
    } finally {
      setLoading(false);
    }
  }, [companyId, storeId]);

  useEffect(() => {
    let active = true;
    if (!storeId) return;
    // Affichage immédiat de la copie locale, puis rafraîchissement réseau.
    loadCachedCatalog(companyId, storeId).then((cached) => {
      if (active && cached) {
        setCatalog((c) => c ?? cached);
        setSource((s) => s ?? "cache");
      }
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      window.removeEventListener("online", refresh);
    };
  }, [companyId, storeId, refresh]);

  return { catalog, source, error, loading, refresh };
}

/* ----------------------------------------------------- Session de caisse */
const sessionKey = (userId: string, storeId: string) => `session:${userId}:${storeId}`;

export function cacheSession(userId: string, storeId: string, s: CashSession | null): Promise<void> {
  return kvSet(sessionKey(userId, storeId), s).catch(() => undefined);
}

/**
 * Session de caisse ouverte de l'utilisateur dans ce magasin.
 * Hors ligne : la dernière connue sur l'appareil.
 */
export async function loadOpenSession(userId: string, storeId: string): Promise<{ session: CashSession | null; offline: boolean }> {
  const { data, error } = await supabase()
    .from("cash_sessions")
    .select("*")
    .eq("store_id", storeId)
    .eq("user_id", userId)
    .eq("status", "open")
    .maybeSingle();
  if (!error) {
    await cacheSession(userId, storeId, data);
    return { session: data, offline: false };
  }
  const cached = await kvGet<CashSession | null>(sessionKey(userId, storeId)).catch(() => undefined);
  if (cached === undefined) throw error;
  return { session: cached, offline: true };
}
