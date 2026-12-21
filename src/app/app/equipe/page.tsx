"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { MessageCircle, UserPlus, Users } from "lucide-react";
import { useCompany } from "@/components/company-context";
import { useToast } from "@/components/providers";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Input, Modal, PageHeader, Select, Spinner } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/subscription";

type Member = { id: string; email: string; full_name: string | null; role: string; store_ids: string[] | null; is_active: boolean; is_me: boolean };
type Invitation = { id: string; email: string; role: string; store_ids: string[] | null; expires_at: string; expired: boolean };
type Team = { members: Member[]; invitations: Invitation[]; max_users: number | null };

const ROLE_HELP: Record<string, string> = {
  admin: "Tous les droits, y compris l'équipe (sauf le propriétaire).",
  manager: "Ventes, stock, produits, prix, remises, dépenses, rapports.",
  cashier: "Ventes, caisse, encaissements clients.",
  seller: "Ventes et fiches clients uniquement.",
  stock_keeper: "Produits, stock, inventaires, fournisseurs.",
  accountant: "Consultation des ventes, résultat du mois, dépenses, rapports.",
};
const ASSIGNABLE = ["manager", "cashier", "seller", "stock_keeper", "accountant", "admin"];

async function invokeError(err: unknown) {
  let msg = humanError(err);
  const ctx = (err as { context?: Response }).context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const j = await ctx.json();
      if (j?.error) msg = j.error;
    } catch {
      /* réponse non JSON */
    }
  }
  return msg;
}

