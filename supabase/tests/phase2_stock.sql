-- Phase 2 : catalogue et stock.
-- Scénario du cahier des charges + conversions + isolation + permissions + immuabilité.
-- Le bloc se termine TOUJOURS par une exception : aucune donnée de test ne reste en base.
-- Attendu : aucun "(BAD)" dans TEST_RESULTS.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); cash uuid := gen_random_uuid();
  ca uuid; cb uuid; sa uuid; sa2 uuid; sb uuid; r text := ''; n int; q numeric;
  u_piece uuid; u_carton uuid; u_kg uuid; u_sac uuid;
  p1 uuid; p2 uuid; pb uuid; mv public.stock_movements; inv public.inventories;
  cid uuid := gen_random_uuid(); res jsonb; plan_pro uuid;
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data, aud, role, instance_id) values
    (a, 't2-a@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (b, 't2-b@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (cash, 't2-cash@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  select id into u_piece from public.units where company_id is null and name = 'Pièce';
  select id into u_carton from public.units where company_id is null and name = 'Carton';
  select id into u_kg from public.units where company_id is null and name = 'Kilogramme';
  select id into u_sac from public.units where company_id is null and name = 'Sac';

  -- ===== A : produits et scénario
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role','authenticated')::text, true);
  set local role authenticated;
  ca := public.create_company('Quinca A', 'Douala');
  select id into sa from public.stores where company_id = ca;
  insert into public.products(company_id, name, unit_id, sale_price, purchase_price, barcode, alert_threshold)
    values (ca, 'Vis 4x40', u_piece, 25, 15, '6001234567890', 20) returning id into p1;
  insert into public.product_units(company_id, product_id, unit_id, factor, barcode) values (ca, p1, u_carton, 12, '6001234567891');
  insert into public.products(company_id, name, unit_id, sale_price) values (ca, 'Pointes 8 cm', u_kg, 1200) returning id into p2;
  insert into public.product_units(company_id, product_id, unit_id, factor) values (ca, p2, u_sac, 50);

  begin insert into public.products(company_id, name, unit_id, barcode) values (ca, 'Doublon', u_piece, '6001234567890');
    r := r || ' DUP_BARCODE(BAD)'; exception when others then r := r || ' dup_barcode_refused'; end;
  begin insert into public.products(company_id, name, unit_id, barcode) values (ca, 'Doublon2', u_piece, '6001234567891');
    r := r || ' DUP_BARCODE_PACK(BAD)'; exception when others then r := r || ' dup_pack_barcode_refused'; end;

  -- Scénario : 100 reçus (stock initial), 12 sortis, 50 reçus, 2 retournés, inventaire
  perform public.record_stock_movement(sa, p1, 'initial', 100);
  perform public.record_stock_movement(sa, p1, 'exit', 12, null, 'Sortie test');
  perform public.record_stock_movement(sa, p1, 'purchase', 50, null, null, 'BL-001', 18);
  perform public.record_stock_movement(sa, p1, 'customer_return', 2);
  select quantity into q from public.stock_levels where store_id = sa and product_id = p1;
  r := r || ' after_flow=' || q::int;                                     -- attendu 140
  select purchase_price into q from public.products where id = p1; r := r || ' last_cost=' || q;  -- 18
  begin perform public.record_stock_movement(sa, p1, 'initial', 5); r := r || ' DOUBLE_INITIAL(BAD)';
    exception when others then r := r || ' double_initial_refused'; end;

  inv := public.create_inventory(sa, 'Inventaire test');
  begin perform public.create_inventory(sa, 'Second'); r := r || ' TWO_DRAFTS(BAD)'; exception when others then r := r || ' one_draft_only'; end;
  perform public.inventory_set_count(inv.id, p1, 139);
  res := public.validate_inventory(inv.id);
  select quantity into q from public.stock_levels where store_id = sa and product_id = p1;
  r := r || ' after_inventory=' || q::int || ' inv=' || res::text;        -- 139, 1 écart
  select expected_quantity into q from public.inventory_lines where inventory_id = inv.id and product_id = p1;
  r := r || ' expected_frozen=' || q::int;                                -- 140
  begin perform public.inventory_set_count(inv.id, p1, 1); r := r || ' EDIT_CLOSED(BAD)'; exception when others then r := r || ' closed_inventory_locked'; end;

  -- Conversions : 2 cartons = 24 pièces ; 1,5 sac = 75 kg ; conversion absente refusée
  mv := public.record_stock_movement(sa, p1, 'purchase', 2, u_carton);
  r := r || ' carton_qty=' || mv.quantity::int || ' new=' || mv.new_quantity::int;   -- 24, 163
  perform public.record_stock_movement(sa, p2, 'initial', 1.5, u_sac);
  select quantity into q from public.stock_levels where store_id = sa and product_id = p2; r := r || ' sac_kg=' || q;  -- 75
  begin perform public.record_stock_movement(sa, p1, 'purchase', 1, u_sac); r := r || ' UNCONFIGURED_CONV(BAD)';
    exception when others then r := r || ' unconfigured_conv_refused'; end;
  begin perform public.record_stock_movement(sa, p1, 'purchase', 1.5); r := r || ' DECIMAL_PIECE(BAD)';
    exception when others then r := r || ' decimal_piece_refused'; end;

  -- Stock insuffisant, motif obligatoire
  begin perform public.record_stock_movement(sa, p1, 'damaged', 1000, null, 'casse'); r := r || ' NEGATIVE(BAD)';
    exception when others then r := r || ' negative_refused'; end;
  begin perform public.record_stock_movement(sa, p1, 'lost', 1); r := r || ' NO_REASON(BAD)';
    exception when others then r := r || ' reason_required'; end;

  -- Correction tracée, une seule fois
  mv := public.record_stock_movement(sa, p1, 'damaged', 3, null, 'Erreur de saisie volontaire');
  perform public.reverse_stock_movement(mv.id, 'Saisie erronée');
  select quantity into q from public.stock_levels where store_id = sa and product_id = p1; r := r || ' after_correction=' || q::int;  -- 163
  begin perform public.reverse_stock_movement(mv.id, 'encore'); r := r || ' DOUBLE_REVERSE(BAD)';
    exception when others then r := r || ' double_reverse_refused'; end;

  -- Idempotence (identifiant client)
  perform public.record_stock_movement(sa, p1, 'purchase', 1, null, null, null, null, cid);
  perform public.record_stock_movement(sa, p1, 'purchase', 1, null, null, null, null, cid);
  select count(*) into n from public.stock_movements where client_id = cid; r := r || ' idempotent=' || n;  -- 1

  -- Registre immuable
  begin update public.stock_movements set quantity = 999 where product_id = p1; r := r || ' MV_UPDATE(BAD)';
    exception when others then r := r || ' mv_update_refused'; end;
  begin delete from public.stock_movements where product_id = p1; r := r || ' MV_DELETE(BAD)';
    exception when others then r := r || ' mv_delete_refused'; end;
  begin update public.stock_levels set quantity = 999999 where product_id = p1; r := r || ' LEVEL_UPDATE(BAD)';
    exception when others then r := r || ' level_update_refused'; end;
  begin update public.products set unit_id = u_kg where id = p1; r := r || ' UNIT_CHANGE(BAD)';
    exception when others then r := r || ' unit_locked'; end;

  -- Cohérence : somme des mouvements = stock
  select sum(quantity) into q from public.stock_movements where store_id = sa and product_id = p1;
  r := r || ' ledger_sum=' || q::int;
  select count(*) into n from public.product_changes where product_id = p1; r := r || ' history_rows=' || n;
  reset role;

  -- Transferts : plan Pro (3 magasins) pour A
  select id into plan_pro from public.plans where code = 'pro';
  update public.subscriptions set plan_id = plan_pro, status = 'active', current_period_end = now() + interval '30 days' where company_id = ca;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role','authenticated')::text, true);
  set local role authenticated;
  insert into public.stores(company_id, name) values (ca, 'Annexe') returning id into sa2;
  perform public.transfer_stock(sa, sa2, p1, 1, u_carton, 'Réassort annexe');
  select quantity into q from public.stock_levels where store_id = sa2 and product_id = p1; r := r || ' annexe=' || q::int;  -- 12
  begin perform public.transfer_stock(sa, sa2, p1, 100000); r := r || ' TRANSFER_NEG(BAD)';
    exception when others then r := r || ' transfer_neg_refused'; end;
  reset role;

  -- ===== Caissier de A : lecture OK, pas de mouvement, pas de prix, magasin restreint
  insert into public.company_members(company_id, user_id, role, store_ids) values (ca, cash, 'cashier', array[sa]);
  perform set_config('request.jwt.claims', json_build_object('sub', cash, 'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.products where company_id = ca; r := r || ' cashier_products=' || n;
  select count(*) into n from public.stock_levels where store_id = sa2; r := r || ' cashier_sees_annexe=' || n;  -- 0
  begin perform public.record_stock_movement(sa, p1, 'purchase', 1); r := r || ' CASHIER_MOVE(BAD)';
    exception when others then r := r || ' cashier_move_refused'; end;
  update public.products set sale_price = 1 where id = p1; get diagnostics n = row_count; r := r || ' cashier_price_update=' || n;  -- 0
  begin perform public.create_inventory(sa, 'x'); r := r || ' CASHIER_INV(BAD)';
    exception when others then r := r || ' cashier_inventory_refused'; end;
  reset role;

  -- ===== B : isolation complète
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  cb := public.create_company('Quinca B', 'Yaoundé');
  select id into sb from public.stores where company_id = cb;
  select count(*) into n from public.products where company_id = ca; r := r || ' B_sees_A_products=' || n;
  select count(*) into n from public.stock_movements where company_id = ca; r := r || ' B_sees_A_moves=' || n;
  select count(*) into n from public.stock_levels where company_id = ca; r := r || ' B_sees_A_levels=' || n;
  begin perform public.record_stock_movement(sa, p1, 'purchase', 5); r := r || ' B_MOVE_A(BAD)';
    exception when others then r := r || ' B_move_A_refused'; end;
  begin perform public.record_stock_movement(sb, p1, 'purchase', 5); r := r || ' B_MOVE_A_PRODUCT(BAD)';
    exception when others then r := r || ' B_cross_store_refused'; end;
  begin insert into public.products(company_id, name, unit_id) values (ca, 'pirate', u_piece); r := r || ' B_INSERT_A(BAD)';
    exception when others then r := r || ' B_insert_A_refused'; end;
  -- même code-barres autorisé dans une autre entreprise
  insert into public.products(company_id, name, unit_id, barcode) values (cb, 'Vis B', u_piece, '6001234567890') returning id into pb;
  r := r || ' same_barcode_other_company_ok';
  reset role;

  -- ===== B suspendu : écriture de stock bloquée, lecture conservée
  update public.subscriptions set status = 'suspended', suspended_until = null where company_id = cb;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role','authenticated')::text, true);
  set local role authenticated;
  begin perform public.record_stock_movement(sb, pb, 'initial', 5); r := r || ' SUSP_MOVE(BAD)';
    exception when others then r := r || ' suspended_move_refused'; end;
  select count(*) into n from public.products where company_id = cb; r := r || ' suspended_reads=' || n;
  reset role;

  raise exception 'TEST_RESULTS:%', r;
end $$;
