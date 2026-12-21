-- Phase 7 : paiement des abonnements par Mobile Money via SasPay (checkout hébergé).
-- Règle : un abonnement n'est prolongé que si l'API SasPay confirme le paiement (statut SUCCESS)
-- et que le montant et la devise correspondent exactement. Une simple redirection ou un webhook
-- non vérifié ne suffit jamais.

-- 1) Paiements : nouveau moyen « saspay » + références du prestataire
alter table public.subscription_payments drop constraint subscription_payments_method_check;
alter table public.subscription_payments add constraint subscription_payments_method_check
  check (method in ('mtn_momo','orange_money','cash','bank_transfer','other','saspay'));
alter table public.subscription_payments
  add column provider_session_id text,
  add column provider_transaction_id text,
  add column checkout_url text,
  add column provider_status text,
  add column updated_at timestamptz not null default now();
create unique index subscription_payments_session_uniq on public.subscription_payments(provider_session_id) where provider_session_id is not null;
create index subscription_payments_pending_idx on public.subscription_payments(method, status, created_at) where status = 'pending';

-- 2) Réglages SasPay (mode public, clés dans Vault)
insert into public.platform_settings (key, value) values ('saspay_settings', jsonb_build_object('mode', 'sandbox'))
on conflict (key) do nothing;

create or replace function public.admin_set_saspay(p_mode text, p_secret_key text default null, p_webhook_secret text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_key text := trim(coalesce(p_secret_key, ''));
  v_wh text := trim(coalesce(p_webhook_secret, ''));
begin
  perform public.assert_platform_admin();
  if p_mode not in ('sandbox','live') then
    raise exception 'Mode invalide.' using errcode = '22023';
  end if;
  update public.platform_settings set value = jsonb_build_object('mode', p_mode), updated_at = now(), updated_by = auth.uid()
  where key = 'saspay_settings';
  if p_secret_key is not null then
    delete from vault.secrets where name = 'saspay_secret_key';
    if v_key <> '' then
      if v_key !~ '^sk_(test|live)_[A-Za-z0-9_-]{8,}$' then
        raise exception 'Clé invalide : elle doit commencer par « sk_test_ » ou « sk_live_ ».' using errcode = '22023';
      end if;
      perform vault.create_secret(v_key, 'saspay_secret_key', 'Clé secrète API SasPay');
    end if;
  end if;
  if p_webhook_secret is not null then
    delete from vault.secrets where name = 'saspay_webhook_secret';
    if v_wh <> '' then
      if length(v_wh) < 16 then
        raise exception 'Secret de webhook trop court.' using errcode = '22023';
      end if;
      perform vault.create_secret(v_wh, 'saspay_webhook_secret', 'Secret de signature des webhooks SasPay');
    end if;
  end if;
  insert into public.audit_log (actor_id, action, entity, details)
  values (auth.uid(), 'admin.saspay.updated', 'platform_settings',
          jsonb_build_object('mode', p_mode, 'key_changed', p_secret_key is not null, 'webhook_changed', p_webhook_secret is not null));
  return public.admin_saspay_status();
end $$;

create or replace function public.admin_saspay_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_key text;
begin
  perform public.assert_platform_admin();
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'saspay_secret_key' order by created_at desc limit 1;
  return jsonb_build_object(
    'mode', coalesce((select value->>'mode' from public.platform_settings where key = 'saspay_settings'), 'sandbox'),
    'key_configured', v_key is not null,
    'key_last4', right(v_key, 4),
    'key_kind', case when v_key like 'sk_live_%' then 'live' when v_key like 'sk_test_%' then 'test' end,
    'webhook_configured', exists (select 1 from vault.secrets where name = 'saspay_webhook_secret'));
end $$;

-- Paiement en ligne disponible ? (pour afficher ou non le bouton)
create or replace function public.saspay_enabled()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enabled', exists (select 1 from vault.secrets where name = 'saspay_secret_key'),
    'mode', coalesce((select value->>'mode' from public.platform_settings where key = 'saspay_settings'), 'sandbox'));
$$;

