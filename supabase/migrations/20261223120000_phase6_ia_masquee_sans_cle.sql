-- L'analyse IA n'est proposée que si une clé API est configurée (Vault « anthropic_api_key »).
create or replace function public.ai_quota_status(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit int;
  v_used int;
  v_start timestamptz := date_trunc('month', now() at time zone 'Africa/Douala') at time zone 'Africa/Douala';
  v_configured boolean := exists (select 1 from vault.secrets where name = 'anthropic_api_key');
begin
  if not (public.has_permission(p_company, 'finance.view') or public.has_permission(p_company, 'profit.view')) then
    raise exception 'Vous n''avez pas accès aux finances.' using errcode = '42501';
  end if;
  select coalesce((value->>'monthly_quota')::int, 30) into v_limit from public.platform_settings where key = 'ai_settings';
  v_limit := coalesce(v_limit, 30);
  select count(*) into v_used from public.ai_analyses where company_id = p_company and created_at >= v_start;
  return jsonb_build_object('used', v_used, 'limit', v_limit, 'configured', v_configured,
    'can_write', public.company_can_write(p_company),
    'allowed', v_configured and v_used < v_limit and public.company_can_write(p_company));
end $$;
