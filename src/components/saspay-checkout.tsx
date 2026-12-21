"use client";

import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Tables } from "@/lib/database.types";
import { formatXAF } from "@/lib/format";
import { humanError } from "@/lib/errors";
import { Alert, Button, Card, CardHeader } from "@/components/ui";

type Plan = Tables<"plans">;
type Result = { tone: "success" | "warning" | "danger" | "info"; title: string; text: string };

async function invokeError(err: unknown) {
  let msg = humanError(err);
  const ctx = (err as { context?: Response }).context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const j = await ctx.json();
      if (j?.error) msg = j.error;
      if (/HTTP 40[13]/.test(msg)) msg = "SasPay a refusé la clé API configurée. Le Super Admin doit vérifier la clé et le mode (test ou réel).";
    } catch {
      /* réponse non JSON */
    }
  }
  return msg;
}

const RESULT: Record<string, Result> = {
  confirmed: { tone: "success", title: "Paiement confirmé", text: "SasPay a confirmé votre paiement. Votre abonnement est prolongé." },
  pending: {
    tone: "info",
    title: "Paiement en cours de vérification",
    text: "Nous n'avons pas encore la confirmation de l'opérateur. Validez la demande sur votre téléphone puis cliquez sur « Vérifier à nouveau ».",
  },
  failed: { tone: "danger", title: "Paiement non abouti", text: "Le paiement a échoué ou le montant ne correspond pas. Aucun accès n'a été prolongé." },
  cancelled: { tone: "warning", title: "Paiement annulé ou expiré", text: "Aucun montant n'a été validé. Vous pouvez recommencer." },
};

/**
 * Paiement en ligne de l'abonnement (MTN / Orange) via SasPay.
 * N'apparaît que si le Super Admin a configuré SasPay. La confirmation vient toujours du serveur, jamais du retour de page.
 */
export function SaspayCheckout({ companyId, canPay, onConfirmed }: { companyId: string; canPay: boolean; onConfirmed: () => void }) {
  const [enabled, setEnabled] = useState<{ enabled: boolean; mode: string } | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<{ id: string; status: string } | null>(null);

  useEffect(() => {
    const sb = supabase();
    sb.rpc("saspay_enabled").then(({ data }) => setEnabled((data as { enabled: boolean; mode: string }) ?? { enabled: false, mode: "sandbox" }));
    sb.from("plans")
      .select("*")
      .eq("is_active", true)
      .eq("is_public", true)
      .eq("is_trial", false)
      .gt("price_xaf", 0)
      .order("sort_order")
      .then(({ data }) => setPlans(data ?? []));
  }, []);

  async function verify(id: string) {
    setBusy("check");
    setError(null);
    const { data, error: err } = await supabase().functions.invoke("saspay", { body: { action: "check", payment_id: id } });
    setBusy(null);
    if (err) {
      setError(await invokeError(err));
      return;
    }
    setCheck({ id, status: data?.status ?? "pending" });
    if (data?.status === "confirmed") onConfirmed();
  }

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("paiement");
    if (id && /^[0-9a-f-]{36}$/i.test(id)) Promise.resolve().then(() => verify(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function pay(plan: Plan) {
    if (!navigator.onLine) {
      setError("Pas de connexion internet : le paiement en ligne nécessite le réseau.");
      return;
    }
    setBusy(plan.id);
    setError(null);
    const { data, error: err } = await supabase().functions.invoke("saspay", {
      body: { action: "checkout", company_id: companyId, plan_id: plan.id },
    });
    if (err || !data?.checkout_url) {
      setBusy(null);
      setError(err ? await invokeError(err) : "Le paiement n'a pas pu être créé.");
      return;
    }
    window.location.assign(data.checkout_url);
  }

  if (!enabled?.enabled && !check) return null;
  const r = check ? RESULT[check.status] ?? RESULT.pending : null;

  return (
    <Card>
      <CardHeader
        title="Payer en ligne par Mobile Money"
        description="MTN Mobile Money ou Orange Money, confirmation automatique."
        icon={<Smartphone className="h-5 w-5" />}
      />
      <div className="space-y-4 p-5 text-sm" data-testid="saspay-card">
        {r && check && (
          <Alert
            tone={r.tone}
            title={r.title}
            action={
              check.status === "pending" ? (
                <Button size="sm" variant="secondary" loading={busy === "check"} onClick={() => verify(check.id)}>
                  Vérifier à nouveau
                </Button>
              ) : undefined
            }
          >
            <span data-testid="saspay-result">{r.text}</span>
          </Alert>
        )}
        {error && (
          <div data-testid="saspay-error">
            <Alert tone="danger">{error}</Alert>
          </div>
        )}
        {enabled?.mode === "sandbox" && enabled.enabled && (
          <Alert tone="warning" title="Mode test">
            Le paiement en ligne est en mode test : aucun argent réel n&apos;est débité et l&apos;abonnement test est prolongé.
          </Alert>
        )}
        {enabled?.enabled &&
          (canPay ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {plans.map((p) => (
                <div key={p.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <div>
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-lg font-bold tabular-nums">
                      {formatXAF(p.price_xaf)} <span className="text-xs font-normal text-slate-500">/ {p.billing_period_days} jours</span>
                    </p>
                  </div>
                  <Button loading={busy === p.id} disabled={!!busy} onClick={() => pay(p)} icon={<Smartphone className="h-4 w-4" />}>
                    Payer {formatXAF(p.price_xaf)}
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-500">Seul le propriétaire ou un administrateur de la boutique peut payer l&apos;abonnement.</p>
          ))}
        <p className="text-xs text-slate-500">
          Vous êtes redirigé vers la page de paiement sécurisée SasPay. Votre abonnement est prolongé uniquement quand l&apos;opérateur a confirmé
          le paiement.
        </p>
      </div>
    </Card>
  );
}
