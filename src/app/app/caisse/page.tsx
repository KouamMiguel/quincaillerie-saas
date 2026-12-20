"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowDownCircle, ArrowUpCircle, CloudOff, Lock, ShoppingCart, Wallet } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useAuth, useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Input, Modal, PageHeader, Select, Spinner, StatCard, Textarea, cn } from "@/components/ui";
import { StoreSwitcher } from "@/components/stock-ui";
import { OpenSessionCard } from "@/components/sales/pos-parts";
import { useMemberNames } from "@/components/movement-list";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { useOnline } from "@/lib/hooks";
import { formatDateTime, formatXAF } from "@/lib/format";
import { parseQty } from "@/lib/stock";
import { CASH_MOVEMENT_LABEL, type CashSession } from "@/lib/sales";
import { cacheSession, loadOpenSession } from "@/lib/offline/catalog";
import { useOutbox } from "@/lib/offline/outbox";
import type { Tables } from "@/lib/database.types";

type Summary = {
  opening: number;
  cash_sales: number;
  cash_in: number;
  cash_out: number;
  refunds: number;
  expenses: number;
  debt_collected: number;
  momo_declared: number;
  momo_confirmed: number;
  other_payments: number;
  credit: number;
  sales_count: number;
  sales_total: number;
  cancelled_count: number;
  expected: number;
};
type CashMovement = Tables<"cash_movements">;

