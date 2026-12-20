"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Plus, Receipt } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Input, Modal, PageHeader, Select, Spinner, StatCard, Textarea } from "@/components/ui";
import { StoreSwitcher } from "@/components/stock-ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDate, formatXAF } from "@/lib/format";
import { parseQty } from "@/lib/stock";
import { NEEDS_REFERENCE, PAYMENT_LABEL, REFERENCE_LABEL } from "@/lib/sales";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL, MONEY_METHODS, currentMonth, monthRange, type Expense, type Supplier } from "@/lib/finance";

type Row = Expense & { suppliers: { name: string } | null };

export default function DepensesPage() {
  const { company, activeStore, can, writable } = useCompany();
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [cancel, setCancel] = useState<Row | null>(null);

  const load = useCallback(async () => {
    const { start, end } = monthRange(month);
    const sb = supabase();
    const [e, s] = await Promise.all([
      sb.from("expenses").select("*, suppliers(name)").eq("company_id", company.id).gte("expense_date", start).lt("expense_date", end).order("expense_date", { ascending: false }).order("created_at", { ascending: false }).limit(1000),
      sb.from("suppliers").select("*").eq("company_id", company.id).eq("is_active", true).order("name"),
    ]);
    setError(e.error ? humanError(e.error) : null);
    setRows((e.data ?? []) as Row[]);
    setSuppliers(s.data ?? []);
  }, [company.id, month]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const active = useMemo(() => (rows ?? []).filter((r) => r.status === "recorded"), [rows]);
  const total = active.reduce((s, r) => s + Number(r.amount), 0);
  const byCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of active) m.set(r.category, (m.get(r.category) ?? 0) + Number(r.amount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [active]);

  if (!can("expense.create") && !can("finance.view")) {
    return (
      <>
        <PageHeader title="Dépenses" />
        <Alert tone="warning">Votre rôle ne donne pas accès aux dépenses.</Alert>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Dépenses"
        description={<StoreSwitcher />}
        actions={
          can("expense.create") ? (
            <Button onClick={() => setAdding(true)} disabled={!writable || !activeStore} icon={<Plus className="h-4 w-4" />}>
              Nouvelle dépense
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4 flex items-center gap-2">
        <label className="text-sm">
          <span className="mr-2 text-slate-500">Mois</span>
          <input
            type="month"
            value={month}
            max={currentMonth()}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
      </div>
      {error && (
        <div className="mb-3">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <StatCard label="Total des dépenses du mois" value={<span data-testid="expense-total">{formatXAF(total)}</span>} hint={`${active.length} dépense(s)`} tone="danger" icon={<Receipt className="h-4 w-4" />} />
        <Card className="lg:col-span-2">
          <CardHeader title="Par catégorie" />
          {byCat.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">Aucune dépense ce mois-ci.</p>
          ) : (
            <ul className="space-y-2 p-4 text-sm">
              {byCat.map(([cat, amt]) => (
                <li key={cat}>
                  <div className="flex justify-between">
                    <span>{EXPENSE_CATEGORY_LABEL[cat] ?? cat}</span>
                    <span className="font-semibold tabular-nums">{formatXAF(amt)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-red-500" style={{ width: `${total ? (amt / total) * 100 : 0}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card>
        {rows === null ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <EmptyState icon={<Receipt className="h-6 w-6" />} title="Aucune dépense" description="Loyer, transport, salaires, électricité… enregistrez chaque sortie d'argent pour connaître votre vrai bénéfice." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3 text-sm" data-testid="expense-row">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                    {r.description}
                    {r.status === "cancelled" && <Badge>Annulée</Badge>}
                    {r.cash_session_id && <Badge tone="info">Tiroir-caisse</Badge>}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {formatDate(r.expense_date)} · {EXPENSE_CATEGORY_LABEL[r.category]} · {PAYMENT_LABEL[r.method]}
                    {r.suppliers ? ` · ${r.suppliers.name}` : ""}
                    {r.cancel_reason ? ` · annulée : ${r.cancel_reason}` : ""}
                  </span>
                </span>
                <span className={r.status === "cancelled" ? "text-slate-400 line-through" : "font-semibold tabular-nums"}>{formatXAF(Number(r.amount))}</span>
                {r.status === "recorded" && can("expense.cancel") && (
                  <Button size="sm" variant="ghost" onClick={() => setCancel(r)} disabled={!writable}>
                    Annuler
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {activeStore && (
        <ExpenseForm
          open={adding}
          onClose={() => setAdding(false)}
          storeId={activeStore.id}
          suppliers={suppliers}
          onSaved={() => {
            setAdding(false);
            load();
          }}
        />
      )}
      <Modal open={!!cancel} onClose={() => setCancel(null)} title="Annuler la dépense">
        {cancel && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
              const { error: err } = await supabase().rpc("cancel_expense", { p_expense: cancel.id, p_reason: reason });
              if (err) return toast(humanError(err), "error");
              toast("Dépense annulée.", "warning");
              setCancel(null);
              load();
            }}
          >
            <p className="text-sm">
              {cancel.description} — {formatXAF(Number(cancel.amount))}. L&apos;annulation est tracée, la dépense n&apos;est pas supprimée.
            </p>
            <Textarea name="reason" label="Motif" required rows={2} maxLength={300} />
            <Button type="submit" block variant="danger">
              Confirmer l&apos;annulation
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function ExpenseForm({ open, onClose, storeId, suppliers, onSaved }: { open: boolean; onClose: () => void; storeId: string; suppliers: Supplier[]; onSaved: () => void }) {
  const toast = useToast();
  const [category, setCategory] = useState("purchases");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [fromCash, setFromCash] = useState(true);
  const [ref, setRef] = useState("");
  const [date, setDate] = useState(today);
  const [supplier, setSupplier] = useState("");
  const [busy, setBusy] = useState(false);
  const [clientId, setClientId] = useState(() => crypto.randomUUID());

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = parseQty(amount);
    if (v === null || v <= 0) return toast("Montant invalide.", "error");
    setBusy(true);
    const { error } = await supabase().rpc("record_expense", {
      p_store: storeId,
      p_category: category,
      p_description: description.trim(),
      p_amount: v,
      p_method: method,
      p_expense_date: date,
      p_from_cash: method === "cash" && fromCash,
      p_reference: ref.trim() || undefined,
      p_supplier: supplier || undefined,
      p_client_id: clientId,
    });
    setBusy(false);
    if (error) return toast(humanError(error), "error");
    toast("Dépense enregistrée.");
    setDescription("");
    setAmount("");
    setRef("");
    setClientId(crypto.randomUUID());
    onSaved();
  }

  return (
    <Modal open={open} onClose={onClose} title="Nouvelle dépense">
      <form onSubmit={submit} className="space-y-3">
        <Select label="Catégorie" value={category} onChange={(e) => setCategory(e.target.value)}>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Select>
        <Input label="Description" required value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="Ex. : transport de 20 sacs de ciment" />
        <div className="grid grid-cols-2 gap-2">
          <Input label="Montant (FCFA)" required inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Input label="Date" type="date" required max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <Select label="Payée par" value={method} onChange={(e) => setMethod(e.target.value)}>
          {MONEY_METHODS.map((m) => (
            <option key={m} value={m}>
              {PAYMENT_LABEL[m]}
            </option>
          ))}
        </Select>
        {method === "cash" && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={fromCash} onChange={(e) => setFromCash(e.target.checked)} />
            <span>Argent pris dans le tiroir-caisse (déduit de votre caisse ouverte)</span>
          </label>
        )}
        {REFERENCE_LABEL[method] && <Input label={REFERENCE_LABEL[method]} required={NEEDS_REFERENCE.has(method)} value={ref} onChange={(e) => setRef(e.target.value)} maxLength={120} />}
        <Select label="Fournisseur (facultatif)" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
          <option value="">—</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Button type="submit" block loading={busy}>
          Enregistrer la dépense
        </Button>
      </form>
    </Modal>
  );
}
