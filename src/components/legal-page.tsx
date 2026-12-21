import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

/** Mise en page des pages de texte publiques (guide, conditions, confidentialité). */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <Link href="/" className="inline-block">
        <Logo />
      </Link>
      <h1 className="mt-8 text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">Dernière mise à jour : {updated}</p>
      <div className="legal mt-6 space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300 [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-slate-900 dark:[&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
      <p className="mt-10 text-sm text-slate-500">
        <Link href="/guide/" className="underline">Guide</Link> ·{" "}
        <Link href="/conditions/" className="underline">Conditions d&apos;utilisation</Link> ·{" "}
        <Link href="/confidentialite/" className="underline">Confidentialité</Link> · <Link href="/" className="underline">Accueil</Link>
      </p>
    </div>
  );
}
