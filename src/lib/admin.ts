import type { Database } from "./database.types";

export type AdminCompany = Database["public"]["Functions"]["admin_list_companies"]["Returns"][number];

export type AdminStats = {
  companies_total: number;
  trial: number;
  active: number;
  grace: number;
  suspended: number;
  expired: number;
  mrr_xaf: number;
  revenue_this_month_xaf: number;
  revenue_last_month_xaf: number;
  revenue_total_xaf: number;
  new_companies_30d: number;
  expiring_7d: number;
  revenue_by_month: { month: string; amount: number }[];
  generated_at: string;
};
