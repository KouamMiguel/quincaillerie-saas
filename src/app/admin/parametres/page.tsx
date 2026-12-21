"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Smartphone, LifeBuoy, Sparkles } from "lucide-react";
import { Button, Card, CardHeader, Input, PageHeader, Spinner, Textarea } from "@/components/ui";
import { useAuth, useToast } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { SaspayAdminCard } from "@/components/saspay-admin";
import type { Json } from "@/lib/database.types";

type Payment = { text: string; mtn_number: string; orange_number: string; whatsapp: string };
type Support = { phone: string; whatsapp: string; email: string };

export default function AdminParametres() {
  const toast = useToast();
  const { user } = useAuth();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [support, setSupport] = useState<Support | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [aiQuota, setAiQuota] = useState<string>("30");
  const [keyStatus, setKeyStatus] = useState<{ configured: boolean; last4?: string; updated_at?: string } | null>(null);
  const [newKey, setNewKey] = useState("");

  useEffect(() => {
    supabase()
      .from("platform_settings")
      .select("key, value")
      .in("key", ["payment_instructions", "support_contact", "ai_settings"])
      .then(({ data }) => {
        const get = (k: string) => (data?.find((d) => d.key === k)?.value ?? {}) as Record<string, string>;
        const p = get("payment_instructions");
        const s = get("support_contact");
        setPayment({ text: p.text ?? "", mtn_number: p.mtn_number ?? "", orange_number: p.orange_number ?? "", whatsapp: p.whatsapp ?? "" });
        setSupport({ phone: s.phone ?? "", whatsapp: s.whatsapp ?? "", email: s.email ?? "" });
        const ai = (data?.find((d) => d.key === "ai_settings")?.value ?? {}) as { monthly_quota?: number };
        setAiQuota(String(ai.monthly_quota ?? 30));
      });
    supabase()
      .rpc("admin_ai_key_status")
      .then(({ data }) => setKeyStatus((data as { configured: boolean; last4?: string; updated_at?: string }) ?? { configured: false }));
  }, []);

  async function saveKey(e: FormEvent, remove = false) {
    e.preventDefault();
    if (!remove && !newKey.trim().startsWith("sk-ant-")) return toast("La clé doit commencer par « sk-ant- ».", "error");
    setSaving("ai_key");
    const { data, error } = await supabase().rpc("admin_set_ai_key", { p_key: remove ? "" : newKey });
    setSaving(null);
    setNewKey("");
    if (error) return toast(humanError(error), "error");
    setKeyStatus(data as { configured: boolean; last4?: string; updated_at?: string });
    toast(remove ? "Clé supprimée : l'analyse IA est désactivée." : "Clé enregistrée.");
  }

  async function save(key: string, value: Record<string, string | number>, e: FormEvent) {
    e.preventDefault();
    setSaving(key);
    const { error } = await supabase()
      .from("platform_settings")
      .upsert({ key, value: value as { [k: string]: Json }, updated_at: new Date().toISOString(), updated_by: user?.id ?? null });
    setSaving(null);
    if (error) return toast(humanError(error), "error");
    toast("Paramètres enregistrés.");
  }

  if (!payment || !support) return <Spinner />;

  return (
    <>
      <PageHeader title="Paramètres de la plateforme" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Instructions de paiement" description="Affichées aux boutiques sur leur page Abonnement." icon={<Smartphone className="h-5 w-5" />} />
          <form onSubmit={(e) => save("payment_instructions", payment, e)} className="space-y-4 p-5">
            <Textarea label="Texte" value={payment.text} onChange={(e) => setPayment({ ...payment, text: e.target.value })} className="min-h-28" />
            <Input label="Numéro MTN Mobile Money" type="tel" value={payment.mtn_number} onChange={(e) => setPayment({ ...payment, mtn_number: e.target.value })} placeholder="Ex. 6 77 00 00 00" />
            <Input label="Numéro Orange Money" type="tel" value={payment.orange_number} onChange={(e) => setPayment({ ...payment, orange_number: e.target.value })} placeholder="Ex. 6 99 00 00 00" />
            <Input label="WhatsApp pour envoyer la référence" type="tel" value={payment.whatsapp} onChange={(e) => setPayment({ ...payment, whatsapp: e.target.value })} placeholder="Format international : 237690000000" hint="Avec l'indicatif 237, sans espace ni +." />
            <div className="flex justify-end">
              <Button type="submit" loading={saving === "payment_instructions"}>
                Enregistrer
              </Button>
            </div>
          </form>
        </Card>
        <Card>
          <CardHeader title="Contact du support" icon={<LifeBuoy className="h-5 w-5" />} />
          <form onSubmit={(e) => save("support_contact", support, e)} className="space-y-4 p-5">
            <Input label="Téléphone" type="tel" value={support.phone} onChange={(e) => setSupport({ ...support, phone: e.target.value })} />
            <Input label="WhatsApp" type="tel" value={support.whatsapp} onChange={(e) => setSupport({ ...support, whatsapp: e.target.value })} />
            <Input label="Email" type="email" value={support.email} onChange={(e) => setSupport({ ...support, email: e.target.value })} />
            <div className="flex justify-end">
              <Button type="submit" loading={saving === "support_contact"}>
                Enregistrer
              </Button>
            </div>
          </form>
        </Card>
        <Card>
          <CardHeader title="Analyse IA" description="Nombre d'analyses IA autorisées par entreprise et par mois (maîtrise des coûts)." icon={<Sparkles className="h-5 w-5" />} />
          <form
            onSubmit={(e) => {
              const n = Math.floor(Number(aiQuota));
              if (!Number.isFinite(n) || n < 0 || n > 1000) {
                e.preventDefault();
                return toast("Quota invalide (0 à 1000).", "error");
              }
              save("ai_settings", { monthly_quota: n }, e);
            }}
            className="space-y-4 p-5"
          >
            <div className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700" data-testid="ai-key-status">
              {keyStatus === null ? (
                "Vérification de la clé…"
              ) : keyStatus.configured ? (
                <>
                  Clé API Anthropic : <strong>configurée</strong> (se termine par …{keyStatus.last4}).
                </>
              ) : (
                <>
                  Clé API Anthropic : <strong>non configurée</strong>. L&apos;analyse IA est indisponible pour les boutiques.
                </>
              )}
            </div>
            <Input
              label={keyStatus?.configured ? "Remplacer la clé API Anthropic" : "Clé API Anthropic"}
              type="password"
              autoComplete="off"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="sk-ant-…"
              hint="Stockée chiffrée sur le serveur. Elle ne sera plus jamais affichée en entier."
            />
            <div className="flex flex-wrap justify-end gap-2">
              {keyStatus?.configured && (
                <Button type="button" variant="secondary" onClick={(e) => saveKey(e, true)} disabled={saving === "ai_key"}>
                  Supprimer la clé
                </Button>
              )}
              <Button type="button" onClick={(e) => saveKey(e)} loading={saving === "ai_key"} disabled={!newKey.trim()}>
                Enregistrer la clé
              </Button>
            </div>
            <Input label="Quota mensuel par entreprise" type="number" min={0} max={1000} value={aiQuota} onChange={(e) => setAiQuota(e.target.value)} hint="0 désactive l'analyse IA pour toutes les boutiques." />
            <div className="flex justify-end">
              <Button type="submit" loading={saving === "ai_settings"}>
                Enregistrer
              </Button>
            </div>
          </form>
        </Card>
        <SaspayAdminCard />
      </div>
    </>
  );
}
