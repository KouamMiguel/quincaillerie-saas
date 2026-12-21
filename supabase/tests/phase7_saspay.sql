-- Phase 7 : paiement d'abonnement SasPay. Se termine toujours par une exception (tout est annulé, aucune fausse clé ne reste).
-- Prérequis : compte e2e-admin@example.test (Super Admin).
-- Attendu : aucun "(BAD)" ; mismatch=failed not_extended=true success=confirmed replay=confirmed no_double=true.
do $$
declare
  adm uuid; o uuid := gen_random_uuid(); sel uuid := gen_random_uuid();
  ca uuid; pl public.plans; j jsonb; pid uuid; pid2 uuid; r text := ''; e0 timestamptz; e1 timestamptz; e2 timestamptz; s text;
begin
  select id into adm from auth.users where email = 'e2e-admin@example.test';
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data, aud, role, instance_id) values
    (o, 't7-o@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (sel, 't7-s@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  select * into pl from public.plans where is_active and is_public and not is_trial and price_xaf > 0 order by sort_order limit 1;
  -- propriétaire : avant configuration → refusé
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role','authenticated')::text, true);
  set local role authenticated;
  ca := public.create_company('Quinca Pay', 'Douala');
  begin perform public.start_subscription_checkout(ca, pl.id); r := r || ' NOCONF(BAD)'; exception when others then r := r || ' not_configured_refused'; end;
  reset role;
  -- Super Admin configure une fausse clé de test
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated', 'email','e2e-admin@example.test')::text, true);
  set local role authenticated;
  begin perform public.admin_set_saspay('sandbox', 'cle-bidon'); r := r || ' BADKEY(BAD)'; exception when others then r := r || ' bad_key_refused'; end;
  j := public.admin_set_saspay('sandbox', 'sk_test_ABCDEFGH12345678', 'whsec_0123456789abcdef');
  r := r || ' status=' || (j->>'key_configured') || '/' || (j->>'key_kind') || '/' || (j->>'webhook_configured');
  reset role;
  insert into public.company_members(company_id, user_id, role) values (ca, sel, 'seller');
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role','authenticated')::text, true);
  set local role authenticated;
  r := r || ' enabled=' || (public.saspay_enabled()->>'enabled');
  j := public.start_subscription_checkout(ca, pl.id); pid := (j->>'payment_id')::uuid; r := r || ' started=' || (j->>'amount_xaf' = pl.price_xaf::text);
  begin perform public._saspay_apply(pid, 'SUCCESS', 't', 'r', pl.price_xaf, 'XAF'); r := r || ' USER_APPLY(BAD)'; exception when others then r := r || ' user_apply_refused'; end;
  begin perform public._saspay_config(); r := r || ' USER_CONFIG(BAD)'; exception when others then r := r || ' user_config_refused'; end;
  reset role;
  perform public._saspay_attach_session(pid, 'sess-1', 'https://sandbox-checkout.saspay.me/x');
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role','authenticated')::text, true);
  set local role authenticated;
  j := public.start_subscription_checkout(ca, pl.id); r := r || ' reused=' || (j->>'reused');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', sel, 'role','authenticated')::text, true);
  set local role authenticated;
  begin perform public.start_subscription_checkout(ca, pl.id); r := r || ' SELLER(BAD)'; exception when others then r := r || ' seller_refused'; end;
  reset role;
  -- montant non conforme
  select current_period_end into e0 from public.subscriptions where company_id = ca;
  s := public._saspay_apply(pid, 'SUCCESS', 'tx-1', 'TXN-1', pl.price_xaf - 1, 'XAF'); r := r || ' mismatch=' || s;
  select current_period_end into e1 from public.subscriptions where company_id = ca; r := r || ' not_extended=' || (e1 = e0);
  -- nouveau paiement, succès
  insert into public.subscription_payments (company_id, plan_id, amount_xaf, method, status, period_days, recorded_by)
  values (ca, pl.id, pl.price_xaf, 'saspay', 'pending', pl.billing_period_days, o) returning id into pid2;
  s := public._saspay_apply(pid2, 'SUCCESS', 'tx-2', 'TXN-2', pl.price_xaf, 'XAF'); r := r || ' success=' || s;
  select current_period_end into e1 from public.subscriptions where company_id = ca;
  r := r || ' extended_days=' || round(extract(epoch from (e1 - greatest(e0, now()))) / 86400);
  s := public._saspay_apply(pid2, 'SUCCESS', 'tx-2', 'TXN-2', pl.price_xaf, 'XAF'); r := r || ' replay=' || s;
  select current_period_end into e2 from public.subscriptions where company_id = ca; r := r || ' no_double=' || (e2 = e1);
  r := r || ' state=' || public.subscription_state(ca) || ' plan_days=' || pl.billing_period_days;
  raise exception 'TEST_RESULTS:%', r;
end $$;