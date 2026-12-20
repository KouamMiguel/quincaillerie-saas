const xaf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** 7500 -> "7 500 FCFA" */
export function formatXAF(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "—";
  return `${xaf.format(Math.round(amount)).replace(/\u202f|\u00a0/g, " ")} FCFA`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return xaf.format(n).replace(/\u202f|\u00a0/g, " ");
}

const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  return dateFmt.format(typeof d === "string" ? new Date(d) : d);
}

export function formatDateTime(d: string | Date | null | undefined): string {
  if (!d) return "—";
  return dateTimeFmt.format(typeof d === "string" ? new Date(d) : d);
}

/** Nombre de jours entiers restants avant une date (négatif si dépassée). */
export function daysUntil(d: string | Date | null | undefined): number | null {
  if (!d) return null;
  const ms = (typeof d === "string" ? new Date(d) : d).getTime() - Date.now();
  return Math.ceil(ms / 86_400_000);
}

export function formatMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" }).format(new Date(y, m - 1, 1));
}