export default function EquipePage() {
  const { company, stores, can, role: myRole, writable } = useCompany();
  const toast = useToast();
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ email: "", role: "seller", store: "" });
  const [sending, setSending] = useState(false);
  const [lastInvite, setLastInvite] = useState<{ email: string; sent: boolean; note?: string } | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const [editForm, setEditForm] = useState({ role: "seller", store: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const allowed = can("team.manage");
  const roles = ASSIGNABLE.filter((r) => r !== "admin" || myRole === "owner");
  const activeStores = stores.filter((s) => s.is_active);
  const storeName = (ids: string[] | null) =>
    !ids ? "Tous les magasins" : ids.map((id) => stores.find((s) => s.id === id)?.name ?? "?").join(", ");

  const load = useCallback(async () => {
    const { data, error: err } = await supabase().rpc("team_list", { p_company: company.id });
    if (err) setError(humanError(err));
    else setTeam(data as unknown as Team);
  }, [company.id]);

  useEffect(() => {
    if (allowed) Promise.resolve().then(load);
  }, [allowed, load]);

  async function invite(e: FormEvent) {
    e.preventDefault();
    if (!navigator.onLine) return toast("Pas de connexion internet.", "error");
    setSending(true);
    const { data, error: err } = await supabase().functions.invoke("team-invite", {
      body: { company_id: company.id, email: form.email, role: form.role, store_ids: form.store ? [form.store] : null },
    });
    setSending(false);
    if (err) return toast(await invokeError(err), "error");
    setLastInvite({
      email: data.email,
      sent: !!data.email_sent,
      note: data.email_error ?? (data.user_exists ? "Cette personne a déjà un compte COMPTABLE : l'invitation l'attend à sa prochaine connexion." : undefined),
    });
    setForm({ email: "", role: form.role, store: form.store });
    load();
  }

  async function revoke(inv: Invitation) {
    setBusy(inv.id);
    const { error: err } = await supabase().rpc("revoke_invitation", { p_invitation: inv.id });
    setBusy(null);
    if (err) return toast(humanError(err), "error");
    toast("Invitation annulée.", "success");
    load();
  }

  async function saveMember(m: Member, active: boolean, roleValue = m.role, storeIds = m.store_ids) {
    setBusy(m.id);
    const { error: err } = await supabase().rpc("update_member", {
      p_member: m.id,
      p_role: roleValue,
      p_store_ids: storeIds as string[],
      p_active: active,
    });
    setBusy(null);
    if (err) return toast(humanError(err), "error");
    toast(active === m.is_active ? "Accès modifié." : active ? "Employé réintégré." : "Employé retiré. Son historique est conservé.", "success");
    setEditing(null);
    load();
  }

  const link = typeof window !== "undefined" ? `${window.location.origin}/invitation/` : "/invitation/";
  const waText = (email: string) =>
    `Bonjour, je vous ai invité(e) à rejoindre « ${company.name} » sur COMPTABLE. Connectez-vous ou créez votre compte avec l'adresse ${email} ici : ${link}`;

  if (!allowed) {
    return (
      <>
        <PageHeader title="Équipe" />
        <Alert tone="info">Seuls le propriétaire et les administrateurs peuvent gérer l&apos;équipe.</Alert>
      </>
    );
  }

  const used = team ? team.members.filter((m) => m.is_active).length + team.invitations.filter((i) => !i.expired).length : 0;

  return (
    <>
      <PageHeader title="Équipe" description="Invitez vos employés et choisissez ce que chacun peut faire." />
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Inviter un employé" icon={<UserPlus className="h-5 w-5" />} />
          <form onSubmit={invite} className="space-y-4 p-5 text-sm">
            {!writable && <Alert tone="warning">Abonnement inactif : renouvelez-le pour ajouter un employé.</Alert>}
            <Input
              label="Adresse email de l'employé"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="employe@exemple.com"
            />
            <Select label="Rôle" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} hint={ROLE_HELP[form.role]}>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
            {activeStores.length > 1 && (
              <Select label="Magasin" value={form.store} onChange={(e) => setForm({ ...form, store: e.target.value })}>
                <option value="">Tous les magasins</option>
                {activeStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
            <Button type="submit" block loading={sending} disabled={!writable}>
              Envoyer l&apos;invitation
            </Button>
            {lastInvite && (
              <div data-testid="invite-result">
                <Alert tone={lastInvite.sent ? "success" : "info"} title={lastInvite.sent ? "Email d'invitation envoyé" : "Invitation enregistrée"}>
                  {lastInvite.sent ? `Un email a été envoyé à ${lastInvite.email}.` : lastInvite.note}{" "}
                  Vous pouvez aussi lui envoyer le lien :
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(waText(lastInvite.email))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-700 underline dark:text-emerald-400"
                  >
                    <MessageCircle className="h-4 w-4" /> Partager par WhatsApp
                  </a>
                </Alert>
              </div>
            )}
            <p className="text-xs text-slate-500">
              L&apos;employé doit se connecter avec cette adresse email (confirmée) pour accepter. Il n&apos;accède qu&apos;aux magasins choisis.
            </p>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Membres"
            description={team ? `${used} utilisateur(s)${team.max_users ? ` sur ${team.max_users} inclus dans votre offre` : ""}` : undefined}
            icon={<Users className="h-5 w-5" />}
          />
          {!team ? (
            <Spinner />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800" data-testid="team-list">
              {team.members.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className={m.is_active ? "font-semibold" : "font-semibold text-slate-400 line-through"}>
                      {m.full_name || m.email} {m.is_me && <span className="text-xs font-normal text-slate-500">(vous)</span>}
                    </p>
                    <p className="truncate text-slate-500">
                      {m.email} · {ROLE_LABEL[m.role] ?? m.role} · {storeName(m.store_ids)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!m.is_active && <Badge tone="neutral">Retiré</Badge>}
                    {m.role !== "owner" && !m.is_me && (m.role !== "admin" || myRole === "owner") && (
                      <>
                        {m.is_active && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setEditing(m);
                              setEditForm({ role: m.role, store: m.store_ids?.[0] ?? "" });
                            }}
                          >
                            Modifier
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant={m.is_active ? "ghost" : "secondary"}
                          loading={busy === m.id}
                          onClick={() => saveMember(m, !m.is_active)}
                        >
                          {m.is_active ? "Retirer" : "Réintégrer"}
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
              {team.invitations.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold">{i.email}</p>
                    <p className="text-slate-500">
                      {ROLE_LABEL[i.role] ?? i.role} · {storeName(i.store_ids)} · {i.expired ? "expirée" : `valable jusqu'au ${formatDate(i.expires_at)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={i.expired ? "danger" : "warning"}>{i.expired ? "Expirée" : "Invitation en attente"}</Badge>
                    <Button size="sm" variant="ghost" loading={busy === i.id} onClick={() => revoke(i)}>
                      Annuler
                    </Button>
                  </div>
                </li>
              ))}
              {team.members.length === 0 && <EmptyState title="Aucun membre" />}
            </ul>
          )}
        </Card>
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Modifier l'accès"
        description={editing?.email}
        footer={
          <Button
            loading={!!editing && busy === editing.id}
            onClick={() => editing && saveMember(editing, true, editForm.role, editForm.store ? [editForm.store] : null)}
          >
            Enregistrer
          </Button>
        }
      >
        <div className="space-y-4">
          <Select label="Rôle" value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })} hint={ROLE_HELP[editForm.role]}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
          {activeStores.length > 1 && (
            <Select label="Magasin" value={editForm.store} onChange={(e) => setEditForm({ ...editForm, store: e.target.value })}>
              <option value="">Tous les magasins</option>
              {activeStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </Modal>
    </>
  );
}
