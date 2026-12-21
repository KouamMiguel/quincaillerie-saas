# Phase 6 — Analyse IA du mois

Périmètre validé : « Analyse du mois » avec Claude, quota mensuel par entreprise réglable dans le Super Admin.
Questions libres, réassort intelligent et saisie de reçu par photo : non validés, non faits.

## Fonctionnement
1. Page **Résultat du mois** → carte « Analyse IA du mois » → bouton « Analyser ce mois ».
2. La fonction serveur Supabase `ai-analyse-mois` :
   - vérifie la session (JWT) ;
   - vérifie les droits finances et le quota (`ai_quota_status`, exécutée au nom de l'utilisateur) ;
   - refuse si l'abonnement est inactif ;
   - calcule le mois et le mois précédent avec `monthly_result` (au nom de l'utilisateur) ;
   - envoie à Claude (`claude-opus-5-5`, effort `medium`, sortie JSON structurée) **uniquement les totaux du mois** ;
     ni nom de client, ni téléphone, ni détail des ventes ;
   - enregistre l'analyse dans `ai_analyses` (écriture serveur uniquement, clé service_role côté serveur).
3. Réponse affichée : résumé, points forts, points faibles, conseils (4 max), points à vérifier.
   Mention : « Elle peut contenir des erreurs : les chiffres du tableau font foi. »

Le repli automatique de modèle (`fallbacks: "default"`) est activé : si le modèle principal refuse une requête,
l'API la relance sur un autre modèle Claude.

## Quota
- Réglage Super Admin → Paramètres → « Analyse IA » (défaut 30 analyses / entreprise / mois ; 0 = désactivé).
- Compté sur le mois civil (heure de Douala), toutes analyses de l'entreprise confondues.

## Configuration requise (à faire par le propriétaire de la plateforme)
Ajouter le secret **`ANTHROPIC_API_KEY`** dans Supabase → Edge Functions → Secrets.
Sans clé, la carte affiche : « L'IA n'est pas encore configurée sur le serveur (clé API manquante). »

## Tests
- `supabase/tests/phase6_ia.sql` : quota (0/2 → 2/2 bloqué), insertion client refusée, vendeur et autre entreprise sans accès.
- `tests/e2e/parcours-phase6.cjs` : sans clé, message clair ; avec `E2E_AI_EXPECT=ok`, analyse affichée.

## Solution de secours : clé dans Supabase Vault
Si le secret Edge Functions n'est pas pris en compte, la fonction lit la clé dans le coffre chiffré de la base :
nom du secret Vault **`anthropic_api_key`**. Lecture réservée au rôle service_role via `public._ai_api_key()`
(refusée à `anon` et `authenticated`, vérifié).

## Méthode recommandée : saisir la clé dans le Super Admin
Super Admin → Paramètres → « Analyse IA » → champ « Clé API Anthropic » → « Enregistrer la clé ».
- `admin_set_ai_key(p_key)` (Super Admin uniquement) : vérifie le format `sk-ant-…`, remplace la clé dans Vault, journalise l'action (sans la clé).
- `admin_ai_key_status()` : affiche seulement « configurée » et les 4 derniers caractères.
- Une chaîne vide supprime la clé (analyse IA désactivée).
- Tests : SQL (clé invalide refusée, commerçant refusé, lecture Vault refusée aux utilisateurs, lecture serveur OK) et `tests/e2e/parcours-phase6-admin.cjs`.
