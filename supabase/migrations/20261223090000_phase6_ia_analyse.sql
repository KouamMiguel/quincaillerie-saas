-- Phase 6 : analyse du mois par l'IA (Claude), avec quota mensuel par entreprise.
-- Les analyses sont écrites uniquement par la fonction serveur « ai-analyse-mois » (clé service_role côté serveur).

insert into public.platform_settings (key, value)
values ('ai_settings', jsonb_build_object('monthly_quota', 30))
on conflict (key) do nothing;

create table public.ai_analyses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  month date not null,                         -- 1er jour du mois analysé
  content jsonb not null,                      -- { resume, points_forts[], points_faibles[], conseils[], alertes[] }
  model text not null,
  input_tokens int,
  output_tokens int,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index ai_analyses_company_idx on public.ai_analyses(company_id, month, created_at desc);
alter table public.ai_analyses enable row level security;
create policy ai_analyses_read on public.ai_analyses for select to authenticated
  using (public.has_permission(company_id, 'finance.view') or public.has_permission(company_id, 'profit.view'));
grant select on public.ai_analyses to authenticated;

-- Quota : analyses créées par l'entreprise depuis le début du mois civil (heure de Douala).
create or replace function public.ai_quota_status(p_company uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit int;
  v_used int;
  v_start timestamptz := date_trunc('month', now() at time zone 'Africa/Douala') at time zone 'Africa/Douala';
begin
  if not (public.has_permission(p_company, 'finance.view') or public.has_permission(p_company, 'profit.view')) then
    raise exception 'Vous n''avez pas accès aux finances.' using errcode = '42501';
  end if;
  select coalesce((value->>'monthly_quota')::int, 30) into v_limit from public.platform_settings where key = 'ai_settings';
  v_limit := coalesce(v_limit, 30);
  select count(*) into v_used from public.ai_analyses where company_id = p_company and created_at >= v_start;
  return jsonb_build_object('used', v_used, 'limit', v_limit,
    'can_write', public.company_can_write(p_company),
    'allowed', v_used < v_limit and public.company_can_write(p_company));
end $$;
revoke execute on function public.ai_quota_status(uuid) from public, anon;
grant execute on function public.ai_quota_status(uuid) to authenticated;
