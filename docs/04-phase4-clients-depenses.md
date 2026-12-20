# Phase 4 — Clients et créances, dépenses, fournisseurs

Périmètre validé par le client : priorité à la comptabilité et à l'IA. Catégories de dépenses fixes ; fournisseurs en fiche simple ; employés reportés à la phase 8.

## Fait
- **Créances clients** (`/app/clients/`)
  - Le solde de chaque client est calculé par le serveur : ventes à crédit non annulées − remboursements confirmés.
  - On peut encaisser un remboursement (droit `customer.payment`). Les espèces entrent dans la caisse ouverte.
  - MoMo, Orange Money, virement et chèque restent « déclarés » jusqu'à vérification (`payment.confirm`).
  - Un remboursement ne peut pas dépasser la dette, paiements à vérifier déduits. Un renvoi ne crée pas de doublon.
- **Dépenses** (`/app/depenses/`)
  - 12 catégories fixes, comparables pour les rapports et l'IA.
  - Moyen de paiement, date (jamais dans le futur), fournisseur facultatif.
  - Option « pris dans le tiroir-caisse » : la dépense est déduite des espèces attendues.
  - Annulation avec motif (`expense.cancel`), tracée, jamais supprimée.
  - Total du mois et répartition par catégorie.
- **Fournisseurs** (`/app/fournisseurs/`) : fiche simple et total des dépenses rattachées sur l'année.
- **Caisse** : espèces attendues = … − dépenses du tiroir + dettes encaissées.
- **Confidentialité** : un vendeur ne voit ni les dépenses des autres ni les encaissements de créances.

## Vérifications
- `supabase/tests/phase4_clients_depenses.sql` : 22 contrôles OK. Ils couvrent les soldes, les refus, l'idempotence, la caisse, les droits du vendeur et l'isolation entre entreprises.
- `tests/e2e/parcours-phase4.cjs` : OK, aucune erreur navigateur. Le parcours enchaîne une vente à crédit, un remboursement, un fournisseur, une dépense depuis le tiroir, puis une caisse attendue juste.

## Limites
- Les encaissements de créances et les dépenses demandent une connexion (pas de file hors ligne pour eux).
- Pas de dettes fournisseurs (achats à crédit chez le grossiste).
- Gestion des employés : reportée à la phase 8.
