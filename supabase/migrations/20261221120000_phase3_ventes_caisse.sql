-- =====================================================================
-- PHASE 3 — VENTES, CAISSE, CLIENTS (base), NUMÉROTATION
--
-- Principes :
--  * Une vente porte un identifiant généré sur le téléphone : renvoyer la même
--    vente (synchronisation hors ligne répétée) ne crée jamais de doublon.
--  * La base recalcule tout (totaux, conversions, stock) et vérifie les droits
--    (prix modifié, remise). Le téléphone ne fait que proposer.
--  * Une vente hors ligne a eu lieu physiquement : elle est acceptée même si le
--    stock devient négatif ou si le prix a changé entre-temps, mais l'écart est
--    signalé (colonne anomalies) au gérant. Rien n'est perdu ni masqué.
--  * Un paiement Mobile Money / virement / chèque saisi par le vendeur est
--    « déclaré », jamais « confirmé » tant qu'un responsable ne l'a pas vérifié.
-- =====================================================================

insert into public.role_permissions (role, permission) values
  ('manager', 'sale.cancel'), ('manager', 'payment.confirm'), ('accountant', 'payment.confirm')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- CLIENTS (socle ; le module complet arrive en phase 4)
-- ---------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  phone text check (phone is null or length(phone) <= 30),
  note text check (note is null or length(note) <= 500),
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_company_idx on public.customers(company_id, name);
create index customers_created_by_idx on public.customers(created_by);
create trigger customers_updated_at before update on public.customers
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------
-- NUMÉROTATION SÉQUENTIELLE PAR ENTREPRISE ET PAR AN
-- ---------------------------------------------------------------------
create table public.document_sequences (
  company_id uuid not null references public.companies(id) on delete cascade,
  doc_type text not null,
  year int not null,
  last_number int not null default 0,
  primary key (company_id, doc_type, year)
);

create or replace function public._next_number(p_company uuid, p_type text, p_prefix text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_year int := extract(year from now() at time zone 'Africa/Douala')::int;
  v_n int;
begin
  insert into public.document_sequences (company_id, doc_type, year, last_number)
  values (p_company, p_type, v_year, 1)
  on conflict (company_id, doc_type, year)
  do update set last_number = public.document_sequences.last_number + 1
  returning last_number into v_n;
  return p_prefix || '-' || v_year || '-' || lpad(v_n::text, 6, '0');
end $$;
revoke all on function public._next_number(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- CAISSE
-- ---------------------------------------------------------------------
create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  status text not null default 'open' check (status in ('open','closed')),
  opening_amount numeric(14,2) not null check (opening_amount >= 0),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references auth.users(id),
  expected_amount numeric(14,2),
  counted_amount numeric(14,2),
  difference numeric(14,2),
  close_note text check (close_note is null or length(close_note) <= 500)
);
create index cash_sessions_company_idx on public.cash_sessions(company_id, opened_at desc);
create index cash_sessions_store_idx on public.cash_sessions(store_id);
create index cash_sessions_user_idx on public.cash_sessions(user_id);
create index cash_sessions_closed_by_idx on public.cash_sessions(closed_by);
create unique index cash_sessions_one_open on public.cash_sessions(store_id, user_id) where status = 'open';

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  session_id uuid not null references public.cash_sessions(id) on delete cascade,
  type text not null check (type in ('in','out','refund')),
  amount numeric(14,2) not null check (amount > 0),
  reason text not null check (length(trim(reason)) between 1 and 300),
  sale_id uuid,
  client_id uuid unique,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index cash_movements_session_idx on public.cash_movements(session_id);
create index cash_movements_company_idx on public.cash_movements(company_id);
create index cash_movements_sale_idx on public.cash_movements(sale_id);
create index cash_movements_created_by_idx on public.cash_movements(created_by);

-- ---------------------------------------------------------------------
-- VENTES
-- ---------------------------------------------------------------------
create table public.sales (
  id uuid primary key,                         -- généré sur le téléphone
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  number text not null,
  customer_id uuid references public.customers(id),
  cash_session_id uuid references public.cash_sessions(id),
  seller_id uuid not null references auth.users(id),
  status text not null default 'completed' check (status in ('completed','cancelled')),
  subtotal numeric(14,2) not null,
  discount_total numeric(14,2) not null default 0,
  total numeric(14,2) not null check (total >= 0),
  paid_amount numeric(14,2) not null default 0,     -- hors crédit
  credit_amount numeric(14,2) not null default 0,
  note text check (note is null or length(note) <= 500),
  anomalies text[] not null default '{}',
  device_created_at timestamptz,                   -- heure de la vente sur le téléphone
  created_at timestamptz not null default now(),   -- heure d'enregistrement serveur
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancel_reason text,
  unique (company_id, number)
);
create index sales_company_idx on public.sales(company_id, created_at desc);
create index sales_store_idx on public.sales(store_id, created_at desc);
create index sales_customer_idx on public.sales(customer_id);
create index sales_session_idx on public.sales(cash_session_id);
create index sales_seller_idx on public.sales(seller_id);
create index sales_cancelled_by_idx on public.sales(cancelled_by);
alter table public.cash_movements add constraint cash_movements_sale_fk foreign key (sale_id) references public.sales(id);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id),
  unit_id uuid not null references public.units(id),
  product_name text not null,
  unit_symbol text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_factor numeric(14,4) not null,
  base_quantity numeric(14,3) not null,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  catalog_price numeric(14,2),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  line_total numeric(14,2) not null,
  unit_cost numeric(14,2),                          -- prix d'achat au moment de la vente (marge)
  position int not null default 0
);
create index sale_items_sale_idx on public.sale_items(sale_id);
create index sale_items_product_idx on public.sale_items(product_id);
create index sale_items_company_idx on public.sale_items(company_id);
create index sale_items_unit_idx on public.sale_items(unit_id);

