# SaaS Quincaillerie Cameroun — Audit, architecture et plan de développement

_Version 1 — 20 décembre 2026 — document à valider avant tout développement_

---

## 1. Audit de l'existant

| Élément | État constaté |
|---|---|
| Code source | **Aucun.** Le dossier de travail est vide, aucun dépôt GitHub n'est rattaché à cette session. |
| Supabase (projet `monsaas`, ref `mydhnuvslagthafrdplc`, région eu-west-1, Postgres 17) | Actif et sain. **Aucune table métier, aucune migration, aucune fonction Edge, aucun bucket de stockage, aucun utilisateur.** |
| Netlify | Connecté, **aucun site** existant. |
| GitHub | Compte connecté. Aucun dépôt pour ce projet : il faudra en créer un (je peux vous proposer le formulaire de création). |
| Clés fournies | URL Supabase + clé _publishable_ (`sb_publishable_…`). C'est la bonne clé pour le navigateur : elle est publique par conception, la sécurité repose sur les règles RLS. La clé `service_role` / secrète ne sera **jamais** mise dans le frontend. |

**Conclusion :** on part de zéro, sur une base saine. Rien à supprimer, rien à migrer.

---

## 2. Architecture proposée

```
 Téléphone Android / tablette / PC
 ┌───────────────────────────────────────────────┐
 │ Next.js (App Router) + Tailwind + Lucide       │
 │  PWA installable + Service Worker (cache app)  │
 │  IndexedDB (Dexie) : catalogue, clients,       │
 │  file d'attente des ventes hors ligne          │
 └──────────────┬────────────────────────────────┘
                │ HTTPS (JWT utilisateur)
 ┌──────────────▼────────────────────────────────┐
 │ Supabase                                       │
 │  Auth (email/mot de passe, téléphone plus tard)│
 │  Postgres + RLS (isolation par entreprise)     │
 │  Fonctions SQL (RPC) transactionnelles :       │
 │    record_sale, receive_purchase, adjust_stock │
 │  Storage : photos produits, logos, justificatifs│
 │  Edge Functions : IA, paiements, tâches planif.│
 └──────────────┬────────────────────────────────┘
                │
   Fournisseur IA (Claude)  ·  Agrégateur Mobile Money (MTN / Orange)
 Hébergement du frontend : Netlify (déploiement auto depuis GitHub)
```

### Choix techniques et justification

