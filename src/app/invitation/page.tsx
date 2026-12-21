"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { Alert, Button, ButtonLink, Input, Spinner } from "@/components/ui";
import { useAuth } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/subscription";

type Invitation = { id: string; company_id: string; company_name: string; city: string | null; role: string; invited_by: string; expires_at: string };

/** Invitation d'équipe : l'employé (connecté avec l'adresse invitée) rejoint la boutique. */
export default function InvitationPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [invitations, setInvitations] = useState<Invitation[] | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Compte créé par l'email d'invitation : il n'a pas encore de mot de passe.
  const needsPassword = !!user?.invited_at && !(user.user_metadata as { password_set?: boolean })?.password_set;

  useEffect(() => {
    if (!user) return;
    supabase()
      .rpc("my_invitations")
      .then(({ data, error: err }) => {
        if (err) setError(humanError(err));
        setInvitations((data as unknown as Invitation[]) ?? []);
      });
  }, [user]);

  async function join(inv: Invitation) {
    setError(null);
    if (needsPassword && password.length < 8) return setError("Choisissez un mot de passe d'au moins 8 caractères.");
    setBusy(inv.id);
    const sb = supabase();
    if (needsPassword) {
      const { error: pe } = await sb.auth.updateUser({ password, data: { password_set: true } });
      if (pe) {
        setBusy(null);
        return setError(humanError(pe));
      }
    }
    const { data, error: err } = await sb.rpc("accept_invitation", { p_invitation: inv.id });
    if (err) {
      setBusy(null);
      return setError(humanError(err));
    }
    try {
      localStorage.setItem("active_company", String(data));
    } catch {}
    router.replace("/app/");
  }

  if (loading) {
    return (
      <AuthShell title="Invitation">
        <Spinner />
      </AuthShell>
    );
  }

  if (!user) {
    return (
      <AuthShell title="Rejoindre une boutique" subtitle="Vous avez été invité(e) à rejoindre l'équipe d'une quincaillerie sur COMPTABLE.">
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 dark:text-slate-300">
            Connectez-vous, ou créez votre compte, <strong>avec l&apos;adresse email sur laquelle vous avez reçu l&apos;invitation</strong>. Elle apparaîtra
            ensuite automatiquement.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <ButtonLink href="/connexion/">Se connecter</ButtonLink>
            <ButtonLink href="/inscription/" variant="secondary">
              Créer mon compte
            </ButtonLink>
          </div>
          <p className="text-xs text-slate-500">En créant votre compte, ne créez pas de nouvelle boutique : l&apos;invitation vous attend après la confirmation de votre email.</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Rejoindre une boutique" subtitle={`Connecté(e) avec ${user.email}`}>
      <div className="space-y-4 text-sm">
        {error && <Alert tone="danger">{error}</Alert>}
        {!invitations ? (
          <Spinner />
        ) : invitations.length === 0 ? (
          <>
            <Alert tone="info" title="Aucune invitation en attente">
              Aucune invitation valable pour {user.email}. Vérifiez que la boutique a invité cette adresse exacte, ou demandez une nouvelle invitation
              (elles expirent après 14 jours).
            </Alert>
            <Button variant="secondary" onClick={() => router.replace("/app/")}>
              Continuer
            </Button>
          </>
        ) : (
          <>
            {needsPassword && (
              <Input
                label="Choisissez votre mot de passe"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                hint="8 caractères minimum. Il vous servira à vous reconnecter."
              />
            )}
            <ul className="space-y-3" data-testid="my-invitations">
              {invitations.map((i) => (
                <li key={i.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <p className="font-semibold">{i.company_name}</p>
                  <p className="text-slate-500">
                    {i.city ? `${i.city} · ` : ""}Rôle : {ROLE_LABEL[i.role] ?? i.role} · invité(e) par {i.invited_by} · valable jusqu&apos;au{" "}
                    {formatDate(i.expires_at)}
                  </p>
                  <Button className="mt-3" block loading={busy === i.id} disabled={!!busy} onClick={() => join(i)}>
                    Rejoindre {i.company_name}
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-center text-xs text-slate-500">
              Pas maintenant ? <Link href="/app/" className="underline">Continuer sans rejoindre</Link>
            </p>
          </>
        )}
      </div>
    </AuthShell>
  );
}
