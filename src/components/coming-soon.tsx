"use client";

import { Construction } from "lucide-react";
import { usePathname } from "next/navigation";
import { APP_NAV } from "./app-shell";
import { Card, EmptyState, PageHeader } from "./ui";

const PHASE_CONTENT: Record<number, string> = {
  2: "Fiches produits avec photo, catégories, unités et conversions (carton, sac, rouleau…), codes-barres, stock initial, entrées, sorties, inventaires et alertes de rupture.",
  3: "Écran de vente rapide, paiements mixtes (espèces, MTN MoMo, Orange Money, crédit), reçus partagés par WhatsApp, sessions de caisse et ventes hors connexion.",
  4: "Fichier clients et créances, fournisseurs, commandes et réceptions, dépenses et budgets.",
  5: "Chiffre d'affaires, marge, résultat estimatif, trésorerie, valeur du stock, rapports PDF / Excel.",
  6: "Assistant conversationnel connecté à vos vraies données, recommandations et profil « Connaître mon entreprise ».",
};

/** Indique honnêtement qu'un module n'est pas encore livré, sans faux écran. */
export function ComingSoon() {
  const pathname = usePathname();
  const item = APP_NAV.find((n) => pathname.startsWith(n.href) && n.href !== "/app/");
  const phase = item?.phase ?? 0;
  return (
    <>
      <PageHeader title={item?.label ?? "Module"} />
      <Card>
        <EmptyState
          icon={<Construction className="h-6 w-6" />}
          title="Module en cours de développement"
          description={
            <>
              Ce module arrive avec la phase {phase} du projet. Il n&apos;est pas encore utilisable : aucune donnée n&apos;est affichée ici
              pour ne pas vous induire en erreur.
              {PHASE_CONTENT[phase] && <span className="mt-3 block text-slate-600 dark:text-slate-300">Contenu prévu : {PHASE_CONTENT[phase]}</span>}
            </>
          }
        />
      </Card>
    </>
  );
}
