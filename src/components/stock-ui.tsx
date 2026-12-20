"use client";

import { useState } from "react";
import { Package, Pencil, Plus, Store, Trash2 } from "lucide-react";
import { useCompany } from "./company-context";
import { useToast } from "./providers";
import { Badge, Button, Input, Modal, cn } from "./ui";
import { mediaUrl, supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { STATUS_LABEL, STATUS_TONE, formatQty, stockStatus, type Category, type Product, type Unit } from "@/lib/stock";

export function ProductThumb({ path, name, size = "md" }: { path: string | null; name: string; size?: "sm" | "md" | "lg" }) {
  const url = mediaUrl(path);
  const dims = { sm: "h-10 w-10", md: "h-14 w-14", lg: "h-full w-full" }[size];
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name} loading="lazy" className={cn(dims, "shrink-0 rounded-xl bg-slate-100 object-cover dark:bg-slate-800")} />;
  }
  return (
    <div className={cn(dims, "flex shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800")} aria-hidden>
      <Package className={size === "lg" ? "h-10 w-10" : "h-5 w-5"} />
    </div>
  );
}

export function StockBadge({
  qty,
  product,
  unit,
}: {
  qty: number | null | undefined;
  product: Pick<Product, "alert_threshold" | "min_stock">;
  unit?: Unit;
}) {
  const st = stockStatus(qty, product);
  return (
    <Badge tone={STATUS_TONE[st]}>
      {st === "untracked" ? STATUS_LABEL[st] : `${formatQty(qty)} ${unit?.symbol ?? ""}`.trim()}
      {st === "out" && " · rupture"}
      {st === "low" && " · faible"}
    </Badge>
  );
}

/** Sélecteur du magasin de travail (affiché seulement s'il y en a plusieurs). */
export function StoreSwitcher({ className }: { className?: string }) {
  const { myStores, activeStore, setActiveStore } = useCompany();
  if (!activeStore) return null;
  if (myStores.length < 2) {
    return (
      <p className={cn("inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400", className)}>
        <Store className="h-4 w-4" /> {activeStore.name}
      </p>
    );
  }
  return (
    <label className={cn("inline-flex items-center gap-2 text-sm", className)}>
      <Store className="h-4 w-4 text-slate-400" />
      <span className="sr-only">Magasin</span>
      <select
        value={activeStore.id}
        onChange={(e) => setActiveStore(e.target.value)}
        className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm font-medium dark:border-slate-700 dark:bg-slate-900"
      >
        {myStores.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Gestion des catégories (ajout, renommage, suppression). */
export function CategoriesModal({
  open,
  onClose,
  categories,
  usage,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  usage: Map<string, number>;
  onChanged: () => void;
}) {
  const { company, can, writable } = useCompany();
  const toast = useToast();
  const editable = can("product.manage") && writable;
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!name.trim()) return;
    setBusy(true);
    const { error } = await supabase().from("categories").insert({ company_id: company.id, name: name.trim() });
    setBusy(false);
    if (error) return toast(error.code === "23505" ? "Cette catégorie existe déjà." : humanError(error), "error");
    setName("");
    onChanged();
  }
  async function rename() {
    if (!editing || !editing.name.trim()) return;
    setBusy(true);
    const { error } = await supabase().from("categories").update({ name: editing.name.trim() }).eq("id", editing.id);
    setBusy(false);
    if (error) return toast(error.code === "23505" ? "Cette catégorie existe déjà." : humanError(error), "error");
    setEditing(null);
    onChanged();
  }
  async function remove(c: Category) {
    const n = usage.get(c.id) ?? 0;
    const msg = n
      ? `Supprimer « ${c.name} » ? Les ${n} produit(s) concerné(s) resteront dans le catalogue, sans catégorie.`
      : `Supprimer la catégorie « ${c.name} » ?`;
    if (!confirm(msg)) return;
    const { error } = await supabase().from("categories").delete().eq("id", c.id);
    if (error) return toast(humanError(error), "error");
    onChanged();
  }

  return (
    <Modal open={open} onClose={onClose} title="Catégories" description="Regroupez vos articles : visserie, plomberie, électricité, peinture…">
      <div className="space-y-4">
        {editable && (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <div className="flex-1">
              <Input label="Nouvelle catégorie" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Ex. Plomberie" />
            </div>
            <Button type="submit" loading={busy} icon={<Plus className="h-4 w-4" />}>
              Ajouter
            </Button>
          </form>
        )}
        {categories.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Aucune catégorie pour le moment.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-2.5">
                {editing?.id === c.id ? (
                  <form
                    className="flex flex-1 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      rename();
                    }}
                  >
                    <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} maxLength={80} autoFocus />
                    <Button type="submit" size="sm" loading={busy}>
                      OK
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      Annuler
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1 text-sm font-medium">{c.name}</span>
                    <span className="text-xs text-slate-500">{usage.get(c.id) ?? 0} produit(s)</span>
                    {editable && (
                      <>
                        <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setEditing({ id: c.id, name: c.name })} aria-label={`Renommer ${c.name}`}>
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button className="rounded-lg p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950" onClick={() => remove(c)} aria-label={`Supprimer ${c.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/** Recherche d'un article par code-barres (produit ou conditionnement). */
export async function findByBarcode(companyId: string, code: string): Promise<{ productId: string; unitId: string | null } | null> {
  const sb = supabase();
  const { data: p } = await sb.from("products").select("id").eq("company_id", companyId).eq("barcode", code).maybeSingle();
  if (p) return { productId: p.id, unitId: null };
  const { data: pu } = await sb.from("product_units").select("product_id, unit_id").eq("company_id", companyId).eq("barcode", code).maybeSingle();
  if (pu) return { productId: pu.product_id, unitId: pu.unit_id };
  return null;
}
