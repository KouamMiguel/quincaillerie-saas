-- =====================================================================
-- Phase 1 — Socle multi-entreprises, abonnements, Super Admin
-- Toutes les tables métier sont protégées par RLS.
-- Les opérations sensibles passent par des fonctions SECURITY DEFINER
-- qui revérifient les droits côté base.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Utilitaire : updated_at
-- ---------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- PLATEFORME
-- ---------------------------------------------------------------------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  price_xaf integer not null default 0 check (price_xaf >= 0),
  billing_period_days integer not null default 30 check (billing_period_days > 0),
  is_trial boolean not null default false,
  trial_days integer not null default 0 check (trial_days >= 0),
  grace_days integer not null default 3 check (grace_days >= 0),
  max_users integer check (max_users is null or max_users > 0),
  max_stores integer check (max_stores is null or max_stores > 0),
  max_products integer check (max_products is null or max_products > 0),
  storage_mb integer check (storage_mb is null or storage_mb > 0),
  ai_monthly_quota integer not null default 0 check (ai_monthly_quota >= 0),
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  is_public boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger plans_updated_at before update on public.plans
  for each row execute function public.tg_set_updated_at();

-- Super administrateurs de la plateforme
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Emails autorisés à devenir Super Admin (alimentée hors dépôt Git)
create table public.platform_admin_emails (
  email text primary key check (email = lower(email))
);

-- Paramètres globaux (instructions de paiement, contact support…)
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

-- ---------------------------------------------------------------------
-- UTILISATEURS ET ENTREPRISES
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.tg_set_updated_at();

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  sector text not null default 'quincaillerie',
  business_type text,
  country text not null default 'CM',
  city text,
  address text,
  phone text,
  email text,
  currency text not null default 'XAF',
  logo_path text,
  niu text,
  tax_regime text,
  receipt_footer text,
  owner_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companies_owner_idx on public.companies(owner_id);
create trigger companies_updated_at before update on public.companies
  for each row execute function public.tg_set_updated_at();

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  city text,
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index stores_company_idx on public.stores(company_id);
create trigger stores_updated_at before update on public.stores
  for each row execute function public.tg_set_updated_at();

-- Rôles : owner, admin, manager, cashier, seller, stock_keeper, accountant
create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','manager','cashier','seller','stock_keeper','accountant')),
  store_ids uuid[],               -- null = tous les magasins
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, user_id)
);
create index company_members_user_idx on public.company_members(user_id);
create trigger company_members_updated_at before update on public.company_members
  for each row execute function public.tg_set_updated_at();

-- Permissions par défaut de chaque rôle (surcharge par entreprise : phase ultérieure)
create table public.role_permissions (
  role text not null,
  permission text not null,
  primary key (role, permission)
);

