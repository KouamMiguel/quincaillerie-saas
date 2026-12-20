"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Boxes,
  Camera,
  History,
  ImagePlus,
  Plus,
  ScanBarcode,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, ButtonLink, Card, CardHeader, EmptyState, Input, Select, Spinner, Textarea, cn } from "@/components/ui";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { MovementList, useMemberNames } from "@/components/movement-list";
import { CategoriesModal, StockBadge } from "@/components/stock-ui";
import { supabase, mediaUrl } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDateTime, formatXAF } from "@/lib/format";
import { compressImage, extensionFor } from "@/lib/image";
import { useQueryParam } from "@/lib/hooks";
import { useCatalog } from "@/lib/use-catalog";
import { MEDIA_BUCKET } from "@/config/app";
import { clientId, formatQty, packBreakdown, parseQty, type Product, type ProductUnit, type StockMovement } from "@/lib/stock";

type Form = {
  name: string;
  category_id: string;
  brand: string;
  sku: string;
  barcode: string;
  description: string;
  supplier_name: string;
  location: string;
  unit_id: string;
  purchase_price: string;
  sale_price: string;
  alert_threshold: string;
  min_stock: string;
  max_stock: string;
};
type PackRow = { key: string; id?: string; unit_id: string; factor: string; barcode: string; sale_price: string };

const EMPTY: Form = {
  name: "",
  category_id: "",
  brand: "",
  sku: "",
  barcode: "",
  description: "",
  supplier_name: "",
  location: "",
  unit_id: "",
  purchase_price: "",
  sale_price: "",
  alert_threshold: "",
  min_stock: "",
  max_stock: "",
};

const FIELD_LABEL: Record<string, string> = {
  name: "Nom",
  sku: "Référence",
  barcode: "Code-barres",
  category_id: "Catégorie",
  description: "Description",
  brand: "Marque",
  supplier_name: "Fournisseur",
  unit_id: "Unité",
  purchase_price: "Prix d'achat",
  sale_price: "Prix de vente",
  alert_threshold: "Seuil d'alerte",
  min_stock: "Stock minimum",
  max_stock: "Stock maximum",
  location: "Emplacement",
  photo_path: "Photo",
  status: "Statut",
};
const ACTION_LABEL: Record<string, string> = { create: "Création", update: "Modification", archive: "Archivage", restore: "Réactivation" };

const toStr = (v: number | string | null | undefined) => (v === null || v === undefined ? "" : String(v).replace(".", ","));
const numOrNull = (v: string) => (v.trim() === "" ? null : parseQty(v));
const textOrNull = (v: string) => (v.trim() === "" ? null : v.trim());

