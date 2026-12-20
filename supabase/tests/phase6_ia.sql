-- Phase 6 : quota IA et accès aux analyses. Se termine toujours par une exception (rien ne reste en base).
do $$
declare
  a uuid := gen_random_uuid(); sel uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  ca uuid; r text := ''; q jsonb; n int; old jsonb;
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data, aud, role, instance_id) values
    (a, 't6-a@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (sel, 't6-s@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (b, 't6-b@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  update public.platform_settings set value = jsonb_build_object('monthly_quota', 2) where key = 'ai_settings';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role','authenticated')::text, true);
  set local role authenticated;
  ca := public.create_company('Quinca IA', 'Douala');
  q := public.ai_quota_status(ca); r := r || ' start=' || (q->>'used') || '/' || (q->>'limit') || ' allowed=' || (q->>'allowed');
  begin insert into public.ai_analyses(company_id, month, content, model) values (ca, current_date, '{}', 'x'); r := r || ' CLIENT_INSERT(BAD)';
    exception when others then r := r || ' client_insert_refused'; end;
  reset role;
  -- écritures du serveur (service_role) simulées
  insert into public.ai_analyses(company_id, month, content, model) values (ca, date_trunc('month', current_date), '{"resume":"ok"}', 'm'), (ca, date_trunc('month', current_date), '{"resume":"ok2"}', 'm');
  insert into public.company_members(company_id, user_id, role) values (ca, sel, 'seller');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role','authenticated')::text, true);
  set local role authenticated;
  q := public.ai_quota_status(ca); r := r || ' after=' || (q->>'used') || ' allowed=' || (q->>'allowed');
  select count(*) into n from public.ai_analyses where company_id = ca; r := r || ' owner_sees=' || n;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', sel, 'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.ai_analyses where company_id = ca; r := r || ' seller_sees=' || n;
  begin perform public.ai_quota_status(ca); r := r || ' SELLER_QUOTA(BAD)';
    exception when others then r := r || ' seller_quota_refused'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.ai_analyses where company_id = ca; r := r || ' other_sees=' || n;
  reset role;
  raise exception 'TEST_RESULTS:%', r;
end $$;
