# Phase 5 — Résultat du mois

Périmètre validé : uniquement le « Résultat du mois ». TVA reportée.

## Calcul (fonction SQL `monthly_result(p_company, p_month, p_store)`)

| Poste | Source |
|---|---|
| Chiffre d'affaires | total des ventes non annulées du mois (date de la vente sur l'appareil, heure de Douala), remises déduites |
| Coût des marchandises vendues | quantité × prix d'achat **au moment de la vente** (`sale_items.unit_cost`) |
| Marge brute | CA − coût des marchandises vendues |
| Dépenses de fonctionnement | dépenses non annulées du mois, **sauf** « Achats de marchandises » |
| Pertes de stock | casse, perte, péremption, écarts d'inventaire négatifs (non annulés), au prix d'achat actuel |
| Bénéfice net | marge brute − dépenses de fonctionnement − pertes de stock |

Les achats de marchandises vont en stock : ils sont déjà comptés dans le coût des marchandises vendues au moment de la vente,
ils ne sont donc pas déduits une seconde fois. Ils sont affichés à part (« Hors résultat »), avec les ventes à crédit et les dettes encaissées.

Avertissements affichés honnêtement :
- articles vendus sans prix d'achat (coût compté à 0, marge surestimée) ;
- pertes d'articles sans prix d'achat (non valorisées) ;
- paiements MoMo / Orange Money seulement déclarés (comptés dans le CA, à vérifier).

## Accès
Rôles avec `finance.view` ou `profit.view` : propriétaire, admin, comptable. Refusé côté base pour les autres rôles et les autres entreprises.

## Tests
- `supabase/tests/phase5_resultat.sql` : CA 11 000, coût 6 000, dépenses 1 500 (achats 20 000 exclus), perte 3 000, net 500, vente annulée exclue, MoMo non vérifié 1 000, vendeur refusé, comptable autorisé, autre entreprise refusée.
- `tests/e2e/parcours-phase5.cjs` : la page affiche les mêmes montants que la base.

## Pas encore fait
- TVA (19,25 %), rapports PDF/Excel, résultat sur plusieurs mois, graphiques.