export default function CaissePage() {
  const { activeStore, can, writable } = useCompany();
  const { user } = useAuth();
  const toast = useToast();
  const online = useOnline();
  const names = useMemberNames();
  const outbox = useOutbox(user?.id);
  const storeId = activeStore?.id;

  const [session, setSession] = useState<CashSession | null | undefined>(undefined);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [history, setHistory] = useState<CashSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [detail, setDetail] = useState<CashSession | null>(null);
  const [closedResult, setClosedResult] = useState<CashSession | null>(null);

  const load = useCallback(async () => {
    if (!user || !storeId) return;
    try {
      const r = await loadOpenSession(user.id, storeId);
      setSession(r.session);
      if (r.offline) {
        setError("Pas de connexion : le résumé de caisse sera disponible au retour du réseau.");
        return;
      }
      const sb = supabase();
      const [sum, mv, hist] = await Promise.all([
        r.session ? sb.rpc("cash_session_summary", { p_session: r.session.id }) : Promise.resolve({ data: null, error: null }),
        r.session ? sb.from("cash_movements").select("*").eq("session_id", r.session.id).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
        sb.from("cash_sessions").select("*").eq("store_id", storeId).order("opened_at", { ascending: false }).limit(30),
      ]);
      const err = sum.error || mv.error || hist.error;
      if (err) throw err;
      setSummary(sum.data as Summary | null);
      setMovements((mv.data ?? []) as CashMovement[]);
      setHistory(hist.data ?? []);
      setError(null);
    } catch (e) {
      setError(humanError(e));
      setSession((s) => (s === undefined ? null : s));
    }
  }, [user, storeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    window.addEventListener("online", load);
    return () => window.removeEventListener("online", load);
  }, [load]);

  // Une vente vient d'être synchronisée : le résumé change.
  const outboxCount = outbox.entries.length;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (online) load();
  }, [outboxCount, online, load]);

  async function openSession(amount: number) {
    if (!storeId || !user) return;
    setOpening(true);
    const { data, error: e } = await supabase().rpc("open_cash_session", { p_store: storeId, p_opening: amount });
    setOpening(false);
    if (e || !data) return toast(humanError(e), "error");
    await cacheSession(user.id, storeId, data as CashSession);
    toast("Caisse ouverte.");
    load();
  }

  if (!activeStore) {
    return (
      <>
        <PageHeader title="Caisse" />
        <Alert tone="warning">Aucun magasin actif ne vous est attribué.</Alert>
      </>
    );
  }
  if (!can("sale.create") && !can("cash.manage")) {
    return (
      <>
        <PageHeader title="Caisse" />
        <Alert tone="warning">Votre rôle ne donne pas accès à la caisse.</Alert>
      </>
    );
  }

  const unsynced = session ? outbox.entries.filter((e) => e.payload.cash_session_id === session.id) : [];

  return (
    <>
      <PageHeader
        title="Caisse"
        description={<StoreSwitcher />}
        actions={
          session ? (
            <>
              <Button variant="secondary" onClick={() => setMoveOpen(true)} disabled={!online || !writable}>
                Entrée / sortie d&apos;espèces
              </Button>
              <Button variant="danger" onClick={() => setCloseOpen(true)} icon={<Lock className="h-4 w-4" />} disabled={!online || !writable}>
                Clôturer la caisse
              </Button>
            </>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-3">
          <Alert tone={online ? "danger" : "warning"}>{error}</Alert>
        </div>
      )}

      {closedResult && (
        <div className="mb-4">
          <Alert tone={Number(closedResult.difference) === 0 ? "success" : "warning"} title="Caisse clôturée">
            Attendu {formatXAF(Number(closedResult.expected_amount))} · compté {formatXAF(Number(closedResult.counted_amount))} · écart{" "}
            <strong>{formatXAF(Number(closedResult.difference))}</strong>
            {closedResult.close_note ? ` — ${closedResult.close_note}` : ""}
          </Alert>
        </div>
      )}

      {session === undefined ? (
        <Spinner />
      ) : !session ? (
        writable ? (
          <OpenSessionCard onOpen={openSession} offline={!online} busy={opening} />
        ) : (
          <Alert tone="danger">Abonnement inactif : l&apos;ouverture de caisse est bloquée.</Alert>
        )
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-500">
            Ouverte le {formatDateTime(session.opened_at)} avec un fond de {formatXAF(Number(session.opening_amount))}.{" "}
            <Link href="/app/vendre/" className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline dark:text-brand-300">
              <ShoppingCart className="h-4 w-4" /> Aller à la vente
            </Link>
          </p>

          {unsynced.length > 0 && (
            <div className="mb-3">
              <Alert tone="warning" title={`${unsynced.length} vente${unsynced.length > 1 ? "s" : ""} pas encore synchronisée${unsynced.length > 1 ? "s" : ""}`}>
                <span className="inline-flex items-center gap-1">
                  <CloudOff className="h-4 w-4" /> Elles ne sont pas encore comptées ci-dessous. La clôture est possible une fois toutes les ventes envoyées.
                </span>{" "}
                <Link href="/app/ventes/" className="font-semibold underline">
                  Voir
                </Link>
              </Alert>
            </div>
          )}

          {summary && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Espèces attendues dans le tiroir" value={formatXAF(summary.expected)} icon={<Wallet className="h-4 w-4" />} />
                <StatCard label="Ventes" value={formatXAF(summary.sales_total)} hint={`${summary.sales_count} vente(s)${summary.cancelled_count ? ` · ${summary.cancelled_count} annulée(s)` : ""}`} tone="success" />
                <StatCard
                  label="Mobile Money"
                  value={formatXAF(summary.momo_declared + summary.momo_confirmed)}
                  hint={`${formatXAF(summary.momo_confirmed)} confirmé · ${formatXAF(summary.momo_declared)} à vérifier`}
                  tone="warning"
                />
                <StatCard label="Crédit accordé" value={formatXAF(summary.credit)} hint={summary.other_payments ? `Virements / chèques : ${formatXAF(summary.other_payments)}` : undefined} tone="accent" />
              </div>

              <Card className="mt-4">
                <CardHeader title="Calcul des espèces attendues" />
                <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                  <Line label="Fond de caisse" value={summary.opening} />
                  <Line label="Ventes en espèces" value={summary.cash_sales} sign="+" />
                  <Line label="Entrées d'espèces" value={summary.cash_in} sign="+" />
                  <Line label="Sorties d'espèces" value={summary.cash_out} sign="−" />
                  <Line label="Remboursements (annulations)" value={summary.refunds} sign="−" />
                  <Line label="Dépenses payées depuis le tiroir" value={summary.expenses ?? 0} sign="−" />
                  <Line label="Dettes clients encaissées" value={summary.debt_collected ?? 0} sign="+" />
                  <Line label="Total attendu" value={summary.expected} strong />
                </dl>
              </Card>
            </>
          )}

          <Card className="mt-4">
            <CardHeader title="Mouvements d'espèces" />
            {movements.length === 0 ? (
              <EmptyState title="Aucun mouvement" description="Entrées (monnaie apportée) et sorties (achat, transport…) avec leur motif." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                    {m.type === "in" ? <ArrowDownCircle className="h-5 w-5 text-emerald-600" /> : <ArrowUpCircle className="h-5 w-5 text-red-600" />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{CASH_MOVEMENT_LABEL[m.type] ?? m.type}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {m.reason} · {formatDateTime(m.created_at)}
                      </span>
                    </span>
                    <span className={cn("font-semibold tabular-nums", m.type === "in" ? "text-emerald-700" : "text-red-700")}>
                      {m.type === "in" ? "+" : "−"}
                      {formatXAF(Number(m.amount))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      {can("cash.manage") && history.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Sessions de caisse du magasin" description="30 dernières" />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => setDetail(h)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{names.get(h.user_id) ?? "Membre"}</span>
                    <span className="block text-xs text-slate-500">
                      {formatDateTime(h.opened_at)}
                      {h.closed_at ? ` → ${formatDateTime(h.closed_at)}` : ""}
                    </span>
                  </span>
                  {h.status === "open" ? (
                    <Badge tone="info">Ouverte</Badge>
                  ) : Number(h.difference) === 0 ? (
                    <Badge tone="success">Juste</Badge>
                  ) : (
                    <Badge tone="warning">Écart {formatXAF(Number(h.difference))}</Badge>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {session && (
        <MovementModal
          open={moveOpen}
          onClose={() => setMoveOpen(false)}
          sessionId={session.id}
          onDone={() => {
            setMoveOpen(false);
            load();
          }}
        />
      )}
      {session && summary && (
        <CloseModal
          open={closeOpen}
          onClose={() => setCloseOpen(false)}
          session={session}
          expected={summary.expected}
          blocked={unsynced.length}
          onDone={async (s) => {
            setCloseOpen(false);
            setClosedResult(s);
            if (user && storeId) await cacheSession(user.id, storeId, null);
            load();
          }}
        />
      )}
      <SessionDetail session={detail} onClose={() => setDetail(null)} userName={detail ? names.get(detail.user_id) : undefined} />
    </>
  );
}

function Line({ label, value, sign, strong }: { label: string; value: number; sign?: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between px-4 py-2.5", strong && "font-bold")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">
        {sign ? `${sign} ` : ""}
        {formatXAF(value)}
      </dd>
    </div>
  );
}

function MovementModal({ open, onClose, sessionId, onDone }: { open: boolean; onClose: () => void; sessionId: string; onDone: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<"in" | "out">("out");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [clientId] = useState(() => crypto.randomUUID());

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = parseQty(amount);
    if (v === null || v <= 0) return toast("Montant invalide.", "error");
    if (!reason.trim()) return toast("Le motif est obligatoire.", "error");
    setBusy(true);
    const { error } = await supabase().rpc("add_cash_movement", { p_session: sessionId, p_type: type, p_amount: v, p_reason: reason.trim(), p_client_id: clientId });
    setBusy(false);
    if (error) return toast(humanError(error), "error");
    toast("Mouvement enregistré.");
    setAmount("");
    setReason("");
    onDone();
  }

  return (
    <Modal open={open} onClose={onClose} title="Entrée ou sortie d'espèces">
      <form onSubmit={submit} className="space-y-3">
        <Select label="Type" value={type} onChange={(e) => setType(e.target.value as "in" | "out")}>
          <option value="out">Sortie (achat, transport, dépôt en banque…)</option>
          <option value="in">Entrée (monnaie apportée…)</option>
        </Select>
        <Input label="Montant (FCFA)" required inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Input label="Motif" required value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        <Button type="submit" block loading={busy}>
          Enregistrer
        </Button>
      </form>
    </Modal>
  );
}

function CloseModal({
  open,
  onClose,
  session,
  expected,
  blocked,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  session: CashSession;
  expected: number;
  blocked: number;
  onDone: (s: CashSession) => void;
}) {
  const toast = useToast();
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const value = parseQty(counted);
  const diff = value === null ? null : Math.round(value - expected);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (value === null || value < 0) return toast("Saisissez le montant compté.", "error");
    if (diff !== 0 && !note.trim()) return toast("Expliquez l'écart avant de clôturer.", "error");
    setBusy(true);
    const { data, error } = await supabase().rpc("close_cash_session", { p_session: session.id, p_counted: value, p_note: note.trim() || undefined });
    setBusy(false);
    if (error || !data) return toast(humanError(error), "error");
    onDone(data as CashSession);
  }

  return (
    <Modal open={open} onClose={onClose} title="Clôturer la caisse" description="Comptez les espèces du tiroir.">
      {blocked > 0 ? (
        <Alert tone="warning" title="Clôture impossible pour l'instant">
          {blocked} vente{blocked > 1 ? "s" : ""} de cette caisse n&apos;{blocked > 1 ? "ont" : "a"} pas encore été synchronisée{blocked > 1 ? "s" : ""}. Attendez l&apos;envoi (ou traitez les ventes en erreur dans « Ventes ») pour que le calcul soit juste.
        </Alert>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <p className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
            Espèces attendues : <strong>{formatXAF(expected)}</strong>
          </p>
          <Input label="Montant compté (FCFA)" required inputMode="numeric" value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus />
          {diff !== null && (
            <p className={cn("text-sm font-semibold", diff === 0 ? "text-emerald-700" : "text-amber-700")}>
              {diff === 0 ? "Caisse juste." : `Écart : ${diff > 0 ? "+" : "−"}${formatXAF(Math.abs(diff))} (${diff > 0 ? "excédent" : "manquant"})`}
            </p>
          )}
          <Textarea label={diff ? "Justification de l'écart" : "Note (facultatif)"} required={!!diff} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />
          <Button type="submit" block variant="danger" loading={busy}>
            Clôturer définitivement
          </Button>
        </form>
      )}
    </Modal>
  );
}

function SessionDetail({ session, onClose, userName }: { session: CashSession | null; onClose: () => void; userName?: string }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!session) return;
    supabase()
      .rpc("cash_session_summary", { p_session: session.id })
      .then(({ data, error }) => {
        setErr(error ? humanError(error) : null);
        setSummary(data as Summary | null);
      });
  }, [session]);
  if (!session) return null;
  return (
    <Modal open onClose={onClose} title={`Session de ${userName ?? "membre"}`} description={formatDateTime(session.opened_at)}>
      {err ? (
        <Alert tone="danger">{err}</Alert>
      ) : !summary ? (
        <Spinner />
      ) : (
        <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-700">
          <Line label="Fond de caisse" value={summary.opening} />
          <Line label="Ventes en espèces" value={summary.cash_sales} sign="+" />
          <Line label="Entrées" value={summary.cash_in} sign="+" />
          <Line label="Sorties" value={summary.cash_out} sign="−" />
          <Line label="Remboursements" value={summary.refunds} sign="−" />
          <Line label="Dépenses" value={summary.expenses ?? 0} sign="−" />
          <Line label="Dettes encaissées" value={summary.debt_collected ?? 0} sign="+" />
          <Line label="Attendu" value={summary.expected} strong />
          {session.status === "closed" && (
            <>
              <Line label="Compté" value={Number(session.counted_amount)} />
              <Line label="Écart" value={Number(session.difference)} strong />
            </>
          )}
          <Line label={`Ventes (${summary.sales_count})`} value={summary.sales_total} />
          <Line label="Mobile Money à vérifier" value={summary.momo_declared} />
          <Line label="Crédit accordé" value={summary.credit} />
        </dl>
      )}
      {session.close_note && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Justification : {session.close_note}</p>}
    </Modal>
  );
}
