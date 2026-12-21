import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Guide de démarrage" };

const STEPS: { title: string; items: React.ReactNode[] }[] = [
  {
    title: "1. Créer votre compte (5 minutes)",
    items: [
      <>Sur <Link href="/inscription/" className="underline">la page d&apos;inscription</Link>, saisissez votre nom, téléphone, email et un mot de passe.</>,
      "Ouvrez l'email de confirmation (regardez aussi dans les spams) et cliquez sur le lien.",
      "Donnez le nom de votre quincaillerie et votre ville : votre boutique est créée avec 30 jours d'essai gratuit.",
      "Sur téléphone, ajoutez l'application à l'écran d'accueil (menu du navigateur → « Ajouter à l'écran d'accueil »).",
    ],
  },
  {
    title: "2. Préparer la boutique",
    items: [
      "Paramètres : vérifiez le nom, le téléphone, l'adresse et le message en bas des reçus.",
      "Produits : ajoutez vos articles avec le prix de vente ET le prix d'achat (sinon la marge sera fausse). Le code-barres peut se scanner avec l'appareil photo.",
      "Unités : un même article peut se vendre au sac, au kilo, au mètre ou à la pièce.",
      "Stock : faites une entrée de stock (ou un inventaire) pour enregistrer les quantités de départ.",
    ],
  },
  {
    title: "3. Vendre au quotidien",
    items: [
      "Caisse : ouvrez la caisse le matin avec le montant du fond de caisse.",
      "Vendre : choisissez les articles, le client si besoin, puis le moyen de paiement (espèces, MTN MoMo, Orange Money, crédit…).",
      "Pour le Mobile Money, notez la référence de la transaction : le paiement reste « à vérifier » tant que vous ne l'avez pas confirmé sur votre relevé.",
      "Reçu : imprimez-le ou partagez-le par WhatsApp depuis la vente.",
      "Sans internet, vous pouvez continuer à vendre : les ventes partent automatiquement au serveur au retour du réseau.",
      "Le soir, fermez la caisse en comptant l'argent : l'application affiche l'écart éventuel.",
    ],
  },
  {
    title: "4. Clients, fournisseurs et dépenses",
    items: [
      "Clients et crédits : suivez ce que chaque client vous doit et enregistrez ses remboursements.",
      "Fournisseurs : gardez leurs coordonnées sous la main.",
      "Dépenses : loyer, salaires, transport, électricité… Les achats de marchandises vont en stock, ils ne sont pas une perte.",
    ],
  },
  {
    title: "5. Suivre vos chiffres",
    items: [
      "Tableau de bord : ventes du jour et du mois.",
      "Stock : les articles en rupture ou sous le seuil d'alerte sont signalés.",
      "Résultat du mois : chiffre d'affaires, marge, dépenses, pertes et bénéfice net, comparés au mois précédent.",
      "Rapports : téléchargez vos ventes, encaissements, dépenses, résultat et stock en fichier Excel (CSV) pour votre comptable.",
    ],
  },
  {
    title: "6. Ajouter vos employés",
    items: [
      "Équipe : invitez un employé avec son adresse email et choisissez son rôle (vendeur, caissier, gestionnaire de stock, comptable, responsable).",
      "Il se connecte avec cette adresse et accepte l'invitation. Vous pouvez aussi lui envoyer le lien par WhatsApp.",
      "Un vendeur ne voit pas vos marges ni vos bénéfices. Vous pouvez retirer un employé à tout moment, son historique reste.",
    ],
  },
  {
    title: "7. Payer l'abonnement",
    items: [
      "Abonnement : choisissez votre offre et payez par Mobile Money en suivant les instructions affichées.",
      "L'abonnement est activé seulement après vérification du paiement. Une capture d'écran ne suffit pas.",
      "Si l'abonnement expire, vos données ne sont jamais supprimées : elles restent consultables et redeviennent modifiables après paiement.",
    ],
  },
];

export default function GuidePage() {
  return (
    <LegalPage title="Guide de démarrage COMPTABLE" updated="décembre 2026">
      <p>Ce guide vous accompagne de l&apos;inscription à votre premier résultat du mois. Gardez-le sous la main pendant la première semaine.</p>
      {STEPS.map((s) => (
        <section key={s.title}>
          <h2>{s.title}</h2>
          <ul className="mt-2 space-y-1.5">
            {s.items.map((it, i) => (
              <li key={i}>{it}</li>
            ))}
          </ul>
        </section>
      ))}
      <h2>Conseils pour bien démarrer</h2>
      <ul className="mt-2 space-y-1.5">
        <li>Commencez par vos 20 à 50 articles les plus vendus, puis complétez au fil des jours.</li>
        <li>Enregistrez chaque vente, même petite : c&apos;est ce qui rend le résultat du mois juste.</li>
        <li>Vérifiez les paiements Mobile Money chaque jour sur votre relevé.</li>
        <li>Besoin d&apos;aide ? Écrivez-nous sur WhatsApp au numéro affiché sur la page Abonnement.</li>
      </ul>
    </LegalPage>
  );
}
