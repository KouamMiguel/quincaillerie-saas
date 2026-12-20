"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Truck } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Spinner } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatXAF } from "@/lib/format";
import type { Supplier } from "@/lib/finance";

export default function FournisseursPage() {
  const { company, can } = useCompany();
  const toast = useToast();
  const [list, setList] = useState<Supplier[] | null>(null);
  const [spent, setSpent] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Supplier | "new" | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const year = new Date().getFullYear();
    const [s, e] = await Promise.all([
      sb.from("suppliers").select("*").eq("company_id", company.id).order("name"),
      sb.from("expenses").select("supplier_id, amount").eq("company_id", company.id).eq("status", "recorded").not("supplier_id", "is", null).gte("expense_date", `${year}-01-01`).limit(5000),
    ]);
    setError(s.error ? humanError(s.error) : null);
    setList(s.data ?? []);
    const m = new Map<string, number>();
    for (const r of e.data ?? []) if (r.supplier_id) m.set(r.supplier_id, (m.get(r.supplier_id) ?? 0) + Number(r.amount));
    setSpent(m);
  }, [company.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const current = edit && edit !== "new" ? edit : null;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const payload = {
      name: String(f.get("name") ?? "").trim(),
      phone: String(f.get("phone") ?? "").trim() || null,
      note: String(f.get("note") ?? "").trim() || null,
      is_active: current ? f.get("active") === "on" : true,
    };
    setBusy(true);
    const sb = supabase();
    const { error: err } = current ? await sb.from("suppliers").update(payload).eq("id", current.id) : await sb.from("suppliers").insert({ ...payload, company_id: company.id });
    setBusy(false);
    if (err) return toast(humanError(err), "error");
    toast("Fournisseur enregistré.");
    setEdit(null);
    load();
  }

  return (
    <>
      <PageHeader
        title="Fournisseurs"
        description="Vos grossistes et prestataires. Les dépenses peuvent leur être rattachées."
        actions={
          can("supplier.manage") || can("expense.create") ? (
            <Button onClick={() => setEdit("new")} icon={<Plus className="h-4 w-4" />}>
              Nouveau fournisseur
            </Button>
          ) : undefined
        }
      />
      {error && (
        <div className="mb-3">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
      <Card>
        {list === null ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState icon={<Truck className="h-6 w-6" />} title="Aucun fournisseur" />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={!can("supplier.manage")}
                  onClick={() => setEdit(s)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-slate-50 disabled:cursor-default dark:hover:bg-slate-800/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{s.name}</span>
                    <span className="block truncate text-xs text-slate-500">{[s.phone, s.note].filter(Boolean).join(" · ") || "—"}</span>
                  </span>
                  {!s.is_active && <Badge>Inactif</Badge>}
                  <span className="text-right text-xs text-slate-500">
                    Dépenses {new Date().getFullYear()}
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">{formatXAF(spent.get(s.id) ?? 0)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Modal open={edit !== null} onClose={() => setEdit(null)} title={current ? "Modifier le fournisseur" : "Nouveau fournisseur"}>
        <form key={current?.id ?? "new"} onSubmit={submit} className="space-y-3">
          <Input name="name" label="Nom" required maxLength={120} defaultValue={current?.name} autoFocus />
          <Input name="phone" label="Téléphone" inputMode="tel" maxLength={30} defaultValue={current?.phone ?? ""} />
          <Input name="note" label="Note (produits, conditions…)" maxLength={500} defaultValue={current?.note ?? ""} />
          {current && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={current.is_active} /> Actif
            </label>
          )}
          <Button type="submit" block loading={busy}>
            Enregistrer
          </Button>
        </form>
      </Modal>
    </>
  );
}
