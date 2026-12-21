-- Phase 8 : équipe (employés invités par email).
-- Principes :
--  - seul un titulaire de « team.manage » (propriétaire, administrateur) gère l'équipe ;
--  - un administrateur ne peut être nommé que par le propriétaire ; le propriétaire n'est jamais modifiable ;
--  - l'invitation est liée à une adresse email : seule une personne connectée avec cette adresse CONFIRMÉE peut l'accepter ;
--  - retirer un employé = le désactiver : ses ventes et opérations passées restent intactes ;
--  - la limite d'utilisateurs de l'offre (plans.max_users) compte les membres actifs et les invitations en attente.

create table public.company_invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null check (role in ('admin','manager','cashier','seller','stock_keeper','accountant')),
  store_ids uuid[],
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  invited_by uuid references auth.users(id),
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index company_invitations_pending_uq on public.company_invitations(company_id, email) where status = 'pending';
create index company_invitations_email_idx on public.company_invitations(email) where status = 'pending';
create trigger company_invitations_updated_at before update on public.company_invitations
  for each row execute function public.tg_set_updated_at();
-- Aucun accès direct : tout passe par les fonctions ci-dessous.
alter table public.company_invitations enable row level security;

-- Permission « team.manage » : détenue uniquement par les rôles « * » (propriétaire, administrateur).

-- Vérifications communes
create or replace function public._check_member_args(p_company uuid, p_role text, p_store_ids uuid[])
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_permission(p_company, 'team.manage') then
    raise exception 'Seul le propriétaire ou un administrateur peut gérer l''équipe.' using errcode = '42501';
  end if;
  if p_role not in ('admin','manager','cashier','seller','stock_keeper','accountant') then
    raise exception 'Rôle invalide.' using errcode = '22023';
  end if;
  if p_role = 'admin' and public.company_role(p_company) <> 'owner' then
    raise exception 'Seul le propriétaire peut nommer un administrateur.' using errcode = '42501';
  end if;
  if p_store_ids is not null and (cardinality(p_store_ids) = 0 or exists (
       select 1 from unnest(p_store_ids) s(id)
       where not exists (select 1 from public.stores st where st.id = s.id and st.company_id = p_company))) then
    raise exception 'Magasin invalide.' using errcode = '22023';
  end if;
end $$;

create or replace function public._assert_user_slot(p_company uuid, p_exclude_invitation uuid default null)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_max int; v_used int;
begin
  select p.max_users into v_max from public.subscriptions s join public.plans p on p.id = s.plan_id where s.company_id = p_company;
  if v_max is null then return; end if;
  select (select count(*) from public.company_members where company_id = p_company and is_active)
       + (select count(*) from public.company_invitations where company_id = p_company and status = 'pending'
            and expires_at > now() and id is distinct from p_exclude_invitation)
  into v_used;
  if v_used >= v_max then
    raise exception 'Votre offre permet % utilisateur(s). Passez à une offre supérieure pour ajouter un employé.', v_max using errcode = 'P0001';
  end if;
end $$;

-- Inviter (ou mettre à jour une invitation en attente)
create or replace function public.invite_member(p_company uuid, p_email text, p_role text, p_store_ids uuid[] default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_inv public.company_invitations%rowtype;
  v_exists boolean;
  v_found boolean;
begin
  perform public._check_member_args(p_company, p_role, p_store_ids);
  if not public.company_can_write(p_company) then
    raise exception 'Abonnement inactif : renouvelez-le pour ajouter un employé.' using errcode = 'P0001';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Adresse email invalide.' using errcode = '22023';
  end if;
  if exists (select 1 from public.company_members m join auth.users u on u.id = m.user_id
             where m.company_id = p_company and lower(u.email) = v_email) then
    raise exception 'Cette personne fait déjà partie de l''équipe (réactivez-la si elle a été retirée).' using errcode = 'P0001';
  end if;
  select * into v_inv from public.company_invitations where company_id = p_company and email = v_email and status = 'pending';
  v_found := found;
  perform public._assert_user_slot(p_company, v_inv.id);
  if v_found then
    update public.company_invitations set role = p_role, store_ids = p_store_ids, invited_by = auth.uid(),
      expires_at = now() + interval '14 days' where id = v_inv.id returning * into v_inv;
  else
    insert into public.company_invitations (company_id, email, role, store_ids, invited_by)
    values (p_company, v_email, p_role, p_store_ids, auth.uid()) returning * into v_inv;
  end if;
  select exists (select 1 from auth.users where lower(email) = v_email) into v_exists;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (p_company, auth.uid(), 'team.invited', 'company_invitation', v_inv.id::text, jsonb_build_object('email', v_email, 'role', p_role));
  return jsonb_build_object('invitation_id', v_inv.id, 'email', v_email, 'role', p_role, 'user_exists', v_exists,
    'company_name', (select name from public.companies where id = p_company));
end $$;

create or replace function public.revoke_invitation(p_invitation uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v public.company_invitations%rowtype;
begin
  select * into v from public.company_invitations where id = p_invitation;
  if not found or not public.has_permission(v.company_id, 'team.manage') then
    raise exception 'Invitation introuvable.' using errcode = '42501';
  end if;
  update public.company_invitations set status = 'revoked' where id = p_invitation and status = 'pending';
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v.company_id, auth.uid(), 'team.invitation_revoked', 'company_invitation', p_invitation::text, jsonb_build_object('email', v.email));
end $$;

-- Email confirmé de l'utilisateur connecté (null sinon)
create or replace function public._my_confirmed_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null;
$$;

create or replace function public.my_invitations()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'company_id', i.company_id, 'company_name', c.name, 'city', c.city, 'role', i.role,
    'invited_by', coalesce(p.full_name, 'le propriétaire'), 'expires_at', i.expires_at) order by i.created_at desc), '[]'::jsonb)
  from public.company_invitations i
  join public.companies c on c.id = i.company_id
  left join public.profiles p on p.id = i.invited_by
  where i.status = 'pending' and i.expires_at > now() and i.email = public._my_confirmed_email()
    and not exists (select 1 from public.company_members m where m.company_id = i.company_id and m.user_id = auth.uid() and m.is_active);
