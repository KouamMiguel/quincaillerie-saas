-- Phase 5 : résultat du mois (compte de résultat simplifié).
-- Règles :
--  * Date d'une vente = date de la vente sur l'appareil (ventes hors ligne), heure de Douala.
--  * Coût des marchandises vendues = prix d'achat de l'article au moment de la vente (sale_items.unit_cost).
--  * Les dépenses « Achats de marchandises » vont en stock : elles ne sont pas déduites une seconde fois.
--  * Pertes de stock (casse, perte, péremption, écarts d'inventaire négatifs) valorisées au prix d'achat actuel.
create or replace function public.monthly_result(p_company uuid, p_month date, p_store uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_d0 date := date_trunc('month', p_month)::date;
  v_d1 date := (date_trunc('month', p_month) + interval '1 month')::date;
  r jsonb;
begin
  if not (public.has_permission(p_company, 'finance.view') or public.has_permission(p_company, 'profit.view')) then
    raise exception 'Vous n''avez pas accès aux finances.' using errcode = '42501';
  end if;
  if p_store is not null and (not public.can_access_store(p_store)
     or not exists (select 1 from public.stores where id = p_store and company_id = p_company)) then
    raise exception 'Magasin introuvable.';
  end if;
  v_start := v_d0::timestamp at time zone 'Africa/Douala';
  v_end := v_d1::timestamp at time zone 'Africa/Douala';

  with s as (
    select * from public.sales
    where company_id = p_company and (p_store is null or store_id = p_store)
      and coalesce(device_created_at, created_at) >= v_start and coalesce(device_created_at, created_at) < v_end
  ),
  ok as (select * from s where status = 'completed'),
  it as (select i.* from public.sale_items i join ok on ok.id = i.sale_id),
  pay as (select p.* from public.sale_payments p join ok on ok.id = p.sale_id),
  ex as (
    select * from public.expenses
    where company_id = p_company and status = 'recorded' and (p_store is null or store_id = p_store)
      and expense_date >= v_d0 and expense_date < v_d1
  ),
  loss as (
    select m.type, sum(-m.quantity * coalesce(pr.purchase_price, 0)) as value,
           count(*) filter (where pr.purchase_price is null) as uncosted
    from public.stock_movements m join public.products pr on pr.id = m.product_id
    where m.company_id = p_company and (p_store is null or m.store_id = p_store)
      and m.created_at >= v_start and m.created_at < v_end
      and (m.type in ('damaged','lost','expired') or (m.type = 'inventory' and m.quantity < 0))
      and m.reversed_by is null
    group by m.type
  ),
  cp as (
    select * from public.customer_payments
    where company_id = p_company and status = 'confirmed' and (p_store is null or store_id = p_store)
      and created_at >= v_start and created_at < v_end
  )
  select jsonb_build_object(
    'month', to_char(v_d0, 'YYYY-MM'),
    'sales_count', (select count(*) from ok),
    'revenue', coalesce((select sum(total) from ok), 0),
    'discounts', coalesce((select sum(discount_total) from ok), 0) + coalesce((select sum(discount) from it), 0),
    'cancelled_count', (select count(*) from s where status = 'cancelled'),
    'cancelled_amount', coalesce((select sum(total) from s where status = 'cancelled'), 0),
    'cogs', coalesce((select sum(quantity * unit_cost) from it where unit_cost is not null), 0),
    'revenue_without_cost', coalesce((select sum(line_total) from it where unit_cost is null), 0),
    'lines_without_cost', (select count(*) from it where unit_cost is null),
    'global_discounts', coalesce((select sum(discount_total) from ok), 0),
    'expenses_by_category', coalesce((select jsonb_object_agg(category, amt) from (select category, sum(amount) as amt from ex group by category) x), '{}'::jsonb),
    'operating_expenses', coalesce((select sum(amount) from ex where category <> 'purchases'), 0),
    'merchandise_purchases', coalesce((select sum(amount) from ex where category = 'purchases'), 0),
    'stock_losses', coalesce((select sum(value) from loss), 0),
    'stock_losses_uncosted', coalesce((select sum(uncosted) from loss), 0),
    'credit_granted', coalesce((select sum(amount) from pay where method = 'credit' and status = 'confirmed'), 0),
    'debt_collected', coalesce((select sum(amount) from cp), 0),
    'collected_by_method', coalesce((select jsonb_object_agg(method, amt) from (
        select method, sum(amount) as amt from pay where method <> 'credit' and status in ('confirmed','declared') group by method) x), '{}'::jsonb),
    'momo_unverified', coalesce((select sum(amount) from pay where method in ('mtn_momo','orange_money') and status = 'declared'), 0)
  ) into r;

  -- Marges et résultat (la remise globale réduit le chiffre d'affaires, déjà inclus dans total).
  r := r || jsonb_build_object(
    'gross_margin', (r->>'revenue')::numeric - (r->>'cogs')::numeric,
    'net_result', (r->>'revenue')::numeric - (r->>'cogs')::numeric - (r->>'operating_expenses')::numeric - (r->>'stock_losses')::numeric
  );
  return r;
end $$;
revoke execute on function public.monthly_result(uuid, date, uuid) from public, anon;
grant execute on function public.monthly_result(uuid, date, uuid) to authenticated;
