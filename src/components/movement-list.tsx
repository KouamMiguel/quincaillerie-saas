"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, RotateCcw, Undo2 } from "lucide-react";
import { useCompany } from "./company-context";
import { useAuth, useToast } from "./providers";
import { Badge, Button, Modal, Textarea, cn } from "./ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { MOVEMENT_LABEL, REVERSIBLE, formatQty, type StockMovement, type Unit } from "@/lib/stock";

/** Noms des membres de l'entreprise (utilisateur responsable de chaque mouvement). */
export function useMemberNames() {
  const [names, setNames] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    supabase()
      .from("profiles")
      .select("id, full_name")
      .then(({ data }) => setNames(new Map((data ?? []).map((p) => [p.id, p.full_name || "Membre"]))));
  }, []);
  return names;
}

export function MovementList({
  movements,
  unitById,
  productNames,
  storeNames,
  onChanged,
  showProduct = true,
}: {
  movements: StockMovement[];
  unitById: Map<string, Unit>;
  productNames?: Map<string, { name: string; unitId: string }>;
  storeNames?: Map<string, string>;
  onChanged?: () => void;
  showProduct?: boolean;
}) {
  const { can, writable } = useCompany();
  const { user } = useAuth();
  const toast = useToast();
  const names = useMemberNames();
  const [target, setTarget] = useState<StockMovement | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const canCorrect = can("stock.adjust") && writable;

  async function reverse() {
    if (!target) return;
    setBusy(true);
    const { error } = await supabase().rpc("reverse_stock_movement", { p_movement: target.id, p_reason: reason.trim() });
    setBusy(false);
    if (error) return toast(humanError(error), "error");
    toast("Correction enregistrée : un mouvement inverse a été ajouté au registre.");
    setTarget(null);
    setReason("");
    onChanged?.();
  }

  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {movements.map((m) => {
          const product = productNames?.get(m.product_id);
          const unit = unitById.get(product?.unitId ?? "") ?? undefined;
          const enteredUnit = m.entered_unit_id ? unitById.get(m.entered_unit_id) : undefined;
          const showEntered = m.unit_factor && Number(m.unit_factor) !== 1 && m.entered_quantity !== null && enteredUnit;
          const positive = Number(m.quantity) > 0;
          const who = m.created_by === user?.id ? "vous" : (m.created_by && names.get(m.created_by)) || "un membre";
          return (
            <li key={m.id} className="flex gap-3 py-3">
              <div
                className={cn(
                  "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                  positive ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300",
                )}
              >
                {m.type === "correction" ? <RotateCcw className="h-4 w-4" /> : positive ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {MOVEMENT_LABEL[m.type] ?? m.type}
                    {showProduct && product && (
                      <>
                        {" · "}
                        <Link href={`/app/produits/fiche/?id=${m.product_id}`} className="text-brand-700 hover:underline dark:text-brand-300">
                          {product.name}
                        </Link>
                      </>
                    )}
                  </p>
                  <p className={cn("text-sm font-bold tabular-nums", positive ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400")}>
                    {positive ? "+" : ""}
                    {formatQty(Number(m.quantity))} {unit?.symbol}
                  </p>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatDateTime(m.created_at)} · par {who}
                  {storeNames && storeNames.size > 1 && ` · ${storeNames.get(m.store_id) ?? ""}`}
                  {" · "}stock {formatQty(Number(m.old_quantity))} → <span className="font-semibold">{formatQty(Number(m.new_quantity))}</span>
                </p>
                {(showEntered || m.reason || m.reference || m.unit_cost !== null) && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {showEntered && (
                      <span className="mr-2">
                        Saisi : {formatQty(Math.abs(Number(m.entered_quantity)))} {enteredUnit?.name.toLowerCase()} × {formatQty(Number(m.unit_factor))}
                      </span>
                    )}
                    {m.reference && <span className="mr-2">Réf. {m.reference}</span>}
                    {m.unit_cost !== null && <span className="mr-2">Coût {formatQty(Number(m.unit_cost))} FCFA/{unit?.symbol}</span>}
                    {m.reason && <span className="italic">« {m.reason} »</span>}
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {m.reversed_by && <Badge tone="neutral">Corrigé</Badge>}
                  {canCorrect && REVERSIBLE.has(m.type) && !m.reversed_by && (
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" icon={<Undo2 className="h-3.5 w-3.5" />} onClick={() => setTarget(m)}>
                      Corriger
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title="Corriger ce mouvement"
        description="Le mouvement d'origine reste dans le registre. Un mouvement inverse, daté et signé, est ajouté."
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              Annuler
            </Button>
            <Button variant="danger" loading={busy} disabled={!reason.trim()} onClick={reverse}>
              Enregistrer la correction
            </Button>
          </>
        }
      >
        {target && (
          <div className="space-y-3">
            <p className="text-sm">
              {MOVEMENT_LABEL[target.type]} du {formatDateTime(target.created_at)} :{" "}
              <strong>
                {Number(target.quantity) > 0 ? "+" : ""}
                {formatQty(Number(target.quantity))}
              </strong>
              . La correction appliquera{" "}
              <strong>
                {Number(target.quantity) > 0 ? "−" : "+"}
                {formatQty(Math.abs(Number(target.quantity)))}
              </strong>
              .
            </p>
            <Textarea label="Motif de la correction" required value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Ex. quantité saisie deux fois" />
          </div>
        )}
      </Modal>
    </>
  );
}
