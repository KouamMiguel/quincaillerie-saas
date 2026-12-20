# QuincaGest — SaaS de gestion pour quincailleries (Cameroun)

Gestion de stock, caisse et comptabilité simplifiée, pensée pour le téléphone Android et les connexions instables.
Le nom commercial se règle dans `NEXT_PUBLIC_APP_NAME` (`src/config/app.ts`).

## Stack

| Couche | Choix |
|---|---|
| Interface | Next.js 16 (App Router, **export statique**), React 19, Tailwind CSS 4, lucide-react |
| Données, auth, fichiers | Supabase : Postgres + RLS, Auth, Storage (bucket `media`) |
| Hébergement | Netlify (`netlify.toml`, dossier publié : `out/`) |

L'application tourne entièrement dans le navigateur, ce qui prépare le mode hors ligne (service worker + IndexedDB, phase 3).
**La sécurité ne dépend pas de l'interface** : chaque table est protégée par RLS, et les opérations sensibles
(inscription d'une boutique, actions Super Admin, paiements) passent par des fonctions SQL qui revérifient les droits.

## Démarrer en local

```bash
cp .env.example .env.local   # puis renseigner l'URL et la clé publishable Supabase
npm install
npm run dev
```

## Base de données

Les migrations sont dans `supabase/migrations/` (appliquées dans l'ordre).
`supabase/tests/phase1_isolation.sql` vérifie l'isolation entre boutiques et les droits Super Admin :
il s'exécute dans un bloc qui se termine par une exception (rien n'est conservé) et ne doit contenir aucun `(BAD)`.

Super Admin : un compte devient Super Admin si son email figure dans `platform_admin_emails`
(table non lisible depuis l'API, alimentée directement en SQL, jamais dans le dépôt) **et** si l'email est confirmé.

## État d'avancement

| Phase | Contenu | État |
|---|---|---|
| 0 | Projet, design system, PWA (manifeste, icônes) | ✅ |
| 1 | Inscription, boutique, essai 30 j, rôles et permissions, points de vente, logo, abonnements, Super Admin | ✅ |
| 2 | Produits, photos, unités, codes-barres, stock | À faire |
| 3 | Caisse, reçus, mode hors ligne | À faire |
| 4 | Clients et crédits, fournisseurs, dépenses, employés | À faire |
| 5 | Finances, tableau de bord chiffré, rapports | À faire |
| 6 | Assistant IA | À faire |
| 7 | Paiement Mobile Money automatique (agrégateur) | À faire |

Les modules non livrés sont affichés comme « en cours de développement », sans données fictives.

Voir `docs/01-audit-architecture.md` pour l'architecture complète.
