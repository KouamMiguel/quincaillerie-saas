"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Lightbulb, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button, Card, CardHeader } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";

type Analysis = { resume: string; points_forts: string[]; points_faibles: string[]; conseils: string[]; alertes: string[] };
type Quota = { used: number; limit: number; configured?: boolean; can_write?: boolean; allowed?: boolean };

function isAnalysis(x: unknown): x is Analysis {
  const o = x as Record<string, unknown> | null;
  return !!o && typeof o.resume === "string" && Array.isArray(o.conseils);
}

function Section({ title, icon, items, tone }: { title: string; icon: React.ReactNode; items: string[]; tone: string }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className={`mb-1.5 flex items-center gap-1.5 text-sm font-semibold ${tone}`}>
        {icon}
        {title}
      </h4>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

/** Analyse du mois par l'IA : dernière analyse enregistrée + bouton pour en demander une nouvelle (quota mensuel). */
export function AiAnalysisCard({ companyId, month, storeId }: { companyId: string; month: string; storeId: string }) {
  const [state, setState] = useState<{ key: string; analysis: Analysis | null; at: string | null } | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = `${companyId}|${month}|${storeId}`;

  const load = useCallback(async () => {
    const sb = supabase();
    let q = sb.from("ai_analyses").select("content, created_at").eq("company_id", companyId).eq("month", `${month}-01`);
    q = storeId ? q.eq("store_id", storeId) : q.is("store_id", null);
    const [a, s] = await Promise.all([q.order("created_at", { ascending: false }).limit(1).maybeSingle(), sb.rpc("ai_quota_status", { p_company: companyId })]);
    setState({ key, analysis: isAnalysis(a.data?.content) ? a.data.content : null, at: a.data?.created_at ?? null });
    if (!s.error) setQuota(s.data as Quota);
  }, [companyId, month, storeId, key]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    setError(null);
  }, [load]);

  async function analyse() {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("Pas de connexion internet : l'analyse IA nécessite le réseau.");
      return;
    }
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase().functions.invoke("ai-analyse-mois", {
      body: { company_id: companyId, month, store_id: storeId || null },
    });
    setBusy(false);
    if (err) {
      let msg = humanError(err);
      const ctx = (err as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") {
        try {
          const j = await ctx.json();
          if (j?.error) msg = j.error;
          if (j?.quota) setQuota(j.quota);
        } catch {
          /* réponse non JSON */
        }
      }
      setError(msg);
      return;
    }
    if (isAnalysis(data?.analysis)) setState({ key, analysis: data.analysis, at: data.created_at ?? new Date().toISOString() });
    if (data?.quota) setQuota(data.quota);
  }

  const current = state && state.key === key ? state : null;
  const a = current?.analysis;
  const exhausted = quota ? quota.used >= quota.limit : false;

  // Sans clé API configurée (Super Admin), la fonctionnalité est masquée.
  if (!quota || quota.configured === false) return null;

  return (
    <Card className="mb-4">
      <CardHeader
        title="Analyse IA du mois"
        description={
          quota ? `${quota.used}/${quota.limit} analyses utilisées ce mois-ci par votre entreprise.` : "L'IA explique vos chiffres et propose des conseils."
        }
        icon={<Sparkles className="h-5 w-5" />}
        action={
          <Button size="sm" onClick={analyse} loading={busy} disabled={busy || exhausted || quota?.can_write === false} data-testid="ai-analyse">
            {a ? "Nouvelle analyse" : "Analyser ce mois"}
          </Button>
        }
      />
      <div className="space-y-4 p-4" data-testid="ai-panel">
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300" data-testid="ai-error">{error}</p>}
        {busy && <p className="text-sm text-slate-500">Analyse en cours… cela peut prendre jusqu&apos;à une minute.</p>}
        {!a && !busy && !error && (
          <p className="text-sm text-slate-500">
            Aucune analyse pour ce mois. Cliquez sur « Analyser ce mois » : l&apos;IA lit uniquement les totaux affichés sur cette page (pas les noms de vos clients).
          </p>
        )}
        {a && (
          <>
            <p className="text-sm leading-relaxed" data-testid="ai-summary">
              {a.resume}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Section title="Points forts" icon={<ThumbsUp className="h-4 w-4" />} items={a.points_forts} tone="text-emerald-700 dark:text-emerald-400" />
              <Section title="Points faibles" icon={<ThumbsDown className="h-4 w-4" />} items={a.points_faibles} tone="text-red-700 dark:text-red-400" />
            </div>
            <Section title="Conseils" icon={<Lightbulb className="h-4 w-4" />} items={a.conseils} tone="text-brand-700 dark:text-brand-300" />
            <Section title="À vérifier" icon={<AlertTriangle className="h-4 w-4" />} items={a.alertes} tone="text-amber-700 dark:text-amber-400" />
            <p className="text-xs text-slate-500">
              Analyse générée par IA le {formatDateTime(current?.at)}. Elle peut contenir des erreurs : les chiffres du tableau ci-dessous font foi.
            </p>
          </>
        )}
      </div>
    </Card>
  );
}
