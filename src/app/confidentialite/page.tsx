import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Politique de confidentialité" };

export default function ConfidentialitePage() {
  return (
    <LegalPage title="Politique de confidentialité" updated="25 décembre 2026">
      <p>Cette page explique quelles données COMPTABLE traite, pourquoi, et quels sont vos droits.</p>
      <h2>1. Données traitées</h2>
      <ul>
        <li>Compte : nom, adresse email, téléphone, mot de passe (stocké chiffré, jamais lisible).</li>
        <li>Boutique : nom, ville, magasins, produits, photos, stock, ventes, clients (nom, téléphone, crédits), fournisseurs, dépenses.</li>
        <li>Abonnement : offre, paiements, références de transaction. Nous ne recevons jamais votre code secret Mobile Money.</li>
        <li>Journal de sécurité : actions importantes (connexion à l&apos;espace, annulations, changements de droits) pour prévenir la fraude.</li>
      </ul>
      <h2>2. Pourquoi</h2>
      <ul>
        <li>Faire fonctionner l&apos;application et synchroniser vos appareils.</li>
        <li>Gérer votre abonnement et confirmer vos paiements.</li>
        <li>Assurer la sécurité et l&apos;assistance.</li>
      </ul>
      <p>Nous n&apos;utilisons pas vos données pour de la publicité et nous ne les vendons pas.</p>
      <h2>3. Qui y a accès</h2>
      <ul>
        <li>Vous et les membres de votre équipe, selon les droits donnés par le propriétaire.</li>
        <li>Notre équipe, uniquement pour l&apos;assistance, la facturation et la sécurité.</li>
        <li>
          Nos prestataires techniques : hébergement de la base de données et des fichiers (Supabase), hébergement du site (Netlify), paiement en
          ligne (SasPay et les opérateurs Mobile Money) et, si la fonction est activée, l&apos;analyse IA (Anthropic, qui ne reçoit que des chiffres
          agrégés, sans nom de client). Ces prestataires peuvent héberger des données hors du Cameroun.
        </li>
      </ul>
      <h2>4. Conservation</h2>
      <p>
        Les données de votre boutique sont conservées tant que votre compte existe, y compris après la fin de l&apos;abonnement, pour que vous ne
        perdiez jamais votre historique. Vous pouvez demander leur export ou leur suppression définitive auprès du support.
      </p>
      <h2>5. Sécurité</h2>
      <p>
        Connexions chiffrées (HTTPS), cloisonnement strict entre boutiques au niveau de la base de données, droits par rôle vérifiés sur le serveur,
        clés secrètes conservées uniquement côté serveur. Sur un appareil partagé, déconnectez-vous après usage : une copie des données utiles au
        mode hors ligne est gardée sur l&apos;appareil.
      </p>
      <h2>6. Vos droits</h2>
      <p>
        Vous pouvez demander l&apos;accès, la correction, l&apos;export ou la suppression de vos données personnelles, ou vous opposer à un
        traitement, en contactant le support indiqué dans l&apos;application. Ces droits s&apos;exercent conformément à la réglementation
        camerounaise applicable à la protection des données personnelles.
      </p>
      <h2>7. Modifications</h2>
      <p>Toute modification importante de cette politique sera signalée dans l&apos;application.</p>
    </LegalPage>
  );
}
