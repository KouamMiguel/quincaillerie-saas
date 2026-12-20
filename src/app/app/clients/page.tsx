"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { HandCoins, Search, UserPlus, Users } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Spinner, StatCard, cn } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDateTime, formatXAF } from "@/lib/format";
import { parseQty } from "@/lib/stock";
import { NEEDS_REFERENCE, PAYMENT_LABEL, PAYMENT_STATUS, REFERENCE_LABEL, type Customer } from "@/lib/sales";
import { MONEY_METHODS, type CustomerBalance, type CustomerPayment } from "@/lib/finance";

type Row = Customer & { b: CustomerBalance | undefined };

export default function ClientsPage() {
  const { company, can } = useCompany();
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [balances, setBalances] = useState<Map<string, CustomerBalance>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [debtOnly, setDebtOnly] = useState(false);
  const [edit, setEdit] = useState<Customer | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const [c, b] = await Promise.all([
      sb.from("customers").select("*").eq("company_id", company.id).order("name").limit(2000),
      sb.rpc("customer_balances", { p_company: company.id }),
    ]);
    const err = c.error || b.error;
    if (err) setError(humanError(err));
    setCustomers(c.data ?? []);
    setBalances(new Map(((b.data ?? []) as CustomerBalance[]).map((x) => [x.customer_id, x])));
  }, [company.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const rows = useMemo<Row[]>(() => {
    const nq = q.trim().toLowerCase();
    return (customers ?? [])
      .map((c) => ({ ...c, b: balances.get(c.id) }))
      .filter((c) => (!nq || c.name.toLowerCase().includes(nq) || (c.phone ?? "").includes(nq)) && (!debtOnly || Number(c.b?.balance ?? 0) > 0))
      .sort((x, y) => Number(y.b?.balance ?? 0) - Number(x.b?.balance ?? 0) || x.name.localeCompare(y.name));
  }, [customers, balances, q, debtOnly]);

  // Fiche toujours à jour après un encaissement (soldes rechargés).
  const openCustomer = customers?.find((c) => c.id === openId);
  const openRow: Row | null = openCustomer ? { ...openCustomer, b: balances.get(openCustomer.id) } : null;
  const totalDebt = [...balances.values()].reduce((s, b) => s + Math.max(0, Number(b.balance)), 0);
  const debtors = [...balances.values()].filter((b) => Number(b.balance) > 0).length;
  const pending = [...balances.values()].reduce((s, b) => s + Number(b.pending_total), 0);

  return (
    <>
      <PageHeader
        title="Clients et crédits"
        description="Ce que vos clients vous doivent, et leurs remboursements."
        actions={
          can("customer.manage") ? (
            <Button onClick={() => setEdit("new")} icon={<UserPlus className="h-4 w-4" />}>
              Nouveau client
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Créances clients" value={formatXAF(totalDebt)} hint={`${debtors} client(s) débiteur(s)`} tone="warning" icon={<HandCoins className="h-4 w-4" />} />
        <StatCard label="Remboursements à vérifier" value={formatXAF(pending)} hint="Mobile Money, virement, chèque" tone={pending ? "danger" : "neutral"} />
        <StatCard label="Clients" value={customers?.length ?? "…"} icon={<Users className="h-4 w-4" />} />
      </div>
      {error && (
        <div className="mb-3">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Rechercher</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nom ou téléphone…"
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <button
          type="button"
          onClick={() => setDebtOnly((v) => !v)}
          className={cn("rounded-xl px-3 text-sm font-semibold", debtOnly ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200")}
        >
          Avec dette
        </button>
      </div>
      <Card>
        {customers === null ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="Aucun client" description="Les clients créés à la caisse ou ici apparaissent dans cette liste." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((c) => {
              const bal = Number(c.b?.balance ?? 0);
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setOpenId(c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50" data-testid="customer-row">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{c.name}</span>
                      <span className="block text-xs text-slate-500">{c.phone ?? "—"}</span>
                    </span>
                    {Number(c.b?.pending_total ?? 0) > 0 && <Badge tone="warning">À vérifier</Badge>}
                    <span className={cn("font-semibold tabular-nums", bal > 0 ? "text-amber-700 dark:text-amber-400" : bal < 0 ? "text-sky-700" : "text-slate-400")}>
                      {bal > 0 ? `Doit ${formatXAF(bal)}` : bal < 0 ? `Avoir ${formatXAF(-bal)}` : "À jour"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <CustomerForm
        value={edit}
        onClose={() => setEdit(null)}
        onSaved={() => {
          setEdit(null);
          load();
        }}
      />
      <CustomerSheet
        row={openRow}
        onClose={() => setOpenId(null)}
        onEdit={(c) => {
          setOpenId(null);
          setEdit(c);
        }}
        onChanged={load}
      />
    </>
  );
}

function CustomerForm({ value, onClose, onSaved }: { value: Customer | "new" | null; onClose: () => void; onSaved: () => void }) {
  const { company } = useCompany();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const current = value && value !== "new" ? value : null;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const payload = { name: String(f.get("name") ?? "").trim(), phone: String(f.get("phone") ?? "").trim() || null, note: String(f.get("note") ?? "").trim() || null };
    if (!payload.name) return;
    setBusy(true);
    const sb = supabase();
    const { error } = current ? await sb.from("customers").update(payload).eq("id", current.id) : await sb.from("customers").insert({ ...payload, company_id: company.id });
    setBusy(false);
    if (error) return toast(humanError(error), "error");
    toast(current ? "Client modifié." : "Client ajouté.");
    onSaved();
  }
  return (
    <Modal open={value !== null} onClose={onClose} title={current ? "Modifier le client" : "Nouveau client"}>
      <form key={current?.id ?? "new"} onSubmit={submit} className="space-y-3">
        <Input name="name" label="Nom" required defaultValue={current?.name} maxLength={120} autoFocus />
        <Input name="phone" label="Téléphone" inputMode="tel" defaultValue={current?.phone ?? ""} maxLength={30} />
        <Input name="note" label="Note" defaultValue={current?.note ?? ""} maxLength={500} />
        <Button type="submit" block loading={busy}>
          Enregistrer
        </Button>
      </form>
    </Modal>
  );
}

type CreditSale = { id: string; number: string; created_at: string; total: number; credit_amount: number };

function CustomerSheet({ row, onClose, onEdit, onChanged }: { row: Row | null; onClose: () => void; onEdit: (c: Customer) => void; onChanged: () => void }) {
  const { activeStore, can, writable } = useCompany();
  const toast = useToast();
  const [sales, setSales] = useState<CreditSale[]>([]);
  const [payments, setPayments] = useState<CustomerPayment[]>([]);
  const [method, setMethod] = useState<string>("cash");
  const [amount, setAmount] = useState("");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [clientId, setClientId] = useState(() => crypto.randomUUID());
  const id = row?.id;

  const loadHistory = useCallback(async () => {
    if (!id) return;
    const sb = supabase();
    const [s, p] = await Promise.all([
      sb.from("sales").select("id, number, created_at, total, credit_amount").eq("customer_id", id).eq("status", "completed").gt("credit_amount", 0).order("created_at", { ascending: false }).limit(50),
      sb.from("customer_payments").select("*").eq("customer_id", id).order("created_at", { ascending: false }).limit(50),
    ]);
    setSales((s.data ?? []) as CreditSale[]);
    setPayments(p.data ?? []);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadHistory();
  }, [loadHistory]);

  if (!row) return null;
  const balance = Number(row.b?.balance ?? 0);
  const available = balance - Number(row.b?.pending_total ?? 0);

  async function collect(e: FormEvent) {
    e.preventDefault();
    const v = parseQty(amount);
    if (!activeStore || v === null || v <= 0) return toast("Montant invalide.", "error");
    setBusy(true);
    const { error } = await supabase().rpc("record_customer_payment", {
      p_customer: row!.id,
      p_store: activeStore.id,
      p_method: method,
      p_amount: v,
      p_reference: ref.trim() || undefined,
      p_client_id: clientId,
    });
    setBusy(false);
    if (error) return toast(humanError(error), "error");
    toast(method === "cash" ? "Remboursement encaissé (espèces ajoutées à votre caisse)." : "Remboursement enregistré, à vérifier par un responsable.");
    setAmount("");
    setRef("");
    setClientId(crypto.randomUUID());
    loadHistory();
    onChanged();
  }

  async function check(p: CustomerPayment, ok: boolean) {
    const { error } = await supabase().rpc("check_customer_payment", { p_payment: p.id, p_confirm: ok });
    if (error) return toast(humanError(error), "error");
    toast(ok ? "Paiement confirmé." : "Paiement rejeté.", ok ? "success" : "warning");
    loadHistory();
    onChanged();
  }

  return (
    <Modal open onClose={onClose} title={row.name} description={row.phone ?? undefined} size="lg">
      <div className="space-y-4 text-sm">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
            <p className="text-xs text-slate-500">Acheté à crédit</p>
            <p className="font-bold">{formatXAF(Number(row.b?.credit_total ?? 0))}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
            <p className="text-xs text-slate-500">Remboursé</p>
            <p className="font-bold">{formatXAF(Number(row.b?.paid_total ?? 0))}</p>
          </div>
          <div className="rounded-xl bg-amber-50 p-2 dark:bg-amber-950/40">
            <p className="text-xs text-slate-500">Reste dû</p>
            <p className="font-bold text-amber-800 dark:text-amber-300" data-testid="customer-balance">
              {formatXAF(balance)}
            </p>
          </div>
        </div>

        {can("customer.payment") && available > 0 && (
          <form onSubmit={collect} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <p className="font-semibold">Encaisser un remboursement</p>
            {!writable && <Alert tone="danger">Abonnement inactif : opération bloquée.</Alert>}
            <div className="grid gap-2 sm:grid-cols-2">
              <Select label="Moyen" value={method} onChange={(e) => setMethod(e.target.value)}>
                {MONEY_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_LABEL[m]}
                  </option>
                ))}
              </Select>
              <Input label={`Montant (max ${formatXAF(available)})`} inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value)} />
              {REFERENCE_LABEL[method] && (
                <Input label={REFERENCE_LABEL[method]} required={NEEDS_REFERENCE.has(method)} value={ref} onChange={(e) => setRef(e.target.value)} maxLength={120} />
              )}
            </div>
            <p className="text-xs text-slate-500">
              {method === "cash" ? "Les espèces sont ajoutées à votre caisse ouverte." : "Paiement déclaré : il réduit la dette une fois vérifié sur le relevé."}
            </p>
            <Button type="submit" loading={busy} disabled={!writable}>
              Encaisser
            </Button>
          </form>
        )}

        <div>
          <p className="mb-1 font-semibold">Remboursements</p>
          {payments.length === 0 ? (
            <p className="text-slate-500">Aucun.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {payments.map((p) => {
                const st = PAYMENT_STATUS[p.status] ?? { label: p.status, tone: "neutral" as const };
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1">
                      {PAYMENT_LABEL[p.method]}
                      {p.reference ? ` · ${p.reference}` : ""}
                      <span className="block text-xs text-slate-500">{formatDateTime(p.created_at)}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatXAF(Number(p.amount))}</span>
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {p.status === "declared" && can("payment.confirm") && (
                      <span className="flex gap-1">
                        <Button size="sm" variant="success" onClick={() => check(p, true)}>
                          Confirmer
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => check(p, false)}>
                          Rejeter
                        </Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <p className="mb-1 font-semibold">Ventes à crédit</p>
          {sales.length === 0 ? (
            <p className="text-slate-500">Aucune.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {sales.map((s) => (
                <li key={s.id}>
                  <Link href={`/app/ventes/detail/?id=${s.id}`} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <span className="flex-1">
                      {s.number}
                      <span className="block text-xs text-slate-500">{formatDateTime(s.created_at)}</span>
                    </span>
                    <span className="text-xs text-slate-500">sur {formatXAF(Number(s.total))}</span>
                    <span className="font-semibold">{formatXAF(Number(s.credit_amount))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {can("customer.manage") && (
          <Button variant="secondary" onClick={() => onEdit(row)}>
            Modifier la fiche
          </Button>
        )}
      </div>
    </Modal>
  );
}
