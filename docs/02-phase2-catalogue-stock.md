# Phase 2 — Catalogue et stock : compte rendu

## Réalisé
- **Produits** : nom, photo (appareil photo ou galerie, compressée avant envoi), référence, code-barres, catégorie, marque,
  fournisseur (texte en attendant la phase 4), description, emplacement, prix d'achat / de vente avec marge, seuils, archivage.
- **Historique des modifications** de chaque fiche (qui, quand, ancienne → nouvelle valeur), enregistré par la base.
- **Unités** standard (pièce, carton, sac, paquet, rouleau, mètre, kg, litre, bidon, tonne, lot, palette, barre, feuille)
  et **conditionnements par produit** (ex. 1 carton = 12 pièces) avec code-barres et prix propres. Aucune conversion devinée.
- **Codes-barres** : lecture caméra (natif sur Chrome Android, moteur WebAssembly servi par le site ailleurs),
  lecteurs USB/Bluetooth, saisie manuelle ; recherche ; doublons refusés (produits et conditionnements).
- **Stock par magasin** et **registre immuable** : stock initial, entrées (avec coût et n° de BL), sorties, retours client /
  fournisseur, casse, perte, périmé, ajustements, transferts entre magasins, corrections par mouvement inverse.
  Chaque ligne : ancien stock, nouveau stock, utilisateur, motif, référence, date.
- **Inventaires** : comptage partagé (plusieurs téléphones), comptage « à l'aveugle », aperçu des écarts, validation
  qui transforme chaque écart en mouvement tracé ; un seul inventaire en cours par magasin.
- **Alertes** de rupture et de stock faible, **valeur du stock** au prix d'achat (les produits sans prix d'achat sont signalés).
- Permissions vérifiées par la base : `product.manage`, `price.edit`, `stock.adjust`, `inventory.run`, accès par magasin,
  écritures bloquées si l'abonnement est inactif (lecture conservée).

## Vérifié
- `supabase/tests/phase2_stock.sql` : scénario du cahier (100 → −12 → +50 → +2 = 140, inventaire 139), conversions,
  refus (stock insuffisant, conversion absente, quantité fractionnée, double stock initial, double correction),
  idempotence, immuabilité, caissier limité, isolation entre entreprises, entreprise suspendue.
- `tests/e2e/parcours-phase2.cjs` : même scénario dans le navigateur sur téléphone, sans erreur.

## Reste à faire / limites connues
- Le prix d'achat reste lisible par tous les membres (masquage par rôle : module Employés).
- Stock réservé et stock en attente de réception : dépendent des ventes (phase 3) et des commandes fournisseurs (phase 4).
- Consultation du catalogue hors connexion : phase 3 (avec la caisse hors ligne).
- Reconnaissance du produit par IA à partir de la photo : phase 6.
