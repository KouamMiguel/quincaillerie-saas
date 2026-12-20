-- Phase 4 : créances, dépenses, fournisseurs. Se termine toujours par une exception (rien ne reste en base).
-- Attendu : aucun "(BAD)" dans TEST_RESULTS.
do $$
declare
  a uuid := gen_random_uuid(); sel uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  ca uuid; cb uuid; sa uuid; r text := ''; n int; u uuid; p1 uuid; cust uuid := gen_random_uuid(); sup uuid;
  ses public.cash_sessions; cp public.customer_payments; ex public.expenses; bal numeric; summ jsonb; summ_txt text;
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data, aud, role, instance_id) values
    (a, 't4-a@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (sel, 't4-s@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (b, 't4-b@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  select id into u from public.units where company_id is null and name = 'Pièce';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role','authenticated')::text, true);
  set local role authenticated;
  ca := public.create_company('Quinca D', 'Douala');
  select id into sa from public.stores where company_id = ca;
  insert into public.products(company_id, name, unit_id, sale_price) values (ca, 'Ciment', u, 5000) returning id into p1;
  ses := public.open_cash_session(sa, 10000);
  -- vente 10 000 dont 6 000 à crédit
  perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses.id,
    'new_customer', jsonb_build_object('id', cust, 'name', 'Chantier', 'phone', null),
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 2, 'unit_price', 5000, 'catalog_price', 5000)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',4000), jsonb_build_object('method','credit','amount',6000))));
  select balance into bal from public.customer_balances(ca) where customer_id = cust; r := r || ' balance=' || bal::int;  -- 6000
  begin perform public.record_customer_payment(cust, sa, 'cash', 7000); r := r || ' OVERPAY(BAD)';
    exception when others then r := r || ' overpay_refused'; end;
  begin perform public.record_customer_payment(cust, sa, 'mtn_momo', 1000); r := r || ' MOMO_NO_REF(BAD)';
    exception when others then r := r || ' momo_ref_required'; end;
  cp := public.record_customer_payment(cust, sa, 'cash', 2000, null, 'acompte', '11111111-1111-1111-1111-111111111111');
  cp := public.record_customer_payment(cust, sa, 'cash', 2000, null, 'acompte', '11111111-1111-1111-1111-111111111111');
  select count(*) into n from public.customer_payments where customer_id = cust; r := r || ' idempotent_rows=' || n;  -- 1
  cp := public.record_customer_payment(cust, sa, 'mtn_momo', 1000, 'MP1');
  select ' balance_after=' || balance::int || ' pending=' || pending_total::int into strict summ_txt from public.customer_balances(ca) where customer_id = cust;
  r := r || summ_txt;  -- 4000 / 1000
  perform public.check_customer_payment(cp.id, true);
  select balance into bal from public.customer_balances(ca) where customer_id = cust; r := r || ' balance_confirmed=' || bal::int;  -- 3000
  -- dépenses
  insert into public.suppliers(company_id, name) values (ca, 'Transporteur') returning id into sup;
  ex := public.record_expense(sa, 'transport', 'Livraison ciment', 1500, 'cash', null, true, null, sup);
  r := r || ' exp_session=' || (ex.cash_session_id = ses.id);
  begin perform public.record_expense(sa, 'rent', 'Loyer', 50000, 'bank_transfer', null, true); r := r || ' NONCASH_DRAWER(BAD)';
    exception when others then r := r || ' noncash_drawer_refused'; end;
  begin perform public.record_expense(sa, 'rent', 'Loyer', 50000, 'cash', current_date + 5); r := r || ' FUTURE(BAD)';
    exception when others then r := r || ' future_refused'; end;
  begin perform public.record_expense(sa, 'xyz', 'x', 10, 'cash'); r := r || ' BADCAT(BAD)';
    exception when others then r := r || ' bad_category_refused'; end;
  perform public.record_expense(sa, 'rent', 'Loyer décembre', 50000, 'bank_transfer', current_date - 3);
  summ := public.cash_session_summary(ses.id);
  r := r || ' expected=' || (summ->>'expected') || ' exp=' || (summ->>'expenses') || ' debt=' || (summ->>'debt_collected');
  -- 10000 + 4000 + 2000 - 1500 = 14500
  perform public.cancel_expense(ex.id, 'Erreur');
  summ := public.cash_session_summary(ses.id); r := r || ' expected_after_cancel=' || (summ->>'expected');  -- 16000
  begin perform public.cancel_expense(ex.id, 'encore'); r := r || ' DOUBLE_CANCEL(BAD)';
    exception when others then r := r || ' double_cancel_refused'; end;
  reset role;
  -- vendeur : pas de dépense, pas d'encaissement de créance, ne voit pas les dépenses
  insert into public.company_members(company_id, user_id, role) values (ca, sel, 'seller');
  perform set_config('request.jwt.claims', json_build_object('sub', sel, 'role','authenticated')::text, true);
  set local role authenticated;
  begin perform public.record_expense(sa, 'other', 'x', 10, 'cash'); r := r || ' SELLER_EXP(BAD)';
    exception when others then r := r || ' seller_expense_refused'; end;
  begin perform public.record_customer_payment(cust, sa, 'cash', 10); r := r || ' SELLER_DEBT(BAD)';
    exception when others then r := r || ' seller_debt_refused'; end;
  select count(*) into n from public.expenses where company_id = ca; r := r || ' seller_sees_expenses=' || n;  -- 0
  reset role;
  -- isolation
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  cb := public.create_company('Quinca E', 'Yaoundé');
  select count(*) into n from public.expenses where company_id = ca; r := r || ' B_expenses=' || n;
  select count(*) into n from public.suppliers where company_id = ca; r := r || ' B_suppliers=' || n;
  select count(*) into n from public.customer_payments where company_id = ca; r := r || ' B_payments=' || n;
  begin perform public.customer_balances(ca); r := r || ' B_BALANCES(BAD)';
    exception when others then r := r || ' B_balances_refused'; end;
  begin perform public.record_customer_payment(cust, sa, 'cash', 10); r := r || ' B_DEBT(BAD)';
    exception when others then r := r || ' B_debt_refused'; end;
  reset role;
  raise exception 'TEST_RESULTS:%', r;
end $$;