| Besoin | Choix | Pourquoi |
|---|---|---|
| Frontend | Next.js 15 (App Router), TypeScript, Tailwind CSS, lucide-react | Demandé ; rapide, mobile first, SEO pour la page vitrine. |
| Hors ligne | **Dexie (IndexedDB)** + **Serwist** (service worker) | localStorage est trop petit et synchrone ; IndexedDB tient des milliers de produits avec photos en cache. |
| Base de données | Supabase Postgres + **RLS sur toutes les tables** | L'isolation multi-entreprises est faite par la base elle-même, pas par le navigateur. |
| Opérations sensibles | **Fonctions SQL transactionnelles** (`security definer`, contrôle des droits à l'intérieur) | Une vente = stock + paiement + créance en une seule transaction : impossible d'avoir un stock faux à moitié. |
| Images | Supabase Storage, bucket privé par entreprise (`{company_id}/products/…`), compression côté téléphone avant envoi (≈ 150 Ko) | Économise la data mobile du vendeur et le stockage. |
| PDF | Génération côté navigateur (`@react-pdf/renderer`), partage WhatsApp via lien `wa.me` / Web Share API | Fonctionne même hors ligne pour le reçu. |
| IA | Edge Function Supabase appelant l'API Claude, avec **outils SQL en lecture seule** limités à l'entreprise de l'utilisateur | L'IA reçoit des chiffres calculés par la base, n'invente rien, ne voit jamais une autre entreprise. Clé API côté serveur uniquement. |
| Paiement des abonnements | Phase 1 : **activation manuelle** par vous (Super Admin) après réception Mobile Money. Phase 2 : agrégateur (CinetPay, Notch Pay ou Campay) avec confirmation par **webhook vérifié côté serveur**. | Conforme au cahier : jamais de paiement « déclaré » considéré comme confirmé. |
| Hébergement | Netlify | Déjà connecté ; plan gratuit suffisant au démarrage. |

---

## 3. Modèle de données (principales tables)

Toutes les tables métier portent `company_id` et sont protégées par RLS : un utilisateur ne voit que les lignes des entreprises dont il est membre.

**Plateforme / SaaS**
- `plans` — nom, prix FCFA, périodicité, limites (utilisateurs, magasins, stockage, quota IA), fonctionnalités (JSON). **Tarifs jamais codés en dur.**
- `companies` — nom, logo, secteur, pays, ville, devise (XAF par défaut), NIU, régime fiscal, statut.
- `subscriptions` — entreprise, plan, statut (`trial`, `active`, `grace`, `suspended`, `expired`), début, fin, essai déjà utilisé.
- `subscription_payments` — montant, moyen (MTN/Orange/espèces…), référence opérateur, statut, validé par, date.
- `subscription_events` — journal : activation, prolongation +30 j, suspension, réactivation (qui, quand, pourquoi).
- `platform_admins` — vous (Super Admin). Rôle vérifié en base, jamais par un simple drapeau du navigateur.
- `announcements`, `platform_settings`.

**Entreprise**
- `company_members` — utilisateur ↔ entreprise, rôle, magasins autorisés.
- `roles`, `role_permissions` — rôles configurables (Propriétaire, Gérant, Caissier, Vendeur, Magasinier, Comptable…) et permissions fines (`sale.create`, `price.edit`, `discount.grant`, `stock.adjust`, `finance.view`…).
- `stores` — points de vente / magasins.
- `company_profile` — « Connaître mon entreprise » (champs libres + structurés, chaque info marquée _déclarée / observée / estimée / vérifiée_).
- `audit_log` — journal des actions sensibles (append-only).

**Catalogue et stock**
- `categories`, `units`, `unit_conversions` (ex. 1 carton = 12 pièces, 1 rouleau = 100 m, 1 sac = 50 kg).
- `products` — nom, photo, référence, code-barres (unique par entreprise), catégorie, marque, fournisseur principal, prix d'achat, prix de vente, unité, seuils, emplacement, statut.
- `stock_levels` — quantité par produit **et par magasin**.
- `stock_movements` — **registre immuable** : produit, magasin, quantité ±, type (initial, achat, vente, retour client, retour fournisseur, ajustement, casse, perte, transfert, inventaire), ancien stock, nouveau stock, motif, référence, utilisateur, date. Aucune modification silencieuse : une erreur se corrige par un mouvement inverse.
- `inventories`, `inventory_lines`, `transfers`.

**Ventes et caisse**
- `sales` (id généré sur le téléphone → anti-doublon hors ligne), `sale_items`, `sale_payments` (paiement mixte : espèces + MoMo + crédit).
- `documents` — numérotation séquentielle par entreprise : reçus, factures, proformas, bons de livraison.
- `cash_sessions`, `cash_movements` — ouverture, solde initial, entrées/sorties, clôture, solde compté, écart justifié.

**Tiers et finances**
- `customers`, `customer_payments` (règlements de crédit, échéances).
- `suppliers`, `purchase_orders`, `purchase_order_items`, `supplier_payments`.
- `expense_categories`, `expenses`, `budgets`.
- `tax_rules` — règles fiscales versionnées avec date d'effet (TVA 17,5 % + CAC 10 % = 19,25 % au Cameroun), **jamais appliquées sans validation** de l'entreprise.

**IA**
- `ai_conversations`, `ai_messages`, `ai_usage` (tokens, coût, quota par entreprise), `ai_insights` (recommandations générées).

---

## 4. Sécurité et isolation

1. RLS activée sur **chaque** table ; politique de base : `company_id in (entreprises de l'utilisateur connecté)`.
2. Permissions vérifiées **dans la base** (fonction `has_permission(company_id, 'sale.create')`), pas seulement en cachant des boutons.
3. Les écritures critiques (vente, réception, ajustement, prolongation d'abonnement) passent par des fonctions SQL qui revalident tout.
4. Abonnement expiré ou suspendu : les écritures sont bloquées **par la base**, la consultation et l'export restent possibles. **Aucune donnée n'est jamais supprimée.**
5. Storage : chaque entreprise n'accède qu'à son dossier.
6. Tests automatiques d'isolation : un utilisateur de l'entreprise A tente de lire / écrire chez B → doit échouer.
7. Clés secrètes (service_role, IA, paiement) uniquement dans les secrets des Edge Functions.
8. Après création des tables : passage des _advisors_ sécurité et performance de Supabase.

---

## 5. Stratégie hors connexion (point critique)

| Hors ligne, autorisé | Hors ligne, interdit |
|---|---|
| Consulter produits, prix, stock (dernière synchro), clients | Valider un paiement Mobile Money |
| Encaisser une vente (espèces, crédit), imprimer / partager le reçu | Modifier un prix si l'utilisateur n'en a pas le droit |
| Créer un client, noter une dépense | Opérations du Super Admin, changement d'abonnement |

Fonctionnement :
1. Chaque vente reçoit un **UUID généré sur le téléphone** et part dans une file d'attente IndexedDB.
2. Badge visible en permanence : 🟢 En ligne / 🟠 Hors ligne — 3 ventes en attente.
3. Au retour du réseau, la file est envoyée **dans l'ordre**, via `record_sale` : si l'UUID existe déjà, la vente est ignorée (aucun doublon).
4. Conflit (ex. stock devenu insuffisant car un collègue a vendu le même article) : la vente est **conservée** (elle a eu lieu physiquement), le stock passe en négatif et une **alerte d'anomalie** est créée pour le gérant. Rien n'est perdu ni masqué.
5. Une vente non synchronisée est affichée « en attente », jamais comme validée par le serveur.

---

## 6. Abonnements et Super Admin

Plans initiaux (modifiables par vous, stockés en base) :

| Plan | Prix | Utilisateurs | Magasins |
|---|---|---|---|
| Découverte | 0 FCFA / 30 jours, une seule fois | selon config | selon config |
| Essentiel | 7 500 FCFA / mois | 3 | 1 |
| Pro | 25 000 FCFA / mois | 10 | 3 |
| Entreprise | 50 000 FCFA / mois | configurable | configurable |

**Espace Super Admin (vous) :**
- Liste de toutes les quincailleries : nom, ville, propriétaire, téléphone, plan, statut, date de fin, dernière activité.
- Boutons : **Activer**, **Prolonger +30 jours**, **Suspendre 30 jours**, **Suspendre manuellement**, **Réactiver** — chaque action demande confirmation et est journalisée avec un motif.
- Revenus en FCFA : encaissé ce mois, MRR (revenu mensuel récurrent), répartition par plan, essais en cours, essais convertis.
- Historique des paiements, avec saisie manuelle d'un paiement MoMo reçu (référence de transaction obligatoire).
- Gestion des plans, prix, limites et quotas IA.

---

## 7. Plan de développement par phases

| Phase | Contenu | Résultat vérifiable |
|---|---|---|
| **0. Mise en place** | Dépôt GitHub, projet Next.js, design system (couleurs, composants, mode clair/sombre), connexion Supabase, déploiement Netlify | Une URL en ligne qui s'ouvre sur Android |
| **1. Socle** | Schéma de base + RLS, inscription, création d'entreprise, essai 30 jours automatique, rôles, magasins, Super Admin (liste, activer / prolonger / suspendre, paiements, revenus) | Vous pouvez gérer les boutiques inscrites |
| **2. Catalogue et stock** | Produits + photos (appareil photo / galerie), catégories, unités et conversions, codes-barres (scan caméra), stock initial, mouvements, alertes | Le scénario « 100 reçus, 12 vendus, 50 reçus, 2 retournés, inventaire » donne le bon stock |
| **3. Caisse** | Écran de vente rapide, paiements mixtes, crédit client, reçus PDF + WhatsApp, sessions de caisse, **mode hors ligne complet** | Vente en mode avion puis synchronisation sans doublon |
| **4. Tiers et dépenses** | Clients et créances, fournisseurs, commandes, réceptions, dépenses, budgets | « Vente 100 000, payé 60 000 » → CA 100 000, encaissé 60 000, créance 40 000 |
| **5. Pilotage** | Tableau de bord, finances (CA, marge, résultat estimatif, trésorerie, valeur du stock), rapports PDF / Excel / CSV | Chiffres recoupés avec les transactions |
| **6. IA** | Assistant conversationnel connecté aux données, profil « Connaître mon entreprise », recommandations, reconnaissance photo produit, OCR des justificatifs, quotas | Réponses chiffrées, sources indiquées, aucun chiffre inventé |
| **7. Paiement automatique** | Intégration MTN MoMo / Orange Money via agrégateur, webhooks, renouvellement, rappels J-7 / J-3 / J-1, bilan de fin d'essai | Paiement réel confirmé par le serveur |
| **8. Production** | Tests complets, audit sécurité, sauvegardes et test de restauration, documentation utilisateur et technique | Prêt à commercialiser |

Chaque phase se termine par un compte rendu : réalisé, fonctionnel, reste à faire, erreurs, décisions, suite.

---

## 8. Risques et dépendances externes

| Risque / dépendance | Mesure |
|---|---|
| Synchronisation hors ligne (doublons, stock concurrent) | UUID client + fonctions idempotentes + alertes d'anomalie + tests dédiés |
| Paiement Mobile Money | Nécessite un compte marchand chez un agrégateur (CinetPay, Notch Pay, Campay…) avec pièces de l'entreprise. En attendant : validation manuelle par vous. |
| Fiscalité | Règles configurables et versionnées ; à faire **valider par un comptable** avant d'émettre des factures fiscales. |
| IA | Nécessite une clé API (compte Anthropic) ; quotas par entreprise pour maîtriser le coût. |
| Scan code-barres | Fonctionne via la caméra du navigateur (Chrome Android) ; lecteurs USB/Bluetooth aussi supportés (ils tapent comme un clavier). |
| Imprimante thermique | Phase 1 : PDF / partage. Impression directe Bluetooth en option plus tard (support navigateur limité). |
| Région Supabase | eu-west-1 (Irlande) : latence correcte depuis le Cameroun. |

---

## 9. Coûts techniques prévisibles (mensuels)

| Poste | Démarrage | En croissance |
|---|---|---|
| Supabase | 0 $ (Free : 500 Mo base, 1 Go fichiers ; **le projet se met en pause après 7 jours d'inactivité**) | 25 $ (Pro, recommandé dès les premiers clients payants) |
| Netlify | 0 $ | 0–19 $ |
| IA (Claude) | quelques $ en test | variable, plafonnée par les quotas (modèle léger pour les tâches simples) |
| Agrégateur paiement | 0 $ fixe | ≈ 2–3,5 % par transaction |
| Nom de domaine | ≈ 10–15 $ / an | — |

---

## 10. Tests prévus

- Tests unitaires des calculs (stock, marges, créances, TVA) — Vitest.
- Tests SQL des règles RLS et d'isolation multi-entreprises.
- Tests des fonctions transactionnelles (vente, réception, retour, inventaire), y compris ventes simultanées.
- Tests de bout en bout sur écran Android émulé (Playwright) : inscription → produit → vente hors ligne → synchronisation.
- Tests des abonnements : essai, expiration, prolongation, suspension, accès en lecture seule.

---

## 11. Ce dont j'ai besoin de vous pour démarrer

1. **Validation** de ce document (ou vos corrections).
2. **Nom de l'application** (nom commercial affiché aux quincailliers).
3. **Votre email de Super Admin** (le compte qui aura accès à l'espace créateur).
4. **Dépôt GitHub** : j'ouvre le formulaire de création du dépôt, vous cliquez pour le créer.
5. Plus tard (phase 6 et 7) : clé API IA et compte agrégateur de paiement.
