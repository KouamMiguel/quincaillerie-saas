"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { Alert, Button, Input } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";

export default function MotDePasseOubliePage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase().auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reinitialiser-mot-de-passe/`,
    });
    setLoading(false);
    if (error) return setError(humanError(error));
    setSent(true);
  }

  return (
    <AuthShell
      title="Mot de passe oublié"
      subtitle="Recevez un lien par email pour choisir un nouveau mot de passe."
      footer={
        <Link href="/connexion/" className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
          Retour à la connexion
        </Link>
      }
    >
      {sent ? (
        <Alert tone="success" title="Email envoyé">
          Si un compte existe pour {email}, vous allez recevoir un lien. Pensez à vérifier vos courriers indésirables.
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Alert tone="danger">{error}</Alert>}
          <Input label="Adresse email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" block size="lg" loading={loading}>
            Envoyer le lien
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
