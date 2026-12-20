"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ScanBarcode, Search } from "lucide-react";
import { useCompany } from "./company-context";
import { useToast } from "./providers";
import { Button, Spinner } from "./ui";
import { BarcodeScanner } from "./barcode-scanner";
import { ProductThumb, StockBadge, findByBarcode } from "./stock-ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import type { Product, Unit } from "@/lib/stock";

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Recherche d'un produit actif par nom / référence / code-barres, ou par scan. */
export function ProductPicker({
  unitById,
  onPick,
  storeId,
}: {
  unitById: Map<string, Unit>;
  onPick: (product: Product, unitId: string | null) => void;
  storeId?: string;
}) {
  const { company } = useCompany();
  const toast = useToast();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [levels, setLevels] = useState<Map<string, number>>(new Map());
  const [q, setQ] = useState("");
  const [scan, setScan] = useState(false);

  useEffect(() => {
    const sb = supabase();
    Promise.all([
      sb.from("products").select("*").eq("company_id", company.id).eq("status", "active").order("name"),
      storeId ? sb.from("stock_levels").select("product_id, quantity").eq("store_id", storeId) : Promise.resolve({ data: [], error: null }),
    ]).then(([p, l]) => {
      if (p.error || l.error) return toast(humanError(p.error || l.error), "error");
      setProducts(p.data ?? []);
      setLevels(new Map((l.data ?? []).map((r) => [r.product_id, Number(r.quantity)])));
    });
  }, [company.id, storeId, toast]);

  const results = useMemo(() => {
    const nq = normalize(q.trim());
    const list = (products ?? []).filter((p) => !nq || [p.name, p.sku, p.barcode, p.brand].some((v) => v && normalize(v).includes(nq)));
    return list.slice(0, 30);
  }, [products, q]);

  const onScan = useCallback(
    async (code: string) => {
      setScan(false);
      const hit = await findByBarcode(company.id, code);
      const p = hit && products?.find((x) => x.id === hit.productId);
      if (p) onPick(p, hit.unitId);
      else toast(`Aucun produit actif avec le code ${code}.`, "warning");
    },
    [company.id, products, onPick, toast],
  );

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Rechercher un produit</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              // lecteur USB : code complet + Entrée
              if (e.key === "Enter" && q.trim().length >= 3) {
                e.preventDefault();
                const exact = products?.filter((p) => p.barcode === q.trim());
                if (exact?.length === 1) onPick(exact[0], null);
                else if (results.length === 1) onPick(results[0], null);
                else onScan(q.trim());
              }
            }}
            placeholder="Nom, référence ou code-barres…"
            className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-base focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <Button type="button" variant="secondary" size="lg" onClick={() => setScan(true)} aria-label="Scanner un code-barres">
          <ScanBarcode className="h-5 w-5" />
        </Button>
      </div>
      {!products ? (
        <Spinner />
      ) : products.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Aucun produit actif. Créez d&apos;abord vos produits.</p>
      ) : results.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Aucun produit ne correspond.</p>
      ) : (
        <ul className="max-h-[50dvh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          {results.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p, null)} className="flex w-full items-center gap-3 p-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
                <ProductThumb path={p.photo_path} name={p.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.name}</span>
                  <span className="block truncate text-xs text-slate-500">{[p.sku, p.barcode].filter(Boolean).join(" · ") || "—"}</span>
                </span>
                {storeId && <StockBadge qty={levels.get(p.id)} product={p} unit={unitById.get(p.unit_id)} />}
              </button>
            </li>
          ))}
        </ul>
      )}
      <BarcodeScanner open={scan} onClose={() => setScan(false)} onDetected={onScan} />
    </div>
  );
}
