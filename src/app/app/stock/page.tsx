"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRightLeft,
  Boxes,
  ClipboardList,
  PackageX,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { useCompany } from "@/components/company-context";
import { Alert, Button, ButtonLink, Card, CardHeader, EmptyState, PageHeader, Select, Spinner, StatCard } from "@/components/ui";
import { MovementList } from "@/components/movement-list";
import { ProductThumb, StockBadge, StoreSwitcher } from "@/components/stock-ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatXAF } from "@/lib/format";
import { useCatalog } from "@/lib/use-catalog";
import { MOVEMENT_LABEL, stockStatus, type Product, type StockMovement } from "@/lib/stock";

const PAGE = 30;

export default function StockPage() {
  const { company, activeStore, myStores, can, writable } = useCompany();
  const { unitById } = useCatalog(company.id);
  const [allProducts, setProducts] = useState<Product[] | null>(null);
  const products = useMemo(() => allProducts?.filter((p) => p.status === "active") ?? null, [allProducts]);
  const [levels, setLevels] = useState<Map<string, number>>(new Map());
  const [moves, setMoves] = useState<StockMovement[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [type, setType] = useState("");
  const [error, setError] = useState<string | null>(null);
  const canMove = can("stock.adjust") && writable;
  const canInventory = can("inventory.run");

  const loadOverview = useCallback(async () => {
    if (!activeStore) return;
    const sb = supabase();
    const [p, l] = await Promise.all([
      sb.from("products").select("*").eq("company_id", company.id).order("name"),
      sb.from("stock_levels").select("product_id, quantity").eq("store_id", activeStore.id),
    ]);
    const err = p.error || l.error;
    if (err) return setError(humanError(err));
    setProducts(p.data ?? []);
    setLevels(new Map((l.data ?? []).map((r) => [r.product_id, Number(r.quantity)])));
  }, [company.id, activeStore]);

  const loadMoves = useCallback(
    async (offset: number) => {
      if (!activeStore) return;
      let query = supabase().from("stock_movements").select("*").eq("store_id", activeStore.id).order("created_at", { ascending: false });
      if (type) query = query.eq("type", type);
      const { data, error: e } = await query.range(offset, offset + PAGE - 1);
      if (e) return setError(humanError(e));
      setMoves((prev) => (offset === 0 ? (data ?? []) : [...(prev ?? []), ...(data ?? [])]));
      setHasMore((data ?? []).length === PAGE);
    },
    [activeStore, type],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadOverview();
  }, [loadOverview]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMoves(0);
  }, [loadMoves]);

  const stats = useMemo(() => {
    let out = 0,
      low = 0,
      value = 0,
      noCost = 0,
      negative = 0;
    const alerts: { p: Product; q: number | undefined; st: "out" | "low" }[] = [];
    for (const p of products ?? []) {
      const q = levels.get(p.id);
      const st = stockStatus(q, p);
      if (st === "out") out++;
      if (st === "low") low++;
      if (st === "out" || st === "low") alerts.push({ p, q, st });
      if (q !== undefined && q < 0) negative++;
      if (q !== undefined && q > 0) {
        if (p.purchase_price === null) noCost++;
        else value += q * Number(p.purchase_price);
      }
    }
    alerts.sort((a, b) => (a.st === b.st ? a.p.name.localeCompare(b.p.name) : a.st === "out" ? -1 : 1));
    return { out, low, value, noCost, negative, alerts };
  }, [products, levels]);

  const productNames = useMemo(() => new Map((allProducts ?? []).map((p) => [p.id, { name: p.name, unitId: p.unit_id }])), [allProducts]);
  const storeNames = useMemo(() => new Map(myStores.map((s) => [s.id, s.name])), [myStores]);

  if (!activeStore) return <Alert tone="warning">Aucun magasin actif accessible. Vérifiez vos magasins dans les paramètres.</Alert>;

  const quick = [
    { href: "/app/stock/mouvement/?type=purchase", label: "Entrée / réception", icon: ArrowDownToLine },
    { href: "/app/stock/mouvement/?type=damaged", label: "Casse / perte", icon: PackageX },
    { href: "/app/stock/mouvement/?type=customer_return", label: "Retour client", icon: RotateCcw },
    { href: "/app/stock/mouvement/?type=adjustment", label: "Ajustement", icon: SlidersHorizontal },
    ...(myStores.length > 1 ? [{ href: "/app/stock/mouvement/?type=transfer", label: "Transfert", icon: ArrowRightLeft }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Stock"
        description={<StoreSwitcher />}
        actions={
          <>
            {canInventory && (
              <ButtonLink href="/app/stock/inventaires/" variant="secondary" icon={<ClipboardList className="h-4 w-4" />}>
                Inventaires
              </ButtonLink>
            )}
            {canMove && (
              <ButtonLink href="/app/stock/mouvement/" variant="accent" icon={<Plus className="h-4 w-4" />}>
                Mouvement
              </ButtonLink>
            )}
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      {!products ? (
        <Spinner />
      ) : products.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Boxes className="h-6 w-6" />}
            title="Aucun produit à suivre"
            description="Créez vos produits : vous pourrez saisir leur stock initial directement sur la fiche."
            action={<ButtonLink href="/app/produits/fiche/" variant="accent">Créer un produit</ButtonLink>}
          />
        </Card>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Produits actifs" value={products.length} icon={<Boxes className="h-4 w-4" />} />
            <StatCard label="En rupture" value={stats.out} tone={stats.out ? "danger" : "neutral"} icon={<PackageX className="h-4 w-4" />} hint="Stock nul, négatif ou jamais saisi" />
            <StatCard label="Stock faible" value={stats.low} tone={stats.low ? "warning" : "neutral"} icon={<AlertTriangle className="h-4 w-4" />} hint="Sous le seuil d'alerte" />
            <StatCard
              label="Valeur du stock"
              value={formatXAF(stats.value)}
              tone="success"
              icon={<Wallet className="h-4 w-4" />}
              hint={stats.noCost ? `Au prix d'achat · ${stats.noCost} produit(s) sans prix d'achat non comptés` : "Au prix d'achat"}
            />
          </div>

          {stats.negative > 0 && (
            <div className="mb-4">
              <Alert tone="warning" title="Stock négatif détecté">
                {stats.negative} produit(s) ont un stock négatif. Faites un inventaire pour remettre les quantités à jour.
              </Alert>
            </div>
          )}

          {canMove && (
            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {quick.map((a) => (
                <Link key={a.href} href={a.href} className="card flex items-center gap-2.5 p-3 text-sm font-semibold hover:border-brand-300 dark:hover:border-brand-700">
                  <span className="rounded-lg bg-brand-50 p-2 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                    <a.icon className="h-4 w-4" />
                  </span>
                  {a.label}
                </Link>
              ))}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Card>
              <CardHeader title="Alertes" description="Ruptures et stocks faibles" icon={<AlertTriangle className="h-5 w-5" />} />
              {stats.alerts.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-500">Aucune alerte : tous les produits sont au-dessus de leur seuil.</p>
              ) : (
                <ul className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {stats.alerts.map(({ p, q }) => (
                    <li key={p.id}>
                      <Link href={`/app/produits/fiche/?id=${p.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                        <ProductThumb path={p.photo_path} name={p.name} size="sm" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                        <StockBadge qty={q ?? 0} product={p} unit={unitById.get(p.unit_id)} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Registre des mouvements"
                description="Chaque entrée et sortie, avec l'ancien et le nouveau stock. Rien n'est effacé."
                action={
                  <Select aria-label="Filtrer par type" value={type} onChange={(e) => setType(e.target.value)} className="h-9 w-44 text-sm">
                    <option value="">Tous les types</option>
                    {Object.entries(MOVEMENT_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                }
              />
              <div className="px-4 sm:px-5">
                {!moves ? (
                  <Spinner />
                ) : moves.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">Aucun mouvement{type ? " de ce type" : ""} dans ce magasin.</p>
                ) : (
                  <MovementList
                    movements={moves}
                    unitById={unitById}
                    productNames={productNames}
                    storeNames={storeNames}
                    onChanged={() => {
                      loadOverview();
                      loadMoves(0);
                    }}
                  />
                )}
                {hasMore && (
                  <div className="py-3 text-center">
                    <Button variant="secondary" size="sm" onClick={() => loadMoves(moves?.length ?? 0)}>
                      Afficher plus
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
