"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { Alert, Button, Input, Spinner } from "@/components/ui";
import { useAuth, useToast } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { homeFor } from "@/lib/redirect";

export default function ReinitialiserPage() {
  const router = useRouter();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Le mot de passe doit contenir au moins 8 caractères.");
    if (password !== confirm) return setError("Les deux mots de passe ne sont pas identiques.");
    setLoading(true);
    const { error } = await supabase().auth.updateUser({ password });
    setLoading(false);
    if (error) return setError(humanError(error));
    toast("Mot de passe modifié.");
    if (user) router.replace(await homeFor(user.id));
  }

  if (authLoading) return <Spinner className="min-h-dvh" />;

  return (
    <AuthShell title="Nouveau mot de passe">
      {!user ? (
        <Alert tone="warning" title="Lien expiré ou invalide">
          Redemandez un lien depuis la page « Mot de passe oublié ».
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Alert tone="danger">{error}</Alert>}
          <Input label="Nouveau mot de passe" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Input label="Confirmer" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <Button type="submit" block size="lg" loading={loading}>
            Enregistrer
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
