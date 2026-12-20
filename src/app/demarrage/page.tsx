"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Store } from "lucide-react";
import { Logo } from "@/components/logo";
import { Alert, Button, FullPageSpinner, Input, Select } from "@/components/ui";
import { useAuth } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";

const BUSINESS_TYPES = [
  "Petite quincaillerie",
  "Quincaillerie moyenne",
  "Grande quincaillerie",
  "Grossiste en matériaux de construction",
  "Distributeur",
  "Plusieurs points de vente",
];

const CITIES = ["Douala", "Yaoundé", "Bafoussam", "Bamenda", "Garoua", "Maroua", "Ngaoundéré", "Bertoua", "Ebolowa", "Kribi", "Limbé", "Buea", "Kumba", "Nkongsamba", "Dschang", "Edéa"];

export default function DemarragePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [checking, setChecking] = useState(true);
  const [form, setForm] = useState({ name: "", city: "", phone: "", address: "", business_type: "", full_name: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/connexion/");
      return;
    }
    const meta = user.user_metadata as { full_name?: string; phone?: string };
    setForm((f) => ({ ...f, full_name: meta.full_name ?? "", phone: meta.phone ?? "" }));
    // Déjà membre d'une boutique : direction l'application
    supabase()
      .from("company_members")
      .select("company_id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(1)
      .then(({ data }) => {
        if (data && data.length) router.replace("/app/");
        else setChecking(false);
      });
  }, [authLoading, user, router]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const { data, error } = await supabase().rpc("create_company", {
      p_name: form.name,
      p_city: form.city,
      p_phone: form.phone,
      p_address: form.address,
      p_business_type: form.business_type,
      p_full_name: form.full_name,
    });
    setSaving(false);
    if (error) return setError(humanError(error));
    try {
      localStorage.setItem("active_company", data);
    } catch {}
    router.replace("/app/?bienvenue=1");
  }

  if (authLoading || checking) return <FullPageSpinner />;

  return (
    <div className="min-h-dvh px-4 py-6">
      <div className="mx-auto max-w-lg">
        <Logo />
        <div className="mt-8 flex items-center gap-3">
          <div className="rounded-2xl bg-brand-50 p-3 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Votre quincaillerie</h1>
            <p className="text-sm text-slate-500">Quelques informations pour démarrer. Vous pourrez tout compléter plus tard.</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="card mt-6 space-y-4 p-5">
          {error && <Alert tone="danger">{error}</Alert>}
          <Input label="Nom de la quincaillerie" required minLength={2} maxLength={120} value={form.name} onChange={set("name")} placeholder="Ex. Quincaillerie du Marché Central" />
          <Input label="Votre nom" value={form.full_name} onChange={set("full_name")} autoComplete="name" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Input label="Ville" required list="villes" value={form.city} onChange={set("city")} placeholder="Ex. Douala" />
              <datalist id="villes">
                {CITIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <Input label="Téléphone de la boutique" type="tel" inputMode="tel" value={form.phone} onChange={set("phone")} />
          </div>
          <Input label="Quartier / adresse" value={form.address} onChange={set("address")} placeholder="Ex. Akwa, rue Joffre" />
          <Select label="Type d'entreprise" value={form.business_type} onChange={set("business_type")}>
            <option value="">— Choisir (facultatif) —</option>
            {BUSINESS_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
            Pays : Cameroun · Devise : FCFA (XAF). Votre essai gratuit de 30 jours démarre dès la création, avec toutes les fonctions.
          </p>
          <Button type="submit" block size="lg" loading={saving}>
            Créer ma quincaillerie
          </Button>
        </form>
      </div>
    </div>
  );
}