-- ---------------------------------------------------------------------
-- ABONNEMENTS
-- ---------------------------------------------------------------------
create table public.subscriptions (
  company_id uuid primary key references public.companies(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status text not null check (status in ('trial','active','suspended','expired','cancelled')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null,
  suspended_until timestamptz,
  suspension_reason text,
  trial_used boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_plan_idx on public.subscriptions(plan_id);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.tg_set_updated_at();

create table public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  plan_id uuid references public.plans(id),
  amount_xaf integer not null check (amount_xaf >= 0),
  method text not null check (method in ('mtn_momo','orange_money','cash','bank_transfer','other')),
  reference text,
  status text not null default 'confirmed' check (status in ('pending','confirmed','failed','refunded','cancelled')),
  period_days integer check (period_days is null or period_days > 0),
  paid_at timestamptz not null default now(),
  notes text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index subscription_payments_company_idx on public.subscription_payments(company_id);
create index subscription_payments_paid_idx on public.subscription_payments(paid_at desc);
create unique index subscription_payments_ref_uniq
  on public.subscription_payments(method, reference) where reference is not null and status <> 'cancelled';

create table public.subscription_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  type text not null,
  from_status text,
  to_status text,
  period_end_before timestamptz,
  period_end_after timestamptz,
  reason text,
  actor_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index subscription_events_company_idx on public.subscription_events(company_id, created_at desc);

-- ---------------------------------------------------------------------
-- JOURNAL D'AUDIT (append-only)
-- ---------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  company_id uuid references public.companies(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_company_idx on public.audit_log(company_id, created_at desc);

-- =====================================================================
-- FONCTIONS D'AUTORISATION
-- =====================================================================
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.platform_admins pa
    join auth.users u on u.id = pa.user_id
    where pa.user_id = auth.uid()
      and u.email_confirmed_at is not null
  );
$$;

create or replace function public.is_company_member(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members
    where company_id = p_company and user_id = auth.uid() and is_active
  );
$$;

create or replace function public.company_role(p_company uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.company_members
  where company_id = p_company and user_id = auth.uid() and is_active;
$$;

create or replace function public.has_permission(p_company uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.company_members m
    join public.role_permissions rp on rp.role = m.role
    where m.company_id = p_company and m.user_id = auth.uid() and m.is_active
      and (rp.permission = p_permission or rp.permission = '*')
  );
$$;

-- État effectif de l'abonnement, calculé à l'instant T
create or replace function public.subscription_state(p_company uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when s.company_id is null then 'none'
    when s.status = 'cancelled' then 'cancelled'
    when s.status = 'suspended' and (s.suspended_until is null or s.suspended_until > now()) then 'suspended'
    when s.current_period_end > now() then case when p.is_trial then 'trial' else 'active' end
    when s.current_period_end + make_interval(days => p.grace_days) > now() and not p.is_trial then 'grace'
    else 'expired'
  end
  from (select p_company as id) x
  left join public.subscriptions s on s.company_id = x.id
  left join public.plans p on p.id = s.plan_id;
$$;

-- Écriture autorisée si l'abonnement est en cours (essai, actif ou délai de grâce)
create or replace function public.company_can_write(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.subscription_state(p_company) in ('trial','active','grace');
$$;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.plans enable row level security;
alter table public.platform_admins enable row level security;
alter table public.platform_admin_emails enable row level security;
alter table public.platform_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.stores enable row level security;
alter table public.company_members enable row level security;
alter table public.role_permissions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_payments enable row level security;
alter table public.subscription_events enable row level security;
alter table public.audit_log enable row level security;

-- plans : lecture publique des offres actives (page tarifs), gestion Super Admin
create policy plans_public_read on public.plans for select to anon, authenticated
  using (is_active and is_public);
create policy plans_admin_read on public.plans for select to authenticated
  using ((select public.is_platform_admin()));
create policy plans_admin_write on public.plans for all to authenticated
  using ((select public.is_platform_admin())) with check ((select public.is_platform_admin()));

-- platform_admins : chacun voit seulement sa propre ligne
create policy platform_admins_self on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));
-- platform_admin_emails : aucune politique => inaccessible depuis l'API

-- platform_settings : lecture par tout utilisateur connecté, écriture Super Admin
create policy platform_settings_read on public.platform_settings for select to authenticated using (true);
create policy platform_settings_admin on public.platform_settings for all to authenticated
  using ((select public.is_platform_admin())) with check ((select public.is_platform_admin()));

-- profiles
create policy profiles_self_read on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_platform_admin())
    or exists (
      select 1 from public.company_members me
      join public.company_members other on other.company_id = me.company_id
      where me.user_id = (select auth.uid()) and me.is_active and other.user_id = profiles.id
    )
  );
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- companies
create policy companies_read on public.companies for select to authenticated
  using ((select public.is_company_member(id)) or (select public.is_platform_admin()));
create policy companies_update on public.companies for update to authenticated
  using ((select public.has_permission(id, 'company.manage')))
  with check ((select public.has_permission(id, 'company.manage')));
-- Seules les colonnes descriptives sont modifiables depuis l'API (owner_id, id, dates : non)
revoke update on public.companies from authenticated, anon;
grant update (name, sector, business_type, country, city, address, phone, email, currency, logo_path, niu, tax_regime, receipt_footer)
  on public.companies to authenticated;

-- stores
create policy stores_read on public.stores for select to authenticated
  using ((select public.is_company_member(company_id)) or (select public.is_platform_admin()));
create policy stores_insert on public.stores for insert to authenticated
  with check ((select public.has_permission(company_id, 'stores.manage')) and (select public.company_can_write(company_id)));
create policy stores_update on public.stores for update to authenticated
  using ((select public.has_permission(company_id, 'stores.manage')) and (select public.company_can_write(company_id)))
  with check ((select public.has_permission(company_id, 'stores.manage')));

-- company_members : lecture par les membres ; modifications via fonctions (phase employés)
create policy members_read on public.company_members for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_company_member(company_id)) or (select public.is_platform_admin()));