create table public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  method text not null check (method in ('cash','mtn_momo','orange_money','bank_transfer','cheque','credit')),
  amount numeric(14,2) not null check (amount > 0),
  reference text check (reference is null or length(reference) <= 120),
  status text not null check (status in ('confirmed','declared','rejected','cancelled','to_refund')),
  checked_by uuid references auth.users(id),
  checked_at timestamptz,
  check_note text,
  created_at timestamptz not null default now()
);
create index sale_payments_sale_idx on public.sale_payments(sale_id);
create index sale_payments_company_idx on public.sale_payments(company_id, status);
create index sale_payments_checked_by_idx on public.sale_payments(checked_by);

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.customers enable row level security;
alter table public.document_sequences enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.cash_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.sale_payments enable row level security;

create policy customers_read on public.customers for select to authenticated
  using ((select public.is_company_member(company_id)));
create policy customers_insert on public.customers for insert to authenticated
  with check (((select public.has_permission(company_id, 'customer.manage')) or (select public.has_permission(company_id, 'sale.create')))
              and (select public.company_can_write(company_id)));
create policy customers_update on public.customers for update to authenticated
  using ((select public.has_permission(company_id, 'customer.manage')) and (select public.company_can_write(company_id)))
  with check ((select public.has_permission(company_id, 'customer.manage')));

create policy cash_sessions_read on public.cash_sessions for select to authenticated
  using (user_id = (select auth.uid())
         or ((select public.has_permission(company_id, 'cash.manage')) and (select public.can_access_store(store_id))));
create policy cash_movements_read on public.cash_movements for select to authenticated
  using (exists (select 1 from public.cash_sessions s where s.id = session_id
                 and (s.user_id = (select auth.uid())
                      or ((select public.has_permission(s.company_id, 'cash.manage')) and (select public.can_access_store(s.store_id))))));

create policy sales_read on public.sales for select to authenticated
  using ((select public.can_access_store(store_id)));
create policy sale_items_read on public.sale_items for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id and (select public.can_access_store(s.store_id))));
create policy sale_payments_read on public.sale_payments for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id and (select public.can_access_store(s.store_id))));

