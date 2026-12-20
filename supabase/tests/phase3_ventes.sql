-- Phase 3 : ventes, paiements, caisse.
-- Le bloc se termine TOUJOURS par une exception : aucune donnée de test ne reste en base.
-- Attendu : aucun "(BAD)" dans TEST_RESULTS.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); sel uuid := gen_random_uuid();
  ca uuid; cb uuid; sa uuid; sb uuid; r text := ''; n int; q numeric; t text;
  u_piece uuid; u_carton uuid; p1 uuid; cust uuid;
  ses public.cash_sessions; ses2 public.cash_sessions; ses_sel public.cash_sessions;
  s1 uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); s3 uuid := gen_random_uuid();
  s4 uuid := gen_random_uuid(); s5 uuid := gen_random_uuid(); s6 uuid := gen_random_uuid();
  newc uuid := gen_random_uuid(); res jsonb; pay uuid; summ jsonb;
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data, aud, role, instance_id) values
    (a, 't3-a@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (b, 't3-b@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (sel, 't3-sel@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  select id into u_piece from public.units where company_id is null and name = 'Pièce';
  select id into u_carton from public.units where company_id is null and name = 'Carton';

  -- ===== Propriétaire A
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role','authenticated')::text, true);
  set local role authenticated;
  ca := public.create_company('Quinca V', 'Douala');
  select id into sa from public.stores where company_id = ca;
  insert into public.products(company_id, name, unit_id, sale_price, purchase_price) values (ca, 'Vis', u_piece, 25, 15) returning id into p1;
  insert into public.product_units(company_id, product_id, unit_id, factor, sale_price) values (ca, p1, u_carton, 12, 280);
  perform public.record_stock_movement(sa, p1, 'initial', 100);
  insert into public.customers(company_id, name, phone) values (ca, 'Client Test', '690000000') returning id into cust;

  ses := public.open_cash_session(sa, 10000);
  ses2 := public.open_cash_session(sa, 5);
  r := r || ' reopen_same=' || (ses.id = ses2.id);

  -- Vente 1 : 4 pièces + 1 carton, espèces
  res := public.record_sale(jsonb_build_object('id', s1, 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(
      jsonb_build_object('product_id', p1, 'unit_id', u_piece, 'quantity', 4, 'unit_price', 25, 'catalog_price', 25),
      jsonb_build_object('product_id', p1, 'unit_id', u_carton, 'quantity', 1, 'unit_price', 280, 'catalog_price', 280)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',380))));
  r := r || ' s1_total=' || (res->>'total') || ' s1_num=' || (res->>'number');
  select quantity into q from public.stock_levels where store_id = sa and product_id = p1; r := r || ' stock_after_s1=' || q::int;  -- 84
  -- Idempotence
  res := public.record_sale(jsonb_build_object('id', s1, 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 4, 'unit_price', 25, 'catalog_price', 25)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',100))));
  r := r || ' dup=' || (res->>'duplicate');
  select quantity into q from public.stock_levels where store_id = sa and product_id = p1; r := r || ' stock_after_dup=' || q::int;  -- 84
  select count(*) into n from public.sales where id = s1; r := r || ' sales_rows=' || n;

  -- Paiements incohérents
  begin perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 25, 'catalog_price', 25)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',20))));
    r := r || ' PAY_MISMATCH(BAD)'; exception when others then r := r || ' pay_mismatch_refused'; end;
  -- Crédit sans client
  begin perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 25, 'catalog_price', 25)),
    'payments', jsonb_build_array(jsonb_build_object('method','credit','amount',25))));
    r := r || ' CREDIT_NO_CUST(BAD)'; exception when others then r := r || ' credit_needs_customer'; end;
  -- MoMo sans référence
  begin perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 25, 'catalog_price', 25)),
    'payments', jsonb_build_array(jsonb_build_object('method','mtn_momo','amount',25))));
    r := r || ' MOMO_NO_REF(BAD)'; exception when others then r := r || ' momo_needs_ref'; end;
  -- Vente vide
  begin perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses.id,
    'items', '[]'::jsonb, 'payments', '[]'::jsonb));
    r := r || ' EMPTY(BAD)'; exception when others then r := r || ' empty_refused'; end;
  select count(*) into n from public.sales where company_id = ca; r := r || ' sales_after_refusals=' || n;  -- 1 (rollback partiel)

  -- Vente 2 : mixte espèces + MoMo + crédit, nouveau client créé hors ligne, remise propriétaire
  res := public.record_sale(jsonb_build_object('id', s2, 'store_id', sa, 'cash_session_id', ses.id,
    'new_customer', jsonb_build_object('id', newc, 'name', 'Chantier Bonamoussadi', 'phone', '677000000'),
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 40, 'unit_price', 25, 'catalog_price', 25, 'discount', 50)),
    'discount', 50,
    'payments', jsonb_build_array(
      jsonb_build_object('method','cash','amount',400),
      jsonb_build_object('method','mtn_momo','amount',400,'reference','MP2412.1234'),
      jsonb_build_object('method','credit','amount',100))));
  r := r || ' s2_total=' || (res->>'total');  -- 1000-50-50 = 900
  select paid_amount::int || '/' || credit_amount::int || '/' || customer_id::text into t from public.sales where id = s2;
  r := r || ' s2_paid_credit=' || split_part(t, '/', 1) || '/' || split_part(t, '/', 2) || ' newcust=' || (split_part(t, '/', 3) = newc::text);
  select status into t from public.sale_payments where sale_id = s2 and method = 'mtn_momo'; r := r || ' momo_status=' || t;  -- declared
  select id into pay from public.sale_payments where sale_id = s2 and method = 'mtn_momo';

  -- Prix modifié côté client (catalogue changé entre-temps) → anomalie
  update public.products set sale_price = 30 where id = p1;
  res := public.record_sale(jsonb_build_object('id', s3, 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 2, 'unit_price', 25, 'catalog_price', 25)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',50))));
  r := r || ' s3_anom=' || (res->>'anomalies');  -- price_changed

  -- Stock négatif accepté (vente hors ligne) mais signalé
  res := public.record_sale(jsonb_build_object('id', s4, 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 100, 'unit_price', 30, 'catalog_price', 30)),
    'payments', jsonb_build_array(jsonb_build_object('method','bank_transfer','amount',3000,'reference','VIR-1'))));
  r := r || ' s4_anom=' || (res->>'anomalies');
  select quantity into q from public.stock_levels where store_id = sa and product_id = p1; r := r || ' stock_neg=' || q::int;  -- 84-40-2-100 = -58

  -- Caisse attendue : 10000 + 380 + 300 + 50 = 10730 ; entrée 1000, sortie 500
  perform public.add_cash_movement(ses.id, 'in', 1000, 'Monnaie');
  perform public.add_cash_movement(ses.id, 'out', 500, 'Transport');
  begin perform public.add_cash_movement(ses.id, 'out', 100, ''); r := r || ' CASH_NO_REASON(BAD)';
    exception when others then r := r || ' cash_reason_required'; end;
  summ := public.cash_session_summary(ses.id);
  r := r || ' expected=' || (summ->>'expected') || ' momo_decl=' || (summ->>'momo_declared') || ' credit=' || (summ->>'credit');  -- 11230

  -- Vérification MoMo
  begin perform public.check_sale_payment(pay, false, ''); r := r || ' REJECT_NO_NOTE(BAD)';
    exception when others then r := r || ' reject_needs_note'; end;
  perform public.check_sale_payment(pay, true, 'Vu sur relevé');
  select status into t from public.sale_payments where id = pay; r := r || ' momo_after=' || t;
  begin perform public.check_sale_payment(pay, true); r := r || ' DOUBLE_CHECK(BAD)';
    exception when others then r := r || ' double_check_refused'; end;

  -- Annulation vente 2 : remboursement 300 espèces, stock +40, MoMo à rembourser, crédit annulé
  begin perform public.cancel_sale(s2, ''); r := r || ' CANCEL_NO_REASON(BAD)';
    exception when others then r := r || ' cancel_reason_required'; end;
  perform public.cancel_sale(s2, 'Erreur client');
  select quantity into q from public.stock_levels where store_id = sa and product_id = p1; r := r || ' stock_after_cancel=' || q::int;  -- -18
  select string_agg(method || ':' || status, ',' order by method) into t from public.sale_payments where sale_id = s2; r := r || ' s2_pays=' || t;
  summ := public.cash_session_summary(ses.id);
  r := r || ' expected_after_cancel=' || (summ->>'expected');  -- 11230 - 300 = 10930 (espèces encaissées restent comptées puis remboursement)
  begin perform public.cancel_sale(s2, 'encore'); r := r || ' DOUBLE_CANCEL(BAD)';
    exception when others then r := r || ' double_cancel_refused'; end;
  select count(*) into n from public.stock_movements where reference = (select number from public.sales where id = s2); r := r || ' s2_moves=' || n;  -- 2

  -- Clôture : écart sans justification refusé, avec justification OK
  begin perform public.close_cash_session(ses.id, 10900); r := r || ' GAP_NO_NOTE(BAD)';
    exception when others then r := r || ' gap_needs_note'; end;
  ses2 := public.close_cash_session(ses.id, 10900, 'Pièce de 30 perdue');
  r := r || ' closed=' || ses2.status || ' diff=' || ses2.difference::int;
  begin perform public.add_cash_movement(ses.id, 'in', 10, 'x'); r := r || ' CLOSED_MOVE(BAD)';
    exception when others then r := r || ' closed_session_locked'; end;
  -- Vente hors ligne arrivée après la clôture : acceptée, signalée
  res := public.record_sale(jsonb_build_object('id', s5, 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 30, 'catalog_price', 30)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',30))));
  r := r || ' late_anom=' || (res->>'anomalies');
  select count(*) into n from public.audit_log where company_id = ca and action in ('cash.close','sale.cancel','payment.confirm'); r := r || ' audit=' || n;  -- 3
  reset role;

  -- ===== Vendeur de A : pas de prix modifié, pas de remise, pas d'annulation, pas de vérif
  insert into public.company_members(company_id, user_id, role) values (ca, sel, 'seller');
  perform set_config('request.jwt.claims', json_build_object('sub', sel, 'role','authenticated')::text, true);
  set local role authenticated;
  ses_sel := public.open_cash_session(sa, 0);
  begin perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses_sel.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 10, 'catalog_price', 30)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',10))));
    r := r || ' SELLER_PRICE(BAD)'; exception when others then r := r || ' seller_price_refused'; end;
  begin perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses_sel.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 30, 'catalog_price', 30, 'discount', 5)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',25))));
    r := r || ' SELLER_DISCOUNT(BAD)'; exception when others then r := r || ' seller_discount_refused'; end;
  -- Session d'un autre utilisateur refusée
  begin perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sa, 'cash_session_id', ses.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 30, 'catalog_price', 30)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',30))));
    r := r || ' OTHER_SESSION(BAD)'; exception when others then r := r || ' other_session_refused'; end;
  res := public.record_sale(jsonb_build_object('id', s6, 'store_id', sa, 'cash_session_id', ses_sel.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 30, 'catalog_price', 30)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',30))));
  r := r || ' seller_sale=' || (res->>'number');
  begin perform public.cancel_sale(s6, 'test'); r := r || ' SELLER_CANCEL(BAD)';
    exception when others then r := r || ' seller_cancel_refused'; end;
  select count(*) into n from public.cash_sessions where id = ses.id; r := r || ' seller_sees_owner_session=' || n;
  select count(*) into n from public.sales where company_id = ca; r := r || ' seller_sees_sales=' || n;  -- 1 (la sienne)
  select count(*) into n from public.sale_payments where company_id = ca; r := r || ' seller_sees_pays=' || n;  -- 1  -- 0
  begin perform public.cash_session_summary(ses.id); r := r || ' SELLER_SUMMARY(BAD)';
    exception when others then r := r || ' seller_summary_refused'; end;
  reset role;

  -- ===== B : isolation
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  cb := public.create_company('Quinca W', 'Yaoundé');
  select id into sb from public.stores where company_id = cb;
  select count(*) into n from public.sales where company_id = ca; r := r || ' B_sees_sales=' || n;
  select count(*) into n from public.sale_payments where company_id = ca; r := r || ' B_sees_pays=' || n;
  select count(*) into n from public.customers where company_id = ca; r := r || ' B_sees_customers=' || n;
  begin perform public.cancel_sale(s1, 'pirate'); r := r || ' B_CANCEL(BAD)';
    exception when others then r := r || ' B_cancel_refused'; end;
  ses2 := public.open_cash_session(sb, 0);
  begin perform public.record_sale(jsonb_build_object('id', gen_random_uuid(), 'store_id', sb, 'cash_session_id', ses2.id,
    'items', jsonb_build_array(jsonb_build_object('product_id', p1, 'quantity', 1, 'unit_price', 30, 'catalog_price', 30)),
    'payments', jsonb_build_array(jsonb_build_object('method','cash','amount',30))));
    r := r || ' B_SELL_A_PRODUCT(BAD)'; exception when others then r := r || ' B_product_refused'; end;
  begin perform public.record_sale(jsonb_build_object('id', s1, 'store_id', sb, 'cash_session_id', ses2.id,
    'items', '[]'::jsonb)); r := r || ' B_REPLAY_A_ID(BAD)';
    exception when others then r := r || ' B_replay_refused'; end;
  begin insert into public.sales(id, company_id, store_id, number, seller_id, subtotal, total) values (gen_random_uuid(), cb, sb, 'X', b, 0, 0);
    r := r || ' DIRECT_INSERT(BAD)'; exception when others then r := r || ' direct_insert_refused'; end;
  reset role;

  -- ===== B suspendu : vente refusée
  update public.subscriptions set status = 'suspended', suspended_until = null where company_id = cb;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  begin perform public.open_cash_session(sb, 0); r := r || ' SUSP_OPEN(BAD)';
    exception when others then r := r || ' suspended_open_refused'; end;
  reset role;

  raise exception 'TEST_RESULTS:%', r;
end $$;
