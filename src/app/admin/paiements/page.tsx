"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Wallet } from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader, Select, Spinner, StatCard } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDate, formatXAF } from "@/lib/format";
import { PAYMENT_METHOD_LABEL } from "@/lib/subscription";
import type { Tables } from "@/lib/database.types";

type Row = Tables<"subscription_payments"> & { companies: { name: string } | null; plans: { name: string } | null };

export default function AdminPaiements() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [method, setMethod] = useState("");

  const load = useCallback(async () => {
    const [y, m] = month.split("-").map(Number);
    const from = new Date(y, m - 1, 1).toISOString();
    const to = new Date(y, m, 1).toISOString();
    const { data, error } = await supabase()
      .from("subscription_payments")
      .select("*, companies(name), plans(name)")
      .gte("paid_at", from)
      .lt("paid_at", to)
      .order("paid_at", { ascending: false });
    if (error) return setError(humanError(error));
    setRows(data as Row[]);
  }, [month]);

  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  const filtered = useMemo(() => (rows ?? []).filter((r) => !method || r.method === method), [rows, method]);
  const confirmed = filtered.filter((r) => r.status === "confirmed");
  const total = confirmed.reduce((s, r) => s + r.amount_xaf, 0);
  const byMethod = confirmed.reduce<Record<string, number>>((acc, r) => ((acc[r.method] = (acc[r.method] ?? 0) + r.amount_xaf), acc), {});

  function exportCsv() {
    const header = ["Date", "Boutique", "Offre", "Montant (FCFA)", "Moyen", "Référence", "Jours", "Statut"];
    const lines = filtered.map((r) =>
      [r.paid_at.slice(0, 10), r.companies?.name, r.plans?.name, r.amount_xaf, PAYMENT_METHOD_LABEL[r.method] ?? r.method, r.reference, r.period_days, r.status === "confirmed" ? "Validé" : "Annulé"]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(";"),
    );
    const blob = new Blob(["\ufeff" + [header.join(";"), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `paiements-${month}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <PageHeader
        title="Paiements des abonnements"
        description="Historique de tous les paiements enregistrés"
        actions={<Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportCsv} disabled={!filtered.length}>Exporter (CSV)</Button>}
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:w-1/2">
        <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Mois" />
        <Select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Moyen de paiement">
          <option value="">Tous les moyens</option>
          {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {!rows && !error ? (
        <Spinner />
      ) : (
        rows && (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Total validé" value={formatXAF(total)} hint={`${confirmed.length} paiement(s)`} icon={<Wallet className="h-4 w-4" />} tone="success" />
              {Object.entries(byMethod).map(([k, v]) => (
                <StatCard key={k} label={PAYMENT_METHOD_LABEL[k] ?? k} value={formatXAF(v)} tone="neutral" />
              ))}
            </div>
            <Card>
              {filtered.length === 0 ? (
                <EmptyState icon={<Wallet className="h-6 w-6" />} title="Aucun paiement sur cette période" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Boutique</th>
                        <th className="px-4 py-2.5">Offre</th>
                        <th className="px-4 py-2.5 text-right">Montant</th>
                        <th className="px-4 py-2.5">Moyen</th>
                        <th className="px-4 py-2.5">Référence</th>
                        <th className="px-4 py-2.5">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filtered.map((r) => (
                        <tr key={r.id}>
                          <td className="whitespace-nowrap px-4 py-2.5">{formatDate(r.paid_at)}</td>
                          <td className="px-4 py-2.5">
                            <Link href={`/admin/boutique/?id=${r.company_id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                              {r.companies?.name ?? "—"}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5">{r.plans?.name ?? "—"}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums">{formatXAF(r.amount_xaf)}</td>
                          <td className="whitespace-nowrap px-4 py-2.5">{PAYMENT_METHOD_LABEL[r.method] ?? r.method}</td>
                          <td className="px-4 py-2.5 font-mono text-xs">{r.reference ?? "—"}</td>
                          <td className="px-4 py-2.5">
                            <Badge tone={r.status === "confirmed" ? "success" : "neutral"}>{r.status === "confirmed" ? "Validé" : "Annulé"}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )
      )}
    </>
  );
}
