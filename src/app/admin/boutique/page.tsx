"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, Phone, MapPin, Users, Store, History, Wallet, XCircle } from "lucide-react";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Modal, PageHeader, Spinner, Textarea } from "@/components/ui";
import { ACTION_META, AdminActionModal, availableActions, type AdminAction } from "@/components/admin-actions";
import { useToast } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { daysUntil, formatDate, formatDateTime, formatXAF } from "@/lib/format";
import { EVENT_LABEL, PAYMENT_METHOD_LABEL, STATE_LABEL, STATE_TONE, type SubscriptionState } from "@/lib/subscription";
import type { AdminCompany } from "@/lib/admin";
import type { Tables } from "@/lib/database.types";
import { useQueryParam } from "@/lib/hooks";

type Payment = Tables<"subscription_payments"> & { plans: { name: string } | null };

export default function AdminBoutique() {
  const toast = useToast();
  const id = useQueryParam("id");
  const [company, setCompany] = useState<AdminCompany | null>(null);
  const [details, setDetails] = useState<Tables<"companies"> | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [events, setEvents] = useState<Tables<"subscription_events">[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<AdminAction | null>(null);
  const [cancelling, setCancelling] = useState<Payment | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSaving, setCancelSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const sb = supabase();
    const [list, det, pay, ev] = await Promise.all([
      sb.rpc("admin_list_companies"),
      sb.from("companies").select("*").eq("id", id).maybeSingle(),
      sb.from("subscription_payments").select("*, plans(name)").eq("company_id", id).order("paid_at", { ascending: false }),
      sb.from("subscription_events").select("*").eq("company_id", id).order("created_at", { ascending: false }),
    ]);
    const err = list.error || det.error || pay.error || ev.error;
    if (err) return setError(humanError(err));
    const c = list.data?.find((x) => x.id === id) ?? null;
    if (!c) return setError("Boutique introuvable.");
    setCompany(c);
    setDetails(det.data);
    setPayments((pay.data ?? []) as Payment[]);
    setEvents(ev.data ?? []);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function cancelPayment() {
    if (!cancelling) return;
    setCancelSaving(true);
    const { error } = await supabase().rpc("admin_cancel_payment", { p_payment: cancelling.id, p_reason: cancelReason });
    setCancelSaving(false);
    if (error) return toast(humanError(error), "error");
    toast("Paiement annulé. Pensez à ajuster l'échéance si nécessaire.", "warning");
    setCancelling(null);
    setCancelReason("");
    load();
  }

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!company) return <Spinner />;

  const state = company.state as SubscriptionState;
  const d = daysUntil(company.current_period_end);

  return (
    <>
      <Link href="/admin/boutiques/" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300">
        <ArrowLeft className="h-4 w-4" /> Toutes les boutiques
      </Link>
      <PageHeader
        title={company.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
            {company.plan_name && <Badge tone="brand">{company.plan_name}</Badge>}
            <span>Inscrite le {formatDate(company.created_at)}</span>
          </span>
        }
      />

      {state === "suspended" && (
        <div className="mb-4">
          <Alert tone="danger" title={company.suspended_until ? `Suspendue jusqu'au ${formatDate(company.suspended_until)}` : "Suspendue manuellement"}>
            {company.suspension_reason}
          </Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <Card>
            <CardHeader title="Abonnement" />
            <dl className="space-y-2.5 p-5 text-sm">
              <Row label="Offre" value={company.plan_name ?? "—"} />
              <Row label="Prix" value={company.plan_price_xaf ? `${formatXAF(company.plan_price_xaf)} / mois` : "Gratuit"} />
              <Row label="Échéance" value={formatDate(company.current_period_end)} />
              <Row label="Jours restants" value={d === null ? "—" : d >= 0 ? `${d} j` : `Dépassée de ${-d} j`} />
              <Row label="Total payé" value={formatXAF(company.total_paid_xaf)} />
            </dl>
          </Card>

          <Card>
            <CardHeader title="Actions" />
            <div className="grid gap-2 p-4">
              {availableActions(state).map((a) => {
                const meta = ACTION_META[a];
                return (
                  <Button key={a} variant={meta.variant} icon={<meta.icon className="h-4 w-4" />} onClick={() => setAction(a)} className="justify-start">
                    {meta.label}
                  </Button>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Contact" />
            <div className="space-y-2.5 p-5 text-sm">
              <p className="font-semibold">{company.owner_name ?? "—"}</p>
              {company.owner_email && (
                <a href={`mailto:${company.owner_email}`} className="flex items-center gap-2 text-brand-700 hover:underline dark:text-brand-300">
                  <Mail className="h-4 w-4" /> {company.owner_email}
                </a>
              )}
              {(company.owner_phone || company.phone) && (
                <a href={`tel:${company.owner_phone ?? company.phone}`} className="flex items-center gap-2 text-brand-700 hover:underline dark:text-brand-300">
                  <Phone className="h-4 w-4" /> {company.owner_phone ?? company.phone}
                </a>
              )}
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                <MapPin className="h-4 w-4" /> {[details?.address, company.city].filter(Boolean).join(", ") || "—"}
              </p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                <Users className="h-4 w-4" /> {company.members_count} utilisateur(s) · <Store className="h-4 w-4" /> {company.stores_count} magasin(s)
              </p>
              <p className="text-xs text-slate-500">Dernière connexion du propriétaire : {formatDateTime(company.last_sign_in_at)}</p>
            </div>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Paiements" description="Historique des encaissements validés" icon={<Wallet className="h-5 w-5" />} />
            {payments.length === 0 ? (
              <EmptyState title="Aucun paiement" description="Utilisez « Enregistrer un paiement » après vérification d'un paiement Mobile Money." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold tabular-nums">
                        {formatXAF(p.amount_xaf)} <span className="font-normal text-slate-500">· {p.plans?.name ?? "—"} · {p.period_days ?? "—"} j</span>
                      </p>
                      <p className="text-slate-500">
                        {PAYMENT_METHOD_LABEL[p.method] ?? p.method}
                        {p.reference && ` · Réf. ${p.reference}`} · {formatDate(p.paid_at)}
                      </p>
                      {p.notes && <p className="mt-1 whitespace-pre-line text-xs text-slate-500">{p.notes}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={p.status === "confirmed" ? "success" : "neutral"}>{p.status === "confirmed" ? "Validé" : "Annulé"}</Badge>
                      {p.status === "confirmed" && (
                        <button onClick={() => setCancelling(p)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Annuler ce paiement">
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Journal de l'abonnement" description="Chaque action est tracée" icon={<History className="h-5 w-5" />} />
            <ol className="relative space-y-4 p-5">
              {events.map((ev) => (
                <li key={ev.id} className="relative border-l-2 border-slate-200 pl-4 dark:border-slate-700">
                  <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-brand-500" />
                  <p className="text-sm font-semibold">{EVENT_LABEL[ev.type] ?? ev.type}</p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(ev.created_at)}
                    {ev.from_status && ev.to_status && ` · ${STATE_LABEL[ev.from_status as SubscriptionState] ?? ev.from_status} → ${STATE_LABEL[ev.to_status as SubscriptionState] ?? ev.to_status}`}
                    {ev.period_end_after && ` · jusqu'au ${formatDate(ev.period_end_after)}`}
                  </p>
                  {ev.reason && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{ev.reason}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <AdminActionModal company={company} action={action} onClose={() => setAction(null)} onDone={load} />

      <Modal
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        title="Annuler ce paiement"
        description={cancelling ? `${formatXAF(cancelling.amount_xaf)} du ${formatDate(cancelling.paid_at)}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelling(null)}>
              Retour
            </Button>
            <Button variant="danger" loading={cancelSaving} disabled={cancelReason.trim().length < 3} onClick={cancelPayment}>
              Annuler le paiement
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert tone="warning">Le paiement reste visible dans l&apos;historique avec la mention « Annulé ». L&apos;échéance n&apos;est pas modifiée automatiquement.</Alert>
          <Textarea label="Motif (obligatoire)" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Ex. Transaction introuvable chez l'opérateur" />
        </div>
      </Modal>
    </>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
