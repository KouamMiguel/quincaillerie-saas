-- Phase 5 : résultat du mois. Se termine toujours par une exception (rien ne reste en base).
-- Attendu : aucun "(BAD)" dans TEST_RESULTS.
do $$
declare
  a uuid := gen_random_uuid(); sel uuid := gen_random_uuid(); acc uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  ca uuid; sa uuid; r text := ''; u uuid; p1 uuid; p2 uuid; s3 uuid := gen_random_uuid();
  ses public.cash_sessions; m jsonb;
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data, aud, role, instance_id) values
    (a, 't5-a@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (sel, 't5-s@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (acc, 't5-c@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (b, 't5-b@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  select id into u from public.units where company_id is null and name = 'Pièce';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role','authenticated')::text, true);
  set local role authenticated;
  ca := public.create_company('Quinca R', 'Douala');
  select id into sa from public.stores where company_id = ca;
  insert into public.products(company_id, name, unit_id, sale_price, purchase_price) values (ca, 'Ciment', u, 5000, 3000) returning id into p1;
  insert into public.products(company_id, name, unit_id, sale_price) values (ca, 'Clou', u, 1000) returning id into p2;
  perform public.record_stock_movement(sa, p1, 'initial', 20);
  perform public.record_stock_movement(sa, p2, 'initial', 20);
  ses := public.open_cash_session(sa, 0);
  -- vente 1 : 2 ciments = 10 000 (coût 6 000)
  perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 2, 'unit_price', 5000, 'catalog_price', 5000)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',10000))));
  -- vente 2 : 1 clou sans prix d'achat, payé MoMo non vérifié
  perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p2, 'quantity', 1, 'unit_price', 1000, 'catalog_price', 1000)),
    'payments', jsonb_build_array(jsonb_build_object('method','mtn_momo','amount',1000,'reference','MP9'))));
  -- vente 3 : annulée, exclue
  perform public.record_sale(jsonb_build_object('id', s3, 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 5000, 'catalog_price', 5000)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',5000))));
  perform public.cancel_sale(s3, 'Erreur');
  -- dépenses : transport 1 500 (charge), achats 20 000 (hors résultat)
  perform public.record_expense(sa, 'transport', 'Livraison', 1500, 'cash', null, true);
  perform public.record_expense(sa, 'purchases', 'Stock ciment', 20000, 'bank_transfer');
  -- perte : 1 ciment cassé = 3 000
  perform public.record_stock_movement(sa, p1, 'damaged', 1, null, 'Sac déchiré');
  m := public.monthly_result(ca, current_date);
  r := r || ' revenue=' || (m->>'revenue') || ' cogs=' || (m->>'cogs') || ' gross=' || (m->>'gross_margin')
         || ' opex=' || (m->>'operating_expenses') || ' purchases=' || (m->>'merchandise_purchases')
         || ' losses=' || (m->>'stock_losses') || ' net=' || (m->>'net_result')
         || ' cancelled=' || (m->>'cancelled_count') || ' no_cost_lines=' || (m->>'lines_without_cost')
         || ' momo_unverified=' || (m->>'momo_unverified');
  -- attendu : 11000 / 6000 / 5000 / 1500 / 20000 / 3000 / 500 / 1 / 1 / 1000
  r := r || ' check=' || ((m->>'revenue')::numeric = 11000 and (m->>'cogs')::numeric = 6000 and (m->>'net_result')::numeric = 500
          and (m->>'operating_expenses')::numeric = 1500 and (m->>'stock_losses')::numeric = 3000);
  m := public.monthly_result(ca, (current_date - interval '1 month')::date);
  r := r || ' prev_revenue=' || (m->>'revenue');  -- 0
  m := public.monthly_result(ca, current_date, sa);
  r := r || ' store_net=' || (m->>'net_result');  -- 500
  reset role;
  insert into public.company_members(company_id, user_id, role) values (ca, sel, 'seller'), (ca, acc, 'accountant');
  perform set_config('request.jwt.claims', json_build_object('sub', sel, 'role','authenticated')::text, true);
  set local role authenticated;
  begin perform public.monthly_result(ca, current_date); r := r || ' SELLER(BAD)';
    exception when others then r := r || ' seller_refused'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', acc, 'role','authenticated')::text, true);
  set local role authenticated;
  m := public.monthly_result(ca, current_date); r := r || ' accountant_net=' || (m->>'net_result');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  perform public.create_company('Quinca S', 'Yaoundé');
  begin perform public.monthly_result(ca, current_date); r := r || ' OTHER_CO(BAD)';
    exception when others then r := r || ' other_company_refused'; end;
  reset role;
  raise exception 'TEST_RESULTS:%', r;
end $$;
