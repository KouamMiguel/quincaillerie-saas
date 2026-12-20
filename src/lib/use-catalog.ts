"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { humanError } from "./errors";
import type { Category, Unit } from "./stock";

/** Unités (standard + propres à l'entreprise) et catégories de l'entreprise. */
export function useCatalog(companyId: string) {
  const [units, setUnits] = useState<Unit[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const sb = supabase();
    const [u, c] = await Promise.all([
      sb.from("units").select("*").order("sort_order").order("name"),
      sb.from("categories").select("*").eq("company_id", companyId).order("name"),
    ]);
    const err = u.error || c.error;
    if (err) setError(humanError(err));
    else {
      setError(null);
      setUnits(u.data ?? []);
      setCategories(c.data ?? []);
    }
    setLoading(false);
  }, [companyId]);

  useEffect(() => {
    // Chargement initial des référentiels (synchronisation avec la base).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  return { units, categories, unitById, categoryById, loading, error, reload };
}
