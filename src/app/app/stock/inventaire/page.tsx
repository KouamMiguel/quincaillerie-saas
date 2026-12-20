"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Eye, EyeOff, ScanBarcode, Search, XCircle } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, CardHeader, Modal, Spinner, StatCard, cn } from "@/components/ui";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { ProductThumb, findByBarcode } from "@/components/stock-ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDateTime, formatXAF } from "@/lib/format";
import { useQueryParam } from "@/lib/hooks";
import { useCatalog } from "@/lib/use-catalog";
import { INVENTORY_STATUS, formatQty, parseQty, type Inventory, type Product } from "@/lib/stock";

type Line = { product_id: string; counted_quantity: number; expected_quantity: number | null };

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function InventoryPage() {
  const id = useQueryParam("id");
  const router = useRouter();
  const toast = useToast();
  const { company, can, writable, stores } = useCompany();
  const { unitById, categoryById } = useCatalog(company.id);
  const [inv, setInv] = useState<Inventory | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [levels, setLevels] = useState<Map<string, number>>(new Map());
  const [lines, setLines] = useState<Map<string, Line>>(new Map());
  const [drafts, setDrafts] = useState<Map<string, string>>(new Map());
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [showExpected, setShowExpected] = useState(false);
  const [scan, setScan] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const sb = supabase();
    const { data: i, error: e1 } = await sb.from("inventories").select("*").eq("id", id).maybeSingle();
    if (e1 || !i) return setError(e1 ? humanError(e1) : "Inventaire introuvable.");
    let pq = sb.from("products").select("*").eq("company_id", i.company_id).order("name");
    if (i.category_id) pq = pq.eq("category_id", i.category_id);
    const [p, l, lv] = await Promise.all([
      pq,
      sb.from("inventory_lines").select("product_id, counted_quantity, expected_quantity").eq("inventory_id", id),
      sb.from("stock_levels").select("product_id, quantity").eq("store_id", i.store_id),
    ]);
    const err = p.error || l.error || lv.error;
    if (err) return setError(humanError(err));
    setInv(i);
    const counted = new Map((l.data ?? []).map((r) => [r.product_id, { ...r, counted_quantity: Number(r.counted_quantity), expected_quantity: r.expected_quantity === null ? null : Number(r.expected_quantity) }]));
    setLines(counted);
    // en cours : produits actifs ; clôturé : uniquement ceux comptés
    setProducts((p.data ?? []).filter((x) => (i.status === "draft" ? x.status === "active" : counted.has(x.id))));
    setLevels(new Map((lv.data ?? []).map((r) => [r.product_id, Number(r.quantity)])));
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const isDraft = inv?.status === "draft";
  const editable = isDraft && can("inventory.run") && writable;

  async function saveCount(p: Product, raw: string) {
    if (!inv) return;
    const trimmed = raw.trim();
    const value = trimmed === "" ? null : parseQty(trimmed);
    if (trimmed !== "" && (value === null || value < 0)) return toast("Quantité invalide.", "error");
    const unit = unitById.get(p.unit_id);
    if (value !== null && unit && !unit.allow_decimal && !Number.isInteger(value)) return toast(`L'unité « ${unit.name} » ne se fractionne pas.`, "error");
    const existing = lines.get(p.id);
    if ((existing?.counted_quantity ?? null) === value) return;
    setSaving((s) => new Set(s).add(p.id));
    const { error: e } = await supabase().rpc("inventory_set_count", { p_inventory: inv.id, p_product: p.id, p_counted: value as number }); // null = effacer le comptage (accepté par la fonction)
    setSaving((s) => {
      const n = new Set(s);
      n.delete(p.id);
      return n;
    });
    if (e) return toast(humanError(e), "error");
    setLines((m) => {
      const n = new Map(m);
      if (value === null) n.delete(p.id);
      else n.set(p.id, { product_id: p.id, counted_quantity: value, expected_quantity: null });
      return n;
    });
    setDrafts((m) => {
      const n = new Map(m);
      n.delete(p.id);
      return n;
    });
  }

  const onScan = useCallback(
    async (code: string) => {
      setScan(false);
      const hit = await findByBarcode(company.id, code);
      if (!hit || !products.some((p) => p.id === hit.productId)) return toast(`Code ${code} : produit hors de cet inventaire ou inconnu.`, "warning");
      setQ("");
      setOnlyMissing(false);
      setFocusId(hit.productId);
      setTimeout(() => document.getElementById(`count-${hit.productId}`)?.focus(), 50);
    },
    [company.id, products, toast],
  );

  const visible = useMemo(() => {
    const nq = normalize(q.trim());
    return products.filter((p) => {
      if (onlyMissing && lines.has(p.id)) return false;
      if (!nq) return true;
      return [p.name, p.sku, p.barcode].some((v) => v && normalize(v).includes(nq));
    });
  }, [products, q, onlyMissing, lines]);

  const gaps = useMemo(() => {
    const out: { p: Product; expected: number; counted: number; diff: number }[] = [];
    for (const p of products) {
      const l = lines.get(p.id);
      if (!l) continue;
      const expected = isDraft ? (levels.get(p.id) ?? 0) : (l.expected_quantity ?? 0);
      const diff = l.counted_quantity - expected;
      if (diff !== 0) out.push({ p, expected, counted: l.counted_quantity, diff });
    }
    return out;
  }, [products, lines, levels, isDraft]);
  const gapValue = gaps.reduce((s, g) => s + (g.p.purchase_price !== null ? g.diff * Number(g.p.purchase_price) : 0), 0);

  async function validate() {
    if (!inv) return;
    setBusy(true);
    const { data, error: e } = await supabase().rpc("validate_inventory", { p_inventory: inv.id });
    setBusy(false);
    setConfirmOpen(false);
    if (e) return toast(humanError(e), "error");
    const r = data as { products: number; gaps: number };
    toast(`Inventaire validé : ${r.products} produit(s) compté(s), ${r.gaps} écart(s) enregistré(s).`);
    load();
  }

  async function cancel() {
    if (!inv || !confirm("Annuler cet inventaire ? Les comptages saisis seront abandonnés, le stock ne sera pas modifié.")) return;
    const { error: e } = await supabase().rpc("cancel_inventory", { p_inventory: inv.id });
    if (e) return toast(humanError(e), "error");
    router.push("/app/stock/inventaires/");
  }

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!inv) return <Spinner />;
  const store = stores.find((s) => s.id === inv.store_id);
  const status = INVENTORY_STATUS[inv.status];

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <div className="mb-4 flex items-center gap-2">
        <Link href="/app/stock/inventaires/" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Retour aux inventaires">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">{inv.name}</h1>
          <p className="text-sm text-slate-500">
            {store?.name}
            {inv.category_id && ` · ${categoryById.get(inv.category_id)?.name ?? "catégorie"}`}
            {inv.validated_at && ` · validé le ${formatDateTime(inv.validated_at)}`}
          </p>
        </div>
        <Badge tone={status?.tone}>{status?.label}</Badge>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-3">
        <StatCard label="Comptés" value={`${lines.size}${isDraft ? ` / ${products.length}` : ""}`} />
        <StatCard label="Écarts" value={gaps.length} tone={gaps.length ? "warning" : "neutral"} />
        <StatCard label="Valeur des écarts" value={formatXAF(gapValue)} tone={gapValue < 0 ? "danger" : "success"} hint="Au prix d'achat" />
      </div>

      {isDraft && (
        <Alert tone="info">
          Comptez ce qui est réellement en rayon, dans l&apos;unité de base. Chaque saisie est enregistrée immédiatement : vous pouvez continuer sur un autre
          téléphone. Le stock ne change qu&apos;à la validation.
        </Alert>
      )}

      <Card className="mt-4">
        {isDraft && (
          <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3 dark:border-slate-800">
            <label className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Rechercher…"
                className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <Button size="sm" variant="secondary" className="h-10" icon={<ScanBarcode className="h-4 w-4" />} onClick={() => setScan(true)}>
              Scanner
            </Button>
            <Button size="sm" variant={onlyMissing ? "primary" : "secondary"} className="h-10" onClick={() => setOnlyMissing((v) => !v)}>
              Non comptés
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-10"
              icon={showExpected ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              onClick={() => setShowExpected((v) => !v)}
              title="Le comptage « à l'aveugle » évite d'être influencé par le stock théorique"
            >
              {showExpected ? "Masquer" : "Voir"} le théorique
            </Button>
          </div>
        )}
        {visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{products.length === 0 ? "Aucun produit dans le périmètre." : "Aucun produit ne correspond."}</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((p) => {
              const unit = unitById.get(p.unit_id);
              const line = lines.get(p.id);
              const expected = isDraft ? (levels.get(p.id) ?? 0) : (line?.expected_quantity ?? 0);
              const diff = line ? line.counted_quantity - expected : null;
              const draftValue = drafts.get(p.id);
              return (
                <li key={p.id} className={cn("flex items-center gap-3 px-3 py-2.5 sm:px-4", focusId === p.id && "bg-accent-50 dark:bg-accent-700/10")}>
                  <ProductThumb path={p.photo_path} name={p.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      {(showExpected || !isDraft) && <>Théorique : {formatQty(expected)} {unit?.symbol} · </>}
                      {diff !== null && (showExpected || !isDraft) && (
                        <span className={cn("font-semibold", diff === 0 ? "text-emerald-700" : diff < 0 ? "text-red-600" : "text-amber-700")}>
                          écart {diff > 0 ? "+" : ""}
                          {formatQty(diff)}
                        </span>
                      )}
                      {line && !showExpected && isDraft && <span className="text-emerald-700">compté</span>}
                    </p>
                  </div>
                  {editable ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        id={`count-${p.id}`}
                        inputMode="decimal"
                        aria-label={`Quantité comptée pour ${p.name}`}
                        value={draftValue ?? (line ? String(line.counted_quantity).replace(".", ",") : "")}
                        onChange={(e) => setDrafts((m) => new Map(m).set(p.id, e.target.value))}
                        onBlur={(e) => draftValue !== undefined && saveCount(p, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        placeholder="—"
                        className={cn(
                          "h-10 w-24 rounded-lg border px-2 text-right text-base font-semibold tabular-nums focus:ring-2 focus:ring-brand-500/20 focus:outline-none dark:bg-slate-900",
                          line ? "border-emerald-400 bg-emerald-50/50 dark:border-emerald-700" : "border-slate-300 dark:border-slate-700",
                        )}
                      />
                      <span className="w-8 text-xs text-slate-500">{unit?.symbol}</span>
                      <span className="w-4">{saving.has(p.id) ? <Spinner className="py-0" label="" /> : line ? <Check className="h-4 w-4 text-emerald-600" /> : null}</span>
                    </div>
                  ) : (
                    <span className="text-sm font-bold tabular-nums">
                      {line ? `${formatQty(line.counted_quantity)} ${unit?.symbol ?? ""}` : "—"}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {editable && (
        <div className="fixed inset-x-0 bottom-16 z-20 border-t border-slate-200 bg-white/95 p-3 backdrop-blur lg:bottom-0 lg:left-64 dark:border-slate-700 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-3xl gap-2">
            <Button variant="ghost" icon={<XCircle className="h-4 w-4" />} onClick={cancel}>
              Annuler
            </Button>
            <Button className="flex-1" variant="accent" disabled={lines.size === 0} onClick={() => setConfirmOpen(true)}>
              Valider l&apos;inventaire ({lines.size})
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Valider l'inventaire ?"
        description="Le stock de chaque produit compté sera remplacé par la quantité comptée. Chaque écart est enregistré dans le registre. Cette opération est définitive."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Retour
            </Button>
            <Button variant="accent" loading={busy} onClick={validate}>
              Valider ({gaps.length} écart{gaps.length > 1 ? "s" : ""})
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p>
            {lines.size} produit(s) compté(s) sur {products.length}. Les produits non comptés ne sont pas modifiés.
          </p>
          {gaps.length === 0 ? (
            <Alert tone="success">Aucun écart : le stock compté correspond au stock théorique.</Alert>
          ) : (
            <Card>
              <CardHeader title="Écarts constatés" description="Calculés sur le stock actuel ; recalculés par le serveur au moment de la validation." />
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {gaps.map((g) => (
                  <li key={g.p.id} className="flex items-center justify-between gap-2 px-4 py-2">
                    <span className="min-w-0 truncate">{g.p.name}</span>
                    <span className="shrink-0 tabular-nums">
                      {formatQty(g.expected)} → {formatQty(g.counted)}{" "}
                      <strong className={g.diff < 0 ? "text-red-600" : "text-amber-700"}>
                        ({g.diff > 0 ? "+" : ""}
                        {formatQty(g.diff)})
                      </strong>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </Modal>

      <BarcodeScanner open={scan} onClose={() => setScan(false)} onDetected={onScan} />
    </div>
  );
}