-- Configuration complète, réservée au serveur (service_role)
create or replace function public._saspay_config()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mode', coalesce((select value->>'mode' from public.platform_settings where key = 'saspay_settings'), 'sandbox'),
    'secret_key', (select decrypted_secret from vault.decrypted_secrets where name = 'saspay_secret_key' order by created_at desc limit 1),
    'webhook_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'saspay_webhook_secret' order by created_at desc limit 1));
$$;

-- 3) Prolongation interne (même logique que admin_extend_subscription, sans contrôle Super Admin)
create or replace function public._extend_subscription(p_company uuid, p_days integer, p_plan uuid, p_reason text, p_actor uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_sub public.subscriptions%rowtype;
  v_new_end timestamptz;
  v_status_before text;
begin
  select * into v_sub from public.subscriptions where company_id = p_company for update;
  if not found then raise exception 'Abonnement introuvable.' using errcode = 'P0002'; end if;
  v_status_before := public.subscription_state(p_company);
  v_new_end := greatest(v_sub.current_period_end, now()) + make_interval(days => p_days);
  update public.subscriptions set
    plan_id = p_plan,
    status = case when (select is_trial from public.plans where id = p_plan) then 'trial' else 'active' end,
    current_period_start = case when v_sub.current_period_end < now() then now() else current_period_start end,
    current_period_end = v_new_end,
    suspended_until = null,
    suspension_reason = null
  where company_id = p_company;
  insert into public.subscription_events (company_id, type, from_status, to_status, period_end_before, period_end_after, reason, actor_id)
  values (p_company, 'extended', v_status_before, public.subscription_state(p_company), v_sub.current_period_end, v_new_end, p_reason, p_actor);
  return v_new_end;
end $$;

-- 4) Démarrer un paiement d'abonnement (propriétaire ou administrateur de la boutique)
create or replace function public.start_subscription_checkout(p_company uuid, p_plan uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_plan public.plans%rowtype;
  v_existing public.subscription_payments%rowtype;
  v_id uuid;
  v_count int;
begin
  if not public.has_permission(p_company, 'subscription.pay') then
    raise exception 'Seul le propriétaire ou un administrateur de la boutique peut payer l''abonnement.' using errcode = '42501';
  end if;
  if not (select (public.saspay_enabled()->>'enabled')::boolean) then
    raise exception 'Le paiement en ligne n''est pas encore disponible.' using errcode = 'P0001';
  end if;
  select * into v_plan from public.plans where id = p_plan and is_active and is_public;
  if not found or v_plan.is_trial or v_plan.price_xaf <= 0 then
    raise exception 'Offre invalide pour un paiement.' using errcode = '22023';
  end if;
  -- Réutiliser une session récente non payée pour la même offre (double clic, retour arrière)
  select * into v_existing from public.subscription_payments
  where company_id = p_company and plan_id = p_plan and method = 'saspay' and status = 'pending'
    and checkout_url is not null and created_at > now() - interval '30 minutes'
  order by created_at desc limit 1;
  if found then
    return jsonb_build_object('payment_id', v_existing.id, 'checkout_url', v_existing.checkout_url, 'reused', true);
  end if;
  select count(*) into v_count from public.subscription_payments
  where company_id = p_company and method = 'saspay' and created_at > now() - interval '1 day';
  if v_count >= 10 then
    raise exception 'Trop de tentatives de paiement aujourd''hui. Réessayez demain ou contactez le support.' using errcode = 'P0001';
  end if;
  insert into public.subscription_payments (company_id, plan_id, amount_xaf, method, status, period_days, recorded_by, notes)
  values (p_company, p_plan, v_plan.price_xaf, 'saspay', 'pending', v_plan.billing_period_days, auth.uid(), 'Paiement en ligne SasPay')
  returning id into v_id;
  return jsonb_build_object(
    'payment_id', v_id, 'reused', false,
    'amount_xaf', v_plan.price_xaf, 'plan_name', v_plan.name,
    'company_name', (select name from public.companies where id = p_company),
    'email', (select email from auth.users where id = auth.uid()));
end $$;

-- 5) Fonctions serveur (service_role) : rattacher la session, appliquer le résultat vérifié
create or replace function public._saspay_attach_session(p_payment uuid, p_session_id text, p_checkout_url text)
returns void language sql volatile security definer set search_path = '' as $$
  update public.subscription_payments
  set provider_session_id = p_session_id, checkout_url = p_checkout_url, provider_status = 'PENDING', updated_at = now()
  where id = p_payment and method = 'saspay' and status = 'pending';
