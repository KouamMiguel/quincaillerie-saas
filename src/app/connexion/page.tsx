"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { Alert, Button, Input } from "@/components/ui";
import { useAuth } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { homeFor } from "@/lib/redirect";

export default function ConnexionPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Déjà connecté : on redirige directement
  useEffect(() => {
    if (!authLoading && user) homeFor(user.id).then((to) => router.replace(to));
  }, [authLoading, user, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { data, error } = await supabase().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) {
      setLoading(false);
      return setError(humanError(error));
    }
    router.replace(await homeFor(data.user.id));
  }

  return (
    <AuthShell
      title="Bon retour"
      subtitle="Connectez-vous pour accéder à votre boutique."
      footer={
        <>
          Pas encore de compte ?{" "}
          <Link href="/inscription/" className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
            Essai gratuit de 30 jours
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <Input label="Adresse email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input
          label="Mot de passe"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div className="text-right">
          <Link href="/mot-de-passe-oublie/" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
            Mot de passe oublié ?
          </Link>
        </div>
        <Button type="submit" block size="lg" loading={loading}>
          Se connecter
        </Button>
      </form>
    </AuthShell>
  );
}
