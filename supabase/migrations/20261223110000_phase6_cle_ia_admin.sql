-- Le Super Admin enregistre la clé API Anthropic depuis l'application (Super Admin → Paramètres).
-- La clé est stockée chiffrée dans Supabase Vault ; elle n'est jamais relue par l'application
-- (seuls « configurée » et les 4 derniers caractères sont affichés).
create or replace function public.admin_set_ai_key(p_key text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_key text := trim(coalesce(p_key, ''));
begin
  if not public.is_platform_admin() then
    raise exception 'Réservé au Super Admin.' using errcode = '42501';
  end if;
  if v_key = '' then
    delete from vault.secrets where name = 'anthropic_api_key';
    insert into public.audit_log (actor_id, action, entity) values (auth.uid(), 'ai_key.removed', 'platform_settings');
    return jsonb_build_object('configured', false);
  end if;
  if v_key !~ '^sk-ant-[A-Za-z0-9_-]{20,}$' then
    raise exception 'Clé invalide : elle doit commencer par « sk-ant- ».';
  end if;
  delete from vault.secrets where name = 'anthropic_api_key';
  perform vault.create_secret(v_key, 'anthropic_api_key', 'Clé API Anthropic (analyse IA COMPTABLE)');
  insert into public.audit_log (actor_id, action, entity) values (auth.uid(), 'ai_key.updated', 'platform_settings');
  return jsonb_build_object('configured', true, 'last4', right(v_key, 4), 'updated_at', now());
end $$;

create or replace function public.admin_ai_key_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v record;
begin
  if not public.is_platform_admin() then
    raise exception 'Réservé au Super Admin.' using errcode = '42501';
  end if;
  select right(decrypted_secret, 4) as last4, updated_at into v
  from vault.decrypted_secrets where name = 'anthropic_api_key' order by created_at desc limit 1;
  if not found then
    return jsonb_build_object('configured', false);
  end if;
  return jsonb_build_object('configured', true, 'last4', v.last4, 'updated_at', v.updated_at);
end $$;

revoke execute on function public.admin_set_ai_key(text) from public, anon;
revoke execute on function public.admin_ai_key_status() from public, anon;
grant execute on function public.admin_set_ai_key(text) to authenticated;
grant execute on function public.admin_ai_key_status() to authenticated;
