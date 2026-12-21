# Phase 8 — Préparation de la production

## Équipe (invitation par email)
- Page `/app/equipe/` (propriétaire et administrateurs, permission `team.manage`) : inviter par email avec un rôle
  (Responsable, Caissier, Vendeur, Gestionnaire de stock, Comptable, Administrateur — ce dernier uniquement par le propriétaire)
  et, s'il y a plusieurs magasins, un magasin précis.
- Fonction serveur `team-invite` : enregistre l'invitation (`invite_member`, contrôles en base) puis, si l'adresse n'a pas de compte
  confirmé, Supabase Auth envoie l'email d'invitation. Sinon la personne voit l'invitation à sa prochaine connexion.
  Un lien de partage WhatsApp vers `/invitation/` est toujours proposé.
- `/invitation/` : la personne connectée avec l'adresse invitée **confirmée** rejoint la boutique (mot de passe demandé si le compte
  vient de l'email d'invitation). Après connexion, une invitation en attente est proposée en priorité.
- Retirer = désactiver : l'historique (ventes, caisse…) reste intact ; réintégration ou réinvitation possibles.
- Limite d'utilisateurs de l'offre (`plans.max_users`) : membres actifs + invitations en attente. Invitations valables 14 jours.
- Migrations `20261225090000_phase8_equipe.sql`, `…091000_phase8_invite_confirme.sql`, `…110000_phase8_reinvitation.sql` ;
  test `supabase/tests/phase8_equipe.sql`.

## Rapports CSV
Page `/app/rapports/` : ventes (une ligne par article), encaissements, dépenses, résultat du mois, état du stock.
Format Excel français (« ; », virgule décimale, UTF-8 avec BOM). Lecture en direct sur le serveur, selon les droits (RLS).

## Revue sécurité et performance
- Conseiller Supabase : aucune fonction interne (`_…`) exposée ; les fonctions SECURITY DEFINER signalées sont l'API prévue,
  chacune vérifie les droits. Tables sans politique RLS = accès uniquement par fonctions (volontaire).
- Index ajoutés sur 4 clés étrangères (`20261225100000_phase8_index.sql`).
- À activer dans le tableau de bord Supabase : protection contre les mots de passe divulgués (Authentication → Policies,
  disponible selon l'offre Supabase).

## Pages légales
`/conditions/` et `/confidentialite/` (liens en bas de l'accueil et sur l'inscription). Texte modèle : à faire relire par un juriste
et compléter avec l'identité légale de l'éditeur avant le lancement commercial.

## Comptes de test
Droits Super Admin retirés à `e2e-admin@example.test` ; les deux comptes de test sont désactivés (connexion refusée).
Leurs données sont conservées. Les tests navigateur ne peuvent plus tourner tant qu'ils restent désactivés.

## Avant l'ouverture au public
1. Confirmer l'adresse email du compte Super Admin réel (sinon l'espace Super Admin reste fermé).
2. Configurer un serveur d'envoi d'emails (SMTP) dans Supabase : l'envoi intégré est limité à quelques emails par heure,
   insuffisant pour les inscriptions et invitations.
3. Sauvegardes : l'offre gratuite Supabase ne fournit pas de sauvegarde restaurable à un instant donné ; passer à une offre payante
   ou exporter régulièrement.
4. Configurer SasPay (phase 7) et, si souhaité, la clé IA (phase 6).
