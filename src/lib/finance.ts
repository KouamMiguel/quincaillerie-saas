import type { Tables } from "./database.types";

export type Expense = Tables<"expenses">;
export type Supplier = Tables<"suppliers">;
export type CustomerPayment = Tables<"customer_payments">;

/** Catégories fixes : comparables d'un mois à l'autre (rapports et analyses IA). */
export const EXPENSE_CATEGORIES: { value: string; label: string }[] = [
  { value: "purchases", label: "Achats de marchandises" },
  { value: "transport", label: "Transport et livraison" },
  { value: "salaries", label: "Salaires et primes" },
  { value: "rent", label: "Loyer" },
  { value: "utilities", label: "Électricité et eau" },
  { value: "telecom", label: "Téléphone et Internet" },
  { value: "taxes", label: "Impôts, taxes, patente" },
  { value: "supplies", label: "Fournitures et petit matériel" },
  { value: "maintenance", label: "Entretien et réparations" },
  { value: "marketing", label: "Publicité" },
  { value: "bank_fees", label: "Frais bancaires et Mobile Money" },
  { value: "other", label: "Autre" },
];
export const EXPENSE_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.value, c.label]));

/** Moyens de paiement d'une dépense ou d'un encaissement de créance (pas de crédit). */
export const MONEY_METHODS = ["cash", "mtn_momo", "orange_money", "bank_transfer", "cheque"] as const;

export type CustomerBalance = {
  customer_id: string;
  credit_total: number;
  paid_total: number;
  pending_total: number;
  balance: number;
  last_activity: string | null;
};

export function monthRange(ym: string): { start: string; end: string } {
  const [y, m] = ym.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
  return { start: `${ym}-01`, end: `${next}-01` };
}

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
