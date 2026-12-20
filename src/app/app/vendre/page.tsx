"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CloudOff, Minus, Plus, ScanBarcode, Search, ShoppingCart, Trash2, User, Wallet, X } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useAuth, useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner, cn } from "@/components/ui";
import { ProductThumb, StoreSwitcher } from "@/components/stock-ui";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { CustomerModal, LastSaleModal, OpenSessionCard, PaymentModal, type PickedCustomer } from "@/components/sales/pos-parts";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { useOnline } from "@/lib/hooks";
import { formatXAF } from "@/lib/format";
import { formatQty, parseQty, type Product } from "@/lib/stock";
import { cartTotals, lineTotal, type CartLine, type CashSession, type PaymentInput, type ReceiptData, type SalePayload } from "@/lib/sales";
import { cacheSession, loadOpenSession, useSaleCatalog } from "@/lib/offline/catalog";
import { enqueueSale, syncOutbox, useOutbox } from "@/lib/offline/outbox";

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Champ numérique qui conserve la saisie en cours (« 1, » avant « 1,5 »). */
function NumField({ value, onValue, label, className, placeholder }: { value: number; onValue: (n: number) => void; label: string; className: string; placeholder?: string }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === 0 && placeholder ? "" : String(value).replace(".", ","));
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className={className}
      placeholder={placeholder}
      value={shown}
      onChange={(e) => {
        setText(e.target.value);
        const v = e.target.value.trim() === "" ? 0 : parseQty(e.target.value);
        onValue(v === null ? NaN : v);
      }}
      onBlur={() => setText(null)}
    />
  );
}

