"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Store, TrendingUp, Wallet, Clock, RefreshCw, Sparkles } from "lucide-react";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, PageHeader, Spinner, StatCard } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { daysUntil, formatDate, formatDateTime, formatMonth, formatXAF } from "@/lib/format";
import { STATE_LABEL, STATE_TONE, type SubscriptionState } from "@/lib/subscription";
import type { AdminCompany, AdminStats } from "@/lib/admin";

export default function AdminOverview() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [companies, setCompanies] = useState<AdminCompany[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const sb = supabase();
    const [s, c] = await Promise.all([sb.rpc("admin_stats"), sb.rpc("admin_list_companies")]);
    if (s.error || c.error) return setError(humanError(s.error || c.error));
    setStats(s.data as unknown as AdminStats);
    setCompanies(c.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Alert tone="danger" title="Chargement impossible" action={<Button size="sm" variant="secondary" onClick={load}>Réessayer</Button>}>{error}</Alert>;
  if (!stats || !companies) return <Spinner />;

  const max = Math.max(1, ...stats.revenue_by_month.map((m) => m.amount));
  const evolution =
    stats.revenue_last_month_xaf > 0
      ? Math.round(((stats.revenue_this_month_xaf - stats.revenue_last_month_xaf) / stats.revenue_last_month_xaf) * 100)
      : null;
  const expiring = companies
    .filter((c) => (c.state === "trial" || c.state === "active") && (daysUntil(c.current_period_end) ?? 99) <= 7)
    .sort((a, b) => (a.current_period_end ?? "").localeCompare(b.current_period_end ?? ""));
  const recent = companies.slice(0, 5);

  return (
    <>
      <PageHeader
        title="Vue d'ensemble"
        description={`Chiffres calculés en base le ${formatDateTime(stats.generated_at)}`}
        actions={<Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={load}>Actualiser</Button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Encaissé ce mois"
          value={formatXAF(stats.revenue_this_month_xaf)}
          hint={evolution === null ? `Mois dernier : ${formatXAF(stats.revenue_last_month_xaf)}` : `${evolution >= 0 ? "+" : ""}${evolution} % vs mois dernier`}
          icon={<Wallet className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Revenu mensuel récurrent"
          value={formatXAF(stats.mrr_xaf)}
          hint="Abonnements payants en cours"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard label="Boutiques inscrites" value={stats.companies_total} hint={`+${stats.new_companies_30d} sur 30 jours`} icon={<Store className="h-4 w-4" />} tone="accent" />
        <StatCard label="Encaissé au total" value={formatXAF(stats.revenue_total_xaf)} icon={<Wallet className="h-4 w-4" />} tone="neutral" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(["trial", "active", "grace", "suspended", "expired"] as SubscriptionState[]).map((s) => (
          <Link key={s} href={`/admin/boutiques/?etat=${s}`} className="card flex items-center justify-between p-3 hover:border-brand-300">
            <Badge tone={STATE_TONE[s]}>{STATE_LABEL[s]}</Badge>
            <span className="text-xl font-bold tabular-nums">{stats[s as keyof AdminStats] as number}</span>
          </Link>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Encaissements par mois" description="Paiements validés, 12 derniers mois (FCFA)" />
          <div className="flex h-56 items-end gap-1.5 px-4 pb-2 pt-6 sm:gap-2 sm:px-5">
            {stats.revenue_by_month.map((m) => (
              <div key={m.month} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] font-semibold text-slate-600 tabular-nums opacity-0 group-hover:opacity-100 dark:text-slate-300">
                  {m.amount > 0 ? new Intl.NumberFormat("fr-FR", { notation: "compact" }).format(m.amount) : ""}
                </span>
                <div
                  className="w-full rounded-t-md bg-brand-500 transition-all group-hover:bg-brand-600 dark:bg-brand-400"
                  style={{ height: `${(m.amount / max) * 100}%`, minHeight: m.amount > 0 ? 4 : 1 }}
                  title={`${formatMonth(m.month)} : ${formatXAF(m.amount)}`}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 px-4 pb-4 sm:gap-2 sm:px-5">
            {stats.revenue_by_month.map((m) => (
              <span key={m.month} className="flex-1 text-center text-[10px] text-slate-500">
                {formatMonth(m.month).split(" ")[0]}
              </span>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Échéances sous 7 jours" description="Essais et abonnements à relancer" icon={<Clock className="h-5 w-5" />} />
          {expiring.length === 0 ? (
            <EmptyState title="Aucune échéance proche" />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {expiring.map((c) => (
                <li key={c.id}>
                  <Link href={`/admin/boutique/?id=${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.name}</p>
                      <p className="text-slate-500">{c.owner_phone ?? c.owner_email}</p>
                    </div>
                    <div className="text-right">
                      <Badge tone={STATE_TONE[c.state as SubscriptionState]}>{STATE_LABEL[c.state as SubscriptionState]}</Badge>
                      <p className="mt-0.5 text-xs text-slate-500">{formatDate(c.current_period_end)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Dernières inscriptions"
          icon={<Sparkles className="h-5 w-5" />}
          action={<Link href="/admin/boutiques/" className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">Tout voir</Link>}
        />
        {recent.length === 0 ? (
          <EmptyState icon={<Store className="h-6 w-6" />} title="Aucune boutique inscrite pour l'instant" description="Les quincailleries apparaîtront ici dès leur inscription." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {recent.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/boutique/?id=${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="text-slate-500">{[c.city, formatDate(c.created_at)].filter(Boolean).join(" · ")}</p>
                  </div>
                  <Badge tone={STATE_TONE[c.state as SubscriptionState]}>{STATE_LABEL[c.state as SubscriptionState]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {stats.grace + stats.expired > 0 && (
        <div className="mt-4">
          <Alert tone="warning" title={`${stats.grace + stats.expired} boutique(s) à relancer`}>
            Abonnements en délai de grâce ou expirés : les données sont conservées, l&apos;écriture est bloquée après le délai de grâce.
          </Alert>
        </div>
      )}
    </>
  );
}
