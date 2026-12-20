/** Transforme une erreur Supabase / réseau en message compréhensible par un commerçant. */
export function humanError(err: unknown): string {
  if (!err) return "Une erreur inconnue est survenue.";
  const e = err as { message?: string; code?: string; status?: number };
  const msg = e.message ?? String(err);

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "Pas de connexion Internet. Vérifiez votre réseau puis réessayez.";
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
    return "Impossible de joindre le serveur. Vérifiez votre connexion Internet.";
  }
  if (/Invalid login credentials/i.test(msg)) return "Email ou mot de passe incorrect.";
  if (/Email not confirmed/i.test(msg)) {
    return "Votre adresse email n'est pas encore confirmée. Ouvrez le lien reçu par email.";
  }
  if (/User already registered|already been registered/i.test(msg)) {
    return "Un compte existe déjà avec cette adresse email. Connectez-vous.";
  }
  if (/Password should be at least/i.test(msg)) return "Le mot de passe doit contenir au moins 8 caractères.";
  if (/rate limit|too many requests/i.test(msg)) {
    return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
  }
  if (/row-level security|permission denied/i.test(msg) || e.code === "42501") {
    // Les fonctions renvoient déjà des messages en français pour 42501
    if (/[éèà]/.test(msg)) return msg;
    return "Vous n'avez pas l'autorisation d'effectuer cette action, ou l'abonnement de la boutique ne le permet pas.";
  }
  if (e.code === "23505") {
    return /[éèà]/.test(msg) ? msg : "Cet élément existe déjà (doublon).";
  }
  // Messages métier levés par nos fonctions SQL (déjà en français)
  return msg;
}
