# Phase 7 — Paiement de l'abonnement par Mobile Money (SasPay)

## Ce que ça fait
Une boutique paie son abonnement COMPTABLE par MTN Mobile Money ou Orange Money sur la page de paiement hébergée de SasPay.
Le paiement est confirmé automatiquement et l'abonnement est prolongé de la durée de l'offre.
Le paiement manuel (numéros MTN/Orange + référence WhatsApp vérifiée par l'équipe) reste disponible.

## Règles de sécurité
- La clé secrète SasPay et le secret de signature du webhook sont stockés dans Supabase Vault. Ils ne sont jamais envoyés au navigateur ;
  le Super Admin ne voit que « configurée » et les 4 derniers caractères.
- Un paiement n'est confirmé que si le serveur obtient de SasPay : statut de session, puis `GET /payments/{id}/verify/` = `SUCCESS`,
  avec un montant demandé égal au prix de l'offre et la devise `XAF`. Sinon : paiement « Échoué » (montant non conforme) et rien n'est prolongé.
- La page de retour et le webhook ne prouvent rien seuls : ils déclenchent une revérification auprès de l'API SasPay.
- Webhook : signature HMAC-SHA256 de `timestamp.corps` vérifiée en temps constant, horodatage refusé au-delà de 5 minutes.
- Idempotence : un paiement déjà confirmé n'est jamais retraité (pas de double prolongation).
- Seuls le propriétaire et les administrateurs de la boutique peuvent payer (`subscription.pay`) ; 10 tentatives maximum par jour ;
  une session de moins de 30 minutes est réutilisée.

## Pièces
- Migration `supabase/migrations/20261224090000_phase7_saspay.sql` ; test `supabase/tests/phase7_saspay.sql`.
- Fonctions serveur : `saspay` (actions `checkout`, `check`, JWT requis) et `saspay-webhook` (sans JWT, signature obligatoire).
- Interface : carte « Payer en ligne par Mobile Money » sur `/app/abonnement/` (visible seulement si SasPay est configuré),
  carte « Paiement en ligne SasPay » dans Super Admin → Paramètres.
- Test navigateur : `tests/e2e/parcours-phase7.cjs` (fausse clé : SasPay répond 401, aucun prolongement, clés supprimées à la fin).

## Mise en service (à faire par le propriétaire de COMPTABLE)
1. Créer un compte sandbox sur SasPay, récupérer la clé `sk_test_…`.
2. Dans SasPay → Développeurs → Webhooks : URL `https://mydhnuvslagthafrdplc.supabase.co/functions/v1/saspay-webhook`,
   événements `transaction.success` et `transaction.failed` ; copier le secret de signature.
3. Super Admin → Paramètres → « Paiement en ligne SasPay » : mode Test, coller la clé et le secret, Enregistrer SasPay.
4. Payer une offre avec un numéro sandbox se terminant par 0 (succès) ; 1 = échec ; 9 = reste en attente.
5. Pour la production : compte vérifié (KYC), clé `sk_live_…`, mode Réel, nouveau webhook live. Frais conseillés : « ADD_ON ».

## Pas encore testé
Un paiement réussi de bout en bout : il faut une vraie clé sandbox SasPay.
