export type SubscriptionState = "trial" | "active" | "grace" | "suspended" | "expired" | "cancelled" | "none";

export const STATE_LABEL: Record<SubscriptionState, string> = {
  trial: "Essai gratuit",
  active: "Actif",
  grace: "Délai de grâce",
  suspended: "Suspendu",
  expired: "Expiré",
  cancelled: "Résilié",
  none: "Sans abonnement",
};

export const STATE_TONE: Record<SubscriptionState, "info" | "success" | "warning" | "danger" | "neutral"> = {
  trial: "info",
  active: "success",
  grace: "warning",
  suspended: "danger",
  expired: "danger",
  cancelled: "neutral",
  none: "neutral",
};

export function canWrite(state: SubscriptionState): boolean {
  return state === "trial" || state === "active" || state === "grace";
}

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  mtn_momo: "MTN Mobile Money",
  orange_money: "Orange Money",
  cash: "Espèces",
  bank_transfer: "Virement bancaire",
  saspay: "Mobile Money en ligne (SasPay)",
  other: "Autre",
};

export const EVENT_LABEL: Record<string, string> = {
  trial_started: "Essai gratuit démarré",
  extended: "Abonnement prolongé",
  suspended_manual: "Suspension manuelle",
  suspended_timed: "Suspension temporaire",
  reactivated: "Réactivation",
};

export const ROLE_LABEL: Record<string, string> = {
  owner: "Propriétaire",
  admin: "Administrateur",
  manager: "Responsable",
  cashier: "Caissier",
  seller: "Vendeur",
  stock_keeper: "Gestionnaire de stock",
  accountant: "Comptable",
};

export function planFeatures(features: unknown): string[] {
  return Array.isArray(features) ? features.filter((f): f is string => typeof f === "string") : [];
}
