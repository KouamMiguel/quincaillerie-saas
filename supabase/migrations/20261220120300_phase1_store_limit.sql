-- Limite de points de vente selon l'offre, appliquée par la base (et non seulement par l'interface).
create or replace function public.tg_enforce_store_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_max integer;
  v_count integer;
begin
  if not new.is_active then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.is_active then
    return new;
  end if;
  select p.max_stores into v_max
  from public.subscriptions s join public.plans p on p.id = s.plan_id
  where s.company_id = new.company_id;
  if v_max is null then
    return new;
  end if;
  select count(*) into v_count from public.stores
  where company_id = new.company_id and is_active and id <> new.id;
  if v_count >= v_max then
    raise exception 'Votre offre inclut % point(s) de vente. Passez à une offre supérieure pour en ajouter.', v_max
      using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke execute on function public.tg_enforce_store_limit() from public, anon, authenticated;

create trigger stores_enforce_limit
  before insert or update of is_active on public.stores
  for each row execute function public.tg_enforce_store_limit();