grant select, insert on public.customers to authenticated;
grant update (name, phone, note, is_active) on public.customers to authenticated;
grant select on public.cash_sessions, public.cash_movements, public.sales, public.sale_items, public.sale_payments to authenticated;

create or replace function public.tg_customers_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  elsif new.company_id <> old.company_id then
    raise exception 'Opération non autorisée.';
  end if;
  return new;
end $$;
create trigger customers_guard before insert or update on public.customers
  for each row execute function public.tg_customers_guard();
revoke all on function public.tg_customers_guard() from public, anon, authenticated;

-- =====================================================================
-- CAISSE : ouverture, mouvements, synthèse, clôture
-- =====================================================================
create or replace function public.open_cash_session(p_store uuid, p_opening numeric)
returns public.cash_sessions
language plpgsql security definer set search_path = '' as $$
declare
  v_store public.stores;
  v_s public.cash_sessions;
begin
  select * into v_store from public.stores where id = p_store;
  if v_store.id is null or not public.can_access_store(p_store) then
    raise exception 'Magasin introuvable.';
  end if;
  if not v_store.is_active then raise exception 'Ce magasin est désactivé.'; end if;
  if not (public.has_permission(v_store.company_id, 'sale.create') or public.has_permission(v_store.company_id, 'cash.manage')) then
    raise exception 'Vous n''avez pas le droit d''ouvrir une caisse.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_store.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  if p_opening is null or p_opening < 0 then
    raise exception 'Le fond de caisse doit être positif ou nul.';
  end if;
  select * into v_s from public.cash_sessions where store_id = p_store and user_id = auth.uid() and status = 'open';
  if v_s.id is not null then
    return v_s;   -- déjà ouverte (double appui, appareil hors ligne qui réessaie)
  end if;
  insert into public.cash_sessions (company_id, store_id, user_id, opening_amount)
  values (v_store.company_id, p_store, auth.uid(), round(p_opening, 2))
  returning * into v_s;
  return v_s;
end $$;

