"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { Alert, Button, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";

export default function InscriptionPage() {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: "", phone: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.password.length < 8) return setError("Le mot de passe doit contenir au moins 8 caractères.");
    setLoading(true);
    const { data, error } = await supabase().auth.signUp({
      email: form.email.trim().toLowerCase(),
      password: form.password,
      options: {
        data: { full_name: form.full_name.trim(), phone: form.phone.trim() },
        emailRedirectTo: `${window.location.origin}/auth/confirmation/`,
      },
    });
    setLoading(false);
    if (error) return setError(humanError(error));
    // Si la confirmation d'email est désactivée, la session est immédiate
    if (data.session) router.replace("/demarrage/");
    else setSentTo(form.email.trim());
  }

  if (sentTo) {
    return (
      <AuthShell title="Vérifiez votre boîte email">
        <div className="card p-5 text-center">
          <MailCheck className="mx-auto h-10 w-10 text-brand-600" />
          <p className="mt-3 text-slate-700 dark:text-slate-300">
            Nous avons envoyé un lien de confirmation à <strong>{sentTo}</strong>. Ouvrez-le pour activer votre compte et créer votre
            quincaillerie.
          </p>
          <p className="mt-3 text-sm text-slate-500">Pensez à regarder dans les courriers indésirables (spam).</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Créer votre compte"
      subtitle="30 jours d'essai gratuit, toutes les fonctions incluses."
      footer={
        <>
          Déjà inscrit ?{" "}
          <Link href="/connexion/" className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
            Se connecter
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <Input label="Nom et prénom" required autoComplete="name" value={form.full_name} onChange={set("full_name")} placeholder="Ex. Jean-Paul Mbarga" />
        <Input
          label="Téléphone"
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={set("phone")}
          placeholder="Ex. 6 90 00 00 00"
          hint="Pour vous contacter au sujet de votre abonnement."
        />
        <Input label="Adresse email" required type="email" autoComplete="email" value={form.email} onChange={set("email")} placeholder="vous@exemple.com" />
        <Input
          label="Mot de passe"
          required
          type="password"
          autoComplete="new-password"
          minLength={8}
          value={form.password}
          onChange={set("password")}
          hint="Au moins 8 caractères."
        />
        <Button type="submit" block size="lg" loading={loading}>
          Créer mon compte
        </Button>
        <p className="text-center text-xs text-slate-500">
          En créant un compte, vous acceptez les{" "}
          <Link href="/conditions/" className="underline">conditions d&apos;utilisation</Link> et la{" "}
          <Link href="/confidentialite/" className="underline">politique de confidentialité</Link>.
        </p>
      </form>
    </AuthShell>
  );
}
