import type { Tables } from "./database.types";

export type Unit = Tables<"units">;
export type Category = Tables<"categories">;
export type Product = Tables<"products">;
export type ProductUnit = Tables<"product_units">;
export type StockMovement = Tables<"stock_movements">;
export type Inventory = Tables<"inventories">;

/** Types de mouvements saisissables à la main (les ventes arrivent avec la caisse). */
export type ManualMovementType =
  | "initial"
  | "purchase"
  | "exit"
  | "customer_return"
  | "supplier_return"
  | "adjustment"
  | "damaged"
  | "lost"
  | "expired";

export const MOVEMENT_LABEL: Record<string, string> = {
  initial: "Stock initial",
  purchase: "Entrée / réception",
  exit: "Sortie diverse",
  customer_return: "Retour client",
  supplier_return: "Retour fournisseur",
  adjustment: "Ajustement",
  damaged: "Produit endommagé",
  lost: "Produit perdu",
  expired: "Produit périmé",
  transfer_in: "Transfert reçu",
  transfer_out: "Transfert envoyé",
  inventory: "Écart d'inventaire",
  correction: "Correction",
  sale: "Vente",
  sale_cancel: "Annulation de vente",
};

/** Description courte affichée sur le formulaire de mouvement. */
export const MOVEMENT_HELP: Record<ManualMovementType, string> = {
  initial: "Quantité présente en rayon au démarrage. Ne se saisit qu'une fois par produit et par magasin.",
  purchase: "Marchandise reçue d'un fournisseur ou d'un achat au marché.",
  exit: "Sortie qui n'est pas une vente : usage interne, échantillon, don…",
  customer_return: "Un client rapporte un article : il revient en stock.",
  supplier_return: "Vous renvoyez un article à votre fournisseur.",
  adjustment: "Correction ponctuelle (+ ou −) avec un motif. Pour un recomptage complet, préférez l'inventaire.",
  damaged: "Article cassé, rouillé, abîmé, retiré de la vente.",
  lost: "Article introuvable ou volé.",
  expired: "Produit périmé (colle, peinture, ciment…).",
};

export const MANUAL_TYPES: ManualMovementType[] = [
  "purchase",
  "initial",
  "customer_return",
  "exit",
  "damaged",
  "lost",
  "expired",
  "supplier_return",
  "adjustment",
];

export const REASON_REQUIRED: ManualMovementType[] = ["adjustment", "exit", "damaged", "lost", "expired"];
export const OUTGOING: ManualMovementType[] = ["exit", "supplier_return", "damaged", "lost", "expired"];

export const REVERSIBLE = new Set<string>([
  "initial",
  "purchase",
  "exit",
  "customer_return",
  "supplier_return",
  "adjustment",
  "damaged",
  "lost",
  "expired",
]);

const qtyFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });

/** 1234.5 -> "1 234,5" */
export function formatQty(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return qtyFmt.format(n).replace(/\u202f|\u00a0/g, " ");
}

/** Lecture d'une saisie française ("1,5" ou "1.5"). Retourne null si invalide. */
export function parseQty(v: string): number | null {
  const s = v.replace(/\s/g, "").replace(",", ".");
  if (s === "" || !/^-?\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type StockStatus = "out" | "low" | "ok" | "untracked";

/** Rupture si ≤ 0 ; faible si ≤ seuil d'alerte (ou stock minimum à défaut). */
export function stockStatus(qty: number | null | undefined, product: Pick<Product, "alert_threshold" | "min_stock">): StockStatus {
  if (qty === null || qty === undefined) return "untracked";
  if (qty <= 0) return "out";
  const threshold = product.alert_threshold ?? product.min_stock;
  if (threshold !== null && threshold !== undefined && qty <= threshold) return "low";
  return "ok";
}

export const STATUS_LABEL: Record<StockStatus, string> = {
  out: "Rupture",
  low: "Stock faible",
  ok: "En stock",
  untracked: "Pas de stock saisi",
};
export const STATUS_TONE: Record<StockStatus, "danger" | "warning" | "success" | "neutral"> = {
  out: "danger",
  low: "warning",
  ok: "success",
  untracked: "neutral",
};

/** Détail d'une quantité en conditionnements : 30 pièces avec carton de 12 -> "2 Carton + 6 Pièce". */
export function packBreakdown(qty: number, baseUnit: Unit | undefined, packs: { unit: Unit | undefined; factor: number }[]): string | null {
  const best = packs.filter((p) => p.unit && p.factor > 1 && qty >= p.factor).sort((a, b) => b.factor - a.factor)[0];
  if (!best || !best.unit || !baseUnit) return null;
  const whole = Math.floor(qty / best.factor);
  const rest = Math.round((qty - whole * best.factor) * 1000) / 1000;
  return `${formatQty(whole)} ${best.unit.name.toLowerCase()}${rest ? ` + ${formatQty(rest)} ${baseUnit.symbol}` : ""}`;
}

/** Identifiant généré côté appareil : évite les doublons si l'envoi est répété. */
export function clientId(): string {
  return crypto.randomUUID();
}

export const INVENTORY_STATUS: Record<string, { label: string; tone: "info" | "success" | "neutral" }> = {
  draft: { label: "En cours", tone: "info" },
  validated: { label: "Validé", tone: "success" },
  cancelled: { label: "Annulé", tone: "neutral" },
};
