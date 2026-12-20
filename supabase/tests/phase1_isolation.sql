-- Test d'isolation multi-entreprises et des fonctions Super Admin.
-- S'exécute dans un bloc qui se termine TOUJOURS par une exception :
-- aucune donnée de test ne reste en base. Le résultat est dans le message.
-- Attendu : aucun "(BAD)" dans TEST_RESULTS.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); adm uuid := gen_random_uuid();
  ca uuid; cb uuid; r text := ''; n int; st text; plan_ess uuid;
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data, aud, role, instance_id)
  values (a, 'test-a@example.test', now(), '{"full_name":"Alice"}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
         (b, 'test-b@example.test', now(), '{"full_name":"Bob"}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
         (adm, 'test-admin@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  insert into public.platform_admins(user_id) values (adm);

  -- A crée son entreprise
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role','authenticated')::text, true);
  set local role authenticated;
  ca := public.create_company('Quinca Alice', 'Douala', '690000000', null, null, 'Alice A');
  st := public.subscription_state(ca); r := r || ' A_state=' || st;
  begin perform public.create_company('Deuxième'); r := r || ' DOUBLE(BAD)'; exception when others then r := r || ' double_refused'; end;
  begin perform public.admin_list_companies(); r := r || ' A_ADMIN(BAD)'; exception when others then r := r || ' A_admin_refused'; end;
  update public.companies set name = 'Quinca Alice SARL' where id = ca; get diagnostics n = row_count; r := r || ' A_update=' || n;
  begin update public.companies set owner_id = b where id = ca; r := r || ' OWNER_CHANGE(BAD)'; exception when others then r := r || ' owner_change_refused'; end;
  begin truncate public.companies; r := r || ' TRUNCATE(BAD)'; exception when others then r := r || ' truncate_refused'; end;
  reset role;

  -- B crée la sienne puis tente de lire / modifier celle de A
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  cb := public.create_company('Quinca Bob', 'Yaoundé');
  select count(*) into n from public.companies; r := r || ' B_sees_companies=' || n;
  select count(*) into n from public.stores where company_id = ca; r := r || ' B_sees_A_stores=' || n;
  update public.companies set name = 'pirate' where id = ca; get diagnostics n = row_count; r := r || ' B_update_A=' || n;
  begin insert into public.stores(company_id, name) values (ca, 'X'); r := r || ' B_INSERT_A(BAD)'; exception when others then r := r || ' B_insert_A_refused'; end;
  select count(*) into n from public.subscription_payments; r := r || ' B_payments=' || n;
  reset role;

  -- Super admin
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_list_companies(); r := r || ' admin_list>=' || n;
  select id into plan_ess from public.plans where code = 'essentiel';
  perform public.admin_record_payment(ca, plan_ess, 7500, 'mtn_momo', 'TEST-MP-0001', 30);
  r := r || ' A_after_pay=' || public.subscription_state(ca);
  begin perform public.admin_record_payment(ca, plan_ess, 7500, 'mtn_momo', 'TEST-MP-0001', 30); r := r || ' DUP_REF(BAD)'; exception when others then r := r || ' dup_ref_refused'; end;
  perform public.admin_suspend_company(cb, 30, 'Test suspension');
  r := r || ' B_susp30=' || public.subscription_state(cb);
  perform public.admin_reactivate_company(cb, 'ok');
  r := r || ' B_react=' || public.subscription_state(cb);
  perform public.admin_suspend_company(cb, null, 'Suspension manuelle test');
  r := r || ' B_can_write=' || public.company_can_write(cb);
  r := r || ' stats=' || (public.admin_stats() - 'revenue_by_month' - 'generated_at')::text;
  reset role;

  -- B suspendu : écriture refusée, lecture conservée
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  begin insert into public.stores(company_id, name) values (cb, 'Annexe'); r := r || ' SUSP_WRITE(BAD)'; exception when others then r := r || ' suspended_write_refused'; end;
  select count(*) into n from public.companies where id = cb; r := r || ' B_still_reads=' || n;
  reset role;

  -- Visiteur anonyme : voit les offres, rien d'autre
  set local role anon;
  select count(*) into n from public.plans; r := r || ' anon_plans=' || n;
  begin select count(*) into n from public.companies; r := r || ' ANON_COMPANIES(BAD)'; exception when others then r := r || ' anon_companies_refused'; end;
  reset role;

  raise exception 'TEST_RESULTS:%', r;
end $$;
