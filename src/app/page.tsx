import Link from "next/link";
import {
  Boxes,
  ReceiptText,
  WifiOff,
  Users,
  Wallet,
  Sparkles,
  ShieldCheck,
  Smartphone,
  ArrowRight,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { Pricing } from "@/components/pricing";
import { ButtonLink } from "@/components/ui";
import { APP_NAME } from "@/config/app";

const features = [
  {
    icon: Boxes,
    title: "Stock exact, à l'unité près",
    text: "Pièces, cartons, sacs, rouleaux, mètres : chaque entrée et sortie est tracée. Vous savez ce que vous avez, sans compter à la main.",
  },
  {
    icon: ReceiptText,
    title: "Caisse rapide au comptoir",
    text: "Recherche par photo, nom ou code-barres, reçu partagé par WhatsApp, paiement en espèces, MTN MoMo, Orange Money ou à crédit.",
  },
  {
    icon: WifiOff,
    title: "Fonctionne même sans réseau",
    text: "Coupure Internet ? Le vendeur continue d'encaisser. Tout se synchronise automatiquement au retour de la connexion.",
  },
  {
    icon: Users,
    title: "Crédits clients maîtrisés",
    text: "Qui vous doit quoi, depuis quand. Paiements partiels, rappels et liste des clients débiteurs.",
  },
  {
    icon: Wallet,
    title: "Comptabilité simplifiée",
    text: "Chiffre d'affaires, marge, dépenses, valeur du stock : des chiffres clairs, sans confondre ventes et bénéfice.",
  },
  {
    icon: Sparkles,
    title: "Un assistant qui connaît votre boutique",
    text: "Posez vos questions en français : produits qui vont manquer, articles qui dorment, dépenses qui augmentent.",
  },
];

export default function Home() {
  return (
    <div className="min-h-dvh bg-white dark:bg-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" aria-label={APP_NAME}>
            <Logo />
          </Link>
          <nav className="flex items-center gap-2">
            <a href="#tarifs" className="hidden px-3 text-sm font-medium text-slate-600 hover:text-slate-900 sm:inline dark:text-slate-300">
              Tarifs
            </a>
            <ButtonLink href="/connexion/" variant="ghost" size="sm">
              Se connecter
            </ButtonLink>
            <ButtonLink href="/inscription/" size="sm">
              Essai gratuit
            </ButtonLink>
          </nav>
        </div>
      </header>

      <main>
        {/* Héros */}
        <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 sm:py-16 lg:grid-cols-2">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
              <Smartphone className="h-3.5 w-3.5" /> Pensé pour le téléphone Android
            </p>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Gérez votre quincaillerie <span className="text-brand-600 dark:text-brand-300">sans cahier</span>, sans erreur.
            </h1>
            <p className="mt-4 text-lg text-slate-600 dark:text-slate-300">
              Stock, ventes, crédits clients et dépenses au même endroit. Simple pour le vendeur, clair pour le patron. Conçu pour les
              quincailleries du Cameroun, en FCFA.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/inscription/" size="lg" icon={<ArrowRight className="h-5 w-5" />}>
                Essayer gratuitement 30 jours
              </ButtonLink>
              <ButtonLink href="#tarifs" size="lg" variant="secondary">
                Voir les tarifs
              </ButtonLink>
            </div>
            <p className="mt-3 text-sm text-slate-500">Sans carte bancaire. Toutes les fonctions incluses pendant l&apos;essai.</p>
          </div>
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/comptoir.webp"
              alt="Un quincaillier enregistre une vente sur sa tablette au comptoir"
              className="aspect-[4/3] w-full rounded-3xl object-cover shadow-xl"
              width={1280}
              height={720}
            />
            <div className="absolute -bottom-4 left-4 right-4 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:left-auto sm:w-72 dark:border-slate-700 dark:bg-slate-900/95">
              <p className="text-xs font-medium text-slate-500">Exemple de reçu</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">2 coudes laiton 20 mm · 1 rouleau câble 2,5 mm²</p>
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">Envoyé au client par WhatsApp</p>
            </div>
          </div>
        </section>

        {/* Fonctions */}
        <section className="bg-slate-50 py-14 dark:bg-slate-900/40">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              Tout ce qu&apos;il faut pour piloter votre boutique
            </h2>
            <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">
              Des écrans simples, en français, pensés pour un vendeur qui enchaîne les clients au comptoir.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f) => (
                <div key={f.title} className="card p-5">
                  <div className="inline-flex rounded-xl bg-brand-50 p-2.5 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                    <f.icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">{f.title}</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bandeau photos */}
        <section className="mx-auto grid max-w-6xl gap-4 px-4 py-14 md:grid-cols-3">
          {[
            { src: "/images/vente-mobile-money.webp", alt: "Paiement Mobile Money au comptoir", label: "Espèces, MoMo, Orange Money ou crédit" },
            { src: "/images/articles.webp", alt: "Articles de quincaillerie : câble, clous, raccords laiton, peinture", label: "Pièces, kilos, mètres, rouleaux, sacs" },
            { src: "/images/grossiste.webp", alt: "Gestionnaire d'un dépôt de matériaux suivant son activité sur téléphone", label: "Un ou plusieurs magasins" },
          ].map((p) => (
            <figure key={p.src} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={p.alt} loading="lazy" className="aspect-[16/10] w-full object-cover" />
              <figcaption className="px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-300">{p.label}</figcaption>
            </figure>
          ))}
        </section>

        {/* Tarifs */}
        <section id="tarifs" className="scroll-mt-20 bg-slate-50 py-14 dark:bg-slate-900/40">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">Des offres en FCFA, sans surprise</h2>
            <p className="mt-2 text-slate-600 dark:text-slate-300">
              Commencez gratuitement. Payez ensuite par MTN Mobile Money ou Orange Money. Vos données ne sont jamais supprimées.
            </p>
            <div className="mt-8">
              <Pricing />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14">
          <div className="flex flex-col items-start gap-4 rounded-3xl bg-brand-800 p-8 text-white sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-accent-400" />
              <div>
                <p className="text-lg font-bold">Vos données restent à vous</p>
                <p className="mt-1 text-sm text-brand-100">
                  Chaque boutique est isolée des autres, les accès sont contrôlés par rôle, et vous pouvez exporter vos données à tout moment.
                </p>
              </div>
            </div>
            <ButtonLink href="/inscription/" variant="accent" size="lg">
              Créer mon compte
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-100 py-8 text-center text-sm text-slate-500 dark:border-slate-800">
        © {new Date().getFullYear()} {APP_NAME} · Fait pour les commerçants d&apos;Afrique francophone
        <div className="mt-2 space-x-3">
          <Link href="/guide/" className="underline">Guide de démarrage</Link>
          <Link href="/conditions/" className="underline">Conditions d&apos;utilisation</Link>
          <Link href="/confidentialite/" className="underline">Confidentialité</Link>
        </div>
      </footer>
    </div>
  );
}
