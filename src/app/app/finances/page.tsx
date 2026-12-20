"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Coins, PiggyBank, Receipt, TrendingUp } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { AiAnalysisCard } from "@/components/ai-analysis";
import { Alert, Card, CardHeader, PageHeader, Spinner, StatCard } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatXAF } from "@/lib/format";
import { PAYMENT_LABEL } from "@/lib/sales";
import {
  EXPENSE_CATEGORY_LABEL,
  currentMonth,
  monthLabel,
  previousMonth,
  toMonthlyResult,
  type MonthlyResult,
} from "@/lib/finance";

/** Montant signé lisible : « −1 500 FCFA » plutôt que « -1 500 FCFA ». */
function money(n: number): string {
  return n < 0 ? `−${formatXAF(Math.abs(n))}` : formatXAF(n);
}

function pct(part: number, whole: number): string {
  if (!whole) return "—";
  return `${((part / whole) * 100).toFixed(1).replace(".", ",")} %`;
}

function Delta({ now, before, inverse = false }: { now: number; before: number; inverse?: boolean }) {
  const diff = now - before;
  if (!before && !now) return <span className="text-slate-400">—</span>;
  if (diff === 0) return <span className="text-slate-500">=</span>;
  const good = inverse ? diff < 0 : diff > 0;
  const Icon = diff > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 ${good ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
      <Icon className="h-3.5 w-3.5" />
      {money(Math.abs(diff))}
    </span>
  );
}

function Row({
  label,
  now,
  before,
  sign,
  strong,
  inverse,
  hint,
  testId,
}: {
  label: ReactNode;
  now: number;
  before?: number;
  sign?: "+" | "−";
  strong?: boolean;
  inverse?: boolean;
  hint?: ReactNode;
  testId?: string;
}) {
  return (
    <tr className={strong ? "bg-slate-50 font-semibold dark:bg-slate-800/50" : undefined}>
      <td className="px-4 py-2.5">
        {sign && <span className="mr-1 inline-block w-3 text-slate-400">{sign}</span>}
        {label}
        {hint && <span className="block text-xs font-normal text-slate-500">{hint}</span>}
      </td>
      <td className="px-4 py-2.5 text-right tabular-nums" data-testid={testId}>
        {money(now)}
      </td>
      <td className="hidden px-4 py-2.5 text-right tabular-nums text-slate-500 sm:table-cell">{before === undefined ? "" : money(before)}</td>
      <td className="hidden px-4 py-2.5 text-right text-xs sm:table-cell">{before === undefined ? "" : <Delta now={now} before={before} inverse={inverse} />}</td>
    </tr>
  );
}

