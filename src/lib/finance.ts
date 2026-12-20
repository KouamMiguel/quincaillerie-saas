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

/** Résultat d'un mois, tel que renvoyé par la fonction SQL monthly_result. */
export type MonthlyResult = {
  month: string;
  sales_count: number;
  revenue: number;
  discounts: number;
  cancelled_count: number;
  cancelled_amount: number;
  cogs: number;
  revenue_without_cost: number;
  lines_without_cost: number;
  global_discounts: number;
  expenses_by_category: Record<string, number>;
  operating_expenses: number;
  merchandise_purchases: number;
  stock_losses: number;
  stock_losses_uncosted: number;
  credit_granted: number;
  debt_collected: number;
  collected_by_method: Record<string, number>;
  momo_unverified: number;
  gross_margin: number;
  net_result: number;
};

export function previousMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}

/** Convertit les montants (renvoyés en texte/numérique par Postgres) en nombres. */
export function toMonthlyResult(raw: unknown): MonthlyResult {
  const o = (raw ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => Number(v ?? 0) || 0;
  const rec = (v: unknown) => Object.fromEntries(Object.entries((v ?? {}) as Record<string, unknown>).map(([k, x]) => [k, num(x)]));
  return {
    month: String(o.month ?? ""),
    sales_count: num(o.sales_count),
    revenue: num(o.revenue),
    discounts: num(o.discounts),
    cancelled_count: num(o.cancelled_count),
    cancelled_amount: num(o.cancelled_amount),
    cogs: num(o.cogs),
    revenue_without_cost: num(o.revenue_without_cost),
    lines_without_cost: num(o.lines_without_cost),
    global_discounts: num(o.global_discounts),
    expenses_by_category: rec(o.expenses_by_category),
    operating_expenses: num(o.operating_expenses),
    merchandise_purchases: num(o.merchandise_purchases),
    stock_losses: num(o.stock_losses),
    stock_losses_uncosted: num(o.stock_losses_uncosted),
    credit_granted: num(o.credit_granted),
    debt_collected: num(o.debt_collected),
    collected_by_method: rec(o.collected_by_method),
    momo_unverified: num(o.momo_unverified),
    gross_margin: num(o.gross_margin),
    net_result: num(o.net_result),
  };
}
