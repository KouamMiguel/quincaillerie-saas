import type { Tables } from "./database.types";

export type Customer = Tables<"customers">;
export type CashSession = Tables<"cash_sessions">;
export type Sale = Tables<"sales">;
export type SaleItem = Tables<"sale_items">;
export type SalePayment = Tables<"sale_payments">;

export type PaymentMethod = "cash" | "mtn_momo" | "orange_money" | "bank_transfer" | "cheque" | "credit";

export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "mtn_momo", "orange_money", "bank_transfer", "cheque", "credit"];

export const PAYMENT_LABEL: Record<string, string> = {
  cash: "Espèces",
  mtn_momo: "MTN MoMo",
  orange_money: "Orange Money",
  bank_transfer: "Virement",
  cheque: "Chèque",
  credit: "Crédit client",
};

/** Moyens qui exigent une référence (numéro de transaction, de chèque…). */
export const NEEDS_REFERENCE = new Set<string>(["mtn_momo", "orange_money"]);
export const REFERENCE_LABEL: Record<string, string> = {
  mtn_momo: "ID de transaction MoMo",
  orange_money: "ID de transaction Orange Money",
  bank_transfer: "Référence du virement",
  cheque: "Numéro du chèque",
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" | "info" }> = {
  confirmed: { label: "Confirmé", tone: "success" },
  declared: { label: "Déclaré, à vérifier", tone: "warning" },
  rejected: { label: "Rejeté", tone: "danger" },
  cancelled: { label: "Annulé", tone: "neutral" },
  to_refund: { label: "À rembourser", tone: "info" },
};

export const ANOMALY_LABEL: Record<string, string> = {
  price_changed: "Le prix catalogue a changé entre la vente et sa synchronisation",
  stock_negative: "Stock passé en négatif",
  session_closed: "Vente reçue après la clôture de la caisse",
  product_archived: "Article archivé entre-temps",
  payment_rejected: "Paiement déclaré puis rejeté",
};

export const CASH_MOVEMENT_LABEL: Record<string, string> = {
  in: "Entrée d'espèces",
  out: "Sortie d'espèces",
  refund: "Remboursement",
};

/** Arrondi au franc près (le FCFA n'a pas de centimes en pratique). */
export function roundXAF(n: number): number {
  return Math.round(n);
}

/* ------------------------------------------------------------ Panier */
export type CartLine = {
  key: string;
  productId: string;
  productName: string;
  unitId: string;
  unitSymbol: string;
  unitName: string;
  factor: number;
  allowDecimal: boolean;
  quantity: number;
  /** null : l'article n'a pas de prix de vente au catalogue. */
  catalogPrice: number | null;
  unitPrice: number;
  discount: number;
};

export function lineTotal(l: Pick<CartLine, "quantity" | "unitPrice" | "discount">): number {
  return roundXAF(l.quantity * l.unitPrice - l.discount);
}

export function cartTotals(lines: CartLine[], globalDiscount: number) {
  const subtotal = lines.reduce((s, l) => s + lineTotal(l), 0);
  const lineDiscounts = lines.reduce((s, l) => s + l.discount, 0);
  const total = Math.max(0, subtotal - globalDiscount);
  return { subtotal, lineDiscounts, total };
}

/* ------------------------------------------------- Vente hors ligne */
export type PaymentInput = { method: PaymentMethod; amount: number; reference?: string };

/** Corps envoyé à la fonction `record_sale` (recalculé et vérifié par le serveur). */
export type SalePayload = {
  id: string;
  store_id: string;
  cash_session_id: string;
  customer_id: string | null;
  new_customer: { id: string; name: string; phone: string | null } | null;
  items: { product_id: string; unit_id: string; quantity: number; unit_price: number; catalog_price: number | null; discount: number }[];
  discount: number;
  payments: PaymentInput[];
  note: string | null;
  created_at: string;
};

/** Données affichées sur le ticket (copie locale, valable même hors ligne). */
export type ReceiptData = {
  companyName: string;
  companyPhone: string | null;
  companyAddress: string | null;
  companyCity: string | null;
  companyNiu: string | null;
  logoPath: string | null;
  footer: string | null;
  storeName: string;
  sellerName: string | null;
  customerName: string | null;
  customerPhone: string | null;
  lines: { productId: string; name: string; unitSymbol: string; quantity: number; baseQuantity: number; unitPrice: number; discount: number; total: number }[];
  subtotal: number;
  discount: number;
  total: number;
  payments: PaymentInput[];
  cashGiven: number | null;
  change: number | null;
  createdAt: string;
  note: string | null;
};

/** Numéro provisoire affiché tant que la vente n'est pas synchronisée. */
export function provisionalNumber(id: string): string {
  return `PROV-${id.slice(0, 8).toUpperCase()}`;
}
