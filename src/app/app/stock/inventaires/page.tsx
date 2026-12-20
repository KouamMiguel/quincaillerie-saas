"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, ClipboardList, Plus } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Input, Select, Spinner } from "@/components/ui";
import { StoreSwitcher } from "@/components/stock-ui";
import { useMemberNames } from "@/components/movement-list";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import { useCatalog } from "@/lib/use-catalog";
import { INVENTORY_STATUS, type Inventory } from "@/lib/stock";

export default function InventoriesPage() {
  const router = useRouter();
  const toast = useToast();
  const { company, activeStore, can, writable } = useCompany();
  const { categories, categoryById } = useCatalog(company.id);
  const names = useMemberNames();
  const [list, setList] = useState<(Inventory & { inventory_lines: { count: number }[] })[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const canRun = can("inventory.run") && writable;

  const load = useCallback(async () => {
    if (!activeStore) return;
    const { data, error: e } = await supabase()
      .from("inventories")
      .select("*, inventory_lines(count)")
      .eq("store_id", activeStore.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (e) return setError(humanError(e));
    setList((data ?? []) as never);
  }, [activeStore]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!activeStore) return;
    setBusy(true);
    const { data, error: err } = await supabase().rpc("create_inventory", {
      p_store: activeStore.id,
      p_name: name.trim() || `Inventaire du ${formatDate(new Date())}`,
      p_category: category || undefined,
    });
    setBusy(false);
    if (err) return toast(humanError(err), "error");
    router.push(`/app/stock/inventaire/?id=${(data as Inventory).id}`);
  }

  const draft = list?.find((i) => i.status === "draft");

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href="/app/stock/" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Retour au stock">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Inventaires</h1>
        </div>
        <StoreSwitcher />
      </div>

      {error && (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      {canRun && !draft && list && (
        <Card className="mb-4">
          <CardHeader
            title="Nouvel inventaire"
            description="Comptez physiquement les articles. À la validation, chaque écart devient un mouvement « inventaire » tracé. Les produits non comptés ne sont pas modifiés."
            icon={<ClipboardList className="h-5 w-5" />}
          />
          <form onSubmit={create} className="grid gap-3 p-4 sm:grid-cols-[1fr_220px_auto] sm:items-end sm:p-5">
            <Input label="Nom" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={`Inventaire du ${formatDate(new Date())}`} />
            <Select label="Périmètre" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Tous les produits</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  Catégorie : {c.name}
                </option>
              ))}
            </Select>
            <Button type="submit" loading={busy} icon={<Plus className="h-4 w-4" />}>
              Démarrer
            </Button>
          </form>
        </Card>
      )}

      {draft && (
        <div className="mb-4">
          <Alert
            tone="info"
            title="Un inventaire est en cours dans ce magasin"
            action={
              <Button size="sm" onClick={() => router.push(`/app/stock/inventaire/?id=${draft.id}`)}>
                Continuer
              </Button>
            }
          >
            {draft.name} — démarré le {formatDateTime(draft.created_at)}.
          </Alert>
        </div>
      )}

      <Card>
        <CardHeader title="Historique" />
        {!list ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState icon={<ClipboardList className="h-6 w-6" />} title="Aucun inventaire" description="Faites un premier inventaire pour partir de quantités justes." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map((i) => (
              <li key={i.id}>
                <Link href={`/app/stock/inventaire/?id=${i.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{i.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatDateTime(i.created_at)} · {(i.created_by && names.get(i.created_by)) || "un membre"}
                      {i.category_id && ` · ${categoryById.get(i.category_id)?.name ?? "catégorie"}`} · {i.inventory_lines?.[0]?.count ?? 0} produit(s) compté(s)
                    </p>
                  </div>
                  <Badge tone={INVENTORY_STATUS[i.status]?.tone}>{INVENTORY_STATUS[i.status]?.label ?? i.status}</Badge>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
