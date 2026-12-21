"use client";

import { useEffect, useState } from "react";
import { CreditCard, History, Smartphone, MessageCircle } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { Pricing } from "@/components/pricing";
import { SaspayCheckout } from "@/components/saspay-checkout";
import { Alert, Badge, Card, CardHeader, EmptyState, PageHeader, Spinner } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import type { Tables } from "@/lib/database.types";
import { daysUntil, formatDate, formatDateTime, formatXAF } from "@/lib/format";
import { EVENT_LABEL, PAYMENT_METHOD_LABEL, STATE_LABEL, STATE_TONE } from "@/lib/subscription";

type PaymentInstructions = { text?: string; mtn_number?: string; orange_number?: string; whatsapp?: string };

export default function AbonnementPage() {
  const { company, subscription, state, can, refresh } = useCompany();
  const [reloadKey, setReloadKey] = useState(0);
  const [instructions, setInstructions] = useState<PaymentInstructions | null>(null);
  const [payments, setPayments] = useState<Tables<"subscription_payments">[] | null>(null);
  const [events, setEvents] = useState<Tables<"subscription_events">[] | null>(null);
  const canView = can("subscription.view");

  useEffect(() => {
    const sb = supabase();
    sb.from("platform_settings")
      .select("value")
      .eq("key", "payment_instructions")
      .maybeSingle()
      .then(({ data }) => setInstructions((data?.value as PaymentInstructions) ?? {}));
    if (!canView) return;
    sb.from("subscription_payments")
      .select("*")
      .eq("company_id", company.id)
      .order("paid_at", { ascending: false })
      .then(({ data }) => setPayments(data ?? []));
    sb.from("subscription_events")
      .select("*")
      .eq("company_id", company.id)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => setEvents(data ?? []));
  }, [company.id, canView, reloadKey]);

  const days = daysUntil(subscription?.current_period_end);
  const plan = subscription?.plans;
  const wa = instructions?.whatsapp?.replace(/\D/g, "");

  return (
    <>
      <PageHeader title="Abonnement" description="Votre offre, vos paiements et comment renouveler." />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Offre actuelle" icon={<CreditCard className="h-5 w-5" />} />
          <div className="space-y-3 p-5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Offre</span>
              <span className="font-semibold">{plan?.name ?? "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Statut</span>
              <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">{state === "trial" ? "Fin de l'essai" : "Échéance"}</span>
              <span className="font-semibold">{formatDate(subscription?.current_period_end)}</span>
            </div>
            {days !== null && days >= 0 && (
              <p className="rounded-xl bg-slate-50 p-3 text-center text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                Encore <strong>{days} jour{days > 1 ? "s" : ""}</strong>
              </p>
            )}
            {state === "suspended" && (
              <Alert tone="danger" title="Boutique suspendue">
                {subscription?.suspension_reason ?? "Contactez le support."}
                {subscription?.suspended_until && <> Jusqu&apos;au {formatDate(subscription.suspended_until)}.</>}
              </Alert>
            )}
            {(state === "expired" || state === "suspended") && (
              <p className="text-xs text-slate-500">Vos données ne sont jamais supprimées. Elles restent consultables et seront de nouveau modifiables dès la réactivation.</p>
            )}
          </div>
        </Card>

        <div id="payer" className="scroll-mt-20 space-y-4 lg:col-span-2">
        <SaspayCheckout
          companyId={company.id}
          canPay={can("subscription.pay")}
          onConfirmed={() => {
            refresh();
            setReloadKey((k) => k + 1);
          }}
        />
        <Card>
          <CardHeader title="Payer ou renouveler" description="Paiement manuel par Mobile Money, vérifié par notre équipe." icon={<Smartphone className="h-5 w-5" />} />
          <div className="space-y-4 p-5 text-sm">
            {!instructions ? (
              <Spinner />
            ) : (
              <>
                <p className="text-slate-700 dark:text-slate-300">{instructions.text}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-3 dark:border-yellow-700 dark:bg-yellow-900/20">
                    <p className="text-xs font-semibold uppercase text-yellow-800 dark:text-yellow-300">MTN Mobile Money</p>
                    <p className="mt-1 text-lg font-bold tabular-nums">{instructions.mtn_number || "Numéro bientôt communiqué"}</p>
                  </div>
                  <div className="rounded-xl border border-orange-300 bg-orange-50 p-3 dark:border-orange-700 dark:bg-orange-900/20">
                    <p className="text-xs font-semibold uppercase text-orange-800 dark:text-orange-300">Orange Money</p>
                    <p className="mt-1 text-lg font-bold tabular-nums">{instructions.orange_number || "Numéro bientôt communiqué"}</p>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  Indiquez en motif le nom de votre boutique : <strong className="text-slate-900 dark:text-white">{company.name}</strong>.
                </p>
                {wa && (
                  <a
                    href={`https://wa.me/${wa}?text=${encodeURIComponent(`Bonjour, je viens de payer mon abonnement pour la boutique « ${company.name} ». Référence de la transaction : `)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" /> Envoyer la référence par WhatsApp
                  </a>
                )}
                <Alert tone="info">
                  Votre abonnement est activé uniquement après vérification du paiement. Un simple message ou une capture d&apos;écran ne suffit pas à
                  valider un paiement.
                </Alert>
              </>
            )}
          </div>
        </Card>
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold text-slate-900 dark:text-white">Nos offres</h2>
      <Pricing ctaHref="#payer" currentPlanId={state === "trial" ? null : subscription?.plan_id} />

      {canView && (
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Paiements" icon={<CreditCard className="h-5 w-5" />} />
            {!payments ? (
              <Spinner />
            ) : payments.length === 0 ? (
              <EmptyState title="Aucun paiement enregistré" description="Vos paiements validés apparaîtront ici." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <div>
                      <p className="font-semibold tabular-nums">{formatXAF(p.amount_xaf)}</p>
                      <p className="text-slate-500">
                        {PAYMENT_METHOD_LABEL[p.method] ?? p.method} · {formatDate(p.paid_at)}
                      </p>
                    </div>
                    <Badge tone={p.status === "confirmed" ? "success" : p.status === "cancelled" ? "neutral" : p.status === "failed" ? "danger" : "warning"}>
                      {{ confirmed: "Validé", cancelled: "Annulé", failed: "Échoué", pending: "En attente" }[p.status] ?? p.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Historique" icon={<History className="h-5 w-5" />} />
            {!events ? (
              <Spinner />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {events.map((ev) => (
                  <li key={ev.id} className="px-5 py-3 text-sm">
                    <p className="font-medium">{EVENT_LABEL[ev.type] ?? ev.type}</p>
                    <p className="text-slate-500">
                      {formatDateTime(ev.created_at)}
                      {ev.period_end_after && ` · jusqu'au ${formatDate(ev.period_end_after)}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
