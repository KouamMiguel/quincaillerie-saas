"use client";

import { useRef, useState, type FormEvent } from "react";
import { Building2, Camera, Plus, Store, Trash2, Pencil } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, CardHeader, Input, Modal, PageHeader, Select, Textarea } from "@/components/ui";
import { mediaUrl, supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { compressImage, extensionFor } from "@/lib/image";
import { MEDIA_BUCKET } from "@/config/app";
import type { Tables } from "@/lib/database.types";

type StoreRow = Tables<"stores">;

export default function ParametresPage() {
  const { company, can, writable, refresh, stores, subscription } = useCompany();
  const toast = useToast();
  const editable = can("company.manage") && writable;

  const [form, setForm] = useState({
    name: company.name,
    phone: company.phone ?? "",
    email: company.email ?? "",
    city: company.city ?? "",
    address: company.address ?? "",
    niu: company.niu ?? "",
    tax_regime: company.tax_regime ?? "",
    receipt_footer: company.receipt_footer ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() === "" ? null : v.trim()]));
    const { error } = await supabase()
      .from("companies")
      .update({ ...clean, name: form.name.trim() })
      .eq("id", company.id);
    setSaving(false);
    if (error) return toast(humanError(error), "error");
    toast("Informations enregistrées.");
    refresh();
  }

  async function uploadLogo(file: File) {
    setUploading(true);
    try {
      const blob = await compressImage(file, 512, 0.85);
      const path = `${company.id}/logo-${Date.now()}.${extensionFor(blob)}`;
      const sb = supabase();
      const { error: upErr } = await sb.storage.from(MEDIA_BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
      if (upErr) throw upErr;
      const { error } = await sb.from("companies").update({ logo_path: path }).eq("id", company.id);
      if (error) throw error;
      if (company.logo_path) await sb.storage.from(MEDIA_BUCKET).remove([company.logo_path]);
      toast("Logo mis à jour.");
      refresh();
    } catch (err) {
      toast(humanError(err), "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeLogo() {
    if (!company.logo_path) return;
    const sb = supabase();
    const { error } = await sb.from("companies").update({ logo_path: null }).eq("id", company.id);
    if (error) return toast(humanError(error), "error");
    await sb.storage.from(MEDIA_BUCKET).remove([company.logo_path]);
    toast("Logo retiré.");
    refresh();
  }

  const logo = mediaUrl(company.logo_path);
  const maxStores = subscription?.plans?.max_stores ?? null;
  const activeStores = stores.filter((s) => s.is_active).length;

  return (
    <>
      <PageHeader title="Paramètres" description="Informations de votre quincaillerie, affichées sur vos reçus et factures." />
      {!can("company.manage") && (
        <div className="mb-4">
          <Alert tone="info">Seuls le propriétaire et les administrateurs peuvent modifier ces informations.</Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Logo" description="Affiché dans l'application et sur les reçus." icon={<Camera className="h-5 w-5" />} />
          <div className="flex flex-col items-center gap-4 p-5">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="Logo de la boutique" className="h-32 w-32 rounded-2xl border border-slate-200 object-cover dark:border-slate-700" />
            ) : (
              <div className="flex h-32 w-32 items-center justify-center rounded-2xl bg-brand-700 text-3xl font-bold text-white">
                {company.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])}
            />
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" icon={<Camera className="h-4 w-4" />} loading={uploading} disabled={!editable} onClick={() => fileRef.current?.click()}>
                {logo ? "Changer" : "Ajouter un logo"}
              </Button>
              {logo && (
                <Button variant="ghost" size="sm" icon={<Trash2 className="h-4 w-4" />} disabled={!editable} onClick={removeLogo}>
                  Retirer
                </Button>
              )}
            </div>
            <p className="text-center text-xs text-slate-500">L&apos;image est compressée sur votre téléphone avant l&apos;envoi pour économiser votre forfait.</p>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Informations de l'entreprise" icon={<Building2 className="h-5 w-5" />} />
          <form onSubmit={save} className="space-y-4 p-5">
            <fieldset disabled={!editable} className="space-y-4">
              <Input label="Nom de la quincaillerie" required minLength={2} value={form.name} onChange={set("name")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Téléphone" type="tel" value={form.phone} onChange={set("phone")} />
                <Input label="Email" type="email" value={form.email} onChange={set("email")} />
                <Input label="Ville" value={form.city} onChange={set("city")} />
                <Input label="Quartier / adresse" value={form.address} onChange={set("address")} />
                <Input label="NIU (numéro d'identifiant unique)" value={form.niu} onChange={set("niu")} hint="Figure sur vos factures. Facultatif." />
                <Select label="Régime fiscal" value={form.tax_regime} onChange={set("tax_regime")} hint="Information déclarative, à confirmer avec votre comptable.">
                  <option value="">— Non renseigné —</option>
                  <option value="impot_liberatoire">Impôt libératoire</option>
                  <option value="simplifie">Régime simplifié</option>
                  <option value="reel">Régime du réel</option>
                </Select>
              </div>
              <Textarea label="Message en bas des reçus" value={form.receipt_footer} onChange={set("receipt_footer")} placeholder="Ex. Merci pour votre confiance. Les marchandises vendues ne sont ni reprises ni échangées." />
            </fieldset>
            <p className="text-xs text-slate-500">Pays : Cameroun · Devise : FCFA (XAF)</p>
            {editable && (
              <div className="flex justify-end">
                <Button type="submit" loading={saving}>
                  Enregistrer
                </Button>
              </div>
            )}
          </form>
        </Card>
      </div>

      <div id="magasins" className="mt-4 scroll-mt-20">
        <StoresCard stores={stores} canManage={can("stores.manage") && writable} maxStores={maxStores} activeStores={activeStores} />
      </div>
    </>
  );
}

function StoresCard({ stores, canManage, maxStores, activeStores }: { stores: StoreRow[]; canManage: boolean; maxStores: number | null; activeStores: number }) {
  const { company, refresh } = useCompany();
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<StoreRow> | null>(null);
  const [saving, setSaving] = useState(false);
  const limitReached = maxStores !== null && activeStores >= maxStores;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const payload = {
      name: (editing.name ?? "").trim(),
      city: editing.city?.trim() || null,
      address: editing.address?.trim() || null,
      phone: editing.phone?.trim() || null,
    };
    const sb = supabase();
    const { error } = editing.id
      ? await sb.from("stores").update(payload).eq("id", editing.id)
      : await sb.from("stores").insert({ ...payload, company_id: company.id });
    setSaving(false);
    if (error) return toast(humanError(error), "error");
    toast(editing.id ? "Point de vente modifié." : "Point de vente ajouté.");
    setEditing(null);
    refresh();
  }

  return (
    <Card>
      <CardHeader
        title="Points de vente"
        description={maxStores ? `${activeStores} sur ${maxStores} inclus dans votre offre` : `${activeStores} actif${activeStores > 1 ? "s" : ""}`}
        icon={<Store className="h-5 w-5" />}
        action={
          canManage && (
            <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} disabled={limitReached} onClick={() => setEditing({ name: "" })}>
              Ajouter
            </Button>
          )
        }
      />
      {limitReached && canManage && (
        <div className="px-5 pt-4">
          <Alert tone="info">Votre offre inclut {maxStores} point{maxStores! > 1 ? "s" : ""} de vente. Passez à l&apos;offre supérieure pour en ajouter.</Alert>
        </div>
      )}
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {stores.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-slate-900 dark:text-white">{s.name}</p>
              <p className="truncate text-sm text-slate-500">{[s.address, s.city, s.phone].filter(Boolean).join(" · ") || "Aucune adresse renseignée"}</p>
            </div>
            {!s.is_active && <Badge>Inactif</Badge>}
            {canManage && (
              <Button size="sm" variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(s)} aria-label={`Modifier ${s.name}`}>
                <span className="hidden sm:inline">Modifier</span>
              </Button>
            )}
          </li>
        ))}
      </ul>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id ? "Modifier le point de vente" : "Nouveau point de vente"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Annuler
            </Button>
            <Button type="submit" form="store-form" loading={saving}>
              Enregistrer
            </Button>
          </>
        }
      >
        <form id="store-form" onSubmit={save} className="space-y-4">
          <Input label="Nom" required value={editing?.name ?? ""} onChange={(e) => setEditing((s) => ({ ...s, name: e.target.value }))} placeholder="Ex. Magasin de Bonabéri" />
          <Input label="Ville" value={editing?.city ?? ""} onChange={(e) => setEditing((s) => ({ ...s, city: e.target.value }))} />
          <Input label="Adresse" value={editing?.address ?? ""} onChange={(e) => setEditing((s) => ({ ...s, address: e.target.value }))} />
          <Input label="Téléphone" type="tel" value={editing?.phone ?? ""} onChange={(e) => setEditing((s) => ({ ...s, phone: e.target.value }))} />
        </form>
      </Modal>
    </Card>
  );
}
