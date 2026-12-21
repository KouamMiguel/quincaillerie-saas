-- Phase 8 : « compte existant » = email confirmé (sinon l'invitation par email est renvoyée).
create or replace function public.invite_member(p_company uuid, p_email text, p_role text, p_store_ids uuid[] default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_inv public.company_invitations%rowtype;
  v_exists boolean;
  v_found boolean;
begin
  perform public._check_member_args(p_company, p_role, p_store_ids);
  if not public.company_can_write(p_company) then
    raise exception 'Abonnement inactif : renouvelez-le pour ajouter un employé.' using errcode = 'P0001';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Adresse email invalide.' using errcode = '22023';
  end if;
  if exists (select 1 from public.company_members m join auth.users u on u.id = m.user_id
             where m.company_id = p_company and lower(u.email) = v_email) then
    raise exception 'Cette personne fait déjà partie de l''équipe (réactivez-la si elle a été retirée).' using errcode = 'P0001';
  end if;
  select * into v_inv from public.company_invitations where company_id = p_company and email = v_email and status = 'pending';
  v_found := found;
  perform public._assert_user_slot(p_company, v_inv.id);
  if v_found then
    update public.company_invitations set role = p_role, store_ids = p_store_ids, invited_by = auth.uid(),
      expires_at = now() + interval '14 days' where id = v_inv.id returning * into v_inv;
  else
    insert into public.company_invitations (company_id, email, role, store_ids, invited_by)
    values (p_company, v_email, p_role, p_store_ids, auth.uid()) returning * into v_inv;
  end if;
  -- « Compte existant » = adresse déjà confirmée : sinon le serveur (r)envoie l'email d'invitation.
  select exists (select 1 from auth.users where lower(email) = v_email and email_confirmed_at is not null) into v_exists;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (p_company, auth.uid(), 'team.invited', 'company_invitation', v_inv.id::text, jsonb_build_object('email', v_email, 'role', p_role));
  return jsonb_build_object('invitation_id', v_inv.id, 'email', v_email, 'role', p_role, 'user_exists', v_exists,
    'company_name', (select name from public.companies where id = p_company));
end $$;

