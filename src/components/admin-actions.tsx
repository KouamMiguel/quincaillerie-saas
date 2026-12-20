"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CalendarPlus, PauseCircle, Ban, PlayCircle, Banknote, BadgeCheck } from "lucide-react";
import { Alert, Button, Input, Modal, Select, Textarea } from "./ui";
import { useToast } from "./providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDate, formatXAF } from "@/lib/format";
import { PAYMENT_METHOD_LABEL } from "@/lib/subscription";
import type { Tables } from "@/lib/database.types";
import type { AdminCompany } from "@/lib/admin";

export type AdminAction = "extend" | "activate" | "payment" | "suspend30" | "suspend" | "reactivate";

export const ACTION_META: Record<AdminAction, { label: string; icon: typeof CalendarPlus; variant: "primary" | "secondary" | "danger" | "success" }> = {
  payment: { label: "Enregistrer un paiement", icon: Banknote, variant: "success" },
  extend: { label: "Prolonger de 30 jours", icon: CalendarPlus, variant: "primary" },
  activate: { label: "Activer / changer d'offre", icon: BadgeCheck, variant: "secondary" },
  suspend30: { label: "Suspendre 30 jours", icon: PauseCircle, variant: "secondary" },
  suspend: { label: "Suspendre manuellement", icon: Ban, variant: "danger" },
  reactivate: { label: "Réactiver", icon: PlayCircle, variant: "secondary" },
};

/** Actions disponibles selon l'état actuel de la boutique. */
export function availableActions(state: string): AdminAction[] {
  if (state === "suspended") return ["reactivate", "payment", "extend"];
  return ["payment", "extend", "activate", "suspend30", "suspend"];
}

let plansCache: Tables<"plans">[] | null = null;
function usePlans() {
  const [plans, setPlans] = useState<Tables<"plans">[] | null>(plansCache);
  useEffect(() => {
    if (plansCache) return;
    supabase()
      .from("plans")
      .select("*")
      .order("sort_order")
      .then(({ data }) => {
        plansCache = data ?? [];
        setPlans(plansCache);
      });
  }, []);
  return plans;
}

/**
 * Fenêtre de confirmation de chaque action Super Admin.
 * Toutes les actions passent par des fonctions SQL qui revérifient le rôle Super Admin
 * et écrivent un journal (qui, quand, pourquoi).
 */
