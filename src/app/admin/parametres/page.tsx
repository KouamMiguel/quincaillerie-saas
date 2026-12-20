"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Smartphone, LifeBuoy } from "lucide-react";
import { Button, Card, CardHeader, Input, PageHeader, Spinner, Textarea } from "@/components/ui";
import { useAuth, useToast } from "@/components/providers";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import type { Json } from "@/lib/database.types";

type Payment = { text: string; mtn_number: string; orange_number: string; whatsapp: string };
type Support = { phone: string; whatsapp: string; email: string };

export default function AdminParametres() {
  const toast = useToast();
  const { user } = useAuth();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [support, setSupport] = useState<Support | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    supabase()
      .from("platform_settings")
      .select("key, value")
      .in("key", ["payment_instructions", "support_contact"])
      .then(({ data }) => {
        const get = (k: string) => (data?.find((d) => d.key === k)?.value ?? {}) as Record<string, string>;
        const p = get("payment_instructions");
        const s = get("support_contact");
        setPayment({ text: p.text ?? "", mtn_number: p.mtn_number ?? "", orange_number: p.orange_number ?? "", whatsapp: p.whatsapp ?? "" });
        setSupport({ phone: s.phone ?? "", whatsapp: s.whatsapp ?? "", email: s.email ?? "" });
      });
  }, []);

  async function save(key: string, value: Record<string, string>, e: FormEvent) {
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
      </div>
    </>
  );
}