export default function VendrePage() {
  const { company, activeStore, can, writable, fromCache } = useCompany();
  const { user } = useAuth();
  const toast = useToast();
  const online = useOnline();
  const storeId = activeStore?.id;
  const { catalog, source, error: catalogError, refresh } = useSaleCatalog(company.id, storeId);
  const outbox = useOutbox(user?.id);

  /* ------------------------------------------------ Session de caisse */
  const [session, setSession] = useState<CashSession | null | undefined>(undefined);
  const [sessionOffline, setSessionOffline] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  const loadSession = useCallback(async () => {
    if (!user || !storeId) return;
    try {
      const r = await loadOpenSession(user.id, storeId);
      setSession(r.session);
      setSessionOffline(r.offline);
      setSessionError(null);
    } catch (e) {
      setSession(null);
      setSessionOffline(true);
      setSessionError(humanError(e));
    }
  }, [user, storeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSession();
    window.addEventListener("online", loadSession);
    return () => window.removeEventListener("online", loadSession);
  }, [loadSession]);

  async function openSession(amount: number) {
    if (!storeId || !user) return;
    setOpening(true);
    const { data, error } = await supabase().rpc("open_cash_session", { p_store: storeId, p_opening: amount });
    setOpening(false);
    if (error || !data) return toast(humanError(error), "error");
    await cacheSession(user.id, storeId, data as CashSession);
    setSession(data as CashSession);
    setSessionOffline(false);
    toast("Caisse ouverte.");
  }

  /* --------------------------------------------- Stock (serveur − ventes en attente) */
  const pendingOut = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of outbox.entries) {
      if (e.storeId !== storeId) continue;
      for (const l of e.receipt.lines) m.set(l.productId, (m.get(l.productId) ?? 0) + l.baseQuantity);
    }
    return m;
  }, [outbox.entries, storeId]);
  const available = useCallback(
    (productId: string) => {
      const base = catalog?.levels[productId];
      if (base === undefined) return undefined;
      return base - (pendingOut.get(productId) ?? 0);
    },
    [catalog, pendingOut],
  );

  // Ventes envoyées : on recharge le stock du serveur.
  const prevCount = useRef(outbox.entries.length);
  useEffect(() => {
    if (outbox.entries.length < prevCount.current && online) refresh();
    prevCount.current = outbox.entries.length;
  }, [outbox.entries.length, online, refresh]);

  const unitById = useMemo(() => new Map((catalog?.units ?? []).map((u) => [u.id, u])), [catalog]);
  const packsByProduct = useMemo(() => {
    const m = new Map<string, NonNullable<typeof catalog>["productUnits"]>();
    for (const pu of catalog?.productUnits ?? []) m.set(pu.product_id, [...(m.get(pu.product_id) ?? []), pu]);
    return m;
  }, [catalog]);

  /* ------------------------------------------------------------- Panier */
  const [cart, setCart] = useState<CartLine[]>([]);
  const [globalDiscount, setGlobalDiscount] = useState("");
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [localCustomers, setLocalCustomers] = useState<PickedCustomer[]>([]);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [lastSale, setLastSale] = useState<{ id: string; receipt: ReceiptData } | null>(null);
  const [q, setQ] = useState("");
  const [scan, setScan] = useState(false);

  const canPrice = can("price.edit");
  const canDiscount = can("discount.grant");

  const priceFor = useCallback(
    (p: Product, unitId: string): { factor: number; catalog: number | null } | null => {
      if (unitId === p.unit_id) return { factor: 1, catalog: p.sale_price === null ? null : Number(p.sale_price) };
      const pu = packsByProduct.get(p.id)?.find((x) => x.unit_id === unitId);
      if (!pu) return null;
      const factor = Number(pu.factor);
      const catalogPrice = pu.sale_price !== null ? Number(pu.sale_price) : p.sale_price !== null ? Math.round(Number(p.sale_price) * factor) : null;
      return { factor, catalog: catalogPrice };
    },
    [packsByProduct],
  );

  const addProduct = useCallback(
    (p: Product, unitId: string | null) => {
      const uid = unitId ?? p.unit_id;
      const pr = priceFor(p, uid);
      if (!pr) return toast("Conditionnement non configuré pour cet article.", "error");
      if (pr.catalog === null && !canPrice) return toast(`« ${p.name} » n'a pas de prix de vente. Demandez à un responsable de le renseigner.`, "warning");
      const unit = unitById.get(uid);
      setCart((c) => {
        const existing = c.find((l) => l.productId === p.id && l.unitId === uid);
        if (existing) return c.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l));
        return [
          ...c,
          {
            key: crypto.randomUUID(),
            productId: p.id,
            productName: p.name,
            unitId: uid,
            unitSymbol: unit?.symbol ?? "",
            unitName: unit?.name ?? "",
            factor: pr.factor,
            allowDecimal: unit?.allow_decimal ?? false,
            quantity: 1,
            catalogPrice: pr.catalog,
            unitPrice: pr.catalog ?? 0,
            discount: 0,
          },
        ];
      });
      setQ("");
    },
    [priceFor, unitById, canPrice, toast],
  );

  const changeUnit = (line: CartLine, unitId: string) => {
    const p = catalog?.products.find((x) => x.id === line.productId);
    if (!p) return;
    const pr = priceFor(p, unitId);
    if (!pr) return;
    const unit = unitById.get(unitId);
    setCart((c) =>
      c.map((l) =>
        l.key === line.key
          ? { ...l, unitId, unitSymbol: unit?.symbol ?? "", unitName: unit?.name ?? "", factor: pr.factor, allowDecimal: unit?.allow_decimal ?? false, catalogPrice: pr.catalog, unitPrice: pr.catalog ?? 0, discount: 0 }
          : l,
      ),
    );
  };

  const patchLine = (key: string, patch: Partial<CartLine>) => setCart((c) => c.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  /* ----------------------------------------------------------- Recherche */
  const results = useMemo(() => {
    const products = catalog?.products ?? [];
    const nq = normalize(q.trim());
    if (!nq) return products.slice(0, 24);
    return products.filter((p) => [p.name, p.sku, p.barcode, p.brand].some((v) => v && normalize(v).includes(nq))).slice(0, 40);
  }, [catalog, q]);

  const findCode = useCallback(
    (code: string): { product: Product; unitId: string | null } | null => {
      const c = code.trim();
      if (!catalog || !c) return null;
      const p = catalog.products.find((x) => x.barcode === c);
      if (p) return { product: p, unitId: null };
      const pu = catalog.productUnits.find((x) => x.barcode === c);
      const pp = pu && catalog.products.find((x) => x.id === pu.product_id);
      return pp && pu ? { product: pp, unitId: pu.unit_id } : null;
    },
    [catalog],
  );

  const onScan = useCallback(
    (code: string) => {
      setScan(false);
      const hit = findCode(code);
      if (hit) addProduct(hit.product, hit.unitId);
      else toast(`Aucun article actif avec le code ${code}.`, "warning");
    },
    [findCode, addProduct, toast],
  );

  /* -------------------------------------------------------------- Totaux */
  const discountValue = globalDiscount.trim() === "" ? 0 : (parseQty(globalDiscount) ?? NaN);
  const totals = cartTotals(cart, Number.isFinite(discountValue) ? discountValue : 0);
  const lineIssues = cart.map((l) => {
    if (!(l.quantity > 0)) return "Quantité invalide";
    if (!l.allowDecimal && !Number.isInteger(l.quantity)) return `L'unité « ${l.unitName} » ne se fractionne pas`;
    if (!(l.unitPrice >= 0)) return "Prix invalide";
    if (!(l.discount >= 0) || l.discount > l.quantity * l.unitPrice) return "Remise invalide";
    return null;
  });
  const stockWarnings = cart.filter((l) => {
    const a = available(l.productId);
    const inCart = cart.filter((x) => x.productId === l.productId).reduce((s, x) => s + x.quantity * x.factor, 0);
    return a !== undefined && inCart > a;
  }).length;
  const discountError = !Number.isFinite(discountValue) || discountValue < 0 || discountValue > totals.subtotal;
  const cartValid = cart.length > 0 && lineIssues.every((x) => x === null) && !discountError;

  const allCustomers = useMemo<PickedCustomer[]>(() => {
    const server = (catalog?.customers ?? []).map((c) => ({ id: c.id, name: c.name, phone: c.phone, isNew: false }));
    const known = new Set(server.map((c) => c.id));
    return [...localCustomers.filter((c) => !known.has(c.id)), ...server];
  }, [catalog, localCustomers]);

  /* ---------------------------------------------------------- Validation */
  async function confirmSale(payments: PaymentInput[], cashGiven: number | null, note: string | null) {
    if (!session || !storeId || !user || !activeStore) return;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const cashAmount = payments.find((p) => p.method === "cash")?.amount ?? 0;
    const payload: SalePayload = {
      id,
      store_id: storeId,
      cash_session_id: session.id,
      customer_id: customer && !customer.isNew ? customer.id : null,
      new_customer: customer?.isNew ? { id: customer.id, name: customer.name, phone: customer.phone } : null,
      items: cart.map((l) => ({
        product_id: l.productId,
        unit_id: l.unitId,
        quantity: l.quantity,
        unit_price: l.unitPrice,
        catalog_price: l.catalogPrice,
        discount: l.discount,
      })),
      discount: discountValue || 0,
      payments,
      note,
      created_at: now,
    };
    const receipt: ReceiptData = {
      companyName: company.name,
      companyPhone: company.phone,
      companyAddress: activeStore.address ?? company.address,
      companyCity: activeStore.city ?? company.city,
      companyNiu: company.niu,
      logoPath: company.logo_path,
      footer: company.receipt_footer,
      storeName: activeStore.name,
      sellerName: ((user.user_metadata as { full_name?: string })?.full_name ?? null) || null,
      customerName: customer?.name ?? null,
      customerPhone: customer?.phone ?? null,
      lines: cart.map((l) => ({
        productId: l.productId,
        name: l.unitId && l.factor !== 1 ? `${l.productName} (${l.unitName})` : l.productName,
        unitSymbol: l.unitSymbol,
        quantity: l.quantity,
        baseQuantity: l.quantity * l.factor,
        unitPrice: l.unitPrice,
        discount: l.discount,
        total: lineTotal(l),
      })),
      subtotal: totals.subtotal,
      discount: discountValue || 0,
      total: totals.total,
      payments,
      cashGiven,
      change: cashGiven !== null ? cashGiven - cashAmount : null,
      createdAt: now,
      note,
    };
    try {
      await enqueueSale({ id, userId: user.id, companyId: company.id, storeId, payload, receipt, createdAt: now });
    } catch (e) {
      toast(`La vente n'a pas pu être enregistrée sur l'appareil : ${humanError(e)}`, "error");
      return;
    }
    if (customer?.isNew) setLocalCustomers((l) => (l.some((c) => c.id === customer.id) ? l : [customer, ...l]));
    setCart([]);
    setGlobalDiscount("");
    setCustomer(null);
    setPayOpen(false);
    setLastSale({ id, receipt });
    syncOutbox()
      .then(() => syncOutbox())
      .catch(() => undefined);
  }

  /* ------------------------------------------------------------- Rendu */
  if (!can("sale.create")) {
    return (
      <>
        <PageHeader title="Vendre" />
        <Alert tone="warning">Votre rôle ne permet pas d&apos;enregistrer des ventes.</Alert>
      </>
    );
  }
  if (!activeStore) {
    return (
      <>
        <PageHeader title="Vendre" />
        <Alert tone="warning">Aucun magasin actif ne vous est attribué.</Alert>
      </>
    );
  }

  const header = (
    <PageHeader
      title="Vendre"
      description={
        <span className="flex flex-wrap items-center gap-2">
          <StoreSwitcher />
          {session && (
            <Link href="/app/caisse/" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline dark:text-brand-300">
              <Wallet className="h-4 w-4" /> Caisse ouverte
            </Link>
          )}
          {outbox.pending + outbox.errors > 0 && (
            <Link href="/app/ventes/">
              <Badge tone={outbox.errors ? "danger" : "warning"}>
                <CloudOff className="h-3 w-3" /> {outbox.pending + outbox.errors} vente{outbox.pending + outbox.errors > 1 ? "s" : ""} à synchroniser
              </Badge>
            </Link>
          )}
        </span>
      }
    />
  );

  if (session === undefined || (!catalog && !catalogError)) {
    return (
      <>
        {header}
        <Spinner />
      </>
    );
  }

  if (!writable) {
    return (
      <>
        {header}
        <Alert tone="danger" title="Ventes bloquées">
          L&apos;abonnement de la boutique est inactif : la consultation reste possible, les nouvelles ventes sont bloquées.{" "}
          <Link href="/app/abonnement/" className="font-semibold underline">
            Voir l&apos;abonnement
          </Link>
        </Alert>
      </>
    );
  }

  if (!session) {
    return (
      <>
        {header}
        {sessionError && !sessionOffline && (
          <div className="mb-3">
            <Alert tone="danger">{sessionError}</Alert>
          </div>
        )}
        <OpenSessionCard onOpen={openSession} offline={!online} busy={opening} />
      </>
    );
  }

  if (!catalog) {
    return (
      <>
        {header}
        <Alert tone="danger" title="Catalogue indisponible">
          {catalogError} Ouvrez cette page une première fois avec Internet pour pouvoir vendre ensuite hors ligne.
        </Alert>
      </>
    );
  }

  return (
    <>
      {header}
      {(source === "cache" || fromCache || sessionOffline) && (
        <div className="mb-3">
          <Alert tone="warning" title="Mode hors ligne">
            Articles, prix et stock affichés tels qu&apos;enregistrés sur l&apos;appareil{catalog.savedAt ? ` (${new Date(catalog.savedAt).toLocaleString("fr-FR")})` : ""}. Les ventes
            sont conservées et envoyées automatiquement au retour de la connexion.
          </Alert>
        </div>
      )}

      <div className="grid gap-4 pb-24 lg:grid-cols-5 lg:pb-0">
        {/* Recherche d'articles */}
        <section className="space-y-3 lg:col-span-3">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Rechercher un article</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  // Lecteur de code-barres USB : code complet puis Entrée
                  if (e.key === "Enter" && q.trim()) {
                    e.preventDefault();
                    const hit = findCode(q);
                    if (hit) addProduct(hit.product, hit.unitId);
                    else if (results.length === 1) addProduct(results[0], null);
                    else toast("Plusieurs articles correspondent : touchez celui à vendre.", "warning");
                  }
                }}
                placeholder="Nom, référence ou code-barres…"
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-base focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <Button type="button" variant="secondary" size="lg" onClick={() => setScan(true)} aria-label="Scanner un code-barres">
              <ScanBarcode className="h-5 w-5" />
            </Button>
          </div>

          {catalog.products.length === 0 ? (
            <Card>
              <EmptyState title="Aucun article actif" description="Créez vos produits avant de vendre." />
            </Card>
          ) : results.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Aucun article ne correspond.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {results.map((p) => {
                const a = available(p.id);
                const unit = unitById.get(p.unit_id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => addProduct(p, null)}
                      className="card flex w-full items-center gap-3 p-2.5 text-left transition hover:border-brand-300 active:scale-[0.99]"
                      aria-label={`Ajouter ${p.name}`}
                    >
                      <ProductThumb path={p.photo_path} name={p.name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{p.name}</span>
                        <span className="block text-sm font-bold text-brand-700 dark:text-brand-300">
                          {p.sale_price !== null ? formatXAF(Number(p.sale_price)) : "Prix non défini"}
                          <span className="font-normal text-slate-500"> / {unit?.symbol}</span>
                        </span>
                      </span>
                      <span className={cn("shrink-0 text-xs font-semibold", a === undefined ? "text-slate-400" : a <= 0 ? "text-red-600" : "text-slate-500")}>
                        {a === undefined ? "—" : `${formatQty(a)} ${unit?.symbol ?? ""}`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Panier */}
        <section className="lg:col-span-2">
          <Card className="lg:sticky lg:top-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 font-semibold">
                <ShoppingCart className="h-5 w-5 text-brand-600" /> Panier
                {cart.length > 0 && <Badge tone="brand">{cart.length}</Badge>}
              </h2>
              {cart.length > 0 && (
                <button type="button" onClick={() => setCart([])} className="text-xs font-medium text-slate-500 hover:text-red-600">
                  Vider
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCustomerOpen(true)}
              className="flex w-full items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-left text-sm hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
            >
              <User className="h-4 w-4 text-slate-400" />
              <span className="flex-1">{customer ? <strong>{customer.name}</strong> : <span className="text-slate-500">Client de passage (toucher pour choisir)</span>}</span>
              {customer && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label="Retirer le client"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCustomer(null);
                  }}
                  className="rounded p-1 text-slate-400 hover:text-red-600"
                >
                  <X className="h-4 w-4" />
                </span>
              )}
            </button>

            {cart.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">Touchez un article ou scannez son code-barres.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {cart.map((l, i) => {
                  const p = catalog.products.find((x) => x.id === l.productId);
                  const packs = packsByProduct.get(l.productId) ?? [];
                  const a = available(l.productId);
                  return (
                    <li key={l.key} className="space-y-2 px-4 py-3" data-testid="cart-line">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold">{l.productName}</p>
                        <button type="button" onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))} className="rounded p-1 text-slate-400 hover:text-red-600" aria-label={`Retirer ${l.productName}`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center rounded-xl border border-slate-300 dark:border-slate-700">
                          <button type="button" className="p-2" aria-label="Diminuer" onClick={() => patchLine(l.key, { quantity: Math.max(l.allowDecimal ? 0.5 : 1, l.quantity - 1) })}>
                            <Minus className="h-4 w-4" />
                          </button>
                          <NumField
                            label={`Quantité ${l.productName}`}
                            className="h-9 w-16 bg-transparent text-center text-sm font-semibold focus:outline-none"
                            value={l.quantity}
                            onValue={(v) => patchLine(l.key, { quantity: v })}
                          />
                          <button type="button" className="p-2" aria-label="Augmenter" onClick={() => patchLine(l.key, { quantity: l.quantity + 1 })}>
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                        {packs.length > 0 && p ? (
                          <select
                            aria-label={`Unité ${l.productName}`}
                            value={l.unitId}
                            onChange={(e) => changeUnit(l, e.target.value)}
                            className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                          >
                            <option value={p.unit_id}>{unitById.get(p.unit_id)?.name}</option>
                            {packs.map((pu) => (
                              <option key={pu.unit_id} value={pu.unit_id}>
                                {unitById.get(pu.unit_id)?.name} ({formatQty(Number(pu.factor))} {unitById.get(p.unit_id)?.symbol})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-sm text-slate-500">{l.unitSymbol}</span>
                        )}
                        <span className="ml-auto text-sm font-bold tabular-nums">{formatXAF(lineTotal(l))}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {canPrice ? (
                          <label className="flex items-center gap-1">
                            Prix
                            <NumField
                              label={`Prix ${l.productName}`}
                              className="h-8 w-24 rounded-lg border border-slate-300 bg-white px-2 text-right text-sm dark:border-slate-700 dark:bg-slate-900"
                              value={l.unitPrice}
                              onValue={(v) => patchLine(l.key, { unitPrice: v })}
                            />
                          </label>
                        ) : (
                          <span>{formatXAF(l.unitPrice)} / {l.unitSymbol}</span>
                        )}
                        {canDiscount && (
                          <label className="flex items-center gap-1">
                            Remise
                            <NumField
                              label={`Remise ${l.productName}`}
                              className="h-8 w-20 rounded-lg border border-slate-300 bg-white px-2 text-right text-sm dark:border-slate-700 dark:bg-slate-900"
                              value={l.discount}
                              placeholder="0"
                              onValue={(v) => patchLine(l.key, { discount: v })}
                            />
                          </label>
                        )}
                        {l.catalogPrice !== null && l.unitPrice !== l.catalogPrice && <Badge tone="info">Prix modifié</Badge>}
                        {a !== undefined && l.quantity * l.factor > a && <Badge tone="warning">Stock enregistré : {formatQty(a)}</Badge>}
                      </div>
                      {lineIssues[i] && <p className="text-xs font-medium text-red-600">{lineIssues[i]}</p>}
                    </li>
                  );
                })}
              </ul>
            )}

            {cart.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 px-4 py-3 text-sm dark:border-slate-800">
                {canDiscount && (
                  <label className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Remise globale (FCFA)</span>
                    <input
                      aria-label="Remise globale"
                      inputMode="numeric"
                      className={cn("h-9 w-28 rounded-lg border bg-white px-2 text-right dark:bg-slate-900", discountError ? "border-red-500" : "border-slate-300 dark:border-slate-700")}
                      value={globalDiscount}
                      placeholder="0"
                      onChange={(e) => setGlobalDiscount(e.target.value)}
                    />
                  </label>
                )}
                {(totals.lineDiscounts > 0 || (discountValue || 0) > 0) && (
                  <div className="flex justify-between text-slate-500">
                    <span>Remises</span>
                    <span>−{formatXAF(totals.lineDiscounts + (Number.isFinite(discountValue) ? discountValue : 0))}</span>
                  </div>
                )}
                <div className="flex justify-between text-lg font-bold">
                  <span>Total</span>
                  <span data-testid="cart-total">{formatXAF(totals.total)}</span>
                </div>
                <Button block size="lg" variant="success" className="hidden lg:inline-flex" disabled={!cartValid} onClick={() => setPayOpen(true)}>
                  Encaisser {formatXAF(totals.total)}
                </Button>
              </div>
            )}
          </Card>
        </section>
      </div>

      {/* Barre d'encaissement mobile, au-dessus des onglets */}
      {cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-slate-200 bg-white/95 p-3 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/95" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
          <Button block size="lg" variant="success" disabled={!cartValid} onClick={() => setPayOpen(true)}>
            Encaisser {formatXAF(totals.total)}
          </Button>
        </div>
      )}

      <BarcodeScanner open={scan} onClose={() => setScan(false)} onDetected={onScan} />
      <CustomerModal
        open={customerOpen}
        onClose={() => setCustomerOpen(false)}
        customers={allCustomers}
        canCreate={can("customer.manage") || can("sale.create")}
        onPick={(c) => {
          setCustomer(c);
          setCustomerOpen(false);
        }}
      />
      <PaymentModal
        open={payOpen && !customerOpen}
        onClose={() => setPayOpen(false)}
        total={totals.total}
        customer={customer}
        onPickCustomer={() => setCustomerOpen(true)}
        onConfirm={confirmSale}
        stockWarnings={stockWarnings}
      />
      <LastSaleModal sale={lastSale} onClose={() => setLastSale(null)} />
    </>
  );
}
