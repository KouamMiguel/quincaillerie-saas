"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, CloudOff, Plus, Search, Trash2, UserPlus, Wallet } from "lucide-react";
import { Alert, Badge, Button, Card, CardHeader, Input, Modal, Textarea, cn } from "../ui";
import { ReceiptActions } from "./receipt";
import { formatXAF } from "@/lib/format";
import { parseQty } from "@/lib/stock";
import {
  NEEDS_REFERENCE,
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  REFERENCE_LABEL,
  ANOMALY_LABEL,
  provisionalNumber,
  type PaymentInput,
  type PaymentMethod,
  type ReceiptData,
} from "@/lib/sales";
import { getSyncedInfo, subscribeOutbox, listOutbox, type OutboxEntry, type SyncedInfo } from "@/lib/offline/outbox";

/* ---------------------------------------------------------- Ouverture de caisse */
export function OpenSessionCard({ onOpen, offline, busy }: { onOpen: (amount: number) => void; offline: boolean; busy: boolean }) {
  const [amount, setAmount] = useState("");
  const value = amount.trim() === "" ? 0 : parseQty(amount);
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader
        icon={<Wallet className="h-5 w-5" />}
        title="Ouvrir la caisse"
        description="Comptez les espèces présentes dans le tiroir avant la première vente."
      />
      <form
        className="space-y-4 p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (value !== null && value >= 0) onOpen(value);
        }}
      >
        {offline && (
          <Alert tone="warning" title="Connexion nécessaire">
            L&apos;ouverture de la caisse doit être enregistrée sur le serveur. Une fois la caisse ouverte, les ventes fonctionnent sans Internet.
          </Alert>
        )}
        <Input
          label="Fond de caisse (FCFA)"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0"
          error={value === null || (value ?? 0) < 0 ? "Montant invalide" : null}
        />
        <Button type="submit" block size="lg" loading={busy} disabled={offline || value === null || value < 0}>
          Ouvrir la caisse
        </Button>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------- Clients */
