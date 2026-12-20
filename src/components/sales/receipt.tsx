"use client";

import { useState } from "react";
import { MessageCircle, Printer, Share2 } from "lucide-react";
import { Badge, Button, cn } from "../ui";
import { formatDateTime, formatXAF } from "@/lib/format";
import { formatQty } from "@/lib/stock";
import { mediaUrl } from "@/lib/supabase";
import { PAYMENT_LABEL, type ReceiptData } from "@/lib/sales";

export type DocKind = "ticket" | "invoice" | "delivery";

const DOC_TITLE: Record<DocKind, string> = {
  ticket: "Ticket de caisse",
  invoice: "Facture",
  delivery: "Bon de livraison",
};

/** Ticket / facture / bon de livraison d'une vente (même données, mise en page différente). */
export function ReceiptDocument({
  data,
  number,
  pending,
  kind,
  cancelled,
}: {
  data: ReceiptData;
  number: string;
  pending: boolean;
  kind: DocKind;
  cancelled?: boolean;
}) {
  const logo = mediaUrl(data.logoPath);
  const wide = kind !== "ticket";
  const showPrices = kind !== "delivery";
  return (
    <div
      className={cn(
        "print-area mx-auto bg-white p-4 text-[13px] leading-snug text-slate-900",
        wide ? "print-a4 max-w-2xl" : "max-w-[80mm] font-mono",
      )}
      data-testid="receipt"
    >
      <div className={cn("flex gap-3", wide ? "items-start justify-between" : "flex-col items-center text-center")}>
        <div className={cn(!wide && "flex flex-col items-center")}>
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className={cn("mb-1 object-contain", wide ? "h-14" : "h-12")} />
          )}
          <p className="text-base font-bold">{data.companyName}</p>
          {data.storeName && data.storeName !== data.companyName && <p>{data.storeName}</p>}
          {(data.companyAddress || data.companyCity) && <p>{[data.companyAddress, data.companyCity].filter(Boolean).join(", ")}</p>}
          {data.companyPhone && <p>Tél. {data.companyPhone}</p>}
          {data.companyNiu && <p>NIU {data.companyNiu}</p>}
        </div>
        <div className={cn(wide ? "text-right" : "mt-2 text-center")}>
          <p className="font-bold uppercase">{DOC_TITLE[kind]}</p>
          <p>
            N° <strong data-testid="receipt-number">{number}</strong>
          </p>
          <p>{formatDateTime(data.createdAt)}</p>
          {data.sellerName && <p>Vendeur : {data.sellerName}</p>}
        </div>
      </div>

      {pending && (
        <p className="mt-2 border border-dashed border-slate-400 p-1.5 text-center text-[11px]">
          Vente enregistrée sur l&apos;appareil, en attente de synchronisation. Le numéro définitif sera attribué à l&apos;envoi.
        </p>
      )}
      {cancelled && <p className="mt-2 border-2 border-red-600 p-1.5 text-center font-bold text-red-700">VENTE ANNULÉE</p>}

      {data.customerName && (
        <div className={cn("mt-3", wide && "rounded border border-slate-300 p-2")}>
          <p>
            Client : <strong>{data.customerName}</strong>
          </p>
          {data.customerPhone && <p>Tél. {data.customerPhone}</p>}
        </div>
      )}

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="border-y border-slate-400 text-left">
            <th className="py-1 font-semibold">Article</th>
            <th className="py-1 text-right font-semibold">Qté</th>
            {showPrices && wide && <th className="py-1 text-right font-semibold">P.U.</th>}
            {showPrices && <th className="py-1 text-right font-semibold">Montant</th>}
          </tr>
        </thead>
        <tbody>
          {data.lines.map((l, i) => (
            <tr key={i} className="border-b border-dotted border-slate-300 align-top">
              <td className="py-1 pr-2">
                {l.name}
                {showPrices && !wide && (
                  <span className="block text-[11px] text-slate-600">
                    {formatQty(l.quantity)} × {formatXAF(l.unitPrice)}
                  </span>
                )}
                {showPrices && l.discount > 0 && <span className="block text-[11px] text-slate-600">Remise −{formatXAF(l.discount)}</span>}
              </td>
              <td className="py-1 text-right whitespace-nowrap">
                {formatQty(l.quantity)} {l.unitSymbol}
              </td>
              {showPrices && wide && <td className="py-1 text-right whitespace-nowrap">{formatXAF(l.unitPrice)}</td>}
              {showPrices && <td className="py-1 text-right whitespace-nowrap">{formatXAF(l.total)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {showPrices && (
        <div className={cn("mt-2 space-y-0.5", wide && "ml-auto max-w-xs")}>
          {data.discount > 0 && (
            <>
              <Row label="Sous-total" value={formatXAF(data.subtotal)} />
              <Row label="Remise" value={`−${formatXAF(data.discount)}`} />
            </>
          )}
          <Row label="TOTAL" value={formatXAF(data.total)} strong />
          <div className="mt-1 border-t border-slate-300 pt-1">
            {data.payments.map((p, i) => (
              <Row key={i} label={`${PAYMENT_LABEL[p.method] ?? p.method}${p.reference ? ` (${p.reference})` : ""}`} value={formatXAF(p.amount)} />
            ))}
            {data.cashGiven !== null && data.cashGiven > 0 && <Row label="Espèces reçues" value={formatXAF(data.cashGiven)} />}
            {data.change !== null && data.change > 0 && <Row label="Monnaie rendue" value={formatXAF(data.change)} strong />}
          </div>
          {data.payments.some((p) => p.method === "credit") && (
            <p className="mt-1 text-[11px]">Reste dû par le client : {formatXAF(data.payments.filter((p) => p.method === "credit").reduce((s, p) => s + p.amount, 0))}</p>
          )}
        </div>
      )}

      {data.note && <p className="mt-2 text-[12px]">Note : {data.note}</p>}

      {kind === "delivery" && (
        <div className="mt-8 grid grid-cols-2 gap-6 text-center text-[12px]">
          <p className="border-t border-slate-400 pt-1">Signature du magasin</p>
          <p className="border-t border-slate-400 pt-1">Signature du client (reçu conforme)</p>
        </div>
      )}

      <p className="mt-3 text-center text-[11px] text-slate-600">{data.footer || "Merci de votre confiance !"}</p>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "text-[15px] font-bold")}>
      <span>{label}</span>
      <span className="whitespace-nowrap">{value}</span>
    </div>
  );
}

/** Texte du ticket pour WhatsApp / partage. */
export function receiptText(data: ReceiptData, number: string, pending: boolean): string {
  const lines = [
    `*${data.companyName}*`,
    `Ticket N° ${number}${pending ? " (provisoire)" : ""}`,
    formatDateTime(data.createdAt),
    "",
    ...data.lines.map((l) => `${l.name}\n  ${formatQty(l.quantity)} ${l.unitSymbol} × ${formatXAF(l.unitPrice)} = ${formatXAF(l.total)}`),
    "",
    ...(data.discount > 0 ? [`Remise : −${formatXAF(data.discount)}`] : []),
    `*Total : ${formatXAF(data.total)}*`,
    ...data.payments.map((p) => `${PAYMENT_LABEL[p.method] ?? p.method} : ${formatXAF(p.amount)}`),
    "",
    data.footer || "Merci de votre confiance !",
  ];
  return lines.join("\n");
}

/** Numéro WhatsApp international (Cameroun par défaut : 237). */
export function whatsappNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9 && d.startsWith("6")) d = "237" + d;
  return d.length >= 10 ? d : null;
}

export function ReceiptActions({ data, number, pending }: { data: ReceiptData; number: string; pending: boolean }) {
  const [kind, setKind] = useState<DocKind>("ticket");
  const text = receiptText(data, number, pending);
  const wa = whatsappNumber(data.customerPhone);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center gap-2">
        {(["ticket", "invoice", "delivery"] as DocKind[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold",
              kind === k ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
            )}
          >
            {DOC_TITLE[k]}
          </button>
        ))}
        {pending && <Badge tone="warning">Numéro provisoire</Badge>}
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700">
        <ReceiptDocument data={data} number={number} pending={pending} kind={kind} />
      </div>
      <div className="no-print grid grid-cols-3 gap-2">
        <Button type="button" variant="secondary" onClick={() => window.print()} icon={<Printer className="h-4 w-4" />}>
          Imprimer / PDF
        </Button>
        <a
          href={`https://wa.me/${wa ?? ""}?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </a>
        <Button
          type="button"
          variant="secondary"
          disabled={!canShare}
          onClick={() => navigator.share({ title: `Ticket ${number}`, text }).catch(() => undefined)}
          icon={<Share2 className="h-4 w-4" />}
        >
          Partager
        </Button>
      </div>
    </div>
  );
}
