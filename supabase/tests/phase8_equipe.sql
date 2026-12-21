-- Phase 8 : équipe. Se termine toujours par une exception (tout est annulé).
-- Attendu : aucun "(BAD)".
do $$
declare
  o uuid := gen_random_uuid(); e1 uuid := gen_random_uuid(); e2 uuid := gen_random_uuid(); x uuid := gen_random_uuid();
  ca uuid; st uuid; j jsonb; inv uuid; inv2 uuid; mem uuid; r text := ''; c uuid;
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data, aud, role, instance_id) values
    (o,  't8-o@example.test',  now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (e1, 't8-e1@example.test', now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (e2, 't8-e2@example.test', null,  '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
    (x,  't8-x@example.test',  now(), '{}', 'authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role','authenticated')::text, true);
  set local role authenticated;
  ca := public.create_company('Quinca Equipe', 'Douala');
  select id into st from public.stores where company_id = ca limit 1;
  begin perform public.invite_member(ca, 'pas-un-email', 'seller'); r := r || ' EMAIL(BAD)'; exception when others then r := r || ' bad_email'; end;
  begin perform public.invite_member(ca, 'a@b.cm', 'owner'); r := r || ' OWNERROLE(BAD)'; exception when others then r := r || ' owner_role_refused'; end;
  begin perform public.invite_member(ca, 'a@b.cm', 'seller', array[gen_random_uuid()]); r := r || ' STORE(BAD)'; exception when others then r := r || ' foreign_store_refused'; end;
  j := public.invite_member(ca, ' T8-E1@example.test ', 'seller', array[st]); inv := (j->>'invitation_id')::uuid;
  r := r || ' invited exists=' || (j->>'user_exists');
  j := public.invite_member(ca, 't8-e1@example.test', 'cashier', array[st]);
  r := r || ' same_invite=' || ((j->>'invitation_id')::uuid = inv);
  j := public.invite_member(ca, 't8-e2@example.test', 'accountant'); inv2 := (j->>'invitation_id')::uuid;
  -- trial : 3 utilisateurs max (propriétaire + 2 invitations)
  begin perform public.invite_member(ca, 'quatre@example.test', 'seller'); r := r || ' LIMIT(BAD)'; exception when others then r := r || ' limit_ok'; end;
  reset role;
  -- un autre utilisateur ne voit pas / n'accepte pas
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role','authenticated')::text, true);
  set local role authenticated;
  r := r || ' other_sees=' || jsonb_array_length(public.my_invitations());
  begin perform public.accept_invitation(inv); r := r || ' STEAL(BAD)'; exception when others then r := r || ' steal_refused'; end;
  begin perform public.team_list(ca); r := r || ' LIST(BAD)'; exception when others then r := r || ' list_refused'; end;
  reset role;
  -- email non confirmé
  perform set_config('request.jwt.claims', json_build_object('sub', e2, 'role','authenticated')::text, true);
  set local role authenticated;
  begin perform public.accept_invitation(inv2); r := r || ' UNCONFIRMED(BAD)'; exception when others then r := r || ' unconfirmed_refused'; end;
  reset role;
  -- bon destinataire
  perform set_config('request.jwt.claims', json_build_object('sub', e1, 'role','authenticated')::text, true);
  set local role authenticated;
  r := r || ' sees=' || jsonb_array_length(public.my_invitations());
  c := public.accept_invitation(inv); r := r || ' joined=' || (c = ca);
  r := r || ' perm_sale=' || public.has_permission(ca, 'sale.create') || ' perm_team=' || public.has_permission(ca, 'team.manage');
  begin perform public.accept_invitation(inv); r := r || ' REPLAY(BAD)'; exception when others then r := r || ' replay_refused'; end;
  begin perform public.invite_member(ca, 'z@example.test', 'seller'); r := r || ' EMPINVITE(BAD)'; exception when others then r := r || ' employee_cannot_invite'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role','authenticated')::text, true);
  set local role authenticated;
  j := public.team_list(ca);
  r := r || ' members=' || jsonb_array_length(j->'members') || ' pending=' || jsonb_array_length(j->'invitations');
  select (m->>'id')::uuid into mem from jsonb_array_elements(j->'members') m where m->>'role' = 'cashier';
  begin perform public.update_member((select (m->>'id')::uuid from jsonb_array_elements(j->'members') m where m->>'role'='owner'), 'seller', null, true);
        r := r || ' OWNEDIT(BAD)'; exception when others then r := r || ' owner_locked'; end;
  perform public.update_member(mem, 'cashier', array[st], false);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', e1, 'role','authenticated')::text, true);
  set local role authenticated;
  r := r || ' removed_member=' || public.is_company_member(ca);
  reset role;
  r := r || ' row_kept=' || (select count(*) = 1 from public.company_members where id = mem and not is_active);
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role','authenticated')::text, true);
  set local role authenticated;
  perform public.revoke_invitation(inv2);
  perform public.update_member(mem, 'manager', null, true);
  r := r || ' pending_after_revoke=' || jsonb_array_length(public.team_list(ca)->'invitations');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', e1, 'role','authenticated')::text, true);
  set local role authenticated;
  r := r || ' reactivated=' || public.is_company_member(ca) || ' role=' || public.company_role(ca);
  reset role;
  raise exception 'TEST_RESULTS:%', r;
end $$;
