"use client";

import { useEffect, useState } from "react";
import { useQueryParam } from "@/lib/hooks";
import Link from "next/link";
import { CheckCircle2, Circle, CreditCard, Store, Clock, PartyPopper, ArrowRight } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useAuth } from "@/components/providers";
import { Alert, Badge, Card, CardHeader, PageHeader, StatCard } from "@/components/ui";
import { daysUntil, formatDate, formatXAF } from "@/lib/format";
import { STATE_LABEL, STATE_TONE } from "@/lib/subscription";
import { supabase } from "@/lib/supabase";

type Step = { label: string; done: boolean; href?: string; phase?: number };

export default function DashboardPage() {
  const { company, subscription, state, stores, can } = useCompany();
  const [counts, setCounts] = useState<{ products: number; withPhoto: number; moves: number; sales: number } | null>(null);
  const [today, setToday] = useState<{ count: number; total: number; credit: number; toCheck: number } | null>(null);

  useEffect(() => {
    const sb = supabase();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    Promise.all([
      sb.from("products").select("id", { count: "exact", head: true }).eq("company_id", company.id).eq("status", "active"),
      sb.from("products").select("id", { count: "exact", head: true }).eq("company_id", company.id).eq("status", "active").not("photo_path", "is", null),
      sb.from("stock_movements").select("id", { count: "exact", head: true }).eq("company_id", company.id),
      sb.from("sales").select("id", { count: "exact", head: true }).eq("company_id", company.id),
      sb
        .from("sales")
        .select("total, credit_amount, sale_payments(status)")
        .eq("company_id", company.id)
        .eq("status", "completed")
        .gte("created_at", start.toISOString())
        .limit(1000),
    ]).then(([a, b, c, d, e]) => {
      setCounts({ products: a.count ?? 0, withPhoto: b.count ?? 0, moves: c.count ?? 0, sales: d.count ?? 0 });
      if (!e.error) {
        const rows = e.data ?? [];
        setToday({
          count: rows.length,
          total: rows.reduce((s, r) => s + Number(r.total), 0),
          credit: rows.reduce((s, r) => s + Number(r.credit_amount), 0),
          toCheck: rows.filter((r) => r.sale_payments.some((p) => p.status === "declared")).length,
        });
      }
    });
  }, [company.id]);
  const { user } = useAuth();
  const welcome = useQueryParam("bienvenue") !== null;

  const days = daysUntil(subscription?.current_period_end);
  const firstName = ((user?.user_metadata as { full_name?: string })?.full_name ?? "").split(" ")[0];

  // Parcours de réussite : seules les étapes réellement vérifiables sont cochées automatiquement.
  const steps: Step[] = [
    { label: "Créer votre quincaillerie", done: true },
    {
      label: "Compléter les informations (téléphone, adresse, logo)",
      done: Boolean(company.phone && company.address && company.logo_path),
      href: "/app/parametres/",
    },
    { label: "Vérifier votre point de vente", done: stores.length > 0, href: "/app/parametres/#magasins" },
    { label: "Ajouter vos premiers produits avec photo", done: (counts?.withPhoto ?? 0) > 0, href: "/app/produits/fiche/" },
    { label: "Enregistrer votre stock initial", done: (counts?.moves ?? 0) > 0, href: "/app/stock/mouvement/?type=initial" },
    { label: "Effectuer votre première vente", done: (counts?.sales ?? 0) > 0, href: "/app/vendre/" },
    { label: "Enregistrer votre première dépense", done: false, phase: 4 },
    { label: "Consulter votre premier rapport", done: false, phase: 5 },
    { label: "Découvrir votre première recommandation IA", done: false, phase: 6 },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <>
      <PageHeader title={`Bonjour${firstName ? ` ${firstName}` : ""}`} description={company.name} />

      {welcome && (
        <div className="mb-4">
          <Alert tone="success" title="Votre quincaillerie est créée">
            <span className="inline-flex items-center gap-1">
              <PartyPopper className="h-4 w-4" /> Votre essai gratuit de 30 jours a commencé, avec toutes les fonctions.
            </span>
          </Alert>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Abonnement"
          value={<Badge tone={STATE_TONE[state]} className="text-sm">{STATE_LABEL[state]}</Badge>}
          hint={subscription?.plans?.name ? `Offre ${subscription.plans.name}` : undefined}
          icon={<CreditCard className="h-4 w-4" />}
        />
        <StatCard
          label={state === "trial" ? "Fin de l'essai" : "Échéance"}
          value={days !== null && days >= 0 ? `${days} jour${days > 1 ? "s" : ""}` : "Dépassée"}
          hint={`Le ${formatDate(subscription?.current_period_end)}`}
          icon={<Clock className="h-4 w-4" />}
          tone={days !== null && days <= 7 ? "warning" : "brand"}
        />
        <StatCard
          label="Points de vente"
          value={stores.filter((s) => s.is_active).length}
          hint={stores.map((s) => s.name).join(", ")}
          icon={<Store className="h-4 w-4" />}
          tone="accent"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Votre parcours de démarrage"
            description={`${doneCount} étape${doneCount > 1 ? "s" : ""} sur ${steps.length}`}
          />
          <div className="px-4 pt-3 sm:px-5">
            <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
          </div>
          <ul className="divide-y divide-slate-100 p-2 dark:divide-slate-800">
            {steps.map((s) => {
              const content = (
                <>
                  {s.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /> : <Circle className="h-5 w-5 shrink-0 text-slate-300" />}
                  <span className={s.done ? "text-slate-500 line-through" : "text-slate-800 dark:text-slate-200"}>{s.label}</span>
                  <span className="ml-auto shrink-0">
                    {s.phase ? (
                      <Badge>Bientôt disponible</Badge>
                    ) : !s.done && s.href ? (
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    ) : null}
                  </span>
                </>
              );
              return (
                <li key={s.label}>
                  {s.href && !s.done ? (
                    <Link href={s.href} className="flex items-center gap-3 rounded-xl px-2 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      {content}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-2 py-3 text-sm">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Ventes du jour" description={can("sale.view") ? "Toute la boutique" : "Vos ventes"} />
          {!today ? (
            <p className="p-5 text-sm text-slate-500">{counts ? "Indisponible hors ligne." : "Chargement…"}</p>
          ) : (
            <div className="space-y-3 p-5 text-sm">
              <p className="text-3xl font-bold tracking-tight tabular-nums" data-testid="today-total">
                {formatXAF(today.total)}
              </p>
              <p className="text-slate-500">
                {today.count} vente{today.count > 1 ? "s" : ""}
                {today.credit > 0 && ` · dont ${formatXAF(today.credit)} à crédit`}
              </p>
              {today.toCheck > 0 && (
                <Link href="/app/ventes/">
                  <Badge tone="warning">{today.toCheck} paiement(s) Mobile Money à vérifier</Badge>
                </Link>
              )}
              <p className="flex flex-wrap gap-3 pt-1">
                <Link href="/app/vendre/" className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Vendre →
                </Link>
                <Link href="/app/ventes/" className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Historique →
                </Link>
                <Link href="/app/stock/" className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Stock et alertes →
                </Link>
              </p>
              {can("finance.view") || can("profit.view") ? (
                <Link href="/app/finances/" className="block text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Voir la marge et le bénéfice du mois →
                </Link>
              ) : null}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