$$;

create or replace function public.accept_invitation(p_invitation uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v public.company_invitations%rowtype; v_email text := public._my_confirmed_email();
begin
  if v_email is null then
    raise exception 'Confirmez d''abord votre adresse email.' using errcode = '42501';
  end if;
  select * into v from public.company_invitations where id = p_invitation for update;
  if not found or v.email <> v_email or v.status <> 'pending' or v.expires_at <= now() then
    raise exception 'Invitation introuvable ou expirée. Demandez une nouvelle invitation.' using errcode = 'P0001';
  end if;
  insert into public.company_members (company_id, user_id, role, store_ids, is_active)
  values (v.company_id, auth.uid(), v.role, v.store_ids, true)
  on conflict (company_id, user_id) do update
    set role = case when public.company_members.role = 'owner' then 'owner' else excluded.role end,
        store_ids = case when public.company_members.role = 'owner' then null else excluded.store_ids end,
        is_active = true;
  update public.company_invitations set status = 'accepted', accepted_by = auth.uid(), accepted_at = now() where id = v.id;
  insert into public.profiles (id) values (auth.uid()) on conflict do nothing;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v.company_id, auth.uid(), 'team.joined', 'company_invitation', v.id::text, jsonb_build_object('role', v.role));
  return v.company_id;
end $$;

-- Liste de l'équipe (membres + invitations en attente)
create or replace function public.team_list(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_permission(p_company, 'team.manage') then
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'email', u.email, 'full_name', p.full_name, 'role', m.role, 'store_ids', m.store_ids,
        'is_active', m.is_active, 'is_me', m.user_id = auth.uid(), 'created_at', m.created_at)
        order by m.is_active desc, case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.created_at), '[]'::jsonb)
      from public.company_members m join auth.users u on u.id = m.user_id left join public.profiles p on p.id = m.user_id
      where m.company_id = p_company),
    'invitations', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'email', i.email, 'role', i.role, 'store_ids', i.store_ids, 'expires_at', i.expires_at,
        'expired', i.expires_at <= now()) order by i.created_at desc), '[]'::jsonb)
      from public.company_invitations i where i.company_id = p_company and i.status = 'pending'),
    'max_users', (select p.max_users from public.subscriptions s join public.plans p on p.id = s.plan_id where s.company_id = p_company));
end $$;

-- Modifier le rôle, les magasins, ou retirer / réintégrer un membre (jamais de suppression)
create or replace function public.update_member(p_member uuid, p_role text, p_store_ids uuid[], p_active boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v public.company_members%rowtype;
begin
  select * into v from public.company_members where id = p_member for update;
  if not found or not public.has_permission(v.company_id, 'team.manage') then
    raise exception 'Membre introuvable.' using errcode = '42501';
  end if;
  if v.role = 'owner' then
    raise exception 'Le propriétaire ne peut pas être modifié.' using errcode = '42501';
  end if;
  if v.user_id = auth.uid() then
    raise exception 'Vous ne pouvez pas modifier votre propre accès.' using errcode = '42501';
  end if;
  if v.role = 'admin' and public.company_role(v.company_id) <> 'owner' then
    raise exception 'Seul le propriétaire peut modifier un administrateur.' using errcode = '42501';
  end if;
  perform public._check_member_args(v.company_id, p_role, p_store_ids);
  if p_active and not v.is_active then
    perform public._assert_user_slot(v.company_id);
  end if;
  update public.company_members set role = p_role, store_ids = p_store_ids, is_active = p_active where id = p_member;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v.company_id, auth.uid(), case when v.is_active and not p_active then 'team.removed'
                                        when not v.is_active and p_active then 'team.reactivated' else 'team.updated' end,
          'company_member', p_member::text, jsonb_build_object('role', p_role, 'old_role', v.role, 'store_ids', p_store_ids));
end $$;

revoke execute on function public._check_member_args(uuid, text, uuid[]) from public, anon, authenticated;
revoke execute on function public._assert_user_slot(uuid, uuid) from public, anon, authenticated;
revoke execute on function public._my_confirmed_email() from public, anon, authenticated;
revoke execute on function public.invite_member(uuid, text, text, uuid[]) from public, anon;
revoke execute on function public.revoke_invitation(uuid) from public, anon;
revoke execute on function public.my_invitations() from public, anon;
revoke execute on function public.accept_invitation(uuid) from public, anon;
revoke execute on function public.team_list(uuid) from public, anon;
revoke execute on function public.update_member(uuid, text, uuid[], boolean) from public, anon;
grant execute on function public.invite_member(uuid, text, text, uuid[]) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
grant execute on function public.my_invitations() to authenticated;
grant execute on function public.accept_invitation(uuid) to authenticated;
grant execute on function public.team_list(uuid) to authenticated;
grant execute on function public.update_member(uuid, text, uuid[], boolean) to authenticated;
