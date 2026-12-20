-- =====================================================================
-- PHASE 2 — CATALOGUE ET STOCK
-- Unités et conversions, catégories, produits (photo, code-barres),
-- stock par magasin, registre immuable des mouvements, inventaires.
--
-- Principes :
--  * Toute quantité de stock est exprimée dans l'UNITÉ DE BASE du produit.
--  * Une conversion (carton, sac, rouleau…) n'est utilisée que si elle a été
--    configurée pour ce produit : jamais de conversion devinée.
--  * Le stock ne change QUE par la fonction interne _apply_stock_movement,
--    qui écrit le mouvement (ancien stock, nouveau stock) dans la même transaction.
--  * Le registre des mouvements n'est ni modifiable ni supprimable : une erreur
--    se corrige par un mouvement inverse (« correction »), lui aussi tracé.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Accès à un magasin (store_ids null = tous les magasins de l'entreprise)
-- ---------------------------------------------------------------------
create or replace function public.can_access_store(p_store uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.stores s
    join public.company_members m on m.company_id = s.company_id
    where s.id = p_store
      and m.user_id = auth.uid()
      and m.is_active
      and (m.store_ids is null or p_store = any(m.store_ids))
  );
$$;

-- ---------------------------------------------------------------------
-- UNITÉS
-- company_id null = unité standard proposée à toutes les entreprises
-- ---------------------------------------------------------------------
create table public.units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  symbol text not null check (length(trim(symbol)) between 1 and 12),
  allow_decimal boolean not null default false,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);
create unique index units_name_uniq
  on public.units (coalesce(company_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(trim(name)));
create index units_company_idx on public.units(company_id);

insert into public.units (company_id, name, symbol, allow_decimal, sort_order) values
  (null, 'Pièce', 'pce', false, 10),
  (null, 'Carton', 'ctn', false, 20),
  (null, 'Sac', 'sac', false, 30),
  (null, 'Paquet', 'pqt', false, 40),
  (null, 'Rouleau', 'rlx', false, 50),
  (null, 'Mètre', 'm', true, 60),
  (null, 'Kilogramme', 'kg', true, 70),
  (null, 'Litre', 'L', true, 80),
  (null, 'Bidon', 'bid', false, 90),
  (null, 'Tonne', 't', true, 100),
  (null, 'Lot', 'lot', false, 110),
  (null, 'Palette', 'pal', false, 120),
  (null, 'Barre', 'bar', false, 130),
  (null, 'Feuille', 'fle', false, 140);

-- ---------------------------------------------------------------------
-- CATÉGORIES
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index categories_name_uniq on public.categories(company_id, lower(trim(name)));

-- ---------------------------------------------------------------------
-- PRODUITS
-- ---------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  sku text check (sku is null or length(trim(sku)) between 1 and 60),
  barcode text check (barcode is null or barcode ~ '^[0-9A-Za-z\-\.]{3,64}$'),
  category_id uuid references public.categories(id) on delete set null,
  description text check (description is null or length(description) <= 2000),
  brand text check (brand is null or length(brand) <= 80),
  supplier_name text check (supplier_name is null or length(supplier_name) <= 120),
  unit_id uuid not null references public.units(id),
  purchase_price numeric(14,2) check (purchase_price is null or purchase_price >= 0),
  sale_price numeric(14,2) check (sale_price is null or sale_price >= 0),
  alert_threshold numeric(14,3) check (alert_threshold is null or alert_threshold >= 0),
  min_stock numeric(14,3) check (min_stock is null or min_stock >= 0),
  max_stock numeric(14,3) check (max_stock is null or max_stock >= 0),
  location text check (location is null or length(location) <= 80),
  photo_path text,
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_company_idx on public.products(company_id, status, name);
create index products_category_idx on public.products(category_id);
create index products_unit_idx on public.products(unit_id);
create index products_created_by_idx on public.products(created_by);
create unique index products_barcode_uniq on public.products(company_id, barcode) where barcode is not null;
create unique index products_sku_uniq on public.products(company_id, lower(sku)) where sku is not null;
create trigger products_updated_at before update on public.products
  for each row execute function public.tg_set_updated_at();

-- Conditionnements / conversions propres à chaque produit
-- factor = nombre d'unités de base contenues dans 1 unité de ce conditionnement
-- ex. produit « Vis 4x40 » en Pièce ; Carton factor 12 => 1 carton = 12 pièces
create table public.product_units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  unit_id uuid not null references public.units(id),
  factor numeric(14,4) not null check (factor > 0),
  barcode text check (barcode is null or barcode ~ '^[0-9A-Za-z\-\.]{3,64}$'),
  sale_price numeric(14,2) check (sale_price is null or sale_price >= 0),
  created_at timestamptz not null default now(),
  unique (product_id, unit_id)
);
create index product_units_company_idx on public.product_units(company_id);
create index product_units_unit_idx on public.product_units(unit_id);
create unique index product_units_barcode_uniq on public.product_units(company_id, barcode) where barcode is not null;

