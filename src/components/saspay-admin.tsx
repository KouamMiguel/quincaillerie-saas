"use client";

import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { Alert, Button, Card, CardHeader, Input, Select } from "@/components/ui";
import { useToast } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";

type Status = { mode: "sandbox" | "live"; key_configured: boolean; key_last4?: string | null; key_kind?: "test" | "live" | null; webhook_configured: boolean };

export const SASPAY_WEBHOOK_URL = "https://mydhnuvslagthafrdplc.supabase.co/functions/v1/saspay-webhook";

/** Super Admin : configuration de SasPay. Les secrets partent au serveur (Vault) et ne sont jamais réaffichés. */
export function SaspayAdminCard() {
  const toast = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [mode, setMode] = useState<"sandbox" | "live">("sandbox");
  const [key, setKey] = useState("");
  const [webhook, setWebhook] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase()
      .rpc("admin_saspay_status")
      .then(({ data }) => {
        const s = data as Status | null;
        if (s) {
          setStatus(s);
          setMode(s.mode);
        }
      });
  }, []);

  async function save(remove = false) {
    setSaving(true);
    const { data, error } = await supabase().rpc("admin_set_saspay", {
      p_mode: mode,
      p_secret_key: remove ? "" : key.trim() || undefined,
      p_webhook_secret: remove ? "" : webhook.trim() || undefined,
    });
    setSaving(false);
    if (error) return toast(humanError(error), "error");
    setStatus(data as Status);
    setKey("");
    setWebhook("");
    toast(remove ? "Clés SasPay supprimées." : "Paramètres SasPay enregistrés.", "success");
  }

  const mismatch = status?.key_kind && ((status.key_kind === "test") !== (mode === "sandbox"));

  return (
    <Card>
      <CardHeader
        title="Paiement en ligne SasPay"
        description="Paiement des abonnements par MTN Mobile Money et Orange Money, confirmé automatiquement."
        icon={<Wallet className="h-5 w-5" />}
      />
      <div className="space-y-4 p-5 text-sm">
        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700" data-testid="saspay-status">
          {status === null ? (
            "Vérification…"
          ) : (
            <>
              Clé secrète :{" "}
              <strong>{status.key_configured ? `configurée (${status.key_kind}, se termine par …${status.key_last4})` : "non configurée"}</strong>
              <br />
              Secret de signature webhook : <strong>{status.webhook_configured ? "configuré" : "non configuré"}</strong>
              <br />
              Paiement en ligne visible par les boutiques : <strong>{status.key_configured ? "oui" : "non"}</strong>
            </>
          )}
        </div>
        {mismatch && (
          <Alert tone="warning">
            La clé enregistrée est une clé {status?.key_kind === "test" ? "de test" : "réelle"} alors que le mode choisi est «{" "}
            {mode === "sandbox" ? "test" : "réel"} ». Les paiements échoueront.
          </Alert>
        )}
        <Select label="Mode" value={mode} onChange={(e) => setMode(e.target.value as "sandbox" | "live")}>
          <option value="sandbox">Test (sandbox, aucun argent réel)</option>
          <option value="live">Réel (production)</option>
        </Select>
        <Input
          label={status?.key_configured ? "Remplacer la clé secrète SasPay" : "Clé secrète SasPay"}
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="sk_test_… ou sk_live_…"
          hint="Laissez vide pour garder la clé actuelle."
        />
        <Input
          label="Secret de signature du webhook"
          type="password"
          autoComplete="off"
          value={webhook}
          onChange={(e) => setWebhook(e.target.value)}
          hint="Affiché une seule fois par SasPay lors de la création du webhook."
        />
        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          Dans le tableau de bord SasPay (Développeurs → Webhooks), créez un webhook avec l&apos;URL :
          <code className="mt-1 block break-all font-mono text-slate-900 dark:text-white" data-testid="saspay-webhook-url">
            {SASPAY_WEBHOOK_URL}
          </code>
          et les événements <strong>transaction.success</strong> et <strong>transaction.failed</strong>. Choisissez de préférence le mode de
          frais « ADD_ON » pour recevoir le prix complet de l&apos;offre.
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {(status?.key_configured || status?.webhook_configured) && (
            <Button type="button" variant="secondary" onClick={() => save(true)} disabled={saving}>
              Supprimer les clés
            </Button>
          )}
          <Button type="button" onClick={() => save()} loading={saving}>
            Enregistrer SasPay
          </Button>
        </div>
      </div>
    </Card>
  );
}