$$;

-- p_status : statut de la transaction renvoyé par GET /payments/{id}/verify/ (SUCCESS / FAILED / CANCELLED / PENDING)
-- ou statut de session (EXPIRED / CANCELLED). Idempotent : un paiement déjà confirmé n'est jamais retraité.
create or replace function public._saspay_apply(p_payment uuid, p_status text, p_transaction_id text,
  p_transaction_ref text, p_amount numeric, p_currency text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v public.subscription_payments%rowtype;
begin
  select * into v from public.subscription_payments where id = p_payment and method = 'saspay' for update;
  if not found then return 'not_found'; end if;
  if v.status <> 'pending' then return v.status; end if;

  if p_status = 'SUCCESS' then
    if p_amount is distinct from v.amount_xaf::numeric or coalesce(p_currency, '') <> 'XAF' then
      update public.subscription_payments set status = 'failed', provider_status = 'AMOUNT_MISMATCH',
        provider_transaction_id = p_transaction_id, updated_at = now(),
        notes = coalesce(notes, '') || ' | Montant ou devise non conforme : ' || coalesce(p_amount::text, '?') || ' ' || coalesce(p_currency, '?')
      where id = p_payment;
      insert into public.audit_log (company_id, action, entity, entity_id, details)
      values (v.company_id, 'saspay.amount_mismatch', 'subscription_payment', p_payment::text,
              jsonb_build_object('expected', v.amount_xaf, 'received', p_amount, 'currency', p_currency, 'transaction', p_transaction_id));
      return 'failed';
    end if;
    update public.subscription_payments set status = 'confirmed', provider_status = 'SUCCESS',
      provider_transaction_id = p_transaction_id, reference = coalesce(p_transaction_ref, p_transaction_id),
      paid_at = now(), updated_at = now()
    where id = p_payment;
    perform public._extend_subscription(v.company_id, coalesce(v.period_days, 30), v.plan_id,
      'Paiement en ligne SasPay ' || v.amount_xaf || ' FCFA (' || coalesce(p_transaction_ref, p_transaction_id) || ')', v.recorded_by);
    insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
    values (v.company_id, v.recorded_by, 'saspay.payment.confirmed', 'subscription_payment', p_payment::text,
            jsonb_build_object('amount', v.amount_xaf, 'transaction', p_transaction_id));
    return 'confirmed';
  elsif p_status in ('FAILED','CANCELLED','EXPIRED') then
    update public.subscription_payments set status = case when p_status = 'FAILED' then 'failed' else 'cancelled' end,
      provider_status = p_status, provider_transaction_id = coalesce(p_transaction_id, provider_transaction_id), updated_at = now()
    where id = p_payment;
    return case when p_status = 'FAILED' then 'failed' else 'cancelled' end;
  else
    update public.subscription_payments set provider_status = coalesce(p_status, provider_status), updated_at = now() where id = p_payment;
    return 'pending';
  end if;
end $$;

-- 6) Droits
revoke execute on function public.admin_set_saspay(text, text, text) from public, anon;
revoke execute on function public.admin_saspay_status() from public, anon;
revoke execute on function public.saspay_enabled() from public, anon;
revoke execute on function public.start_subscription_checkout(uuid, uuid) from public, anon;
revoke execute on function public._saspay_config() from public, anon, authenticated;
revoke execute on function public._extend_subscription(uuid, integer, uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public._saspay_attach_session(uuid, text, text) from public, anon, authenticated;
revoke execute on function public._saspay_apply(uuid, text, text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.admin_set_saspay(text, text, text) to authenticated;
grant execute on function public.admin_saspay_status() to authenticated;
grant execute on function public.saspay_enabled() to authenticated;
grant execute on function public.start_subscription_checkout(uuid, uuid) to authenticated;
grant execute on function public._saspay_config() to service_role;
grant execute on function public._extend_subscription(uuid, integer, uuid, text, uuid) to service_role;
grant execute on function public._saspay_attach_session(uuid, text, text) to service_role;
grant execute on function public._saspay_apply(uuid, text, text, text, numeric, text) to service_role;
