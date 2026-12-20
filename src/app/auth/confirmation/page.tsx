"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { Alert, Spinner } from "@/components/ui";
import { useAuth } from "@/components/providers";
import { homeFor } from "@/lib/redirect";
import { useQueryParam } from "@/lib/hooks";

/** Retour du lien de confirmation d'email : le client Supabase échange le code contre une session. */
export default function ConfirmationPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (user) homeFor(user.id).then((to) => router.replace(to));
  }, [user, router]);

  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 8000);
    return () => clearTimeout(t);
  }, []);

  const errorDesc = useQueryParam("error_description");

  return (
    <AuthShell title="Confirmation du compte">
      {errorDesc ? (
        <Alert tone="danger" title="Le lien n'a pas pu être validé">
          {errorDesc}. <Link href="/connexion/" className="font-semibold underline">Se connecter</Link>
        </Alert>
      ) : !loading && !user && timedOut ? (
        <Alert tone="warning" title="Lien expiré ou déjà utilisé">
          Votre compte est peut-être déjà confirmé. <Link href="/connexion/" className="font-semibold underline">Se connecter</Link>
        </Alert>
      ) : (
        <Spinner label="Activation de votre compte…" />
      )}
    </AuthShell>
  );
}