export function AdminActionModal({
  company,
  action,
  onClose,
  onDone,
}: {
  company: AdminCompany;
  action: AdminAction | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const plans = usePlans();
  const paidPlans = (plans ?? []).filter((p) => !p.is_trial);
  const [reason, setReason] = useState("");
  const [days, setDays] = useState(30);
  const [planId, setPlanId] = useState<string>("");
  const [amount, setAmount] = useState<number>(0);
  const [method, setMethod] = useState("mtn_momo");
  const [reference, setReference] = useState("");
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [extend, setExtend] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Réinitialise le formulaire à chaque ouverture (et seulement à l'ouverture)
  useEffect(() => {
    if (!action) return;
    setReason("");
    setDays(30);
    setReference("");
    setError(null);
    setExtend(true);
    setMethod("mtn_momo");
    setPaidAt(new Date().toISOString().slice(0, 10));
    setPlanId("");
  }, [action]);

  // Offre proposée par défaut : l'offre payante actuelle, sinon la première. Ne touche pas aux autres champs.
  useEffect(() => {
    if (!action || planId || !plans) return;
    const current = plans.find((p) => p.id === company.plan_id && !p.is_trial);
    const def = current ?? plans.find((p) => !p.is_trial);
    if (def) {
      setPlanId(def.id);
      setAmount(def.price_xaf);
    }
  }, [action, plans, planId, company.plan_id]);

  function onPlanChange(id: string) {
    setPlanId(id);
    const p = plans?.find((x) => x.id === id);
    if (p) {
      setAmount(Math.round((p.price_xaf * days) / p.billing_period_days));
    }
  }
  function onDaysChange(d: number) {
    setDays(d);
    const p = plans?.find((x) => x.id === planId);
    if (p && action === "payment") setAmount(Math.round((p.price_xaf * d) / p.billing_period_days));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!action) return;
    setError(null);
    setSaving(true);
    const sb = supabase();
    let res: { error: unknown } = { error: null };
    switch (action) {
      case "extend":
        res = await sb.rpc("admin_extend_subscription", { p_company: company.id, p_days: 30, p_reason: reason || undefined });
        break;
      case "activate":
        res = await sb.rpc("admin_extend_subscription", { p_company: company.id, p_days: days, p_plan_id: planId, p_reason: reason || `Activation manuelle (${days} jours)` });
        break;
      case "payment":
        res = await sb.rpc("admin_record_payment", {
          p_company: company.id,
          p_plan_id: planId,
          p_amount_xaf: amount,
          p_method: method,
          p_reference: reference.trim(),
          p_period_days: days,
          p_paid_at: new Date(`${paidAt}T12:00:00`).toISOString(),
          p_notes: reason || undefined,
          p_extend: extend,
        });
        break;
      case "suspend30":
        res = await sb.rpc("admin_suspend_company", { p_company: company.id, p_days: 30, p_reason: reason });
        break;
      case "suspend":
        res = await sb.rpc("admin_suspend_company", { p_company: company.id, p_reason: reason });
        break;
      case "reactivate":
        res = await sb.rpc("admin_reactivate_company", { p_company: company.id, p_reason: reason || undefined });
        break;
    }
    setSaving(false);
    if (res.error) return setError(humanError(res.error));
    toast(`${ACTION_META[action].label} : effectué pour ${company.name}.`);
    onDone();
    onClose();
  }

  if (!action) return null;
  const meta = ACTION_META[action];
  const needsReason = action === "suspend" || action === "suspend30";
  const baseEnd = company.current_period_end && new Date(company.current_period_end) > new Date() ? new Date(company.current_period_end) : new Date();
  const projected = (d: number) => formatDate(new Date(baseEnd.getTime() + d * 86_400_000));

  return (
    <Modal
      open
      onClose={onClose}
      title={meta.label}
      description={company.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="admin-action-form" variant={meta.variant === "secondary" ? "primary" : meta.variant} loading={saving}>
            Confirmer
          </Button>
        </>
      }
    >
      <form id="admin-action-form" onSubmit={submit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}

        {action === "extend" && (
          <Alert tone="info">
            L&apos;échéance passera du {formatDate(company.current_period_end)} au <strong>{projected(30)}</strong>. L&apos;offre actuelle ({company.plan_name}) est conservée.
          </Alert>
        )}

        {(action === "activate" || action === "payment") && (
          <>
            <Select label="Offre" required value={planId} onChange={(e) => onPlanChange(e.target.value)}>
              {paidPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatXAF(p.price_xaf)} / {p.billing_period_days} j
                </option>
              ))}
            </Select>
            <Input
              label="Durée (jours)"
              type="number"
              min={1}
              max={3660}
              required
              value={days}
              onChange={(e) => onDaysChange(Number(e.target.value))}
              hint={action === "payment" && !extend ? undefined : `Nouvelle échéance : ${projected(days)}`}
            />
          </>
        )}

        {action === "payment" && (
          <>
            <Input label="Montant reçu (FCFA)" type="number" min={0} required value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
            <Select label="Moyen de paiement" value={method} onChange={(e) => setMethod(e.target.value)}>
              {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Input
              label="Référence de la transaction"
              required={method !== "cash" && method !== "other"}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ex. MP261220.1530.A12345"
              hint="Vérifiez la transaction dans votre compte Mobile Money avant de valider. Une même référence ne peut pas être enregistrée deux fois."
            />
            <Input label="Date du paiement" type="date" required value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={extend} onChange={(e) => setExtend(e.target.checked)} className="h-4 w-4 rounded" />
              Prolonger l&apos;abonnement de {days} jours avec ce paiement
            </label>
          </>
        )}

        {action === "suspend30" && (
          <Alert tone="warning">La boutique passera en lecture seule pendant 30 jours, puis retrouvera automatiquement son état normal.</Alert>
        )}
        {action === "suspend" && (
          <Alert tone="danger">La boutique passera en lecture seule sans date de fin, jusqu&apos;à réactivation manuelle. Aucune donnée n&apos;est supprimée.</Alert>
        )}
        {action === "reactivate" && <Alert tone="info">La suspension est levée. Si l&apos;échéance est dépassée, la boutique sera « expirée » jusqu&apos;au prochain paiement.</Alert>}

        <Textarea
          label={needsReason ? "Motif (obligatoire)" : action === "payment" ? "Note interne" : "Motif (facultatif)"}
          required={needsReason}
          minLength={needsReason ? 3 : undefined}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={needsReason ? "Ex. Paiement non reçu après relance" : ""}
        />
      </form>
    </Modal>
  );
}
