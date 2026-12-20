# Phase 3 — Ventes, caisse et mode hors ligne

## Ce qui est fait

### Base de données (migrations `20261221120000_phase3_ventes_caisse`, `20261221130000_phase3_visibilite_ventes`)
- Tables : `customers`, `cash_sessions`, `cash_movements`, `sales`, `sale_items`, `sale_payments`, `document_sequences`.
- Numérotation par entreprise et par année : `V-2026-000123` (heure de Douala), sans trou.
- `record_sale` : le serveur recalcule tout (prix catalogue, conversions, totaux) et vérifie les droits.
  - **Idempotent** : l'identifiant de vente est créé sur l'appareil. Un renvoi répond « déjà enregistrée » et ne crée jamais de doublon.
  - Prix modifié → droit `price.edit`. Remise → droit `discount.grant`.
  - La somme des paiements doit être exactement égale au total.
  - Crédit → client obligatoire. MoMo / Orange Money → référence obligatoire, statut **déclaré** (jamais confirmé sur simple déclaration).
  - Vente hors ligne arrivée en retard : acceptée mais **signalée** (`price_changed`, `stock_negative`, `session_closed`, `product_archived`), jamais perdue.
- `cancel_sale` (droit `sale.cancel`), avec motif obligatoire.
  - Stock remis par des mouvements `sale_cancel`.
  - Espèces remboursées depuis la caisse ouverte de la personne qui annule.
  - Crédit annulé ; MoMo, virement et chèque passent « à rembourser ».
  - Tracé dans le journal d'audit ; la vente n'est jamais supprimée.
- `check_sale_payment` (droit `payment.confirm`) : confirmer, ou rejeter avec une explication (la vente est alors signalée).
- Caisse :
  - Ouverture avec fond de caisse (une session ouverte par vendeur et par magasin).
  - Entrées et sorties d'espèces avec motif.
  - Résumé : `espèces attendues = fond + ventes espèces + entrées − sorties − remboursements`.
  - Clôture : un écart exige une justification ; tracée dans le journal d'audit.
- Visibilité : un vendeur sans `sale.view` ne voit que ses propres ventes (règle appliquée par la base).
- Droits ajoutés : gérant `sale.cancel` et `payment.confirm` ; comptable `payment.confirm`.

### Application
- **Vendre** (`/app/vendre/`)
  - Recherche, scan caméra ou lecteur USB (codes des articles et des conditionnements).
  - Panier : quantités, unité ou conditionnement, prix et remises selon les droits.
  - Client existant ou nouveau (créable hors ligne).
  - Paiement mixte : espèces avec monnaie rendue, MoMo, Orange Money, virement, chèque, crédit.
  - Avertissement si le stock enregistré est dépassé.
- **Ticket** : ticket 80 mm, facture A4, bon de livraison.
  - Impression ou PDF via le navigateur.
  - WhatsApp (numéro du client si connu) et partage du téléphone.
- **Ventes** (`/app/ventes/`)
  - Historique par jour.
  - Ventes en attente sur l'appareil, et ventes refusées par le serveur avec leur motif.
  - Pour une vente refusée : « Réessayer », ou « Abandonner » après confirmation explicite. Jamais de suppression silencieuse.
- **Détail d'une vente** : articles, paiements et leur statut, vérification MoMo, annulation, ticket.
- **Caisse** (`/app/caisse/`)
  - Résumé de la session, mouvements d'espèces, clôture.
  - La clôture est bloquée tant que des ventes de la session ne sont pas synchronisées.
  - Historique des sessions du magasin, pour les responsables.
- **Tableau de bord** : ventes réelles du jour, crédit, paiements à vérifier ; étape « première vente ».

### Mode hors ligne
- **IndexedDB** (`src/lib/offline/`)
  - Copie locale du catalogue de vente : articles, conditionnements, unités, stock du magasin, clients.
  - Copie locale de la session de caisse et des informations de la boutique.
- **File de ventes** : écrite sur l'appareil avant tout envoi.
  - Envoi automatique au chargement, au retour du réseau, toutes les 30 s et au retour sur l'application.
  - Envoi dans l'ordre.
  - Erreur réseau → nouvel essai. Refus du serveur → vente conservée et visible.
- **Stock affiché** = stock du serveur − ventes encore en attente sur l'appareil.
- **Session** : hors ligne avec un jeton expiré, le vendeur reste identifié grâce à la session enregistrée. Les envois reprennent après renouvellement du jeton.
- **Service worker** (`scripts/build-sw.mjs`, généré après `next build`)
  - Toutes les pages et ressources sont mises en cache.
  - Pages : réseau d'abord, copie locale si pas de réseau ou réseau lent (4 s).
  - Actif uniquement sur la version publiée.

## Vérifications
- `supabase/tests/phase3_ventes.sql` : 48 contrôles, tous OK. Ils couvrent :
  - idempotence, totaux, conversions ;
  - les refus : paiement incohérent, crédit sans client, MoMo sans référence ;
  - les anomalies ;
  - la vérification MoMo et l'annulation (remboursement, stock) ;
  - l'écart de clôture ;
  - les droits du vendeur ;
  - l'isolation entre entreprises et l'entreprise suspendue.
- Visibilité des ventes contrôlée : vendeur 1, comptable 2, propriétaire 2.
- `tests/e2e/parcours-phase3.cjs` (Pixel 7, build de production) : OK, aucune erreur navigateur. Le parcours :
  - ouverture de caisse ;
  - vente en espèces avec monnaie rendue ;
  - vente d'un carton en paiement mixte, avec nouveau client et crédit ;
  - **vente sans réseau** : page servie hors ligne, stock local décompté, ticket provisoire ;
  - envoi automatique au retour du réseau ;
  - vérification MoMo, annulation, caisse attendue juste (13 000 FCFA), clôture avec écart justifié.
- Contrôle en base : 3 ventes pour l'article de test (aucun doublon) ; stock final = somme du registre.
- Test de la phase 2 relancé : OK.

## Limites connues
- **Ouvrir la caisse demande une connexion**, une fois par session. Ensuite, les ventes fonctionnent sans Internet.
- Hors ligne, il n'est pas possible d'annuler une vente, de clôturer la caisse, de faire des entrées/sorties d'espèces ou de vérifier des paiements.
- Non livrés dans cette phase : les **retours clients partiels** (hors annulation complète), la **proforma**, le **bon de commande**, le **remboursement d'une créance** (encaissement ultérieur du crédit). Ils sont prévus avec le module Clients (phase 4).
- La TVA n'est pas appliquée : elle sera configurable et validée avant tout usage (phase 5).
- Les autres moyens de paiement configurables ne sont pas encore proposés : seuls ceux listés ci-dessus sont disponibles.
- Impression directe sur imprimante thermique Bluetooth : non gérée (passage par l'impression du navigateur).