-- Historique des modifications de fiche produit (lisible par les membres)
create table public.product_changes (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  changes jsonb,
  created_at timestamptz not null default now()
);
create index product_changes_product_idx on public.product_changes(product_id, created_at desc);
create index product_changes_company_idx on public.product_changes(company_id);
create index product_changes_actor_idx on public.product_changes(actor_id);

-- ---------------------------------------------------------------------
-- STOCK
-- ---------------------------------------------------------------------
create table public.stock_levels (
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity numeric(14,3) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (store_id, product_id)
);
create index stock_levels_company_idx on public.stock_levels(company_id);
create index stock_levels_product_idx on public.stock_levels(product_id);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  type text not null check (type in (
    'initial','purchase','exit','customer_return','supplier_return','adjustment',
    'damaged','lost','expired','transfer_in','transfer_out','inventory','correction',
    'sale','sale_cancel')),
  quantity numeric(14,3) not null check (quantity <> 0),   -- signé, en unité de base
  entered_quantity numeric(14,3),                          -- tel que saisi
  entered_unit_id uuid references public.units(id),
  unit_factor numeric(14,4),
  old_quantity numeric(14,3) not null,
  new_quantity numeric(14,3) not null,
  unit_cost numeric(14,2),                                 -- coût par unité de base (achats)
  reason text check (reason is null or length(reason) <= 500),
  reference text check (reference is null or length(reference) <= 120),
  group_id uuid,                                           -- transfert (paire) ou inventaire
  reverses_id uuid references public.stock_movements(id),
  reversed_by uuid references public.stock_movements(id),
  client_id uuid unique,                                   -- anti-doublon (hors ligne)
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (new_quantity = old_quantity + quantity)
);
create index stock_movements_company_idx on public.stock_movements(company_id, created_at desc);
create index stock_movements_product_idx on public.stock_movements(product_id, created_at desc);
create index stock_movements_store_idx on public.stock_movements(store_id, created_at desc);
create index stock_movements_group_idx on public.stock_movements(group_id) where group_id is not null;
create index stock_movements_unit_idx on public.stock_movements(entered_unit_id);
create index stock_movements_reverses_idx on public.stock_movements(reverses_id);
create index stock_movements_reversed_by_idx on public.stock_movements(reversed_by);
create index stock_movements_created_by_idx on public.stock_movements(created_by);

-- ---------------------------------------------------------------------
-- INVENTAIRES
-- ---------------------------------------------------------------------
create table public.inventories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  category_id uuid references public.categories(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','validated','cancelled')),
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  validated_by uuid references auth.users(id),
  validated_at timestamptz,
  updated_at timestamptz not null default now()
);
create index inventories_company_idx on public.inventories(company_id, created_at desc);
create index inventories_store_idx on public.inventories(store_id);
create index inventories_category_idx on public.inventories(category_id);
create index inventories_created_by_idx on public.inventories(created_by);
create index inventories_validated_by_idx on public.inventories(validated_by);
-- un seul inventaire en cours par magasin
create unique index inventories_one_draft on public.inventories(store_id) where status = 'draft';
create trigger inventories_updated_at before update on public.inventories
  for each row execute function public.tg_set_updated_at();