-- role_permissions : lecture pour tous les connectés
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);

-- subscriptions / paiements / événements : lecture par les membres habilités et le Super Admin
create policy subscriptions_read on public.subscriptions for select to authenticated
  using ((select public.is_company_member(company_id)) or (select public.is_platform_admin()));
create policy sub_payments_read on public.subscription_payments for select to authenticated
  using ((select public.has_permission(company_id, 'subscription.view')) or (select public.is_platform_admin()));
create policy sub_events_read on public.subscription_events for select to authenticated
  using ((select public.has_permission(company_id, 'subscription.view')) or (select public.is_platform_admin()));

-- audit_log : lecture habilitée, écriture uniquement par fonctions
create policy audit_read on public.audit_log for select to authenticated
  using ((company_id is not null and (select public.has_permission(company_id, 'audit.view'))) or (select public.is_platform_admin()));

-- =====================================================================
-- DÉCLENCHEURS AUTH
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'phone'), '')
  )
  on conflict (id) do nothing;

  if exists (select 1 from public.platform_admin_emails where email = lower(new.email)) then
    insert into public.platform_admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- FONCTIONS MÉTIER : INSCRIPTION D'UNE ENTREPRISE
-- =====================================================================
create or replace function public.create_company(
  p_name text,
  p_city text default null,
  p_phone text default null,
  p_address text default null,
  p_business_type text default null,
  p_full_name text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid;
  v_plan public.plans%rowtype;
begin
  if v_uid is null then
    raise exception 'Vous devez être connecté.' using errcode = '42501';
  end if;
  if p_name is null or length(trim(p_name)) < 2 then
    raise exception 'Le nom de la quincaillerie est obligatoire.' using errcode = '22023';
  end if;
  -- Un compte = une entreprise propriétaire (protection contre les essais multiples)
  if exists (select 1 from public.companies where owner_id = v_uid) then
    raise exception 'Ce compte possède déjà une entreprise.' using errcode = '23505';
  end if;

  select * into v_plan from public.plans where is_trial and is_active order by sort_order limit 1;
  if not found then
    raise exception 'Aucune offre d''essai n''est configurée.' using errcode = 'P0001';
  end if;

  if p_full_name is not null and length(trim(p_full_name)) > 0 then
    update public.profiles set full_name = trim(p_full_name) where id = v_uid;
  end if;

  insert into public.companies (name, city, phone, address, business_type, owner_id)
  values (trim(p_name), nullif(trim(p_city), ''), nullif(trim(p_phone), ''), nullif(trim(p_address), ''),
          nullif(trim(p_business_type), ''), v_uid)
  returning id into v_company;

  insert into public.company_members (company_id, user_id, role) values (v_company, v_uid, 'owner');

  insert into public.stores (company_id, name, city, address, phone)
  values (v_company, 'Magasin principal', nullif(trim(p_city), ''), nullif(trim(p_address), ''), nullif(trim(p_phone), ''));

  insert into public.subscriptions (company_id, plan_id, status, current_period_start, current_period_end, trial_used)
  values (v_company, v_plan.id, 'trial', now(), now() + make_interval(days => v_plan.trial_days), true);

  insert into public.subscription_events (company_id, type, to_status, period_end_after, reason, actor_id)
  values (v_company, 'trial_started', 'trial', now() + make_interval(days => v_plan.trial_days),
          'Inscription', v_uid);

  insert into public.audit_log (company_id, actor_id, action, entity, entity_id)
  values (v_company, v_uid, 'company.created', 'company', v_company::text);

  return v_company;
end $$;

-- =====================================================================
-- FONCTIONS SUPER ADMIN
-- =====================================================================
create or replace function public.assert_platform_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Accès réservé au Super Admin.' using errcode = '42501';
  end if;
end $$;

-- Prolonger (ou activer) : ajoute N jours à partir de la fin actuelle (ou de maintenant si déjà expiré)
create or replace function public.admin_extend_subscription(
  p_company uuid,
  p_days integer default 30,
  p_plan_id uuid default null,
  p_reason text default null
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_sub public.subscriptions%rowtype;
  v_new_end timestamptz;
  v_plan uuid;
  v_status_before text;
begin
  perform public.assert_platform_admin();
  if p_days is null or p_days < 1 or p_days > 3660 then
    raise exception 'Nombre de jours invalide.' using errcode = '22023';
  end if;
  select * into v_sub from public.subscriptions where company_id = p_company for update;
  if not found then raise exception 'Abonnement introuvable.' using errcode = 'P0002'; end if;

  v_status_before := public.subscription_state(p_company);
  v_plan := coalesce(p_plan_id, v_sub.plan_id);
  -- Une prolongation payée bascule une boutique en essai vers un plan payant si un plan est fourni
  v_new_end := greatest(v_sub.current_period_end, now()) + make_interval(days => p_days);

  update public.subscriptions set
    plan_id = v_plan,
    status = case when (select is_trial from public.plans where id = v_plan) then 'trial' else 'active' end,
    current_period_start = case when v_sub.current_period_end < now() then now() else current_period_start end,
    current_period_end = v_new_end,
    suspended_until = null,
    suspension_reason = null
  where company_id = p_company;

  insert into public.subscription_events (company_id, type, from_status, to_status, period_end_before, period_end_after, reason, actor_id)
  values (p_company, 'extended', v_status_before, public.subscription_state(p_company), v_sub.current_period_end, v_new_end,
          coalesce(p_reason, 'Prolongation de ' || p_days || ' jours'), auth.uid());

  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (p_company, auth.uid(), 'admin.subscription.extended', 'subscription', p_company::text,
          jsonb_build_object('days', p_days, 'plan_id', v_plan, 'reason', p_reason));
  return v_new_end;
end $$;

-- Suspendre : p_days null = suspension manuelle sans date de fin
create or replace function public.admin_suspend_company(
  p_company uuid,
  p_days integer default null,
  p_reason text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_before text;
  v_until timestamptz;
begin
  perform public.assert_platform_admin();
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Indiquez le motif de la suspension.' using errcode = '22023';
  end if;
  if p_days is not null and (p_days < 1 or p_days > 3660) then
    raise exception 'Nombre de jours invalide.' using errcode = '22023';
  end if;
  v_before := public.subscription_state(p_company);
  v_until := case when p_days is null then null else now() + make_interval(days => p_days) end;

  update public.subscriptions set status = 'suspended', suspended_until = v_until, suspension_reason = trim(p_reason)
  where company_id = p_company;
  if not found then raise exception 'Abonnement introuvable.' using errcode = 'P0002'; end if;

  insert into public.subscription_events (company_id, type, from_status, to_status, reason, actor_id, period_end_after)
  values (p_company, case when p_days is null then 'suspended_manual' else 'suspended_timed' end,
          v_before, 'suspended', trim(p_reason), auth.uid(), v_until);

  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (p_company, auth.uid(), 'admin.company.suspended', 'subscription', p_company::text,
          jsonb_build_object('days', p_days, 'reason', p_reason));
end $$;

create or replace function public.admin_reactivate_company(p_company uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_before text;
  v_is_trial boolean;
begin
  perform public.assert_platform_admin();
  v_before := public.subscription_state(p_company);
  select p.is_trial into v_is_trial from public.subscriptions s join public.plans p on p.id = s.plan_id where s.company_id = p_company;
  if not found then raise exception 'Abonnement introuvable.' using errcode = 'P0002'; end if;

  update public.subscriptions set
    status = case when current_period_end > now() then (case when v_is_trial then 'trial' else 'active' end) else 'expired' end,
    suspended_until = null, suspension_reason = null
  where company_id = p_company;

  insert into public.subscription_events (company_id, type, from_status, to_status, reason, actor_id)
  values (p_company, 'reactivated', v_before, public.subscription_state(p_company), p_reason, auth.uid());

  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (p_company, auth.uid(), 'admin.company.reactivated', 'subscription', p_company::text, jsonb_build_object('reason', p_reason));
end $$;

-- Enregistrer un paiement reçu (Mobile Money, espèces…) et prolonger en une seule transaction
create or replace function public.admin_record_payment(
  p_company uuid,
  p_plan_id uuid,
  p_amount_xaf integer,
  p_method text,
  p_reference text,
  p_period_days integer default 30,
  p_paid_at timestamptz default now(),
  p_notes text default null,
  p_extend boolean default true
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform public.assert_platform_admin();
  if p_amount_xaf is null or p_amount_xaf < 0 then
    raise exception 'Montant invalide.' using errcode = '22023';
  end if;
  if p_method in ('mtn_momo','orange_money','bank_transfer') and (p_reference is null or length(trim(p_reference)) < 3) then
    raise exception 'La référence de transaction est obligatoire pour ce moyen de paiement.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.plans where id = p_plan_id) then
    raise exception 'Offre introuvable.' using errcode = 'P0002';
  end if;

  insert into public.subscription_payments (company_id, plan_id, amount_xaf, method, reference, status, period_days, paid_at, notes, recorded_by)
  values (p_company, p_plan_id, p_amount_xaf, p_method, nullif(trim(p_reference), ''), 'confirmed', p_period_days,
          coalesce(p_paid_at, now()), p_notes, auth.uid())
  returning id into v_id;

  if p_extend then
    perform public.admin_extend_subscription(p_company, p_period_days, p_plan_id,
      'Paiement ' || p_amount_xaf || ' FCFA (' || p_method || coalesce(' ' || nullif(trim(p_reference), ''), '') || ')');
  end if;

  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (p_company, auth.uid(), 'admin.payment.recorded', 'subscription_payment', v_id::text,
          jsonb_build_object('amount', p_amount_xaf, 'method', p_method));
  return v_id;
end $$;

create or replace function public.admin_cancel_payment(p_payment uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_company uuid;
begin
  perform public.assert_platform_admin();
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Indiquez le motif de l''annulation.' using errcode = '22023';
  end if;
  update public.subscription_payments set status = 'cancelled', notes = coalesce(notes || E'\n', '') || 'Annulé : ' || trim(p_reason)
  where id = p_payment and status = 'confirmed'
  returning company_id into v_company;
  if v_company is null then raise exception 'Paiement introuvable ou déjà annulé.' using errcode = 'P0002'; end if;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v_company, auth.uid(), 'admin.payment.cancelled', 'subscription_payment', p_payment::text, jsonb_build_object('reason', p_reason));
end $$;

-- Liste des boutiques pour le Super Admin (lit auth.users : email, dernière connexion)
create or replace function public.admin_list_companies()
returns table (
  id uuid, name text, city text, phone text, created_at timestamptz,
  owner_name text, owner_email text, owner_phone text, last_sign_in_at timestamptz,
  plan_id uuid, plan_name text, plan_price_xaf integer, state text,
  current_period_end timestamptz, suspended_until timestamptz, suspension_reason text,
  members_count bigint, stores_count bigint, total_paid_xaf bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_platform_admin();
  return query
  select c.id, c.name, c.city, c.phone, c.created_at,
         pr.full_name, u.email::text, pr.phone, u.last_sign_in_at,
         s.plan_id, p.name, p.price_xaf, public.subscription_state(c.id),
         s.current_period_end, s.suspended_until, s.suspension_reason,
         (select count(*) from public.company_members m where m.company_id = c.id and m.is_active),
         (select count(*) from public.stores st where st.company_id = c.id and st.is_active),
         coalesce((select sum(sp.amount_xaf) from public.subscription_payments sp where sp.company_id = c.id and sp.status = 'confirmed'), 0)::bigint
  from public.companies c
  left join auth.users u on u.id = c.owner_id
  left join public.profiles pr on pr.id = c.owner_id
  left join public.subscriptions s on s.company_id = c.id
  left join public.plans p on p.id = s.plan_id
  order by c.created_at desc;
end $$;

-- Indicateurs de revenus du SaaS
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform public.assert_platform_admin();
  with st as (
    select c.id, public.subscription_state(c.id) as state, p.price_xaf, p.billing_period_days, p.is_trial
    from public.companies c
    left join public.subscriptions s on s.company_id = c.id
    left join public.plans p on p.id = s.plan_id
  )
  select jsonb_build_object(
    'companies_total', (select count(*) from st),
    'trial', (select count(*) from st where state = 'trial'),
    'active', (select count(*) from st where state = 'active'),
    'grace', (select count(*) from st where state = 'grace'),
    'suspended', (select count(*) from st where state = 'suspended'),
    'expired', (select count(*) from st where state = 'expired'),
    'mrr_xaf', (select coalesce(sum(round(price_xaf * 30.0 / billing_period_days)), 0) from st where state in ('active','grace') and not is_trial),
    'revenue_this_month_xaf', (select coalesce(sum(amount_xaf), 0) from public.subscription_payments
                                where status = 'confirmed' and paid_at >= date_trunc('month', now())),
    'revenue_last_month_xaf', (select coalesce(sum(amount_xaf), 0) from public.subscription_payments
                                where status = 'confirmed' and paid_at >= date_trunc('month', now()) - interval '1 month'
                                  and paid_at < date_trunc('month', now())),
    'revenue_total_xaf', (select coalesce(sum(amount_xaf), 0) from public.subscription_payments where status = 'confirmed'),
    'new_companies_30d', (select count(*) from public.companies where created_at >= now() - interval '30 days'),
    'expiring_7d', (select count(*) from public.subscriptions s where s.current_period_end between now() and now() + interval '7 days'
                    and public.subscription_state(s.company_id) in ('trial','active')),
    'revenue_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'amount', coalesce(x.total, 0)) order by m), '[]'::jsonb)
      from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
      left join (
        select date_trunc('month', paid_at) as mo, sum(amount_xaf) as total
        from public.subscription_payments where status = 'confirmed' group by 1
      ) x on x.mo = m
    ),
    'generated_at', now()
  ) into v;
  return v;
end $$;

-- =====================================================================
-- DROITS D'EXÉCUTION
-- =====================================================================
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_company_member(uuid) to authenticated;
grant execute on function public.company_role(uuid) to authenticated;
grant execute on function public.has_permission(uuid, text) to authenticated;
grant execute on function public.subscription_state(uuid) to authenticated;
grant execute on function public.company_can_write(uuid) to authenticated;
grant execute on function public.create_company(text, text, text, text, text, text) to authenticated;
grant execute on function public.admin_extend_subscription(uuid, integer, uuid, text) to authenticated;
grant execute on function public.admin_suspend_company(uuid, integer, text) to authenticated;
grant execute on function public.admin_reactivate_company(uuid, text) to authenticated;
grant execute on function public.admin_record_payment(uuid, uuid, integer, text, text, integer, timestamptz, text, boolean) to authenticated;
grant execute on function public.admin_cancel_payment(uuid, text) to authenticated;
grant execute on function public.admin_list_companies() to authenticated;
grant execute on function public.admin_stats() to authenticated;
revoke execute on function public.assert_platform_admin() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.tg_set_updated_at() from authenticated;

-- =====================================================================
-- DONNÉES DE RÉFÉRENCE (offres et permissions — modifiables ensuite)
-- =====================================================================
insert into public.plans (code, name, description, price_xaf, billing_period_days, is_trial, trial_days, grace_days,
                          max_users, max_stores, ai_monthly_quota, sort_order, features) values
  ('decouverte', 'Découverte', 'Essai complet de 30 jours pour faire tourner réellement votre quincaillerie.',
    0, 30, true, 30, 0, 3, 1, 300, 1,
    '["Produits, photos et codes-barres","Stock, entrées, sorties, inventaires","Ventes, caisse et reçus","Clients et crédits","Fournisseurs et dépenses","Tableau de bord et rapports","Assistant IA"]'),
  ('essentiel', 'Essentiel', 'Pour les petites quincailleries qui veulent gérer correctement leurs opérations quotidiennes.',
    7500, 30, false, 0, 3, 3, 1, 200, 2,
    '["Gestion complète des produits et du stock","Photos et codes-barres","Ventes et caisse","Clients, crédits et fournisseurs","Dépenses et budgets","Rapports essentiels","Assistant IA (quota raisonnable)"]'),
  ('pro', 'Pro', 'Pour les quincailleries en croissance qui ont besoin d''analyses approfondies et de plusieurs magasins.',
    25000, 30, false, 0, 5, 10, 3, 1000, 3,
    '["Tout Essentiel","Jusqu''à 3 points de vente","Permissions avancées","Analyses financières et prédictives","Rapports personnalisables","Assistant IA avancé","Support prioritaire"]'),
  ('entreprise', 'Entreprise', 'Pour les grossistes et les réseaux de magasins.',
    50000, 30, false, 0, 7, null, null, 3000, 4,
    '["Tout Pro","Multisite avancé","Rapports consolidés","IA avancée et prédictive","Accompagnement prioritaire","Limites personnalisables"]');

insert into public.role_permissions (role, permission) values
  ('owner', '*'),
  ('admin', '*'),
  ('manager', 'sale.create'), ('manager', 'sale.view'), ('manager', 'price.edit'), ('manager', 'discount.grant'),
  ('manager', 'stock.adjust'), ('manager', 'inventory.run'), ('manager', 'product.manage'), ('manager', 'expense.create'),
  ('manager', 'report.view'), ('manager', 'customer.manage'), ('manager', 'supplier.manage'), ('manager', 'cash.manage'),
  ('cashier', 'sale.create'), ('cashier', 'sale.view'), ('cashier', 'cash.manage'), ('cashier', 'customer.manage'),
  ('seller', 'sale.create'), ('seller', 'customer.manage'),
  ('stock_keeper', 'stock.adjust'), ('stock_keeper', 'inventory.run'), ('stock_keeper', 'product.manage'), ('stock_keeper', 'supplier.manage'),
  ('accountant', 'sale.view'), ('accountant', 'finance.view'), ('accountant', 'profit.view'), ('accountant', 'report.view'),
  ('accountant', 'expense.create'), ('accountant', 'subscription.view');

insert into public.platform_settings (key, value) values
  ('payment_instructions', jsonb_build_object(
     'text', 'Pour activer ou renouveler votre abonnement, envoyez le montant par MTN Mobile Money ou Orange Money au numéro indiqué ci-dessous, puis contactez-nous avec la référence de la transaction. Votre boutique est activée dès vérification du paiement.',
     'mtn_number', '', 'orange_number', '', 'whatsapp', '')),
  ('support_contact', jsonb_build_object('phone', '', 'whatsapp', '', 'email', ''));

-- =====================================================================
-- STOCKAGE : photos produits, logos (public en lecture, écriture par entreprise)
-- Chemin obligatoire : {company_id}/...
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.is_company_member(((storage.foldername(name))[1])::uuid)
    and public.company_can_write(((storage.foldername(name))[1])::uuid)
  );
create policy media_update on storage.objects for update to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.is_company_member(((storage.foldername(name))[1])::uuid)
  );
create policy media_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.is_company_member(((storage.foldername(name))[1])::uuid)
  );
