"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, Camera, FolderTree, Package, Plus, ScanBarcode, Search } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader, Select, Spinner, cn } from "@/components/ui";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { CategoriesModal, ProductThumb, StockBadge, StoreSwitcher, findByBarcode } from "@/components/stock-ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatXAF } from "@/lib/format";
import { useCatalog } from "@/lib/use-catalog";
import { stockStatus, type Product } from "@/lib/stock";

type Filter = "active" | "alerts" | "archived";
const PAGE = 60;

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function ProduitsPage() {
  const router = useRouter();
  const toast = useToast();
  const { company, activeStore, can, writable } = useCompany();
  const { categories, unitById, categoryById, reload: reloadCatalog } = useCatalog(company.id);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [levels, setLevels] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [filter, setFilter] = useState<Filter>("active");
  const [limit, setLimit] = useState(PAGE);
  const [scanOpen, setScanOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const canManage = can("product.manage") && writable;

  const load = useCallback(async () => {
    const sb = supabase();
    const [p, l] = await Promise.all([
      sb.from("products").select("*").eq("company_id", company.id).order("name"),
      activeStore
        ? sb.from("stock_levels").select("product_id, quantity").eq("store_id", activeStore.id)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const err = p.error || l.error;
    if (err) return setError(humanError(err));
    setError(null);
    setProducts(p.data ?? []);
    setLevels(new Map((l.data ?? []).map((r) => [r.product_id, Number(r.quantity)])));
  }, [company.id, activeStore]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products ?? []) if (p.category_id) m.set(p.category_id, (m.get(p.category_id) ?? 0) + 1);
    return m;
  }, [products]);

  const counts = useMemo(() => {
    let active = 0,
      alerts = 0,
      archived = 0;
    for (const p of products ?? []) {
      if (p.status === "archived") archived++;
      else {
        active++;
        const st = stockStatus(levels.get(p.id), p);
        if (st === "out" || st === "low") alerts++;
      }
    }
    return { active, alerts, archived };
  }, [products, levels]);

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    return (products ?? []).filter((p) => {
      if (filter === "archived" ? p.status !== "archived" : p.status === "archived") return false;
      if (filter === "alerts") {
        const st = stockStatus(levels.get(p.id), p);
        if (st !== "out" && st !== "low") return false;
      }
      if (cat && p.category_id !== cat) return false;
      if (!nq) return true;
      return [p.name, p.sku, p.barcode, p.brand].some((v) => v && normalize(v).includes(nq));
    });
  }, [products, levels, q, cat, filter]);

  const onScan = useCallback(
    async (code: string) => {
      setScanOpen(false);
      const hit = await findByBarcode(company.id, code);
      if (hit) {
        router.push(`/app/produits/fiche/?id=${hit.productId}`);
      } else if (canManage) {
        toast(`Code ${code} inconnu : créez le produit.`, "warning");
        router.push(`/app/produits/fiche/?barcode=${encodeURIComponent(code)}`);
      } else {
        toast(`Aucun produit avec le code ${code}.`, "warning");
      }
    },
    [company.id, router, canManage, toast],
  );

  return (
    <>
      <PageHeader
        title="Produits"
        description={<StoreSwitcher />}
        actions={
          <>
            <Button variant="secondary" icon={<ScanBarcode className="h-4 w-4" />} onClick={() => setScanOpen(true)}>
              Scanner
            </Button>
            <Button variant="secondary" icon={<FolderTree className="h-4 w-4" />} onClick={() => setCatOpen(true)}>
              Catégories
            </Button>
            {canManage && (
              <ButtonLink href="/app/produits/fiche/" variant="accent" icon={<Plus className="h-4 w-4" />}>
                Nouveau produit
              </ButtonLink>
            )}
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="danger" title="Chargement impossible" action={<Button size="sm" variant="secondary" onClick={load}>Réessayer</Button>}>
            {error}
          </Alert>
        </div>
      )}

      <Card className="mb-4 p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Rechercher</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setLimit(PAGE);
              }}
              placeholder="Nom, référence, code-barres, marque…"
              className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-base focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <Select
            aria-label="Catégorie"
            value={cat}
            onChange={(e) => {
              setCat(e.target.value);
              setLimit(PAGE);
            }}
            className="sm:w-56"
          >
            <option value="">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {(
            [
              ["active", "Actifs", counts.active],
              ["alerts", "Alertes de stock", counts.alerts],
              ["archived", "Archivés", counts.archived],
            ] as [Filter, string, number][]
          ).map(([k, label, n]) => (
            <button
              key={k}
              onClick={() => {
                setFilter(k);
                setLimit(PAGE);
              }}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium",
                filter === k
                  ? "border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-white"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800",
              )}
            >
              {label}
              <span className={cn("rounded-full px-1.5 text-xs", k === "alerts" && n > 0 ? "bg-amber-100 text-amber-800" : "bg-slate-100 dark:bg-slate-800")}>{n}</span>
            </button>
          ))}
        </div>
      </Card>

      {!products ? (
        <Spinner />
      ) : products.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="Aucun produit pour le moment"
            description="Créez votre premier article : prenez-le en photo, donnez-lui un nom et un prix. Vous pourrez ensuite saisir son stock initial."
            action={
              canManage ? (
                <ButtonLink href="/app/produits/fiche/" variant="accent" icon={<Camera className="h-4 w-4" />}>
                  Créer mon premier produit
                </ButtonLink>
              ) : undefined
            }
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState icon={filter === "archived" ? <Archive className="h-6 w-6" /> : <Search className="h-6 w-6" />} title="Aucun résultat" description="Modifiez la recherche ou les filtres." />
        </Card>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.slice(0, limit).map((p) => {
              const unit = unitById.get(p.unit_id);
              return (
                <li key={p.id}>
                  <Link
                    href={`/app/produits/fiche/?id=${p.id}`}
                    className="card flex items-center gap-3 p-3 transition-colors hover:border-brand-300 dark:hover:border-brand-700"
                  >
                    <ProductThumb path={p.photo_path} name={p.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">{p.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {[p.category_id ? categoryById.get(p.category_id)?.name : null, p.brand, p.sku].filter(Boolean).join(" · ") || "Sans catégorie"}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-brand-800 tabular-nums dark:text-brand-200">
                          {p.sale_price !== null ? `${formatXAF(p.sale_price)}${unit ? ` / ${unit.symbol}` : ""}` : "Prix non défini"}
                        </span>
                        {p.status === "archived" ? <Badge>Archivé</Badge> : <StockBadge qty={levels.get(p.id)} product={p} unit={unit} />}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          {filtered.length > limit && (
            <div className="mt-4 text-center">
              <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)}>
                Afficher plus ({filtered.length - limit} restants)
              </Button>
            </div>
          )}
        </>
      )}

      <BarcodeScanner open={scanOpen} onClose={() => setScanOpen(false)} onDetected={onScan} />
      <CategoriesModal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        categories={categories}
        usage={usage}
        onChanged={() => {
          reloadCatalog();
          load();
        }}
      />
    </>
  );
}
