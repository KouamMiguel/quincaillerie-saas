"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, CheckCircle2, Minus, Plus, X } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Button, ButtonLink, Card, CardHeader, EmptyState, Input, Select, Spinner, Textarea, cn } from "@/components/ui";
import { ProductPicker } from "@/components/product-picker";
import { ProductThumb, StoreSwitcher } from "@/components/stock-ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatXAF } from "@/lib/format";
import { useQueryParam } from "@/lib/hooks";
import { useCatalog } from "@/lib/use-catalog";
import {
  MANUAL_TYPES,
  MOVEMENT_HELP,
  MOVEMENT_LABEL,
  OUTGOING,
  REASON_REQUIRED,
  clientId,
  formatQty,
  parseQty,
  type ManualMovementType,
  type Product,
  type ProductUnit,
} from "@/lib/stock";

type Kind = ManualMovementType | "transfer";

export default function MovementPage() {
  const typeParam = useQueryParam("type");
  const productParam = useQueryParam("product");
  const router = useRouter();
  const toast = useToast();
  const { company, activeStore, myStores, can, writable } = useCompany();
  const { unitById } = useCatalog(company.id);

  const initialKind: Kind = typeParam === "transfer" || MANUAL_TYPES.includes(typeParam as ManualMovementType) ? (typeParam as Kind) : "purchase";
  const [kind, setKind] = useState<Kind>(initialKind);
  const [product, setProduct] = useState<Product | null>(null);
  const [packs, setPacks] = useState<ProductUnit[]>([]);
  const [current, setCurrent] = useState<number | null>(null);
  const [hasInitial, setHasInitial] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [qty, setQty] = useState("");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [unitCost, setUnitCost] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [toStore, setToStore] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ label: string; after: number | null } | null>(null);
  const [opId, setOpId] = useState(() => clientId());

  const allowed = can("stock.adjust") && writable;
  const otherStores = myStores.filter((s) => s.id !== activeStore?.id);

  const pick = useCallback(
    async (p: Product, preferredUnit: string | null) => {
      setProduct(p);
      setUnitId(preferredUnit ?? p.unit_id);
      setErr(null);
      const sb = supabase();
      const [pu, lv, first] = await Promise.all([
        sb.from("product_units").select("*").eq("product_id", p.id).order("factor"),
        activeStore ? sb.from("stock_levels").select("quantity").eq("store_id", activeStore.id).eq("product_id", p.id).maybeSingle() : Promise.resolve({ data: null }),
        activeStore
          ? sb.from("stock_movements").select("id", { count: "exact", head: true }).eq("store_id", activeStore.id).eq("product_id", p.id)
          : Promise.resolve({ count: 0 }),
      ]);
      setPacks(pu.data ?? []);
      setCurrent(lv.data ? Number(lv.data.quantity) : 0);
      setHasInitial(((first as { count: number | null }).count ?? 0) > 0);
    },
    [activeStore],
  );

  // Produit passé dans l'adresse (depuis la fiche produit)
  useEffect(() => {
    if (!productParam) return;
    supabase()
      .from("products")
      .select("*")
      .eq("id", productParam)
      .maybeSingle()
      .then(({ data }) => {
        if (data && data.status === "active") pick(data, null);
      });
  }, [productParam, pick]);

  // Changement de magasin : on recharge le stock du produit choisi
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (product) pick(product, unitId || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStore?.id]);

  const baseUnit = product ? unitById.get(product.unit_id) : undefined;
  const unitOptions = useMemo(() => {
    if (!product) return [];
    return [
      { id: product.unit_id, label: `${baseUnit?.name ?? "Unité"} (${baseUnit?.symbol ?? ""})`, factor: 1 },
      ...packs.map((p) => ({ id: p.unit_id, label: `${unitById.get(p.unit_id)?.name ?? "?"} de ${formatQty(Number(p.factor))} ${baseUnit?.symbol ?? ""}`, factor: Number(p.factor) })),
    ];
  }, [product, packs, unitById, baseUnit]);
  const factor = unitOptions.find((u) => u.id === unitId)?.factor ?? 1;
  const n = parseQty(qty);
  const baseQty = n !== null ? n * factor : null;
  const sign = kind === "adjustment" ? direction : kind === "transfer" || OUTGOING.includes(kind as ManualMovementType) ? -1 : 1;
  const after = current !== null && baseQty !== null ? current + sign * baseQty : null;
  const reasonRequired = kind !== "transfer" && REASON_REQUIRED.includes(kind as ManualMovementType);
  const initialBlocked = kind === "initial" && hasInitial;

  function reset(keepProduct: boolean) {
    setQty("");
    setUnitCost("");
    setReference("");
    setReason("");
    setErr(null);
    setDone(null);
    setOpId(clientId());
    if (!keepProduct) {
      setProduct(null);
      setPacks([]);
      setCurrent(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!product || !activeStore) return;
    setErr(null);
    if (n === null || n <= 0) return setErr("Saisissez une quantité supérieure à 0.");
    if (baseUnit && !baseUnit.allow_decimal && baseQty !== null && !Number.isInteger(Math.round(baseQty * 1000) / 1000))
      return setErr(`L'unité « ${baseUnit.name} » ne se fractionne pas : ${formatQty(baseQty)} ${baseUnit.symbol} n'est pas possible.`);
    if (reasonRequired && !reason.trim()) return setErr("Le motif est obligatoire pour ce type de mouvement.");
    if (after !== null && after < 0) return setErr(`Stock insuffisant : ${formatQty(current)} ${baseUnit?.symbol ?? ""} disponible(s).`);
    const cost = unitCost.trim() ? parseQty(unitCost) : null;
    if (unitCost.trim() && (cost === null || cost < 0)) return setErr("Coût unitaire invalide.");

    setBusy(true);
    const sb = supabase();
    const res =
      kind === "transfer"
        ? await sb.rpc("transfer_stock", {
            p_from_store: activeStore.id,
            p_to_store: toStore,
            p_product: product.id,
            p_quantity: n,
            p_unit_id: unitId,
            p_reason: reason.trim() || undefined,
            p_client_id: opId,
          })
        : await sb.rpc("record_stock_movement", {
            p_store: activeStore.id,
            p_product: product.id,
            p_type: kind,
            p_quantity: kind === "adjustment" ? direction * n : n,
            p_unit_id: unitId,
            p_reason: reason.trim() || undefined,
            p_reference: reference.trim() || undefined,
            p_unit_cost: cost ?? undefined,
            p_client_id: opId,
          });
    setBusy(false);
    if (res.error) return setErr(humanError(res.error));
    const newQty = kind === "transfer" ? after : Number((res.data as { new_quantity: number }).new_quantity);
    setCurrent(newQty);
    setHasInitial(true);
    setDone({ label: kind === "transfer" ? "Transfert enregistré" : `${MOVEMENT_LABEL[kind]} enregistré(e)`, after: newQty });
    toast("Mouvement enregistré.");
  }

  if (!allowed) {
    return (
      <Card>
        <EmptyState
          title="Mouvements non autorisés"
          description={writable ? "Votre rôle ne permet pas de mouvementer le stock." : "L'abonnement de la boutique ne permet plus d'enregistrer de mouvements. La consultation reste possible."}
          action={<ButtonLink href="/app/stock/" variant="secondary">Retour au stock</ButtonLink>}
        />
      </Card>
    );
  }
  if (!activeStore) return <Alert tone="warning">Aucun magasin actif accessible.</Alert>;

  const kinds: { k: Kind; label: string }[] = [
    ...MANUAL_TYPES.map((k) => ({ k: k as Kind, label: MOVEMENT_LABEL[k] })),
    ...(otherStores.length ? [{ k: "transfer" as Kind, label: "Transfert vers un autre magasin" }] : []),
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href="/app/stock/" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Retour au stock">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Mouvement de stock</h1>
        </div>
        <StoreSwitcher />
      </div>

      <Card className="mb-4">
        <CardHeader title="1. Type de mouvement" />
        <div className="p-4 sm:p-5">
          <Select aria-label="Type de mouvement" value={kind} onChange={(e) => { setKind(e.target.value as Kind); setDone(null); setErr(null); }}>
            {kinds.map(({ k, label }) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
          <p className="mt-2 text-sm text-slate-500">
            {kind === "transfer" ? "Envoie de la marchandise du magasin actuel vers un autre de vos magasins." : MOVEMENT_HELP[kind as ManualMovementType]}
          </p>
        </div>
      </Card>

      <Card className="mb-4">
        <CardHeader
          title="2. Produit"
          action={
            product ? (
              <Button type="button" size="sm" variant="ghost" icon={<X className="h-4 w-4" />} onClick={() => reset(false)}>
                Changer
              </Button>
            ) : undefined
          }
        />
        <div className="p-4 sm:p-5">
          {product ? (
            <div className="flex items-center gap-3">
              <ProductThumb path={product.photo_path} name={product.name} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{product.name}</p>
                <p className="text-sm text-slate-500">
                  Stock actuel dans « {activeStore.name} » :{" "}
                  {current === null ? <Spinner className="inline py-0" label="" /> : <strong>{formatQty(current)} {baseUnit?.symbol}</strong>}
                </p>
              </div>
            </div>
          ) : (
            <ProductPicker unitById={unitById} onPick={pick} storeId={activeStore.id} />
          )}
        </div>
      </Card>

      {product && (
        <form onSubmit={submit}>
          <Card>
            <CardHeader title="3. Quantité et détails" />
            <div className="space-y-4 p-4 sm:p-5">
              {initialBlocked && (
                <Alert tone="info" title="Stock initial déjà saisi">
                  Ce produit a déjà des mouvements dans ce magasin. Utilisez une entrée, un ajustement ou un inventaire.
                </Alert>
              )}

              {kind === "adjustment" && (
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sens de l'ajustement">
                  {([1, -1] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      role="radio"
                      aria-checked={direction === d}
                      onClick={() => setDirection(d)}
                      className={cn(
                        "flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-semibold",
                        direction === d
                          ? d === 1
                            ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200"
                            : "border-red-600 bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-200"
                          : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300",
                      )}
                    >
                      {d === 1 ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                      {d === 1 ? "Ajouter au stock" : "Retirer du stock"}
                    </button>
                  ))}
                </div>
              )}

              {kind === "transfer" && (
                <Select label="Magasin de destination" required value={toStore} onChange={(e) => setToStore(e.target.value)}>
                  <option value="">Choisir…</option>
                  {otherStores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              )}

              <div className="grid grid-cols-2 gap-3">
                <Input label="Quantité" required inputMode="decimal" autoFocus value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" className="text-lg font-semibold" />
                <Select label="Unité" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                  {unitOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </Select>
              </div>
              {packs.length === 0 && (
                <p className="text-xs text-slate-500">
                  Pour saisir en cartons, sacs ou rouleaux, ajoutez d&apos;abord le conditionnement dans la{" "}
                  <Link className="font-semibold text-brand-700 underline dark:text-brand-300" href={`/app/produits/fiche/?id=${product.id}`}>
                    fiche produit
                  </Link>
                  . Aucune conversion n&apos;est devinée.
                </p>
              )}

              {(kind === "purchase" || kind === "initial") && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label={`Coût d'achat par ${unitById.get(unitId)?.name.toLowerCase() ?? "unité"} (FCFA)`}
                    inputMode="decimal"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    hint={can("price.edit") ? "Facultatif. Met à jour le prix d'achat de la fiche." : "Facultatif. Enregistré sur le mouvement."}
                  />
                  {kind === "purchase" && <Input label="N° de bon de livraison / facture" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} />}
                </div>
              )}
              {kind === "supplier_return" && <Input label="Référence (bon de retour…)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} />}

              <Textarea
                label={reasonRequired ? "Motif" : "Commentaire"}
                required={reasonRequired}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                placeholder={kind === "damaged" ? "Ex. sacs de ciment mouillés" : kind === "adjustment" ? "Ex. erreur de comptage" : ""}
              />

              {baseQty !== null && n !== null && n > 0 && current !== null && (
                <div className={cn("rounded-xl p-3 text-sm", after !== null && after < 0 ? "bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200" : "bg-slate-50 dark:bg-slate-800/50")}>
                  {factor !== 1 && (
                    <p>
                      {formatQty(n)} × {formatQty(factor)} = <strong>{formatQty(baseQty)} {baseUnit?.symbol}</strong>
                    </p>
                  )}
                  <p>
                    Stock « {activeStore.name} » : {formatQty(current)} → <strong>{after !== null ? formatQty(after) : "—"} {baseUnit?.symbol}</strong>
                  </p>
                  {(kind === "purchase" || kind === "initial") && unitCost.trim() && parseQty(unitCost) !== null && (
                    <p>Valeur : {formatXAF(n * (parseQty(unitCost) ?? 0))}</p>
                  )}
                </div>
              )}

              {err && <Alert tone="danger">{err}</Alert>}

              {done ? (
                <div className="space-y-3">
                  <Alert tone="success" title={done.label}>
                    Nouveau stock : {formatQty(done.after)} {baseUnit?.symbol}.
                  </Alert>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" onClick={() => reset(false)}>
                      Autre produit
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => reset(true)}>
                      Encore ce produit
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => router.push(`/app/produits/fiche/?id=${product.id}`)}>
                      Voir la fiche
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="submit"
                  block
                  size="lg"
                  variant="accent"
                  loading={busy}
                  disabled={initialBlocked || (kind === "transfer" && !toStore)}
                  icon={kind === "transfer" ? <ArrowRightLeft className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
                >
                  Enregistrer le mouvement
                </Button>
              )}
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}
