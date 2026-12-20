"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, Store, Phone, ChevronRight, Download } from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader, Select, Spinner, cn } from "@/components/ui";
import { AdminActionModal, type AdminAction } from "@/components/admin-actions";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { daysUntil, formatDate, formatXAF } from "@/lib/format";
import { STATE_LABEL, STATE_TONE, type SubscriptionState } from "@/lib/subscription";
import type { AdminCompany } from "@/lib/admin";
import { useQueryParam } from "@/lib/hooks";

export default function AdminBoutiques() {
  const [rows, setRows] = useState<AdminCompany[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const initialState = useQueryParam("etat");
  const [stateFilter, setState] = useState<string | null>(null);
  const state = stateFilter ?? initialState ?? "";
  const [pending, setPending] = useState<{ company: AdminCompany; action: AdminAction } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("admin_list_companies");
    if (error) return setError(humanError(error));
    setRows(data);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (state && r.state !== state) return false;
      if (!needle) return true;
      return [r.name, r.city, r.owner_name, r.owner_email, r.owner_phone, r.phone].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [rows, q, state]);

  function exportCsv() {
    const header = ["Boutique", "Ville", "Propriétaire", "Email", "Téléphone", "Offre", "Statut", "Échéance", "Total payé (FCFA)", "Inscrite le"];
    const lines = filtered.map((r) =>
      [r.name, r.city, r.owner_name, r.owner_email, r.owner_phone ?? r.phone, r.plan_name, STATE_LABEL[r.state as SubscriptionState], r.current_period_end?.slice(0, 10), r.total_paid_xaf, r.created_at.slice(0, 10)]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(";"),
    );
    const blob = new Blob(["\ufeff" + [header.join(";"), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `boutiques-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <PageHeader
        title="Boutiques inscrites"
        description={rows ? `${filtered.length} sur ${rows.length}` : undefined}
        actions={
          <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={exportCsv} disabled={!filtered.length}>
            Exporter (CSV)
          </Button>
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_220px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, ville, propriétaire, téléphone, email…" className="pl-9" aria-label="Rechercher" />
        </div>
        <Select value={state} onChange={(e) => setState(e.target.value)} aria-label="Filtrer par statut">
          <option value="">Tous les statuts</option>
          {(["trial", "active", "grace", "suspended", "expired"] as SubscriptionState[]).map((s) => (
            <option key={s} value={s}>
              {STATE_LABEL[s]}
            </option>
          ))}
        </Select>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {!rows && !error && <Spinner />}

      {rows && (
        <Card>
          {filtered.length === 0 ? (
            <EmptyState icon={<Store className="h-6 w-6" />} title={rows.length ? "Aucun résultat" : "Aucune boutique inscrite"} />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((r) => {
                const d = daysUntil(r.current_period_end);
                return (
                  <li key={r.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                    <Link href={`/admin/boutique/?id=${r.id}`} className="group min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900 group-hover:text-brand-700 dark:text-white">{r.name}</p>
                        <Badge tone={STATE_TONE[r.state as SubscriptionState]}>{STATE_LABEL[r.state as SubscriptionState]}</Badge>
                        {r.plan_name && <Badge tone="brand">{r.plan_name}</Badge>}
                      </div>
                      <p className="mt-0.5 truncate text-sm text-slate-500">
                        {[r.city, r.owner_name, r.owner_email].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Échéance {formatDate(r.current_period_end)}
                        {d !== null && r.state !== "suspended" && (
                          <span className={cn("ml-1 font-semibold", d <= 7 ? "text-amber-600" : "text-slate-600 dark:text-slate-400")}>
                            ({d >= 0 ? `J-${d}` : `dépassée de ${-d} j`})
                          </span>
                        )}
                        {" · "}Payé : {formatXAF(r.total_paid_xaf)}
                      </p>
                    </Link>
                    <div className="flex shrink-0 items-center gap-2">
                      {(r.owner_phone || r.phone) && (
                        <a href={`tel:${r.owner_phone ?? r.phone}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Appeler">
                          <Phone className="h-4 w-4" />
                        </a>
                      )}
                      {r.state === "suspended" ? (
                        <Button size="sm" variant="secondary" onClick={() => setPending({ company: r, action: "reactivate" })}>
                          Réactiver
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => setPending({ company: r, action: "extend" })}>
                          +30 jours
                        </Button>
                      )}
                      <Link href={`/admin/boutique/?id=${r.id}`} className="inline-flex h-9 items-center gap-1 rounded-xl bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800">
                        Gérer <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {pending && <AdminActionModal company={pending.company} action={pending.action} onClose={() => setPending(null)} onDone={load} />}
    </>
  );
}