create or replace function public._assert_session_owner(p_session uuid, p_require_open boolean)
returns public.cash_sessions
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.cash_sessions;
begin
  select * into v_s from public.cash_sessions where id = p_session;
  if v_s.id is null or not public.can_access_store(v_s.store_id)
     or (v_s.user_id <> auth.uid() and not public.has_permission(v_s.company_id, 'cash.manage')) then
    raise exception 'Session de caisse introuvable.';
  end if;
  if p_require_open and v_s.status <> 'open' then
    raise exception 'Cette session de caisse est clôturée.';
  end if;
  if not public.company_can_write(v_s.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  return v_s;
end $$;
revoke all on function public._assert_session_owner(uuid, boolean) from public, anon, authenticated;

create or replace function public.add_cash_movement(p_session uuid, p_type text, p_amount numeric, p_reason text, p_client_id uuid default null)
returns public.cash_movements
language plpgsql security definer set search_path = '' as $$
declare
  v_s public.cash_sessions;
  v_m public.cash_movements;
begin
  if p_client_id is not null then
    select * into v_m from public.cash_movements where client_id = p_client_id;
    if v_m.id is not null then return v_m; end if;
  end if;
  if p_type not in ('in','out') then raise exception 'Type de mouvement de caisse invalide.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Le montant doit être positif.'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Le motif est obligatoire.'; end if;
  v_s := public._assert_session_owner(p_session, true);
  insert into public.cash_movements (company_id, session_id, type, amount, reason, client_id, created_by)
  values (v_s.company_id, p_session, p_type, round(p_amount, 2), trim(p_reason), p_client_id, auth.uid())
  returning * into v_m;
  return v_m;
end $$;

create or replace function public._cash_summary(p_session uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with s as (select * from public.cash_sessions where id = p_session),
  pay as (
    select p.method, p.status, sum(p.amount) as amount
    from public.sale_payments p join public.sales sa on sa.id = p.sale_id
    where sa.cash_session_id = p_session
    group by p.method, p.status
  ),
  mv as (select type, sum(amount) as amount from public.cash_movements where session_id = p_session group by type)
  select jsonb_build_object(
    'opening', (select opening_amount from s),
    'cash_sales', coalesce((select sum(amount) from pay where method = 'cash' and status = 'confirmed'), 0),
    'cash_in', coalesce((select amount from mv where type = 'in'), 0),
    'cash_out', coalesce((select amount from mv where type = 'out'), 0),
    'refunds', coalesce((select amount from mv where type = 'refund'), 0),
    'momo_declared', coalesce((select sum(amount) from pay where method in ('mtn_momo','orange_money') and status = 'declared'), 0),
    'momo_confirmed', coalesce((select sum(amount) from pay where method in ('mtn_momo','orange_money') and status = 'confirmed'), 0),
    'other_payments', coalesce((select sum(amount) from pay where method in ('bank_transfer','cheque') and status in ('declared','confirmed')), 0),
    'credit', coalesce((select sum(amount) from pay where method = 'credit' and status = 'confirmed'), 0),
    'sales_count', (select count(*) from public.sales where cash_session_id = p_session and status = 'completed'),
    'sales_total', coalesce((select sum(total) from public.sales where cash_session_id = p_session and status = 'completed'), 0),
    'cancelled_count', (select count(*) from public.sales where cash_session_id = p_session and status = 'cancelled'),
    'expected', (select opening_amount from s)
      + coalesce((select sum(amount) from pay where method = 'cash' and status = 'confirmed'), 0)
      + coalesce((select amount from mv where type = 'in'), 0)
      - coalesce((select amount from mv where type = 'out'), 0)
      - coalesce((select amount from mv where type = 'refund'), 0)
  );
$$;
revoke all on function public._cash_summary(uuid) from public, anon, authenticated;

create or replace function public.cash_session_summary(p_session uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_s public.cash_sessions;
begin
  select * into v_s from public.cash_sessions where id = p_session;
  if v_s.id is null or not public.can_access_store(v_s.store_id)
     or (v_s.user_id <> auth.uid() and not public.has_permission(v_s.company_id, 'cash.manage')) then
    raise exception 'Session de caisse introuvable.';
  end if;
  return public._cash_summary(p_session);
end $$;

create or replace function public.close_cash_session(p_session uuid, p_counted numeric, p_note text default null)
returns public.cash_sessions
language plpgsql security definer set search_path = '' as $$
declare
  v_s public.cash_sessions;
  v_expected numeric;
begin
  perform 1 from public.cash_sessions where id = p_session for update;
  v_s := public._assert_session_owner(p_session, true);
  if p_counted is null or p_counted < 0 then raise exception 'Saisissez le montant compté dans le tiroir.'; end if;
  v_expected := (public._cash_summary(p_session) ->> 'expected')::numeric;
  if round(p_counted, 2) <> round(v_expected, 2) and coalesce(trim(p_note), '') = '' then
    raise exception 'Écart de caisse de % FCFA : une justification est obligatoire.', round(p_counted - v_expected, 0);
  end if;
  update public.cash_sessions
  set status = 'closed', closed_at = now(), closed_by = auth.uid(),
      expected_amount = round(v_expected, 2), counted_amount = round(p_counted, 2),
      difference = round(p_counted - v_expected, 2), close_note = nullif(trim(p_note), '')
  where id = p_session
  returning * into v_s;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v_s.company_id, auth.uid(), 'cash.close', 'cash_session', p_session::text,
          jsonb_build_object('expected', v_s.expected_amount, 'counted', v_s.counted_amount, 'difference', v_s.difference));
  return v_s;
end $$;

-- =====================================================================
-- VENTE
-- p_sale = {
--   id, store_id, cash_session_id, created_at, note, discount,
--   customer_id | new_customer: {id, name, phone},
--   items: [{product_id, unit_id, quantity, unit_price, catalog_price, discount}],
--   payments: [{method, amount, reference}]
-- }
-- =====================================================================
create or replace function public.record_sale(p_sale jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p_sale ->> 'id')::uuid;
  v_existing public.sales;
  v_store public.stores;
  v_company uuid;
  v_session public.cash_sessions;
  v_customer uuid := nullif(p_sale ->> 'customer_id', '')::uuid;
  v_anomalies text[] := '{}';
  v_number text;
  v_item jsonb;
  v_pay jsonb;
  v_product public.products;
  v_pu public.product_units;
  v_unit public.units;
  v_factor numeric;
  v_qty numeric;
  v_base numeric;
  v_price numeric;
  v_client_catalog numeric;
  v_catalog numeric;
  v_disc numeric;
  v_line numeric;
  v_subtotal numeric := 0;
  v_discount numeric := coalesce((p_sale ->> 'discount')::numeric, 0);
  v_total numeric;
  v_paid numeric := 0;
  v_credit numeric := 0;
  v_sum_pay numeric := 0;
  v_method text;
  v_amount numeric;
  v_mv public.stock_movements;
  v_pos int := 0;
  v_can_price boolean;
  v_can_discount boolean;
begin
  if v_id is null then raise exception 'Identifiant de vente manquant.'; end if;

  -- Idempotence : la même vente renvoyée n'est jamais enregistrée deux fois
  select * into v_existing from public.sales where id = v_id;
  if v_existing.id is not null then
    if not public.can_access_store(v_existing.store_id) then
      raise exception 'Opération non autorisée.' using errcode = '42501';
    end if;
    return jsonb_build_object('id', v_existing.id, 'number', v_existing.number, 'total', v_existing.total,
                              'anomalies', to_jsonb(v_existing.anomalies), 'duplicate', true);
  end if;

  select * into v_store from public.stores where id = (p_sale ->> 'store_id')::uuid;
  if v_store.id is null or not public.can_access_store(v_store.id) then
    raise exception 'Magasin introuvable.';
  end if;
  v_company := v_store.company_id;
  if not public.has_permission(v_company, 'sale.create') then
    raise exception 'Vous n''avez pas le droit de vendre.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_company) then
    raise exception 'Abonnement inactif : les ventes sont bloquées. La vente reste en attente sur l''appareil.' using errcode = '42501';
  end if;
  v_can_price := public.has_permission(v_company, 'price.edit');
  v_can_discount := public.has_permission(v_company, 'discount.grant');

  -- Session de caisse du vendeur
  select * into v_session from public.cash_sessions where id = (p_sale ->> 'cash_session_id')::uuid;
  if v_session.id is null or v_session.store_id <> v_store.id or v_session.user_id <> auth.uid() then
    raise exception 'Session de caisse invalide : ouvrez votre caisse dans ce magasin.';
  end if;
  if v_session.status <> 'open' then
    v_anomalies := array_append(v_anomalies, 'session_closed');
  end if;

  -- Client (éventuellement créé hors ligne)
  if p_sale ? 'new_customer' and jsonb_typeof(p_sale -> 'new_customer') = 'object' then
    v_customer := (p_sale -> 'new_customer' ->> 'id')::uuid;
    if not exists (select 1 from public.customers where id = v_customer) then
      insert into public.customers (id, company_id, name, phone)
      values (v_customer, v_company, trim(p_sale -> 'new_customer' ->> 'name'),
              nullif(trim(p_sale -> 'new_customer' ->> 'phone'), ''));
    end if;
  end if;
  if v_customer is not null and not exists (select 1 from public.customers where id = v_customer and company_id = v_company) then
    raise exception 'Client introuvable.';
  end if;

  if jsonb_typeof(p_sale -> 'items') <> 'array' or jsonb_array_length(p_sale -> 'items') = 0 then
    raise exception 'La vente ne contient aucun article.';
  end if;

  v_number := public._next_number(v_company, 'sale', 'V');

  insert into public.sales (id, company_id, store_id, number, customer_id, cash_session_id, seller_id,
                            subtotal, discount_total, total, note, device_created_at)
  values (v_id, v_company, v_store.id, v_number, v_customer, v_session.id, auth.uid(), 0, 0, 0,
          nullif(trim(p_sale ->> 'note'), ''),
          least(coalesce((p_sale ->> 'created_at')::timestamptz, now()), now()));

  for v_item in select * from jsonb_array_elements(p_sale -> 'items') loop
    v_pos := v_pos + 1;
    select * into v_product from public.products where id = (v_item ->> 'product_id')::uuid and company_id = v_company;
    if v_product.id is null then raise exception 'Article introuvable (ligne %).', v_pos; end if;
    if v_product.status <> 'active' and not ('product_archived' = any(v_anomalies)) then
      v_anomalies := array_append(v_anomalies, 'product_archived');
    end if;

    v_qty := (v_item ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Quantité invalide pour « % ».', v_product.name; end if;

    if coalesce(nullif(v_item ->> 'unit_id', '')::uuid, v_product.unit_id) = v_product.unit_id then
      v_factor := 1;
      v_catalog := v_product.sale_price;
      select * into v_unit from public.units where id = v_product.unit_id;
    else
      select * into v_pu from public.product_units where product_id = v_product.id and unit_id = (v_item ->> 'unit_id')::uuid;
      if v_pu.id is null then
        raise exception 'Conditionnement non configuré pour « % ».', v_product.name;
      end if;
      v_factor := v_pu.factor;
      v_catalog := coalesce(v_pu.sale_price, round(v_product.sale_price * v_pu.factor, 2));
      select * into v_unit from public.units where id = v_pu.unit_id;
    end if;
    v_base := v_qty * v_factor;
    perform public._check_decimals(v_product, v_base);

    v_price := (v_item ->> 'unit_price')::numeric;
    v_client_catalog := nullif(v_item ->> 'catalog_price', '')::numeric;
    if v_price is null or v_price < 0 then raise exception 'Prix invalide pour « % ».', v_product.name; end if;
    if v_price is distinct from v_client_catalog and not v_can_price then
      raise exception 'Prix modifié pour « % » : vous n''avez pas ce droit.', v_product.name using errcode = '42501';
    end if;
    if v_client_catalog is distinct from v_catalog and not ('price_changed' = any(v_anomalies)) then
      v_anomalies := array_append(v_anomalies, 'price_changed');
    end if;

    v_disc := coalesce((v_item ->> 'discount')::numeric, 0);
    if v_disc < 0 or v_disc > v_qty * v_price then raise exception 'Remise invalide pour « % ».', v_product.name; end if;
    if v_disc > 0 and not v_can_discount then
      raise exception 'Vous n''avez pas le droit d''accorder une remise.' using errcode = '42501';
    end if;
    v_line := round(v_qty * v_price - v_disc, 2);
    v_subtotal := v_subtotal + v_line;

    v_mv := public._apply_stock_movement(
      v_company, v_store.id, v_product.id, 'sale', -v_base, v_qty, v_unit.id, v_factor,
      null, null, v_number, v_id, null, null, true);
    if v_mv.new_quantity < 0 and not ('stock_negative' = any(v_anomalies)) then
      v_anomalies := array_append(v_anomalies, 'stock_negative');
    end if;

    insert into public.sale_items (sale_id, company_id, product_id, unit_id, product_name, unit_symbol, quantity,
                                   unit_factor, base_quantity, unit_price, catalog_price, discount, line_total, unit_cost, position)
    values (v_id, v_company, v_product.id, v_unit.id, v_product.name, v_unit.symbol, v_qty,
            v_factor, v_base, v_price, v_catalog, v_disc, v_line,
            case when v_product.purchase_price is null then null else round(v_product.purchase_price * v_factor, 2) end, v_pos);
  end loop;

  if v_discount < 0 or v_discount > v_subtotal then raise exception 'Remise globale invalide.'; end if;
  if v_discount > 0 and not v_can_discount then
    raise exception 'Vous n''avez pas le droit d''accorder une remise.' using errcode = '42501';
  end if;
  v_total := round(v_subtotal - v_discount, 2);

  if jsonb_typeof(coalesce(p_sale -> 'payments', '[]'::jsonb)) <> 'array' then raise exception 'Paiements invalides.'; end if;
  for v_pay in select * from jsonb_array_elements(coalesce(p_sale -> 'payments', '[]'::jsonb)) loop
    v_method := v_pay ->> 'method';
    v_amount := round((v_pay ->> 'amount')::numeric, 2);
    if v_method not in ('cash','mtn_momo','orange_money','bank_transfer','cheque','credit') then
      raise exception 'Moyen de paiement inconnu.';
    end if;
    if v_amount is null or v_amount <= 0 then raise exception 'Montant de paiement invalide.'; end if;
    if v_method = 'credit' and v_customer is null then
      raise exception 'Une vente à crédit doit être rattachée à un client.';
    end if;
    if v_method in ('mtn_momo','orange_money') and coalesce(trim(v_pay ->> 'reference'), '') = '' then
      raise exception 'La référence de la transaction Mobile Money est obligatoire.';
    end if;
    insert into public.sale_payments (sale_id, company_id, method, amount, reference, status)
    values (v_id, v_company, v_method, v_amount, nullif(trim(v_pay ->> 'reference'), ''),
            case when v_method in ('cash','credit') then 'confirmed' else 'declared' end);
    v_sum_pay := v_sum_pay + v_amount;
    if v_method = 'credit' then v_credit := v_credit + v_amount; else v_paid := v_paid + v_amount; end if;
  end loop;

  if abs(v_sum_pay - v_total) > 0.009 then
    raise exception 'Le total des paiements (% FCFA) ne correspond pas au total de la vente (% FCFA).',
      round(v_sum_pay, 0), round(v_total, 0);
  end if;

  update public.sales
  set subtotal = round(v_subtotal, 2), discount_total = round(v_discount, 2), total = v_total,
      paid_amount = v_paid, credit_amount = v_credit, anomalies = v_anomalies
  where id = v_id;

  return jsonb_build_object('id', v_id, 'number', v_number, 'total', v_total,
                            'anomalies', to_jsonb(v_anomalies), 'duplicate', false);
end $$;

-- =====================================================================
-- ANNULATION CONTRÔLÉE
-- =====================================================================
create or replace function public.cancel_sale(p_sale uuid, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sale public.sales;
  v_item public.sale_items;
  v_cash numeric;
  v_session public.cash_sessions;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'Le motif d''annulation est obligatoire.'; end if;
  select * into v_sale from public.sales where id = p_sale for update;
  if v_sale.id is null or not public.can_access_store(v_sale.store_id) then raise exception 'Vente introuvable.'; end if;
  if not public.has_permission(v_sale.company_id, 'sale.cancel') then
    raise exception 'Vous n''avez pas le droit d''annuler une vente.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_sale.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  if v_sale.status <> 'completed' then raise exception 'Cette vente est déjà annulée.'; end if;

  -- Espèces encaissées : remboursement tracé dans la caisse ouverte de la personne qui annule
  select coalesce(sum(amount), 0) into v_cash from public.sale_payments
  where sale_id = p_sale and method = 'cash' and status = 'confirmed';
  if v_cash > 0 then
    select * into v_session from public.cash_sessions
    where store_id = v_sale.store_id and user_id = auth.uid() and status = 'open';
    if v_session.id is null then
      raise exception 'Ouvrez votre caisse dans ce magasin : % FCFA en espèces doivent être remboursés.', round(v_cash, 0);
    end if;
    insert into public.cash_movements (company_id, session_id, type, amount, reason, sale_id, created_by)
    values (v_sale.company_id, v_session.id, 'refund', v_cash, 'Annulation ' || v_sale.number || ' : ' || trim(p_reason), p_sale, auth.uid());
  end if;

  -- Retour en stock
  for v_item in select * from public.sale_items where sale_id = p_sale order by position loop
    perform public._apply_stock_movement(
      v_sale.company_id, v_sale.store_id, v_item.product_id, 'sale_cancel', v_item.base_quantity,
      v_item.quantity, v_item.unit_id, v_item.unit_factor, null, trim(p_reason), v_sale.number, p_sale, null, null, true);
  end loop;

  update public.sale_payments set status = 'cancelled' where sale_id = p_sale and method = 'credit';
  update public.sale_payments set status = 'to_refund'
  where sale_id = p_sale and method in ('mtn_momo','orange_money','bank_transfer','cheque') and status in ('declared','confirmed');

  update public.sales set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
  where id = p_sale;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v_sale.company_id, auth.uid(), 'sale.cancel', 'sale', p_sale::text,
          jsonb_build_object('number', v_sale.number, 'total', v_sale.total, 'reason', trim(p_reason)));
end $$;

-- =====================================================================
-- VÉRIFICATION DES PAIEMENTS DÉCLARÉS (Mobile Money, virement, chèque)
-- =====================================================================
create or replace function public.check_sale_payment(p_payment uuid, p_confirm boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.sale_payments;
  v_sale public.sales;
begin
  select * into v_p from public.sale_payments where id = p_payment for update;
  if v_p.id is null then raise exception 'Paiement introuvable.'; end if;
  select * into v_sale from public.sales where id = v_p.sale_id;
  if not public.can_access_store(v_sale.store_id) then raise exception 'Paiement introuvable.'; end if;
  if not public.has_permission(v_p.company_id, 'payment.confirm') then
    raise exception 'Vous n''avez pas le droit de vérifier les paiements.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_p.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  if v_p.status <> 'declared' then raise exception 'Ce paiement a déjà été vérifié.'; end if;
  if not p_confirm and coalesce(trim(p_note), '') = '' then
    raise exception 'Indiquez pourquoi le paiement est rejeté.';
  end if;
  update public.sale_payments
  set status = case when p_confirm then 'confirmed' else 'rejected' end,
      checked_by = auth.uid(), checked_at = now(), check_note = nullif(trim(p_note), '')
  where id = p_payment;
  if not p_confirm and not ('payment_rejected' = any(v_sale.anomalies)) then
    update public.sales set anomalies = array_append(anomalies, 'payment_rejected') where id = v_sale.id;
  end if;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v_p.company_id, auth.uid(), case when p_confirm then 'payment.confirm' else 'payment.reject' end,
          'sale_payment', p_payment::text, jsonb_build_object('sale', v_sale.number, 'amount', v_p.amount, 'method', v_p.method));
end $$;

-- =====================================================================
-- DROITS D'EXÉCUTION
-- =====================================================================
revoke execute on function public.open_cash_session(uuid, numeric) from public, anon;
revoke execute on function public.add_cash_movement(uuid, text, numeric, text, uuid) from public, anon;
revoke execute on function public.cash_session_summary(uuid) from public, anon;
revoke execute on function public.close_cash_session(uuid, numeric, text) from public, anon;
revoke execute on function public.record_sale(jsonb) from public, anon;
revoke execute on function public.cancel_sale(uuid, text) from public, anon;
revoke execute on function public.check_sale_payment(uuid, boolean, text) from public, anon;
grant execute on function public.open_cash_session(uuid, numeric) to authenticated;
grant execute on function public.add_cash_movement(uuid, text, numeric, text, uuid) to authenticated;
grant execute on function public.cash_session_summary(uuid) to authenticated;
grant execute on function public.close_cash_session(uuid, numeric, text) to authenticated;
grant execute on function public.record_sale(jsonb) to authenticated;
grant execute on function public.cancel_sale(uuid, text) to authenticated;
grant execute on function public.check_sale_payment(uuid, boolean, text) to authenticated;