create table public.inventory_lines (
  inventory_id uuid not null references public.inventories(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  counted_quantity numeric(14,3) not null check (counted_quantity >= 0),
  expected_quantity numeric(14,3),   -- stock théorique figé à la validation
  counted_by uuid references auth.users(id),
  counted_at timestamptz not null default now(),
  primary key (inventory_id, product_id)
);
create index inventory_lines_product_idx on public.inventory_lines(product_id);
create index inventory_lines_company_idx on public.inventory_lines(company_id);
create index inventory_lines_counted_by_idx on public.inventory_lines(counted_by);

-- =====================================================================
-- RÈGLES D'INTÉGRITÉ (déclencheurs)
-- =====================================================================

-- Un code-barres ne peut désigner qu'un seul article (produit OU conditionnement)
create or replace function public.tg_barcode_unique()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.barcode is null then return new; end if;
  if tg_table_name = 'products' then
    if exists (select 1 from public.product_units pu
               where pu.company_id = new.company_id and pu.barcode = new.barcode) then
      raise exception 'Ce code-barres est déjà utilisé par un autre article.' using errcode = '23505';
    end if;
  else
    if exists (select 1 from public.products p
               where p.company_id = new.company_id and p.barcode = new.barcode) then
      raise exception 'Ce code-barres est déjà utilisé par un autre article.' using errcode = '23505';
    end if;
  end if;
  return new;
end $$;
create trigger products_barcode_unique before insert or update of barcode on public.products
  for each row execute function public.tg_barcode_unique();
create trigger product_units_barcode_unique before insert or update of barcode on public.product_units
  for each row execute function public.tg_barcode_unique();

-- Produits : entreprise non modifiable, unité de base figée dès qu'il y a du stock,
-- prix modifiables uniquement avec la permission price.edit, historique automatique.
create or replace function public.tg_products_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_unit_company uuid;
begin
  select company_id into v_unit_company from public.units where id = new.unit_id;
  if v_unit_company is not null and v_unit_company <> new.company_id then
    raise exception 'Unité invalide.';
  end if;
  if new.category_id is not null and not exists (
       select 1 from public.categories c where c.id = new.category_id and c.company_id = new.company_id) then
    raise exception 'Catégorie invalide.';
  end if;
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    return new;
  end if;
  if new.company_id <> old.company_id then
    raise exception 'Opération non autorisée.';
  end if;
  if new.unit_id <> old.unit_id and exists (
       select 1 from public.stock_movements m where m.product_id = old.id) then
    raise exception 'L''unité de base ne peut plus être changée : ce produit a déjà des mouvements de stock.';
  end if;
  if (new.sale_price is distinct from old.sale_price or new.purchase_price is distinct from old.purchase_price)
     and auth.uid() is not null
     and not public.has_permission(new.company_id, 'price.edit') then
    raise exception 'Vous n''avez pas le droit de modifier les prix.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger products_guard before insert or update on public.products
  for each row execute function public.tg_products_guard();

create or replace function public.tg_products_history()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_changes jsonb := '{}'::jsonb;
  v_old jsonb;
  v_new jsonb;
  k text;
begin
  if tg_op = 'INSERT' then
    insert into public.product_changes (company_id, product_id, actor_id, action, changes)
    values (new.company_id, new.id, auth.uid(), 'create',
            jsonb_build_object('name', new.name, 'sale_price', new.sale_price, 'purchase_price', new.purchase_price));
    return new;
  end if;
  v_old := to_jsonb(old) - 'updated_at';
  v_new := to_jsonb(new) - 'updated_at';
  for k in select jsonb_object_keys(v_new) loop
    if v_new -> k is distinct from v_old -> k then
      v_changes := v_changes || jsonb_build_object(k, jsonb_build_array(v_old -> k, v_new -> k));
    end if;
  end loop;
  if v_changes <> '{}'::jsonb then
    insert into public.product_changes (company_id, product_id, actor_id, action, changes)
    values (new.company_id, new.id, auth.uid(),
            case when v_changes ? 'status' then
              case when new.status = 'archived' then 'archive' else 'restore' end
            else 'update' end,
            v_changes);
  end if;
  return new;
end $$;
create trigger products_history after insert or update on public.products
  for each row execute function public.tg_products_history();

-- Conditionnements : cohérence entreprise / produit / unité
create or replace function public.tg_product_units_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_product record;
  v_unit_company uuid;
begin
  select company_id, unit_id into v_product from public.products where id = new.product_id;
  if v_product is null or v_product.company_id <> new.company_id then
    raise exception 'Produit invalide.';
  end if;
  if new.unit_id = v_product.unit_id then
    raise exception 'Ce conditionnement est déjà l''unité de base du produit.';
  end if;
  select company_id into v_unit_company from public.units where id = new.unit_id;
  if v_unit_company is not null and v_unit_company <> new.company_id then
    raise exception 'Unité invalide.';
  end if;
  if tg_op = 'UPDATE' and new.factor <> old.factor and auth.uid() is not null
     and not public.has_permission(new.company_id, 'product.manage') then
    raise exception 'Opération non autorisée.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.sale_price is distinct from old.sale_price and auth.uid() is not null
     and not public.has_permission(new.company_id, 'price.edit') then
    raise exception 'Vous n''avez pas le droit de modifier les prix.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger product_units_guard before insert or update on public.product_units
  for each row execute function public.tg_product_units_guard();

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.units enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_units enable row level security;
alter table public.product_changes enable row level security;
alter table public.stock_levels enable row level security;
alter table public.stock_movements enable row level security;
alter table public.inventories enable row level security;
alter table public.inventory_lines enable row level security;

create policy units_read on public.units for select to authenticated
  using (company_id is null or (select public.is_company_member(company_id)));
create policy units_insert on public.units for insert to authenticated
  with check (company_id is not null
              and (select public.has_permission(company_id, 'product.manage'))
              and (select public.company_can_write(company_id)));
create policy units_update on public.units for update to authenticated
  using (company_id is not null
         and (select public.has_permission(company_id, 'product.manage'))
         and (select public.company_can_write(company_id)))
  with check (company_id is not null and (select public.has_permission(company_id, 'product.manage')));

create policy categories_read on public.categories for select to authenticated
  using ((select public.is_company_member(company_id)));
create policy categories_insert on public.categories for insert to authenticated
  with check ((select public.has_permission(company_id, 'product.manage'))
              and (select public.company_can_write(company_id)));
create policy categories_update on public.categories for update to authenticated
  using ((select public.has_permission(company_id, 'product.manage'))
         and (select public.company_can_write(company_id)))
  with check ((select public.has_permission(company_id, 'product.manage')));
create policy categories_delete on public.categories for delete to authenticated
  using ((select public.has_permission(company_id, 'product.manage'))
         and (select public.company_can_write(company_id)));

create policy products_read on public.products for select to authenticated
  using ((select public.is_company_member(company_id)));
create policy products_insert on public.products for insert to authenticated
  with check ((select public.has_permission(company_id, 'product.manage'))
              and (select public.company_can_write(company_id)));
create policy products_update on public.products for update to authenticated
  using ((select public.has_permission(company_id, 'product.manage'))
         and (select public.company_can_write(company_id)))
  with check ((select public.has_permission(company_id, 'product.manage')));

create policy product_units_read on public.product_units for select to authenticated
  using ((select public.is_company_member(company_id)));
create policy product_units_insert on public.product_units for insert to authenticated
  with check ((select public.has_permission(company_id, 'product.manage'))
              and (select public.company_can_write(company_id)));
create policy product_units_update on public.product_units for update to authenticated
  using ((select public.has_permission(company_id, 'product.manage'))
         and (select public.company_can_write(company_id)))
  with check ((select public.has_permission(company_id, 'product.manage')));
create policy product_units_delete on public.product_units for delete to authenticated
  using ((select public.has_permission(company_id, 'product.manage'))
         and (select public.company_can_write(company_id)));

create policy product_changes_read on public.product_changes for select to authenticated
  using ((select public.is_company_member(company_id)));

create policy stock_levels_read on public.stock_levels for select to authenticated
  using ((select public.can_access_store(store_id)));
create policy stock_movements_read on public.stock_movements for select to authenticated
  using ((select public.can_access_store(store_id)));
create policy inventories_read on public.inventories for select to authenticated
  using ((select public.can_access_store(store_id)));
create policy inventory_lines_read on public.inventory_lines for select to authenticated
  using (exists (select 1 from public.inventories i
                 where i.id = inventory_id and (select public.can_access_store(i.store_id))));

-- Droits sur les tables (pas de DELETE sur produits : on archive ;
-- aucune écriture directe sur le stock, les mouvements ni les inventaires)
grant select, insert on public.units to authenticated;
grant update (name, symbol, allow_decimal, sort_order) on public.units to authenticated;
grant select, insert, delete on public.categories to authenticated;
grant update (name) on public.categories to authenticated;
grant select, insert on public.products to authenticated;
grant update (name, sku, barcode, category_id, description, brand, supplier_name, unit_id,
              purchase_price, sale_price, alert_threshold, min_stock, max_stock, location,
              photo_path, status) on public.products to authenticated;
grant select, insert, delete on public.product_units to authenticated;
grant update (factor, barcode, sale_price) on public.product_units to authenticated;
grant select on public.product_changes to authenticated;
grant select on public.stock_levels to authenticated;
grant select on public.stock_movements to authenticated;
grant select on public.inventories to authenticated;
grant select on public.inventory_lines to authenticated;

-- =====================================================================
-- MOTEUR DE STOCK (interne, non appelable depuis l'API)
-- =====================================================================
create or replace function public._apply_stock_movement(
  p_company uuid, p_store uuid, p_product uuid, p_type text, p_quantity numeric,
  p_entered_quantity numeric, p_entered_unit uuid, p_factor numeric,
  p_unit_cost numeric, p_reason text, p_reference text,
  p_group uuid, p_reverses uuid, p_client_id uuid, p_allow_negative boolean
) returns public.stock_movements
language plpgsql security definer set search_path = '' as $$
declare
  v_old numeric;
  v_new numeric;
  v_mv public.stock_movements;
begin
  insert into public.stock_levels (company_id, store_id, product_id, quantity)
  values (p_company, p_store, p_product, 0)
  on conflict (store_id, product_id) do nothing;

  select quantity into v_old from public.stock_levels
  where store_id = p_store and product_id = p_product
  for update;

  v_new := v_old + p_quantity;
  if v_new < 0 and not p_allow_negative then
    raise exception 'Stock insuffisant : % disponible(s), sortie demandée : %.',
      trim(to_char(v_old, 'FM999999999990.###')), trim(to_char(-p_quantity, 'FM999999999990.###'))
      using errcode = 'P0001';
  end if;

  update public.stock_levels set quantity = v_new, updated_at = now()
  where store_id = p_store and product_id = p_product;

  insert into public.stock_movements (
    company_id, store_id, product_id, type, quantity, entered_quantity, entered_unit_id, unit_factor,
    old_quantity, new_quantity, unit_cost, reason, reference, group_id, reverses_id, client_id, created_by)
  values (
    p_company, p_store, p_product, p_type, p_quantity, p_entered_quantity, p_entered_unit, p_factor,
    v_old, v_new, p_unit_cost, nullif(trim(p_reason), ''), nullif(trim(p_reference), ''),
    p_group, p_reverses, p_client_id, auth.uid())
  returning * into v_mv;
  return v_mv;
end $$;
revoke all on function public._apply_stock_movement(uuid, uuid, uuid, text, numeric, numeric, uuid, numeric, numeric, text, text, uuid, uuid, uuid, boolean) from public, anon, authenticated;

-- Contrôles communs : produit, magasin, droits, abonnement
create or replace function public._assert_stock_context(p_store uuid, p_product uuid, p_permission text)
returns public.products
language plpgsql stable security definer set search_path = '' as $$
declare
  v_product public.products;
  v_store public.stores;
begin
  select * into v_product from public.products where id = p_product;
  if v_product.id is null or not public.is_company_member(v_product.company_id) then
    raise exception 'Produit introuvable.';
  end if;
  select * into v_store from public.stores where id = p_store;
  if v_store.id is null or v_store.company_id <> v_product.company_id then
    raise exception 'Magasin introuvable.';
  end if;
  if not v_store.is_active then
    raise exception 'Ce magasin est désactivé.';
  end if;
  if not public.can_access_store(p_store) then
    raise exception 'Vous n''avez pas accès à ce magasin.' using errcode = '42501';
  end if;
  if not public.has_permission(v_product.company_id, p_permission) then
    raise exception 'Vous n''avez pas le droit d''effectuer cette opération.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_product.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  return v_product;
end $$;
revoke all on function public._assert_stock_context(uuid, uuid, text) from public, anon, authenticated;

-- Conversion saisie -> unité de base (uniquement si configurée)
create or replace function public._unit_factor(p_product public.products, p_unit uuid)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare v_factor numeric;
begin
  if p_unit is null or p_unit = p_product.unit_id then
    return 1;
  end if;
  select factor into v_factor from public.product_units
  where product_id = p_product.id and unit_id = p_unit;
  if v_factor is null then
    raise exception 'Conversion non configurée pour ce produit. Ajoutez d''abord le conditionnement dans la fiche produit.';
  end if;
  return v_factor;
end $$;
revoke all on function public._unit_factor(public.products, uuid) from public, anon, authenticated;

create or replace function public._check_decimals(p_product public.products, p_base_qty numeric)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_allow boolean; v_name text;
begin
  select allow_decimal, name into v_allow, v_name from public.units where id = p_product.unit_id;
  if not v_allow and p_base_qty <> trunc(p_base_qty) then
    raise exception 'Quantité invalide : l''unité « % » ne se fractionne pas (résultat : %).',
      v_name, trim(to_char(p_base_qty, 'FM999999999990.###'));
  end if;
end $$;
revoke all on function public._check_decimals(public.products, numeric) from public, anon, authenticated;

-- =====================================================================
-- API : MOUVEMENT DE STOCK MANUEL
-- p_quantity : toujours positive, sauf pour 'adjustment' (signée)
-- p_unit_cost : coût par unité SAISIE (converti en coût par unité de base)
-- =====================================================================
create or replace function public.record_stock_movement(
  p_store uuid,
  p_product uuid,
  p_type text,
  p_quantity numeric,
  p_unit_id uuid default null,
  p_reason text default null,
  p_reference text default null,
  p_unit_cost numeric default null,
  p_client_id uuid default null
) returns public.stock_movements
language plpgsql security definer set search_path = '' as $$
declare
  v_product public.products;
  v_factor numeric;
  v_base numeric;
  v_existing public.stock_movements;
  v_mv public.stock_movements;
begin
  if p_client_id is not null then
    select * into v_existing from public.stock_movements where client_id = p_client_id;
    if v_existing.id is not null then
      if not public.can_access_store(v_existing.store_id) then
        raise exception 'Opération non autorisée.' using errcode = '42501';
      end if;
      return v_existing;   -- déjà enregistré : aucun doublon
    end if;
  end if;

  if p_type not in ('initial','purchase','exit','customer_return','supplier_return',
                    'adjustment','damaged','lost','expired') then
    raise exception 'Type de mouvement non autorisé ici.';
  end if;
  if p_quantity is null or p_quantity = 0 then
    raise exception 'La quantité doit être différente de zéro.';
  end if;
  if p_type <> 'adjustment' and p_quantity < 0 then
    raise exception 'La quantité doit être positive.';
  end if;
  if p_type in ('adjustment','exit','damaged','lost','expired') and coalesce(trim(p_reason), '') = '' then
    raise exception 'Le motif est obligatoire pour ce type de mouvement.';
  end if;
  if p_unit_cost is not null and p_unit_cost < 0 then
    raise exception 'Le coût unitaire ne peut pas être négatif.';
  end if;

  v_product := public._assert_stock_context(p_store, p_product, 'stock.adjust');
  if v_product.status <> 'active' then
    raise exception 'Ce produit est archivé.';
  end if;

  v_factor := public._unit_factor(v_product, p_unit_id);
  v_base := p_quantity * v_factor;
  perform public._check_decimals(v_product, v_base);

  if p_type = 'initial' and exists (
       select 1 from public.stock_movements where product_id = p_product and store_id = p_store) then
    raise exception 'Le stock initial a déjà été saisi pour ce produit dans ce magasin. Utilisez un ajustement ou un inventaire.';
  end if;

  if p_type in ('exit','supplier_return','damaged','lost','expired') then
    v_base := -v_base;
  end if;

  v_mv := public._apply_stock_movement(
    v_product.company_id, p_store, p_product, p_type, v_base,
    p_quantity, coalesce(p_unit_id, v_product.unit_id), v_factor,
    case when p_unit_cost is null then null else round(p_unit_cost / v_factor, 2) end,
    p_reason, p_reference, null, null, p_client_id, false);

  -- Le dernier coût d'achat connu met à jour le prix d'achat de la fiche
  -- uniquement si l'utilisateur a le droit de modifier les prix.
  if p_type = 'purchase' and p_unit_cost is not null
     and public.has_permission(v_product.company_id, 'price.edit') then
    update public.products set purchase_price = round(p_unit_cost / v_factor, 2)
    where id = p_product and purchase_price is distinct from round(p_unit_cost / v_factor, 2);
  end if;
  return v_mv;
end $$;

-- =====================================================================
-- API : TRANSFERT ENTRE MAGASINS
-- =====================================================================
create or replace function public.transfer_stock(
  p_from_store uuid,
  p_to_store uuid,
  p_product uuid,
  p_quantity numeric,
  p_unit_id uuid default null,
  p_reason text default null,
  p_client_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_product public.products;
  v_factor numeric;
  v_base numeric;
  v_group uuid := gen_random_uuid();
  v_existing uuid;
begin
  if p_client_id is not null then
    select group_id into v_existing from public.stock_movements where client_id = p_client_id;
    if v_existing is not null then return v_existing; end if;
  end if;
  if p_from_store = p_to_store then
    raise exception 'Le magasin de départ et le magasin d''arrivée doivent être différents.';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'La quantité doit être positive.';
  end if;
  v_product := public._assert_stock_context(p_from_store, p_product, 'stock.adjust');
  perform public._assert_stock_context(p_to_store, p_product, 'stock.adjust');
  if v_product.status <> 'active' then
    raise exception 'Ce produit est archivé.';
  end if;
  v_factor := public._unit_factor(v_product, p_unit_id);
  v_base := p_quantity * v_factor;
  perform public._check_decimals(v_product, v_base);

  perform public._apply_stock_movement(
    v_product.company_id, p_from_store, p_product, 'transfer_out', -v_base,
    p_quantity, coalesce(p_unit_id, v_product.unit_id), v_factor, null,
    p_reason, null, v_group, null, p_client_id, false);
  perform public._apply_stock_movement(
    v_product.company_id, p_to_store, p_product, 'transfer_in', v_base,
    p_quantity, coalesce(p_unit_id, v_product.unit_id), v_factor, null,
    p_reason, null, v_group, null, null, false);
  return v_group;
end $$;

-- =====================================================================
-- API : CORRECTION D'UN MOUVEMENT (mouvement inverse tracé)
-- =====================================================================
create or replace function public.reverse_stock_movement(p_movement uuid, p_reason text)
returns public.stock_movements
language plpgsql security definer set search_path = '' as $$
declare
  v_orig public.stock_movements;
  v_mv public.stock_movements;
begin
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Le motif de la correction est obligatoire.';
  end if;
  select * into v_orig from public.stock_movements where id = p_movement for update;
  if v_orig.id is null or not public.can_access_store(v_orig.store_id) then
    raise exception 'Mouvement introuvable.';
  end if;
  perform public._assert_stock_context(v_orig.store_id, v_orig.product_id, 'stock.adjust');
  if v_orig.type not in ('initial','purchase','exit','customer_return','supplier_return',
                         'adjustment','damaged','lost','expired') then
    raise exception 'Ce type de mouvement ne peut pas être corrigé ici.';
  end if;
  if v_orig.reversed_by is not null then
    raise exception 'Ce mouvement a déjà été corrigé.';
  end if;

  v_mv := public._apply_stock_movement(
    v_orig.company_id, v_orig.store_id, v_orig.product_id, 'correction', -v_orig.quantity,
    case when v_orig.entered_quantity is null then null else -v_orig.entered_quantity end,
    v_orig.entered_unit_id, v_orig.unit_factor, null,
    p_reason, v_orig.reference, null, v_orig.id, null, false);

  update public.stock_movements set reversed_by = v_mv.id where id = v_orig.id;
  return v_mv;
end $$;

-- Le registre est immuable : seule la colonne reversed_by peut être renseignée,
-- une seule fois, par la fonction de correction.
create or replace function public.tg_stock_movements_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- seule une suppression en cascade par l'administrateur de la base est tolérée
    if current_user in ('authenticated', 'anon') then
      raise exception 'Le registre des mouvements ne peut pas être supprimé.';
    end if;
    return old;
  end if;
  if old.reversed_by is null and new.reversed_by is not null
     and (to_jsonb(new) - 'reversed_by') = (to_jsonb(old) - 'reversed_by') then
    return new;
  end if;
  raise exception 'Le registre des mouvements ne peut pas être modifié.';
end $$;
create trigger stock_movements_immutable before update or delete on public.stock_movements
  for each row execute function public.tg_stock_movements_immutable();

-- =====================================================================
-- API : INVENTAIRES
-- =====================================================================
create or replace function public.create_inventory(p_store uuid, p_name text, p_category uuid default null)
returns public.inventories
language plpgsql security definer set search_path = '' as $$
declare
  v_store public.stores;
  v_inv public.inventories;
begin
  select * into v_store from public.stores where id = p_store;
  if v_store.id is null or not public.can_access_store(p_store) then
    raise exception 'Magasin introuvable.';
  end if;
  if not public.has_permission(v_store.company_id, 'inventory.run') then
    raise exception 'Vous n''avez pas le droit de lancer un inventaire.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_store.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  if p_category is not null and not exists (
       select 1 from public.categories where id = p_category and company_id = v_store.company_id) then
    raise exception 'Catégorie invalide.';
  end if;
  if exists (select 1 from public.inventories where store_id = p_store and status = 'draft') then
    raise exception 'Un inventaire est déjà en cours dans ce magasin. Validez-le ou annulez-le d''abord.';
  end if;
  insert into public.inventories (company_id, store_id, name, category_id, created_by)
  values (v_store.company_id, p_store, coalesce(nullif(trim(p_name), ''), 'Inventaire du ' || to_char(now(), 'DD/MM/YYYY')),
          p_category, auth.uid())
  returning * into v_inv;
  return v_inv;
end $$;

create or replace function public._assert_inventory_draft(p_inventory uuid)
returns public.inventories
language plpgsql stable security definer set search_path = '' as $$
declare v_inv public.inventories;
begin
  select * into v_inv from public.inventories where id = p_inventory;
  if v_inv.id is null or not public.can_access_store(v_inv.store_id) then
    raise exception 'Inventaire introuvable.';
  end if;
  if not public.has_permission(v_inv.company_id, 'inventory.run') then
    raise exception 'Vous n''avez pas le droit de modifier un inventaire.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_inv.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  if v_inv.status <> 'draft' then
    raise exception 'Cet inventaire est clôturé.';
  end if;
  return v_inv;
end $$;
revoke all on function public._assert_inventory_draft(uuid) from public, anon, authenticated;

-- p_counted null = retirer le produit du comptage
create or replace function public.inventory_set_count(p_inventory uuid, p_product uuid, p_counted numeric)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.inventories;
  v_product public.products;
begin
  v_inv := public._assert_inventory_draft(p_inventory);
  select * into v_product from public.products where id = p_product and company_id = v_inv.company_id;
  if v_product.id is null then
    raise exception 'Produit introuvable.';
  end if;
  if p_counted is null then
    delete from public.inventory_lines where inventory_id = p_inventory and product_id = p_product;
    return;
  end if;
  if p_counted < 0 then
    raise exception 'La quantité comptée ne peut pas être négative.';
  end if;
  perform public._check_decimals(v_product, p_counted);
  insert into public.inventory_lines (inventory_id, product_id, company_id, counted_quantity, counted_by)
  values (p_inventory, p_product, v_inv.company_id, p_counted, auth.uid())
  on conflict (inventory_id, product_id)
  do update set counted_quantity = excluded.counted_quantity, counted_by = excluded.counted_by, counted_at = now();
end $$;

-- Validation : chaque écart devient un mouvement « inventaire » ; seuls les produits comptés sont touchés
create or replace function public.validate_inventory(p_inventory uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.inventories;
  v_line record;
  v_current numeric;
  v_diff numeric;
  v_count int := 0;
  v_gaps int := 0;
begin
  -- verrou d'abord (deux validations simultanées sont sérialisées), contrôles ensuite
  perform 1 from public.inventories where id = p_inventory for update;
  v_inv := public._assert_inventory_draft(p_inventory);

  for v_line in
    select l.product_id, l.counted_quantity
    from public.inventory_lines l
    where l.inventory_id = p_inventory
    order by l.product_id
  loop
    insert into public.stock_levels (company_id, store_id, product_id, quantity)
    values (v_inv.company_id, v_inv.store_id, v_line.product_id, 0)
    on conflict (store_id, product_id) do nothing;
    select quantity into v_current from public.stock_levels
    where store_id = v_inv.store_id and product_id = v_line.product_id for update;

    update public.inventory_lines set expected_quantity = v_current
    where inventory_id = p_inventory and product_id = v_line.product_id;

    v_diff := v_line.counted_quantity - v_current;
    v_count := v_count + 1;
    if v_diff <> 0 then
      v_gaps := v_gaps + 1;
      perform public._apply_stock_movement(
        v_inv.company_id, v_inv.store_id, v_line.product_id, 'inventory', v_diff,
        null, null, 1, null, 'Écart d''inventaire', v_inv.name, v_inv.id, null, null, true);
    end if;
  end loop;

  if v_count = 0 then
    raise exception 'Aucun produit compté : saisissez au moins une quantité avant de valider.';
  end if;

  update public.inventories
  set status = 'validated', validated_by = auth.uid(), validated_at = now()
  where id = p_inventory;

  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v_inv.company_id, auth.uid(), 'inventory.validate', 'inventory', p_inventory::text,
          jsonb_build_object('products', v_count, 'gaps', v_gaps));
  return jsonb_build_object('products', v_count, 'gaps', v_gaps);
end $$;

create or replace function public.cancel_inventory(p_inventory uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_inv public.inventories;
begin
  v_inv := public._assert_inventory_draft(p_inventory);
  update public.inventories set status = 'cancelled' where id = p_inventory;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id)
  values (v_inv.company_id, auth.uid(), 'inventory.cancel', 'inventory', p_inventory::text);
end $$;

-- Permissions d'exécution des fonctions publiques : utilisateurs connectés uniquement
revoke execute on function public.can_access_store(uuid) from public, anon;
revoke execute on function public.record_stock_movement(uuid, uuid, text, numeric, uuid, text, text, numeric, uuid) from public, anon;
revoke execute on function public.transfer_stock(uuid, uuid, uuid, numeric, uuid, text, uuid) from public, anon;
revoke execute on function public.reverse_stock_movement(uuid, text) from public, anon;
revoke execute on function public.create_inventory(uuid, text, uuid) from public, anon;
revoke execute on function public.inventory_set_count(uuid, uuid, numeric) from public, anon;
revoke execute on function public.validate_inventory(uuid) from public, anon;
revoke execute on function public.cancel_inventory(uuid) from public, anon;
grant execute on function public.can_access_store(uuid) to authenticated;
grant execute on function public.record_stock_movement(uuid, uuid, text, numeric, uuid, text, text, numeric, uuid) to authenticated;
grant execute on function public.transfer_stock(uuid, uuid, uuid, numeric, uuid, text, uuid) to authenticated;
grant execute on function public.reverse_stock_movement(uuid, text) to authenticated;
grant execute on function public.create_inventory(uuid, text, uuid) to authenticated;
grant execute on function public.inventory_set_count(uuid, uuid, numeric) to authenticated;
grant execute on function public.validate_inventory(uuid) to authenticated;
grant execute on function public.cancel_inventory(uuid) to authenticated;

-- Fonctions de déclencheur : jamais appelables directement
revoke all on function public.tg_barcode_unique() from public, anon, authenticated;
revoke all on function public.tg_products_guard() from public, anon, authenticated;
revoke all on function public.tg_products_history() from public, anon, authenticated;
revoke all on function public.tg_product_units_guard() from public, anon, authenticated;
revoke all on function public.tg_stock_movements_immutable() from public, anon, authenticated;
