"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Tags } from "lucide-react";
import { Alert, Badge, Button, Card, Input, Modal, PageHeader, Spinner, Textarea } from "@/components/ui";
import { useToast } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatXAF } from "@/lib/format";
import { planFeatures } from "@/lib/subscription";
import type { Tables } from "@/lib/database.types";

type Plan = Tables<"plans">;

export default function AdminOffres() {
  const toast = useToast();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [featuresText, setFeaturesText] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase().from("plans").select("*").order("sort_order");
    if (error) return setError(humanError(error));
    setPlans(data);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  function open(p: Plan) {
    setEditing(p);
    setFeaturesText(planFeatures(p.features).join("\n"));
  }

  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const { error } = await supabase()
      .from("plans")
      .update({
        name: editing.name.trim(),
        description: editing.description,
        price_xaf: editing.price_xaf,
        billing_period_days: editing.billing_period_days,
        trial_days: editing.trial_days,
        grace_days: editing.grace_days,
        max_users: editing.max_users,
        max_stores: editing.max_stores,
        ai_monthly_quota: editing.ai_monthly_quota,
        is_active: editing.is_active,
        is_public: editing.is_public,
        features: featuresText.split("\n").map((l) => l.trim()).filter(Boolean),
      })
      .eq("id", editing.id);
    setSaving(false);
    if (error) return toast(humanError(error), "error");
    toast(`Offre « ${editing.name} » enregistrée.`);
    setEditing(null);
    load();
  }

  return (
    <>
      <PageHeader title="Offres et tarifs" description="Les prix, limites et quotas sont lus par l'application en temps réel : aucun tarif n'est écrit dans le code." />
      {error && <Alert tone="danger">{error}</Alert>}
      {!plans ? (
        <Spinner />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {plans.map((p) => (
            <Card key={p.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold">{p.name}</h3>
                    {!p.is_active && <Badge tone="danger">Désactivée</Badge>}
                    {p.is_active && !p.is_public && <Badge>Masquée</Badge>}
                    {p.is_trial && <Badge tone="info">Essai</Badge>}
                  </div>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums">
                    {p.is_trial ? `Gratuit ${p.trial_days} j` : `${formatXAF(p.price_xaf)}`}
                    {!p.is_trial && <span className="text-sm font-normal text-slate-500"> / {p.billing_period_days} j</span>}
                  </p>
                </div>
                <Button size="sm" variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => open(p)}>
                  Modifier
                </Button>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <Limit label="Utilisateurs" value={p.max_users ?? "Illimité"} />
                <Limit label="Points de vente" value={p.max_stores ?? "Illimité"} />
                <Limit label="Quota IA / mois" value={`${p.ai_monthly_quota} questions`} />
                <Limit label="Délai de grâce" value={`${p.grace_days} j`} />
              </dl>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={`Modifier l'offre ${editing?.name ?? ""}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Annuler
            </Button>
            <Button type="submit" form="plan-form" loading={saving}>
              Enregistrer
            </Button>
          </>
        }
      >
        {editing && (
          <form id="plan-form" onSubmit={save} className="space-y-4">
            <Alert tone="info">Un changement de prix s&apos;applique aux prochains paiements. Les paiements déjà enregistrés ne changent pas.</Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nom" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              {editing.is_trial ? (
                <Input label="Durée de l'essai (jours)" type="number" min={1} required value={editing.trial_days} onChange={(e) => setEditing({ ...editing, trial_days: Number(e.target.value) })} />
              ) : (
                <Input label="Prix (FCFA)" type="number" min={0} required value={editing.price_xaf} onChange={(e) => setEditing({ ...editing, price_xaf: Number(e.target.value) })} />
              )}
              {!editing.is_trial && (
                <Input label="Période facturée (jours)" type="number" min={1} required value={editing.billing_period_days} onChange={(e) => setEditing({ ...editing, billing_period_days: Number(e.target.value) })} />
              )}
              {!editing.is_trial && (
                <Input label="Délai de grâce (jours)" type="number" min={0} required value={editing.grace_days} onChange={(e) => setEditing({ ...editing, grace_days: Number(e.target.value) })} />
              )}
              <Input label="Utilisateurs max" type="number" min={1} value={editing.max_users ?? ""} onChange={(e) => setEditing({ ...editing, max_users: num(e.target.value) })} hint="Vide = illimité" />
              <Input label="Points de vente max" type="number" min={1} value={editing.max_stores ?? ""} onChange={(e) => setEditing({ ...editing, max_stores: num(e.target.value) })} hint="Vide = illimité" />
              <Input label="Quota IA (questions / mois)" type="number" min={0} required value={editing.ai_monthly_quota} onChange={(e) => setEditing({ ...editing, ai_monthly_quota: Number(e.target.value) })} />
            </div>
            <Textarea label="Description" value={editing.description ?? ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
            <Textarea label="Fonctionnalités affichées (une par ligne)" className="min-h-36" value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} />
            <div className="flex flex-wrap gap-6 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} />
                Offre active
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4" checked={editing.is_public} onChange={(e) => setEditing({ ...editing, is_public: e.target.checked })} />
                Visible sur la page des tarifs
              </label>
            </div>
          </form>
        )}
      </Modal>
      <p className="mt-6 flex items-center gap-2 text-xs text-slate-500">
        <Tags className="h-4 w-4" /> L&apos;application des limites d&apos;utilisateurs et de quotas IA arrive avec les modules Employés (phase 4) et Assistant IA (phase 6). La limite de points de vente est déjà appliquée par la base de données.
      </p>
    </>
  );
}

function Limit({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
