"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Tables } from "@/lib/database.types";
import { formatXAF } from "@/lib/format";
import { planFeatures } from "@/lib/subscription";
import { ButtonLink, Spinner, cn } from "@/components/ui";

type Plan = Tables<"plans">;

/** Grille tarifaire lue en base : les prix ne sont jamais écrits en dur dans le code. */
export function Pricing({ ctaHref = "/inscription/", currentPlanId }: { ctaHref?: string; currentPlanId?: string | null }) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    supabase()
      .from("plans")
      .select("*")
      .eq("is_active", true)
      .eq("is_public", true)
      .order("sort_order")
      .then(({ data, error }) => {
        if (error) setError(true);
        else setPlans(data);
      });
  }, []);

  if (error) return <p className="text-center text-sm text-slate-500">Les offres n&apos;ont pas pu être chargées. Vérifiez votre connexion.</p>;
  if (!plans) return <Spinner label="Chargement des offres…" />;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {plans.map((p) => {
        const highlight = p.code === "pro";
        const current = currentPlanId === p.id;
        return (
          <div
            key={p.id}
            className={cn(
              "card relative flex flex-col p-5",
              highlight && "border-brand-500 ring-2 ring-brand-500/20 dark:border-brand-400",
            )}
          >
            {highlight && (
              <span className="absolute -top-3 left-5 rounded-full bg-accent-500 px-3 py-0.5 text-xs font-semibold text-white">
                Le plus choisi
              </span>
            )}
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{p.name}</h3>
            <p className="mt-1 min-h-10 text-sm text-slate-500 dark:text-slate-400">{p.description}</p>
            <p className="mt-4">
              {p.is_trial ? (
                <>
                  <span className="text-3xl font-extrabold text-slate-900 dark:text-white">Gratuit</span>
                  <span className="ml-1 text-sm text-slate-500">pendant {p.trial_days} jours</span>
                </>
              ) : (
                <>
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums dark:text-white">{formatXAF(p.price_xaf)}</span>
                  <span className="ml-1 text-sm text-slate-500">/ {p.billing_period_days === 30 ? "mois" : `${p.billing_period_days} jours`}</span>
                </>
              )}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {p.max_users ? `${p.max_users} utilisateur${p.max_users > 1 ? "s" : ""}` : "Utilisateurs sur mesure"} ·{" "}
              {p.max_stores ? `${p.max_stores} point${p.max_stores > 1 ? "s" : ""} de vente` : "Points de vente sur mesure"}
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              {planFeatures(p.features).map((f) => (
                <li key={f} className="flex gap-2 text-slate-700 dark:text-slate-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  {f}
                </li>
              ))}
            </ul>
            {current ? (
              <span className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Votre offre actuelle
              </span>
            ) : (
              <ButtonLink href={ctaHref} variant={highlight ? "primary" : "secondary"} className="mt-5">
                {p.is_trial ? "Commencer l'essai gratuit" : "Choisir cette offre"}
              </ButtonLink>
            )}
          </div>
        );
      })}
    </div>
  );
}