export default function FinancesPage() {
  const { company, myStores, can } = useCompany();
  const allowed = can("finance.view") || can("profit.view");
  const [month, setMonth] = useState(currentMonth);
  const [storeId, setStoreId] = useState<string>("");
  const [data, setData] = useState<{ key: string; cur: MonthlyResult; prev: MonthlyResult } | null>(null);
  const [error, setError] = useState<{ key: string; msg: string } | null>(null);
  const key = `${company.id}|${month}|${storeId}`;

  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    const sb = supabase();
    const run = (ym: string) =>
      sb.rpc("monthly_result", { p_company: company.id, p_month: `${ym}-01`, ...(storeId ? { p_store: storeId } : {}) });
    Promise.all([run(month), run(previousMonth(month))]).then(([a, b]) => {
      if (!alive) return;
      const err = a.error ?? b.error;
      if (err) {
        setError({ key, msg: humanError(err) });
        return;
      }
      setError(null);
      setData({ key, cur: toMonthlyResult(a.data), prev: toMonthlyResult(b.data) });
    });
    return () => {
      alive = false;
    };
  }, [allowed, company.id, month, storeId, key]);

  if (!allowed) {
    return (
      <>
        <PageHeader title="Résultat du mois" />
        <Alert tone="warning">Votre rôle ne donne pas accès aux finances. Demandez au propriétaire de vous donner le rôle Comptable ou Gérant.</Alert>
      </>
    );
  }

  const ready = data && data.key === key ? data : null;
  const err = error && error.key === key ? error.msg : null;
  const r = ready?.cur;
  const p = ready?.prev;
  const categories = r
    ? Object.entries(r.expenses_by_category)
        .filter(([c]) => c !== "purchases")
        .sort((x, y) => y[1] - x[1])
    : [];

  return (
    <>
      <PageHeader title="Résultat du mois" description="Ce que votre quincaillerie a réellement gagné, après coût des marchandises, dépenses et pertes." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="text-sm">
          <span className="mr-2 text-slate-500">Mois</span>
          <input
            type="month"
            value={month}
            max={currentMonth()}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            data-testid="finance-month"
          />
        </label>
        {myStores.length > 1 && (
          <label className="text-sm">
            <span className="mr-2 text-slate-500">Magasin</span>
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Tous les magasins</option>
              {myStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {err && (
        <div className="mb-3">
          <Alert tone="danger">{err}</Alert>
        </div>
      )}

      {!r || !p ? (
        !err && <Spinner />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Chiffre d'affaires" value={<span data-testid="fin-revenue">{money(r.revenue)}</span>} hint={`${r.sales_count} vente(s)`} icon={<TrendingUp className="h-4 w-4" />} />
            <StatCard label="Marge brute" value={<span data-testid="fin-gross">{money(r.gross_margin)}</span>} hint={`${pct(r.gross_margin, r.revenue)} du CA`} tone="accent" icon={<Coins className="h-4 w-4" />} />
            <StatCard label="Dépenses" value={money(r.operating_expenses + r.stock_losses)} hint="charges + pertes de stock" tone="danger" icon={<Receipt className="h-4 w-4" />} />
            <StatCard
              label={r.net_result >= 0 ? "Bénéfice net" : "Perte nette"}
              value={<span data-testid="fin-net">{money(r.net_result)}</span>}
              hint={`${pct(r.net_result, r.revenue)} du CA`}
              tone={r.net_result >= 0 ? "success" : "danger"}
              icon={<PiggyBank className="h-4 w-4" />}
            />
          </div>

          <div className="mb-4 space-y-2">
            {r.lines_without_cost > 0 && (
              <Alert tone="warning" title="Marge surestimée">
                {r.lines_without_cost} ligne(s) vendue(s) ({money(r.revenue_without_cost)}) concernent des articles sans prix d&apos;achat : leur coût est compté à 0.{" "}
                <Link href="/app/produits/" className="font-semibold underline">
                  Compléter les prix d&apos;achat
                </Link>
              </Alert>
            )}
            {r.stock_losses_uncosted > 0 && (
              <Alert tone="warning">
                {r.stock_losses_uncosted} perte(s) de stock concernent des articles sans prix d&apos;achat : elles ne sont pas valorisées.
              </Alert>
            )}
            {r.momo_unverified > 0 && (
              <Alert tone="info" title="Paiements Mobile Money à vérifier">
                {money(r.momo_unverified)} de ventes payées par MTN MoMo / Orange Money sont seulement déclarées. Elles sont comptées dans le chiffre d&apos;affaires,
                mais vérifiez-les sur votre téléphone puis confirmez-les dans{" "}
                <Link href="/app/ventes/" className="font-semibold underline">
                  Ventes
                </Link>
                .
              </Alert>
            )}
          </div>

          <AiAnalysisCard companyId={company.id} month={month} storeId={storeId} />

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="overflow-hidden lg:col-span-2">
              <CardHeader title={`Compte de résultat — ${monthLabel(month)}`} description="Comparé au mois précédent." />
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <th className="px-4 py-2 text-left font-medium">Poste</th>
                      <th className="px-4 py-2 text-right font-medium">{monthLabel(month)}</th>
                      <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">{monthLabel(previousMonth(month))}</th>
                      <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">Écart</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    <Row label="Chiffre d'affaires" now={r.revenue} before={p.revenue} hint={r.discounts ? `après ${money(r.discounts)} de remises` : undefined} />
                    <Row sign="−" label="Coût des marchandises vendues" now={r.cogs} before={p.cogs} inverse hint="prix d'achat au moment de la vente" />
                    <Row strong label="Marge brute" now={r.gross_margin} before={p.gross_margin} testId="fin-row-gross" />
                    {categories.length === 0 ? (
                      <Row sign="−" label="Dépenses de fonctionnement" now={0} before={p.operating_expenses} inverse />
                    ) : (
                      categories.map(([c, amt]) => (
                        <Row key={c} sign="−" label={EXPENSE_CATEGORY_LABEL[c] ?? c} now={amt} before={p.expenses_by_category[c] ?? 0} inverse />
                      ))
                    )}
                    <Row sign="−" label="Pertes de stock" now={r.stock_losses} before={p.stock_losses} inverse hint="casse, perte, péremption, écarts d'inventaire" />
                    <Row strong label={r.net_result >= 0 ? "Bénéfice net" : "Perte nette"} now={r.net_result} before={p.net_result} testId="fin-row-net" />
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader title="Hors résultat" description="Mouvements d'argent qui ne changent pas le bénéfice." />
                <dl className="space-y-2 p-4 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt>
                      Achats de marchandises
                      <span className="block text-xs text-slate-500">vont en stock ; comptés à la vente</span>
                    </dt>
                    <dd className="font-semibold tabular-nums" data-testid="fin-purchases">
                      {money(r.merchandise_purchases)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Ventes à crédit accordées</dt>
                    <dd className="tabular-nums">{money(r.credit_granted)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Dettes clients encaissées</dt>
                    <dd className="tabular-nums">{money(r.debt_collected)}</dd>
                  </div>
                  {r.cancelled_count > 0 && (
                    <div className="flex justify-between gap-2 text-slate-500">
                      <dt>{r.cancelled_count} vente(s) annulée(s), exclues</dt>
                      <dd className="tabular-nums">{money(r.cancelled_amount)}</dd>
                    </div>
                  )}
                </dl>
              </Card>
              <Card>
                <CardHeader title="Encaissé par moyen" description="Ventes du mois, hors crédit." />
                {Object.keys(r.collected_by_method).length === 0 ? (
                  <p className="p-4 text-sm text-slate-500">Aucun encaissement ce mois-ci.</p>
                ) : (
                  <dl className="space-y-2 p-4 text-sm">
                    {Object.entries(r.collected_by_method)
                      .sort((x, y) => y[1] - x[1])
                      .map(([m, amt]) => (
                        <div key={m} className="flex justify-between gap-2">
                          <dt>{PAYMENT_LABEL[m] ?? m}</dt>
                          <dd className="tabular-nums">{money(amt)}</dd>
                        </div>
                      ))}
                  </dl>
                )}
              </Card>
            </div>
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Calcul : chiffre d&apos;affaires des ventes non annulées − coût d&apos;achat des articles vendus − dépenses (hors achats de marchandises) − pertes de stock
            valorisées au prix d&apos;achat actuel. TVA non prise en compte.
          </p>
        </>
      )}
    </>
  );
}
