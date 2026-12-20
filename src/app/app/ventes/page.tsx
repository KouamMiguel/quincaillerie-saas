"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, CloudOff, RefreshCw, Receipt, Trash2 } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useAuth, useToast } from "@/components/providers";
import { Alert, Badge, Button, ButtonLink, Card, CardHeader, EmptyState, Modal, PageHeader, Spinner, StatCard } from "@/components/ui";
import { StoreSwitcher } from "@/components/stock-ui";
import { ReceiptActions } from "@/components/sales/receipt";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { useOnline } from "@/lib/hooks";
import { formatDateTime, formatXAF } from "@/lib/format";
import { PAYMENT_LABEL, provisionalNumber } from "@/lib/sales";
import { discardEntry, syncOutbox, useOutbox, type OutboxEntry } from "@/lib/offline/outbox";

type SaleRow = {
  id: string;
  number: string;
  created_at: string;
  total: number;
  status: string;
  anomalies: string[];
  credit_amount: number;
  seller_id: string;
  customers: { name: string } | null;
  sale_payments: { method: string; status: string }[];
};

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function VentesPage() {
  const { activeStore, can } = useCompany();
  const { user } = useAuth();
  const toast = useToast();
  const online = useOnline();
  const outbox = useOutbox(user?.id);
  const [day, setDay] = useState(todayISO);
  const [sales, setSales] = useState<SaleRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [viewEntry, setViewEntry] = useState<OutboxEntry | null>(null);
  const [discard, setDiscard] = useState<OutboxEntry | null>(null);
  const storeId = activeStore?.id;

  const load = useCallback(async () => {
    if (!storeId) return;
    const start = new Date(`${day}T00:00:00`);
    const end = new Date(start.getTime() + 86_400_000);
    const { data, error: e } = await supabase()
      .from("sales")
      .select("id, number, created_at, total, status, anomalies, credit_amount, seller_id, customers(name), sale_payments(method, status)")
      .eq("store_id", storeId)
      .gte("created_at", start.toISOString())
      .lt("created_at", end.toISOString())
      .order("created_at", { ascending: false })
      .limit(500);
    if (e) {
      setError(humanError(e));
      setSales((s) => s ?? []);
    } else {
      setError(null);
      setSales((data ?? []) as unknown as SaleRow[]);
    }
  }, [storeId, day]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Après chaque envoi, la liste du serveur est rechargée.
  const count = outbox.entries.length;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (online) load();
  }, [count, online, load]);

  const stats = useMemo(() => {
    const done = (sales ?? []).filter((s) => s.status === "completed");
    return {
      count: done.length,
      total: done.reduce((s, x) => s + Number(x.total), 0),
      credit: done.reduce((s, x) => s + Number(x.credit_amount), 0),
      toCheck: done.filter((s) => s.sale_payments.some((p) => p.status === "declared")).length,
    };
  }, [sales]);

  async function retry(id?: string) {
    setSyncing(true);
    const r = await syncOutbox(id ? { onlyId: id } : { retryErrors: true });
    setSyncing(false);
    if (r.sent) toast(`${r.sent} vente${r.sent > 1 ? "s" : ""} synchronisée${r.sent > 1 ? "s" : ""}.`);
    else if (r.failed) toast("Le serveur refuse encore cette vente. Lisez le message d'erreur.", "error");
    else if (!navigator.onLine) toast("Pas de connexion : nouvel essai automatique au retour du réseau.", "warning");
  }

  return (
    <>
      <PageHeader
        title="Ventes"
        description={<StoreSwitcher />}
        actions={
          <ButtonLink href="/app/vendre/" icon={<Receipt className="h-4 w-4" />}>
            Nouvelle vente
          </ButtonLink>
        }
      />

      {outbox.entries.length > 0 && (
        <Card className="mb-4 border-amber-300 dark:border-amber-800">
          <CardHeader
            icon={<CloudOff className="h-5 w-5" />}
            title={`Ventes à synchroniser (${outbox.entries.length})`}
            description="Enregistrées sur cet appareil, pas encore reçues par le serveur."
            action={
              <Button size="sm" variant="secondary" onClick={() => retry()} loading={syncing} disabled={!online} icon={<RefreshCw className="h-4 w-4" />}>
                Envoyer
              </Button>
            }
          />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {outbox.entries.map((e) => (
              <li key={e.id} className="space-y-2 px-4 py-3 text-sm" data-testid="outbox-entry">
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{provisionalNumber(e.id)}</span>
                    <span className="block text-xs text-slate-500">
                      {formatDateTime(e.createdAt)} · {e.receipt.customerName ?? "Client de passage"} · {e.receipt.storeName}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatXAF(e.receipt.total)}</span>
                  {e.status === "error" ? <Badge tone="danger">Refusée</Badge> : <Badge tone="warning">En attente</Badge>}
                </div>
                {e.status === "error" && (
                  <p className="flex gap-1.5 text-red-700 dark:text-red-400">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {e.error}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setViewEntry(e)}>
                    Ticket
                  </Button>
                  {e.status === "error" && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => retry(e.id)} disabled={!online || syncing}>
                        Réessayer
                      </Button>
                      <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDiscard(e)} icon={<Trash2 className="h-4 w-4" />}>
                        Abandonner
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="text-sm">
          <span className="mr-2 text-slate-500">Jour</span>
          <input
            type="date"
            value={day}
            max={todayISO()}
            onChange={(e) => e.target.value && setDay(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        {!can("sale.view") && <span className="text-xs text-slate-500">Vous voyez uniquement vos propres ventes.</span>}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <StatCard label="Chiffre d'affaires" value={formatXAF(stats.total)} hint={`${stats.count} vente(s)`} tone="success" />
        <StatCard label="Dont crédit" value={formatXAF(stats.credit)} tone="accent" />
        <StatCard label="Paiements à vérifier" value={stats.toCheck} tone={stats.toCheck ? "warning" : "neutral"} />
        <StatCard label="En attente sur l'appareil" value={outbox.entries.length} tone={outbox.entries.length ? "warning" : "neutral"} />
      </div>

      {error && (
        <div className="mb-3">
          <Alert tone={online ? "danger" : "warning"}>{error}</Alert>
        </div>
      )}

      <Card>
        {sales === null ? (
          <Spinner />
        ) : sales.length === 0 ? (
          <EmptyState icon={<Receipt className="h-6 w-6" />} title="Aucune vente ce jour" description="Les ventes synchronisées apparaissent ici." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {sales.map((s) => {
              const declared = s.sale_payments.some((p) => p.status === "declared");
              return (
                <li key={s.id}>
                  <Link href={`/app/ventes/detail/?id=${s.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50" data-testid="sale-row">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                        {s.number}
                        {s.status === "cancelled" && <Badge tone="neutral">Annulée</Badge>}
                        {declared && <Badge tone="warning">À vérifier</Badge>}
                        {s.anomalies.length > 0 && <Badge tone="danger">Signalée</Badge>}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {new Date(s.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · {s.customers?.name ?? "Client de passage"} ·{" "}
                        {[...new Set(s.sale_payments.map((p) => PAYMENT_LABEL[p.method] ?? p.method))].join(" + ")}
                      </span>
                    </span>
                    <span className={s.status === "cancelled" ? "text-slate-400 line-through" : "font-semibold tabular-nums"}>{formatXAF(Number(s.total))}</span>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Modal open={!!viewEntry} onClose={() => setViewEntry(null)} title="Ticket (vente non synchronisée)">
        {viewEntry && <ReceiptActions data={viewEntry.receipt} number={provisionalNumber(viewEntry.id)} pending />}
      </Modal>

      <Modal
        open={!!discard}
        onClose={() => setDiscard(null)}
        title="Abandonner cette vente ?"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setDiscard(null)}>
              Garder
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={async () => {
                if (!discard) return;
                await discardEntry(discard.id);
                setDiscard(null);
                toast("Vente retirée de l'appareil.", "warning");
              }}
            >
              Abandonner définitivement
            </Button>
          </div>
        }
      >
        {discard && (
          <div className="space-y-2 text-sm">
            <p>
              La vente {provisionalNumber(discard.id)} de {formatXAF(discard.receipt.total)} n&apos;a <strong>jamais été enregistrée sur le serveur</strong> (motif : {discard.error}).
            </p>
            <p>
              Si vous l&apos;abandonnez, elle disparaît de cet appareil : ni le stock, ni la caisse ne la compteront. Si la marchandise a été remise, refaites plutôt la vente
              correctement.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
