import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Conditions d'utilisation" };

export default function ConditionsPage() {
  return (
    <LegalPage title="Conditions d'utilisation" updated="25 décembre 2026">
      <p>
        Les présentes conditions encadrent l&apos;utilisation de COMPTABLE, application en ligne de gestion de stock, de ventes et de comptabilité
        simplifiée destinée aux quincailleries et commerces. En créant un compte ou en utilisant l&apos;application, vous les acceptez.
      </p>
      <h2>1. Le service</h2>
      <p>
        COMPTABLE permet d&apos;enregistrer vos produits, votre stock, vos ventes, vos clients, vos dépenses et de consulter des indicateurs comme le
        résultat du mois. Les calculs sont fournis à titre d&apos;aide à la gestion : ils dépendent des informations que vous saisissez et ne
        remplacent ni un expert-comptable ni vos obligations fiscales et comptables (OHADA, déclarations, TVA).
      </p>
      <h2>2. Compte et équipe</h2>
      <ul>
        <li>Vous êtes responsable de l&apos;exactitude des informations saisies et de la confidentialité de votre mot de passe.</li>
        <li>Le propriétaire de la boutique décide qui fait partie de son équipe et avec quels droits. Il peut retirer un employé à tout moment ; l&apos;historique des opérations est conservé.</li>
        <li>Toute activité réalisée depuis un compte est réputée faite par son titulaire.</li>
      </ul>
      <h2>3. Abonnement et paiement</h2>
      <ul>
        <li>Un essai gratuit peut être proposé. Ensuite, l&apos;accès en écriture nécessite un abonnement payé selon la grille affichée dans l&apos;application.</li>
        <li>Un paiement n&apos;est pris en compte qu&apos;après sa confirmation (vérification par notre équipe ou confirmation de l&apos;opérateur pour le paiement en ligne). Une déclaration ou une capture d&apos;écran ne suffit pas.</li>
        <li>Le paiement en ligne est traité par un prestataire tiers (SasPay) et les opérateurs Mobile Money ; leurs propres conditions et frais s&apos;appliquent.</li>
        <li>Sans renouvellement, la boutique passe en lecture seule après la période de grâce. Vos données ne sont pas supprimées et redeviennent modifiables après paiement.</li>
      </ul>
      <h2>4. Vos données</h2>
      <p>
        Les données de votre boutique vous appartiennent. Nous ne les vendons pas. Leur traitement est décrit dans la{" "}
        <Link href="/confidentialite/" className="underline">politique de confidentialité</Link>.
      </p>
      <h2>5. Utilisation interdite</h2>
      <p>Il est interdit d&apos;utiliser COMPTABLE pour des activités illégales, de tenter d&apos;accéder aux données d&apos;une autre boutique ou de perturber le service.
        Nous pouvons suspendre un compte en cas d&apos;abus.</p>
      <h2>6. Disponibilité et responsabilité</h2>
      <p>
        Nous faisons nos meilleurs efforts pour que le service soit disponible et sécurisé, y compris en mode hors ligne, sans pouvoir garantir une
        disponibilité permanente. Notre responsabilité est limitée au montant de l&apos;abonnement payé au cours des trois derniers mois, sauf faute
        lourde ou disposition légale contraire.
      </p>
      <h2>7. Modifications</h2>
      <p>Ces conditions peuvent évoluer. Les changements importants vous seront signalés dans l&apos;application avant leur entrée en vigueur.</p>
      <h2>8. Contact et droit applicable</h2>
      <p>
        Pour toute question, utilisez les coordonnées du support indiquées dans l&apos;application. Ces conditions sont soumises au droit camerounais ;
        à défaut d&apos;accord amiable, les tribunaux compétents du Cameroun seront saisis.
      </p>
    </LegalPage>
  );
}