export type PickedCustomer = { id: string; name: string; phone: string | null; isNew: boolean };

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function CustomerModal({
  open,
  onClose,
  customers,
  canCreate,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  customers: PickedCustomer[];
  canCreate: boolean;
  onPick: (c: PickedCustomer) => void;
}) {
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const results = useMemo(() => {
    const nq = normalize(q.trim());
    return customers.filter((c) => !nq || normalize(c.name).includes(nq) || (c.phone ?? "").replace(/\s/g, "").includes(nq.replace(/\s/g, ""))).slice(0, 40);
  }, [customers, q]);

  function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onPick({ id: crypto.randomUUID(), name: name.trim(), phone: phone.trim() || null, isNew: true });
    setName("");
    setPhone("");
    setCreating(false);
  }

  return (
    <Modal open={open} onClose={onClose} title="Client" description="Obligatoire pour une vente à crédit.">
      {creating ? (
        <form onSubmit={create} className="space-y-3">
          <Input label="Nom du client" required value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={120} />
          <Input label="Téléphone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="6XX XX XX XX" maxLength={30} />
          <p className="text-xs text-slate-500">Le client est enregistré avec la vente, même sans connexion.</p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreating(false)}>
              Retour
            </Button>
            <Button type="submit" className="flex-1">
              Ajouter ce client
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Rechercher un client</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Nom ou téléphone…"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            {canCreate && (
              <Button type="button" onClick={() => setCreating(true)} icon={<UserPlus className="h-4 w-4" />}>
                Nouveau
              </Button>
            )}
          </div>
          {results.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{customers.length === 0 ? "Aucun client enregistré." : "Aucun client ne correspond."}</p>
          ) : (
            <ul className="max-h-[50dvh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {results.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => onPick(c)} className="flex w-full items-center justify-between gap-3 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
                    <span>
                      <span className="block text-sm font-semibold">{c.name}</span>
                      <span className="block text-xs text-slate-500">{c.phone ?? "—"}</span>
                    </span>
                    {c.isNew && <Badge tone="info">À synchroniser</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ Paiement */
type Row = { method: PaymentMethod; amount: string; reference: string };

export function PaymentModal({
  open,
  onClose,
  total,
  customer,
  onPickCustomer,
  onConfirm,
  stockWarnings,
}: {
  open: boolean;
  onClose: () => void;
  total: number;
  customer: PickedCustomer | null;
  onPickCustomer: () => void;
  onConfirm: (payments: PaymentInput[], cashGiven: number | null, note: string | null) => Promise<void>;
  stockWarnings: number;
}) {
  const [rows, setRows] = useState<Row[]>([{ method: "cash", amount: String(total), reference: "" }]);
  const [given, setGiven] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  // Nouveau total (panier modifié) : on repart d'un paiement unique en espèces.
  const [lastTotal, setLastTotal] = useState(total);
  if (lastTotal !== total) {
    setLastTotal(total);
    setRows([{ method: "cash", amount: String(total), reference: "" }]);
    setGiven("");
  }

  const amounts = rows.map((r) => parseQty(r.amount));
  const paid = amounts.reduce<number>((s, a) => s + (a ?? 0), 0);
  const remaining = Math.round(total - paid);
  const cashRow = rows.find((r) => r.method === "cash");
  const cashAmount = cashRow ? (parseQty(cashRow.amount) ?? 0) : 0;
  const givenValue = given.trim() === "" ? null : parseQty(given);
  const change = givenValue !== null && cashRow ? givenValue - cashAmount : null;

  const errors: string[] = [];
  if (amounts.some((a) => a === null || a <= 0)) errors.push("Chaque montant doit être supérieur à zéro.");
  if (remaining > 0) errors.push(`Il reste ${formatXAF(remaining)} à répartir.`);
  if (remaining < 0) errors.push(`Les paiements dépassent le total de ${formatXAF(-remaining)}. Pour rendre la monnaie, utilisez « Espèces reçues ».`);
  if (rows.some((r) => r.method === "credit") && !customer) errors.push("Choisissez le client pour une vente à crédit.");
  rows.forEach((r) => {
    if (NEEDS_REFERENCE.has(r.method) && !r.reference.trim()) errors.push(`Saisissez la référence ${PAYMENT_LABEL[r.method]}.`);
  });
  if (change !== null && change < 0) errors.push("Les espèces reçues sont inférieures au montant en espèces.");

  const unused = PAYMENT_METHODS.filter((m) => !rows.some((r) => r.method === m));
  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function confirm() {
    if (errors.length) return;
    setBusy(true);
    try {
      await onConfirm(
        rows.map((r) => ({ method: r.method, amount: Math.round(parseQty(r.amount) ?? 0), reference: r.reference.trim() || undefined })),
        cashRow && givenValue !== null ? givenValue : null,
        note.trim() || null,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Encaisser ${formatXAF(total)}`}
      size="md"
      footer={
        <Button block size="lg" variant="success" onClick={confirm} loading={busy} disabled={errors.length > 0} icon={<CheckCircle2 className="h-5 w-5" />}>
          Valider la vente
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
          <span>
            Client : <strong>{customer?.name ?? "Client de passage"}</strong>
          </span>
          <Button type="button" size="sm" variant="secondary" onClick={onPickCustomer}>
            {customer ? "Changer" : "Choisir"}
          </Button>
        </div>

        {rows.map((r, i) => (
          <div key={r.method} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{PAYMENT_LABEL[r.method]}</p>
              {rows.length > 1 && (
                <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800" aria-label={`Retirer ${PAYMENT_LABEL[r.method]}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input label="Montant (FCFA)" inputMode="numeric" value={r.amount} onChange={(e) => update(i, { amount: e.target.value })} aria-label={`Montant ${PAYMENT_LABEL[r.method]}`} />
              {r.method === "cash" && (
                <Input label="Espèces reçues" inputMode="numeric" value={given} onChange={(e) => setGiven(e.target.value)} placeholder="Pour calculer la monnaie" />
              )}
              {REFERENCE_LABEL[r.method] && (
                <Input
                  label={REFERENCE_LABEL[r.method]}
                  required={NEEDS_REFERENCE.has(r.method)}
                  value={r.reference}
                  onChange={(e) => update(i, { reference: e.target.value })}
                  maxLength={120}
                />
              )}
            </div>
            {r.method === "cash" && change !== null && change >= 0 && (
              <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">Monnaie à rendre : {formatXAF(change)}</p>
            )}
            {(r.method === "mtn_momo" || r.method === "orange_money") && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Paiement <strong>déclaré</strong> : il sera vérifié par un responsable sur le relevé {PAYMENT_LABEL[r.method]}. Vérifiez le SMS de confirmation reçu sur le téléphone du magasin avant de remettre la marchandise.
              </p>
            )}
            {r.method === "credit" && <p className="text-xs text-slate-500">Ce montant sera dû par le client.</p>}
          </div>
        ))}

        {unused.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-500">Paiement mixte : ajouter un moyen</p>
            <div className="flex flex-wrap gap-1.5">
              {unused.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setRows((rs) => [...rs, { method: m, amount: String(Math.max(remaining, 0) || ""), reference: "" }])}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" /> {PAYMENT_LABEL[m]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={cn("flex justify-between rounded-xl p-3 text-sm font-semibold", remaining === 0 ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200")}>
          <span>Reste à répartir</span>
          <span data-testid="remaining">{formatXAF(remaining)}</span>
        </div>

        {stockWarnings > 0 && (
          <Alert tone="warning">
            {stockWarnings} article{stockWarnings > 1 ? "s dépassent" : " dépasse"} le stock enregistré. La vente sera acceptée et signalée pour contrôle.
          </Alert>
        )}

        <Textarea label="Note (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />

        {errors.length > 0 && (
          <ul className="space-y-1 text-sm text-red-700 dark:text-red-400">
            {errors.map((e) => (
              <li key={e} className="flex gap-1.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {e}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/* --------------------------------------------------- Ticket après la vente */
export function useSaleSyncState(id: string | null) {
  // L'état est rattaché à l'identifiant : jamais celui de la vente précédente.
  const [state, setState] = useState<{ id: string; synced: SyncedInfo | null; entry: OutboxEntry | null } | null>(null);
  const current = state && state.id === id ? state : null;
  const synced = current?.synced ?? null;
  const entry = current?.entry ?? null;
  useEffect(() => {
    if (!id) return;
    let active = true;
    const check = async () => {
      const [info, list] = await Promise.all([getSyncedInfo(id).catch(() => undefined), listOutbox().catch(() => [])]);
      if (!active) return;
      setState({ id, synced: info ?? null, entry: list.find((e) => e.id === id) ?? null });
    };
    check();
    const unsub = subscribeOutbox(check);
    return () => {
      active = false;
      unsub();
    };
  }, [id]);
  return { synced, entry };
}

export function LastSaleModal({ sale, onClose }: { sale: { id: string; receipt: ReceiptData } | null; onClose: () => void }) {
  const { synced, entry } = useSaleSyncState(sale?.id ?? null);
  if (!sale) return null;
  const number = synced?.number ?? provisionalNumber(sale.id);
  return (
    <Modal
      open
      onClose={onClose}
      title="Vente enregistrée"
      size="md"
      footer={
        <Button block size="lg" onClick={onClose}>
          Nouvelle vente
        </Button>
      }
    >
      <div className="space-y-3">
        {synced ? (
          <Alert tone="success" title={`Vente ${synced.number} synchronisée`}>
            {synced.anomalies.length > 0 && (
              <span>
                Signalée pour contrôle : {synced.anomalies.map((a) => ANOMALY_LABEL[a] ?? a).join(" ; ")}.
              </span>
            )}
          </Alert>
        ) : entry?.status === "error" ? (
          <Alert tone="danger" title="Le serveur a refusé cette vente">
            {entry.error} La vente reste sur l&apos;appareil : retrouvez-la dans « Ventes ».
          </Alert>
        ) : (
          <Alert tone="info" title="Enregistrée sur l'appareil">
            <span className="inline-flex items-center gap-1">
              <CloudOff className="h-4 w-4" /> Elle sera envoyée automatiquement dès que la connexion le permet.
            </span>
          </Alert>
        )}
        <ReceiptActions data={sale.receipt} number={number} pending={!synced} />
      </div>
    </Modal>
  );
}