export default function ProductSheetPage() {
  const id = useQueryParam("id");
  const barcodeParam = useQueryParam("barcode");
  const router = useRouter();
  const toast = useToast();
  const { company, activeStore, myStores, can, writable } = useCompany();
  const { units, categories, unitById, categoryById, reload: reloadCatalog } = useCatalog(company.id);
  const names = useMemberNames();

  const isNew = !id;
  const canManage = can("product.manage") && writable;
  const canPrice = can("price.edit") && writable;
  const canStock = can("stock.adjust") && writable;

  const [product, setProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [packs, setPacks] = useState<PackRow[]>([]);
  const [initialPacks, setInitialPacks] = useState<ProductUnit[]>([]);
  const [levels, setLevels] = useState<Map<string, number>>(new Map());
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [changes, setChanges] = useState<{ id: number; action: string; actor_id: string | null; changes: unknown; created_at: string }[]>([]);
  const [initialQty, setInitialQty] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof Form | "initial", string>>>({});
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [scanFor, setScanFor] = useState<null | "product" | string>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [tab, setTab] = useState<"moves" | "changes">("moves");
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  // Valeurs par défaut d'une nouvelle fiche
  useEffect(() => {
    if (!isNew) return;
     
    setForm((f) => ({
      ...f,
      unit_id: f.unit_id || units.find((u) => u.name === "Pièce")?.id || units[0]?.id || "",
      barcode: f.barcode || barcodeParam || "",
    }));
  }, [isNew, units, barcodeParam]);

  const load = useCallback(async () => {
    if (!id) return;
    const sb = supabase();
    const [p, pu, lv, mv, ch] = await Promise.all([
      sb.from("products").select("*").eq("id", id).maybeSingle(),
      sb.from("product_units").select("*").eq("product_id", id).order("factor"),
      sb.from("stock_levels").select("store_id, quantity").eq("product_id", id),
      sb.from("stock_movements").select("*").eq("product_id", id).order("created_at", { ascending: false }).limit(50),
      sb.from("product_changes").select("id, action, actor_id, changes, created_at").eq("product_id", id).order("created_at", { ascending: false }).limit(50),
    ]);
    const err = p.error || pu.error || lv.error || mv.error || ch.error;
    setLoading(false);
    if (err) return setLoadError(humanError(err));
    if (!p.data) return setLoadError("Produit introuvable.");
    const d = p.data;
    setProduct(d);
    setForm({
      name: d.name,
      category_id: d.category_id ?? "",
      brand: d.brand ?? "",
      sku: d.sku ?? "",
      barcode: d.barcode ?? "",
      description: d.description ?? "",
      supplier_name: d.supplier_name ?? "",
      location: d.location ?? "",
      unit_id: d.unit_id,
      purchase_price: toStr(d.purchase_price),
      sale_price: toStr(d.sale_price),
      alert_threshold: toStr(d.alert_threshold),
      min_stock: toStr(d.min_stock),
      max_stock: toStr(d.max_stock),
    });
    setInitialPacks(pu.data ?? []);
    setPacks(
      (pu.data ?? []).map((r) => ({ key: r.id, id: r.id, unit_id: r.unit_id, factor: toStr(r.factor), barcode: r.barcode ?? "", sale_price: toStr(r.sale_price) })),
    );
    setLevels(new Map((lv.data ?? []).map((r) => [r.store_id, Number(r.quantity)])));
    setMovements(mv.data ?? []);
    setChanges(ch.data ?? []);
  }, [id]);

  useEffect(() => {
     
    load();
  }, [load]);

  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const baseUnit = unitById.get(form.unit_id);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const hasMovements = movements.length > 0;
  const editable = isNew ? canManage : canManage && product?.status === "active";

  const margin = useMemo(() => {
    const pa = numOrNull(form.purchase_price);
    const pv = numOrNull(form.sale_price);
    if (pa === null || pv === null || pv <= 0) return null;
    return { value: pv - pa, rate: ((pv - pa) / pv) * 100 };
  }, [form.purchase_price, form.sale_price]);

  const storeNames = useMemo(() => new Map(myStores.map((s) => [s.id, s.name])), [myStores]);
  const productNames = useMemo(
    () => (product ? new Map([[product.id, { name: product.name, unitId: product.unit_id }]]) : undefined),
    [product],
  );
  const totalQty = useMemo(() => [...levels.values()].reduce((a, b) => a + b, 0), [levels]);

  /* ------------------------------------------------------------- Photo */
  async function onPhotoChosen(file: File | undefined) {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const blob = await compressImage(file, 1024, 0.8);
      if (isNew) {
        setPhotoBlob(blob);
        setPhotoPreview(URL.createObjectURL(blob));
      } else if (product) {
        const path = await uploadPhoto(product.id, blob);
        const old = product.photo_path;
        const { error } = await supabase().from("products").update({ photo_path: path }).eq("id", product.id);
        if (error) throw error;
        if (old) await supabase().storage.from(MEDIA_BUCKET).remove([old]);
        toast("Photo enregistrée.");
        load();
      }
    } catch (e) {
      toast(humanError(e), "error");
    } finally {
      setPhotoBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (galleryRef.current) galleryRef.current.value = "";
    }
  }

  async function uploadPhoto(productId: string, blob: Blob) {
    const path = `${company.id}/products/${productId}-${Date.now()}.${extensionFor(blob)}`;
    const { error } = await supabase().storage.from(MEDIA_BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
    if (error) throw error;
    return path;
  }

  async function removePhoto() {
    if (isNew) {
      setPhotoBlob(null);
      setPhotoPreview(null);
      return;
    }
    if (!product?.photo_path || !confirm("Retirer la photo de ce produit ?")) return;
    const old = product.photo_path;
    const { error } = await supabase().from("products").update({ photo_path: null }).eq("id", product.id);
    if (error) return toast(humanError(error), "error");
    await supabase().storage.from(MEDIA_BUCKET).remove([old]);
    load();
  }

  /* ------------------------------------------------------- Validation */
  function validate(): boolean {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = "Le nom est obligatoire.";
    if (!form.unit_id) e.unit_id = "Choisissez l'unité de vente de base.";
    for (const k of ["purchase_price", "sale_price", "alert_threshold", "min_stock", "max_stock"] as const) {
      if (form[k].trim() !== "") {
        const n = parseQty(form[k]);
        if (n === null || n < 0) e[k] = "Nombre positif attendu.";
      }
    }
    if (form.barcode.trim() && !/^[0-9A-Za-z.-]{3,64}$/.test(form.barcode.trim())) e.barcode = "Code-barres invalide (chiffres et lettres, 3 à 64).";
    const minS = numOrNull(form.min_stock);
    const maxS = numOrNull(form.max_stock);
    if (minS !== null && maxS !== null && maxS < minS) e.max_stock = "Le maximum doit être supérieur au minimum.";
    if (isNew && initialQty.trim()) {
      const n = parseQty(initialQty);
      if (n === null || n < 0) e.initial = "Quantité invalide.";
      else if (baseUnit && !baseUnit.allow_decimal && !Number.isInteger(n)) e.initial = `L'unité « ${baseUnit.name} » ne se fractionne pas.`;
    }
    setErrors(e);
    const packErr = packs.find((p) => !p.unit_id || !(parseQty(p.factor) ?? 0) || (parseQty(p.factor) ?? 0) <= 0);
    if (packErr) {
      toast("Chaque conditionnement doit avoir une unité et un contenu supérieur à 0.", "error");
      return false;
    }
    const dupUnit = new Set<string>();
    for (const p of packs) {
      if (p.unit_id === form.unit_id) {
        toast("Un conditionnement ne peut pas utiliser l'unité de base.", "error");
        return false;
      }
      if (dupUnit.has(p.unit_id)) {
        toast("Chaque unité de conditionnement ne peut apparaître qu'une fois.", "error");
        return false;
      }
      dupUnit.add(p.unit_id);
    }
    return Object.keys(e).length === 0;
  }

  /* ------------------------------------------------------- Enregistrer */
  async function save(ev: FormEvent) {
    ev.preventDefault();
    if (!validate()) return;
    setSaving(true);
    const sb = supabase();
    try {
      const productId = product?.id ?? crypto.randomUUID();
      const payload = {
        name: form.name.trim(),
        category_id: form.category_id || null,
        brand: textOrNull(form.brand),
        sku: textOrNull(form.sku),
        barcode: textOrNull(form.barcode),
        description: textOrNull(form.description),
        supplier_name: textOrNull(form.supplier_name),
        location: textOrNull(form.location),
        unit_id: form.unit_id,
        alert_threshold: numOrNull(form.alert_threshold),
        min_stock: numOrNull(form.min_stock),
        max_stock: numOrNull(form.max_stock),
        ...(isNew || canPrice ? { purchase_price: numOrNull(form.purchase_price), sale_price: numOrNull(form.sale_price) } : {}),
      };

      if (isNew) {
        let photo_path: string | null = null;
        if (photoBlob) photo_path = await uploadPhoto(productId, photoBlob);
        const { error } = await sb.from("products").insert({ id: productId, company_id: company.id, ...payload, photo_path });
        if (error) {
          if (photo_path) await sb.storage.from(MEDIA_BUCKET).remove([photo_path]);
          throw error;
        }
      } else {
        const { error } = await sb.from("products").update(payload).eq("id", productId);
        if (error) throw error;
      }

      // Conditionnements : suppression, ajout, mise à jour
      const keep = new Set(packs.filter((p) => p.id).map((p) => p.id));
      const removed = initialPacks.filter((p) => !keep.has(p.id));
      if (removed.length) {
        const { error } = await sb.from("product_units").delete().in("id", removed.map((p) => p.id));
        if (error) throw error;
      }
      for (const p of packs) {
        const row = {
          factor: parseQty(p.factor)!,
          barcode: textOrNull(p.barcode),
          ...(isNew || canPrice ? { sale_price: numOrNull(p.sale_price) } : {}),
        };
        if (!p.id) {
          const { error } = await sb.from("product_units").insert({ company_id: company.id, product_id: productId, unit_id: p.unit_id, ...row });
          if (error) throw error;
        } else {
          const before = initialPacks.find((x) => x.id === p.id);
          if (
            before &&
            (Number(before.factor) !== row.factor ||
              (before.barcode ?? null) !== row.barcode ||
              ("sale_price" in row && (before.sale_price === null ? null : Number(before.sale_price)) !== row.sale_price))
          ) {
            const { error } = await sb.from("product_units").update(row).eq("id", p.id);
            if (error) throw error;
          }
        }
      }

      // Stock initial (création uniquement)
      if (isNew && initialQty.trim() && activeStore && canStock) {
        const qty = parseQty(initialQty)!;
        if (qty > 0) {
          const { error } = await sb.rpc("record_stock_movement", {
            p_store: activeStore.id,
            p_product: productId,
            p_type: "initial",
            p_quantity: qty,
            p_client_id: clientId(),
          });
          if (error) {
            toast(`Produit créé, mais le stock initial n'a pas été enregistré : ${humanError(error)}`, "warning");
            router.replace(`/app/produits/fiche/?id=${productId}`);
            return;
          }
        }
      }

      toast(isNew ? "Produit créé." : "Modifications enregistrées.");
      if (isNew) router.replace(`/app/produits/fiche/?id=${productId}`);
      else load();
    } catch (e) {
      const err = e as { code?: string; message?: string };
      if (err.code === "23505" && /sku/i.test(err.message ?? "")) setErrors((x) => ({ ...x, sku: "Cette référence est déjà utilisée." }));
      else if (err.code === "23505") setErrors((x) => ({ ...x, barcode: humanError(e) }));
      toast(humanError(e), "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive() {
    if (!product) return;
    const archiving = product.status === "active";
    if (archiving && !confirm("Archiver ce produit ? Il disparaîtra des listes et ne pourra plus être mouvementé. Son historique est conservé et vous pourrez le réactiver."))
      return;
    const { error } = await supabase().from("products").update({ status: archiving ? "archived" : "active" }).eq("id", product.id);
    if (error) return toast(humanError(error), "error");
    toast(archiving ? "Produit archivé." : "Produit réactivé.");
    load();
  }

  const onScanned = useCallback(
    (code: string) => {
      if (scanFor === "product") setForm((f) => ({ ...f, barcode: code }));
      else if (scanFor) setPacks((ps) => ps.map((p) => (p.key === scanFor ? { ...p, barcode: code } : p)));
      setScanFor(null);
    },
    [scanFor],
  );

  /* ------------------------------------------------------------- Rendu */
  if (loading) return <Spinner />;
  if (loadError)
    return (
      <Alert tone="danger" title="Fiche indisponible" action={<ButtonLink href="/app/produits/" size="sm" variant="secondary">Retour</ButtonLink>}>
        {loadError}
      </Alert>
    );
  if (isNew && !canManage)
    return (
      <Card>
        <EmptyState
          title="Création non autorisée"
          description={writable ? "Votre rôle ne permet pas de créer des produits." : "L'abonnement de la boutique ne permet plus de créer de produits. La consultation reste possible."}
          action={<ButtonLink href="/app/produits/" variant="secondary">Retour aux produits</ButtonLink>}
        />
      </Card>
    );

  const photoUrl = photoPreview ?? mediaUrl(product?.photo_path);
  const availableUnits = (current: string) => units.filter((u) => u.id !== form.unit_id && (u.id === current || !packs.some((p) => p.unit_id === u.id)));

  return (
    <form onSubmit={save} noValidate>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/app/produits/" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Retour aux produits">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">{isNew ? "Nouveau produit" : product?.name}</h1>
          {product?.status === "archived" && <Badge>Archivé</Badge>}
        </div>
        {!isNew && canManage && (
          <Button type="button" variant="ghost" size="sm" icon={product?.status === "active" ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />} onClick={toggleArchive}>
            {product?.status === "active" ? "Archiver" : "Réactiver"}
          </Button>
        )}
      </div>

      {!writable && (
        <div className="mb-4">
          <Alert tone="warning">Abonnement inactif : la fiche est en lecture seule.</Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        {/* ----------------------------------------------- Colonne photo + stock */}
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="relative aspect-square bg-slate-50 dark:bg-slate-800/50">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt={form.name || "Photo du produit"} className="h-full w-full object-cover" />
              ) : (
                <button
                  type="button"
                  disabled={!editable}
                  onClick={() => cameraRef.current?.click()}
                  className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-500 enabled:hover:bg-slate-100 dark:enabled:hover:bg-slate-800"
                >
                  <Camera className="h-10 w-10" />
                  <span className="text-sm font-medium">{editable ? "Prendre le produit en photo" : "Pas de photo"}</span>
                  {editable && <span className="px-6 text-center text-xs">Une photo aide le vendeur à reconnaître l&apos;article au comptoir.</span>}
                </button>
              )}
              {photoBusy && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/70 dark:bg-slate-900/70">
                  <Spinner label="Envoi de la photo…" />
                </div>
              )}
            </div>
            {editable && (
              <div className="flex flex-wrap gap-2 p-3">
                <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhotoChosen(e.target.files?.[0])} />
                <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onPhotoChosen(e.target.files?.[0])} />
                <Button type="button" size="sm" variant="secondary" icon={<Camera className="h-4 w-4" />} onClick={() => cameraRef.current?.click()}>
                  {photoUrl ? "Reprendre" : "Appareil photo"}
                </Button>
                <Button type="button" size="sm" variant="secondary" icon={<ImagePlus className="h-4 w-4" />} onClick={() => galleryRef.current?.click()}>
                  Galerie
                </Button>
                {photoUrl && (
                  <Button type="button" size="sm" variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={removePhoto}>
                    Retirer
                  </Button>
                )}
              </div>
            )}
            <p className="flex items-start gap-2 border-t border-slate-100 px-3 py-2.5 text-xs text-slate-500 dark:border-slate-800">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              La reconnaissance automatique du produit par IA arrive en phase 6. Elle proposera nom et catégorie, toujours à valider par vous, jamais de prix
              ni de quantité.
            </p>
          </Card>

          {!isNew && product && (
            <Card>
              <CardHeader title="Stock" icon={<Boxes className="h-5 w-5" />} description={myStores.length > 1 ? `Total : ${formatQty(totalQty)} ${baseUnit?.symbol ?? ""}` : undefined} />
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {myStores.map((s) => {
                  const q = levels.get(s.id);
                  const pb =
                    q !== undefined && q > 0
                      ? packBreakdown(
                          q,
                          baseUnit,
                          packs.map((p) => ({ unit: unitById.get(p.unit_id), factor: parseQty(p.factor) ?? 0 })),
                        )
                      : null;
                  return (
                    <li key={s.id} className="flex items-center justify-between gap-2 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{s.name}</p>
                        {pb && <p className="text-xs text-slate-500">soit {pb}</p>}
                      </div>
                      <StockBadge qty={q} product={product} unit={baseUnit} />
                    </li>
                  );
                })}
              </ul>
              {canStock && product.status === "active" && (
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-3 dark:border-slate-800">
                  <ButtonLink href={`/app/stock/mouvement/?type=${hasMovements ? "purchase" : "initial"}&product=${product.id}`} size="sm" variant="primary">
                    {hasMovements ? "Entrée" : "Stock initial"}
                  </ButtonLink>
                  <ButtonLink href={`/app/stock/mouvement/?type=damaged&product=${product.id}`} size="sm" variant="secondary">
                    Sortie / perte
                  </ButtonLink>
                  <ButtonLink href={`/app/stock/mouvement/?type=adjustment&product=${product.id}`} size="sm" variant="secondary" className="col-span-2">
                    Autre mouvement
                  </ButtonLink>
                </div>
              )}
            </Card>
          )}
        </div>

        {/* ----------------------------------------------- Formulaire */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="Informations" />
            <fieldset disabled={!editable} className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
              <div className="sm:col-span-2">
                <Input label="Nom du produit" required value={form.name} onChange={set("name")} error={errors.name} maxLength={160} placeholder="Ex. Ciment CPJ 42,5 – sac 50 kg" />
              </div>
              <div className="space-y-1.5">
                <Select label="Catégorie" value={form.category_id} onChange={set("category_id")}>
                  <option value="">Sans catégorie</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                {editable && (
                  <button type="button" className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300" onClick={() => setCatOpen(true)}>
                    Gérer les catégories
                  </button>
                )}
              </div>
              <Input label="Marque" value={form.brand} onChange={set("brand")} maxLength={80} placeholder="Ex. Dangote, Tolma…" />
              <Input label="Référence interne" value={form.sku} onChange={set("sku")} error={errors.sku} maxLength={60} placeholder="Ex. CIM-425" />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor="barcode">
                  Code-barres
                </label>
                <div className="flex gap-2">
                  <Input id="barcode" value={form.barcode} onChange={set("barcode")} error={errors.barcode} inputMode="numeric" maxLength={64} placeholder="Scanner ou saisir" />
                  <Button type="button" variant="secondary" aria-label="Scanner le code-barres" onClick={() => setScanFor("product")}>
                    <ScanBarcode className="h-5 w-5" />
                  </Button>
                </div>
              </div>
              <Input label="Fournisseur principal" value={form.supplier_name} onChange={set("supplier_name")} maxLength={120} hint="Le module Fournisseurs (phase 4) permettra de le lier à une fiche." />
              <Input label="Emplacement" value={form.location} onChange={set("location")} maxLength={80} placeholder="Ex. Rayon B, étagère 3" />
              <div className="sm:col-span-2">
                <Textarea label="Description" value={form.description} onChange={set("description")} maxLength={2000} />
              </div>
            </fieldset>
          </Card>

          <Card>
            <CardHeader title="Prix" description="En FCFA, par unité de base." />
            <fieldset disabled={!editable} className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
              <Input
                label={`Prix d'achat${baseUnit ? ` / ${baseUnit.symbol}` : ""}`}
                inputMode="decimal"
                value={form.purchase_price}
                onChange={set("purchase_price")}
                error={errors.purchase_price}
                disabled={!isNew && !canPrice}
                hint="Mis à jour à chaque réception saisie avec un coût."
              />
              <Input
                label={`Prix de vente${baseUnit ? ` / ${baseUnit.symbol}` : ""}`}
                inputMode="decimal"
                value={form.sale_price}
                onChange={set("sale_price")}
                error={errors.sale_price}
                disabled={!isNew && !canPrice}
              />
              <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
                <p className="text-slate-500">Marge unitaire</p>
                {margin ? (
                  <p className={cn("mt-1 text-lg font-bold tabular-nums", margin.value < 0 ? "text-red-600" : "text-emerald-700 dark:text-emerald-400")}>
                    {formatXAF(margin.value)} <span className="text-sm font-medium">({margin.rate.toFixed(1).replace(".", ",")} %)</span>
                  </p>
                ) : (
                  <p className="mt-1 text-slate-400">Renseignez les deux prix</p>
                )}
              </div>
              {!isNew && !canPrice && <p className="text-xs text-slate-500 sm:col-span-3">Votre rôle ne permet pas de modifier les prix.</p>}
            </fieldset>
          </Card>

          <Card>
            <CardHeader title="Unité et conditionnements" description="Le stock est toujours compté dans l'unité de base. Les conditionnements servent à saisir plus vite (carton, sac, rouleau…)." />
            <fieldset disabled={!editable} className="space-y-4 p-4 sm:p-5">
              <Select
                label="Unité de base"
                required
                value={form.unit_id}
                onChange={set("unit_id")}
                disabled={!editable || hasMovements}
                hint={hasMovements ? "Non modifiable : ce produit a déjà des mouvements de stock." : "L'unité dans laquelle vous comptez et vendez au détail."}
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </Select>

              {packs.length > 0 && (
                <ul className="space-y-3">
                  {packs.map((p) => (
                    <li key={p.key} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                      <div className="flex flex-wrap items-end gap-2">
                        <span className="pb-3 text-sm font-medium">1</span>
                        <div className="w-36">
                          <Select
                            aria-label="Conditionnement"
                            value={p.unit_id}
                            disabled={!editable || !!p.id}
                            onChange={(e) => setPacks((ps) => ps.map((x) => (x.key === p.key ? { ...x, unit_id: e.target.value } : x)))}
                          >
                            <option value="">Choisir…</option>
                            {availableUnits(p.unit_id).map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <span className="pb-3 text-sm font-medium">=</span>
                        <div className="w-28">
                          <Input
                            aria-label="Contenu"
                            inputMode="decimal"
                            value={p.factor}
                            onChange={(e) => setPacks((ps) => ps.map((x) => (x.key === p.key ? { ...x, factor: e.target.value } : x)))}
                            placeholder="12"
                          />
                        </div>
                        <span className="pb-3 text-sm font-medium">{baseUnit?.name.toLowerCase() ?? ""}(s)</span>
                        {editable && (
                          <button
                            type="button"
                            className="mb-1 ml-auto rounded-lg p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                            onClick={() => setPacks((ps) => ps.filter((x) => x.key !== p.key))}
                            aria-label="Supprimer ce conditionnement"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div className="flex gap-2">
                          <Input
                            aria-label="Code-barres du conditionnement"
                            value={p.barcode}
                            inputMode="numeric"
                            onChange={(e) => setPacks((ps) => ps.map((x) => (x.key === p.key ? { ...x, barcode: e.target.value } : x)))}
                            placeholder="Code-barres (facultatif)"
                          />
                          <Button type="button" variant="secondary" aria-label="Scanner" onClick={() => setScanFor(p.key)}>
                            <ScanBarcode className="h-5 w-5" />
                          </Button>
                        </div>
                        <Input
                          aria-label="Prix de vente du conditionnement"
                          inputMode="decimal"
                          value={p.sale_price}
                          disabled={!editable || (!isNew && !canPrice)}
                          onChange={(e) => setPacks((ps) => ps.map((x) => (x.key === p.key ? { ...x, sale_price: e.target.value } : x)))}
                          placeholder="Prix de vente du lot (facultatif)"
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {editable && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Plus className="h-4 w-4" />}
                  onClick={() => setPacks((ps) => [...ps, { key: crypto.randomUUID(), unit_id: "", factor: "", barcode: "", sale_price: "" }])}
                >
                  Ajouter un conditionnement
                </Button>
              )}
            </fieldset>
          </Card>

          <Card>
            <CardHeader title="Alertes de stock" description={`Quantités en ${baseUnit?.name.toLowerCase() ?? "unité de base"}.`} />
            <fieldset disabled={!editable} className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
              <Input label="Seuil d'alerte" inputMode="decimal" value={form.alert_threshold} onChange={set("alert_threshold")} error={errors.alert_threshold} hint="Alerte « stock faible » à partir de cette quantité." />
              <Input label="Stock minimum" inputMode="decimal" value={form.min_stock} onChange={set("min_stock")} error={errors.min_stock} />
              <Input label="Stock maximum (facultatif)" inputMode="decimal" value={form.max_stock} onChange={set("max_stock")} error={errors.max_stock} />
              {isNew && (
                <div className="sm:col-span-3">
                  {canStock && activeStore ? (
                    <Input
                      label={`Stock initial dans « ${activeStore.name} »`}
                      inputMode="decimal"
                      value={initialQty}
                      onChange={(e) => setInitialQty(e.target.value)}
                      error={errors.initial}
                      hint={`Quantité présente aujourd'hui, en ${baseUnit?.name.toLowerCase() ?? "unité de base"}. Laissez vide pour la saisir plus tard.`}
                    />
                  ) : (
                    <p className="text-sm text-slate-500">Le stock initial sera saisi par une personne autorisée à mouvementer le stock.</p>
                  )}
                </div>
              )}
            </fieldset>
          </Card>

          {editable && (
            <div className="sticky bottom-20 z-10 flex justify-end gap-2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur lg:bottom-4 dark:border-slate-700 dark:bg-slate-900/95">
              <ButtonLink href="/app/produits/" variant="ghost">
                Annuler
              </ButtonLink>
              <Button type="submit" loading={saving} variant="accent">
                {isNew ? "Créer le produit" : "Enregistrer"}
              </Button>
            </div>
          )}

          {!isNew && product && (
            <Card>
              <div className="flex gap-1 border-b border-slate-100 p-2 dark:border-slate-800">
                {(
                  [
                    ["moves", "Mouvements de stock", Boxes],
                    ["changes", "Modifications de la fiche", History],
                  ] as const
                ).map(([k, label, Icon]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium",
                      tab === k ? "bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-white" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800",
                    )}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>
              <div className="px-4 sm:px-5">
                {tab === "moves" ? (
                  movements.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">Aucun mouvement pour ce produit.</p>
                  ) : (
                    <MovementList movements={movements} unitById={unitById} productNames={productNames} storeNames={storeNames} onChanged={load} showProduct={false} />
                  )
                ) : changes.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">Aucune modification enregistrée.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {changes.map((c) => (
                      <li key={c.id} className="py-3 text-sm">
                        <p className="font-semibold">
                          {ACTION_LABEL[c.action] ?? c.action}{" "}
                          <span className="font-normal text-slate-500">
                            · {formatDateTime(c.created_at)} · par {(c.actor_id && names.get(c.actor_id)) || "un membre"}
                          </span>
                        </p>
                        {c.action !== "create" && !!c.changes && typeof c.changes === "object" && (
                          <ul className="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                            {Object.entries(c.changes as Record<string, [unknown, unknown]>).map(([k, [a, b]]) => (
                              <li key={k}>
                                {FIELD_LABEL[k] ?? k} : {describe(k, a, unitById, categoryById)} → <strong>{describe(k, b, unitById, categoryById)}</strong>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>

      <BarcodeScanner open={scanFor !== null} onClose={() => setScanFor(null)} onDetected={onScanned} />
      <CategoriesModal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        categories={categories}
        usage={new Map()}
        onChanged={reloadCatalog}
      />
    </form>
  );
}

function describe(
  key: string,
  v: unknown,
  unitById: Map<string, { name: string }>,
  categoryById: Map<string, { name: string }>,
): string {
  if (v === null || v === undefined || v === "") return "vide";
  if (key === "unit_id") return unitById.get(String(v))?.name ?? "?";
  if (key === "category_id") return categoryById.get(String(v))?.name ?? "catégorie supprimée";
  if (key === "photo_path") return "photo";
  if (key === "status") return v === "archived" ? "archivé" : "actif";
  if (key === "purchase_price" || key === "sale_price") return formatXAF(Number(v));
  return String(v);
}
