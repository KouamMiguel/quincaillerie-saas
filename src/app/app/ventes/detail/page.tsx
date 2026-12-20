"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Ban, Check, X } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, CardHeader, Modal, PageHeader, Spinner, Textarea } from "@/components/ui";
import { ReceiptActions } from "@/components/sales/receipt";
import { useMemberNames } from "@/components/movement-list";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { useQueryParam } from "@/lib/hooks";
import { formatDateTime, formatXAF } from "@/lib/format";
import { formatQty } from "@/lib/stock";
import { ANOMALY_LABEL, PAYMENT_LABEL, PAYMENT_STATUS, type PaymentMethod, type ReceiptData, type Sale, type SaleItem, type SalePayment } from "@/lib/sales";

type Full = Sale & { sale_items: SaleItem[]; sale_payments: SalePayment[]; customers: { name: string; phone: string | null } | null; stores: { name: string; address: string | null; city: string | null } | null };

export default function VenteDetailPage() {
  const id = useQueryParam("id");
  const { company, can, writable } = useCompany();
  const toast = useToast();
  const names = useMemberNames();
  const [sale, setSale] = useState<Full | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reject, setReject] = useState<SalePayment | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const { data, error: e } = await supabase()
      .from("sales")
      .select("*, sale_items(*), sale_payments(*), customers(name, phone), stores(name, address, city)")
      .eq("id", id)
      .maybeSingle();
    if (e) setError(humanError(e));
    setSale((data as Full | null) ?? null);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function confirmPayment(p: SalePayment) {
    setBusy(p.id);
    const { error: e } = await supabase().rpc("check_sale_payment", { p_payment: p.id, p_confirm: true });
    setBusy(null);
    if (e) return toast(humanError(e), "error");
    toast("Paiement confirmé.");
    load();
  }

  if (!id) return <Alert tone="danger">Vente introuvable.</Alert>;
  if (sale === undefined) return <Spinner />;
  if (!sale)
    return (
      <>
        <PageHeader title="Vente" />
        <Alert tone="danger">{error ?? "Vente introuvable ou non autorisée."}</Alert>
      </>
    );

  const items = [...sale.sale_items].sort((a, b) => a.position - b.position);
  const receipt: ReceiptData = {
    companyName: company.name,
    companyPhone: company.phone,
    companyAddress: sale.stores?.address ?? company.address,
    companyCity: sale.stores?.city ?? company.city,
    companyNiu: company.niu,
    logoPath: company.logo_path,
    footer: company.receipt_footer,
    storeName: sale.stores?.name ?? "",
    sellerName: names.get(sale.seller_id) ?? null,
    customerName: sale.customers?.name ?? null,
    customerPhone: sale.customers?.phone ?? null,
    lines: items.map((l) => ({
      productId: l.product_id,
      name: Number(l.unit_factor) !== 1 ? `${l.product_name} (${l.unit_symbol})` : l.product_name,
      unitSymbol: l.unit_symbol,
      quantity: Number(l.quantity),
      baseQuantity: Number(l.base_quantity),
      unitPrice: Number(l.unit_price),
      discount: Number(l.discount),
      total: Number(l.line_total),
    })),
    subtotal: Number(sale.subtotal),
    discount: Number(sale.discount_total),
    total: Number(sale.total),
    payments: sale.sale_payments.map((p) => ({ method: p.method as PaymentMethod, amount: Number(p.amount), reference: p.reference ?? undefined })),
    cashGiven: null,
    change: null,
    createdAt: sale.device_created_at ?? sale.created_at,
    note: sale.note,
  };
  const cancelled = sale.status === "cancelled";

  return (
    <>
      <Link href="/app/ventes/" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Ventes
      </Link>
      <PageHeader
        title={`Vente ${sale.number}`}
        description={`${formatDateTime(sale.device_created_at ?? sale.created_at)} · ${names.get(sale.seller_id) ?? "Vendeur"}${sale.stores ? ` · ${sale.stores.name}` : ""}`}
        actions={
          can("sale.cancel") && !cancelled ? (
            <Button variant="danger" onClick={() => setCancelOpen(true)} disabled={!writable} icon={<Ban className="h-4 w-4" />}>
              Annuler la vente
            </Button>
          ) : undefined
        }
      />

      {cancelled && (
        <div className="mb-3">
          <Alert tone="warning" title="Vente annulée">
            Le {formatDateTime(sale.cancelled_at)} par {names.get(sale.cancelled_by ?? "") ?? "un responsable"} : {sale.cancel_reason}. Le stock a été remis et les espèces remboursées
            depuis la caisse.
          </Alert>
        </div>
      )}
      {sale.anomalies.length > 0 && (
        <div className="mb-3">
          <Alert tone="danger" title="Vente signalée pour contrôle">
            <ul className="list-disc pl-4">
              {sale.anomalies.map((a) => (
                <li key={a}>{ANOMALY_LABEL[a] ?? a}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
      {sale.device_created_at && Math.abs(new Date(sale.created_at).getTime() - new Date(sale.device_created_at).getTime()) > 120_000 && (
        <p className="mb-3 text-xs text-slate-500">Vente faite hors ligne, reçue par le serveur le {formatDateTime(sale.created_at)}.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Articles" />
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {items.map((l) => (
                <li key={l.id} className="flex items-start gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{l.product_name}</span>
                    <span className="block text-xs text-slate-500">
                      {formatQty(Number(l.quantity))} {l.unit_symbol} × {formatXAF(Number(l.unit_price))}
                      {Number(l.discount) > 0 && ` − remise ${formatXAF(Number(l.discount))}`}
                      {l.catalog_price !== null && Number(l.catalog_price) !== Number(l.unit_price) && ` (catalogue ${formatXAF(Number(l.catalog_price))})`}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatXAF(Number(l.line_total))}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-1 border-t border-slate-100 px-4 py-3 text-sm dark:border-slate-800">
              {Number(sale.discount_total) > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Remise globale</span>
                  <span>−{formatXAF(Number(sale.discount_total))}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold">
                <span>Total</span>
                <span>{formatXAF(Number(sale.total))}</span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Paiements" description={sale.customers ? `Client : ${sale.customers.name}` : "Client de passage"} />
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {sale.sale_payments.map((p) => {
                const st = PAYMENT_STATUS[p.status] ?? { label: p.status, tone: "neutral" as const };
                return (
                  <li key={p.id} className="space-y-2 px-4 py-3" data-testid="payment-row">
                    <div className="flex items-center gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{PAYMENT_LABEL[p.method] ?? p.method}</span>
                        {p.reference && <span className="block text-xs text-slate-500">Réf. {p.reference}</span>}
                        {p.checked_at && (
                          <span className="block text-xs text-slate-500">
                            Vérifié le {formatDateTime(p.checked_at)} par {names.get(p.checked_by ?? "") ?? "un responsable"}
                            {p.check_note ? ` — ${p.check_note}` : ""}
                          </span>
                        )}
                      </span>
                      <span className="font-semibold tabular-nums">{formatXAF(Number(p.amount))}</span>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                    {p.status === "declared" && can("payment.confirm") && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="success" loading={busy === p.id} disabled={!writable} onClick={() => confirmPayment(p)} icon={<Check className="h-4 w-4" />}>
                          Reçu sur le relevé
                        </Button>
                        <Button size="sm" variant="secondary" disabled={!writable} onClick={() => setReject(p)} icon={<X className="h-4 w-4" />}>
                          Introuvable
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {sale.sale_payments.some((p) => p.status === "declared") && !can("payment.confirm") && (
              <p className="px-4 pb-3 text-xs text-slate-500">Un paiement déclaré doit être vérifié par un responsable sur le relevé de l&apos;opérateur.</p>
            )}
          </Card>
          {sale.note && <p className="text-sm text-slate-600 dark:text-slate-300">Note : {sale.note}</p>}
        </div>

        <Card className="p-4">
          <ReceiptActions data={receipt} number={sale.number} pending={false} />
        </Card>
      </div>

      <CancelModal open={cancelOpen} onClose={() => setCancelOpen(false)} saleId={sale.id} onDone={load} />
      <RejectModal payment={reject} onClose={() => setReject(null)} onDone={load} />
    </>
  );
}

function CancelModal({ open, onClose, saleId, onDone }: { open: boolean; onClose: () => void; saleId: string; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason.trim()) return;
    setBusy(true);
    const { error } = await supabase().rpc("cancel_sale", { p_sale: saleId, p_reason: reason.trim() });
    setBusy(false);
    if (error) return toast(humanError(error), "error");
    toast("Vente annulée : stock remis et remboursement enregistré.");
    onClose();
    onDone();
  }
  return (
    <Modal open={open} onClose={onClose} title="Annuler la vente">
      <form onSubmit={submit} className="space-y-3 text-sm">
        <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
          <li>Les articles reviennent en stock.</li>
          <li>Les espèces sont sorties de votre caisse ouverte comme remboursement.</li>
          <li>Le crédit client est annulé ; les paiements Mobile Money, virements et chèques passent « à rembourser ».</li>
          <li>L&apos;annulation est tracée avec votre nom et le motif. La vente n&apos;est jamais supprimée.</li>
        </ul>
        <Textarea label="Motif" required value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300} />
        <Button type="submit" block variant="danger" loading={busy}>
          Confirmer l&apos;annulation
        </Button>
      </form>
    </Modal>
  );
}

function RejectModal({ payment, onClose, onDone }: { payment: SalePayment | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!payment || !note.trim()) return;
    setBusy(true);
    const { error } = await supabase().rpc("check_sale_payment", { p_payment: payment.id, p_confirm: false, p_note: note.trim() });
    setBusy(false);
    if (error) return toast(humanError(error), "error");
    toast("Paiement rejeté : la vente est signalée.", "warning");
    setNote("");
    onClose();
    onDone();
  }
  return (
    <Modal open={!!payment} onClose={onClose} title="Paiement introuvable sur le relevé">
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Le paiement de {payment ? formatXAF(Number(payment.amount)) : ""} sera marqué « rejeté » et la vente signalée. Le montant reste à récupérer auprès du client.
        </p>
        <Textarea label="Explication" required value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />
        <Button type="submit" block variant="danger" loading={busy}>
          Rejeter le paiement
        </Button>
      </form>
    </Modal>
  );
}
