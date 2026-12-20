-- Phase 4 : créances clients, dépenses, fournisseurs.
insert into public.role_permissions (role, permission) values
  ('manager', 'expense.cancel'), ('manager', 'customer.payment'), ('cashier', 'customer.payment'),
  ('accountant', 'customer.payment')
on conflict do nothing;

-- ---------------------------------------------------------------- Fournisseurs
create table public.suppliers (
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
create index suppliers_company_idx on public.suppliers(company_id, name);
create index suppliers_created_by_idx on public.suppliers(created_by);
create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.tg_set_updated_at();
create trigger suppliers_guard before insert or update on public.suppliers
  for each row execute function public.tg_customers_guard();
alter table public.suppliers enable row level security;
create policy suppliers_read on public.suppliers for select to authenticated
  using ((select public.is_company_member(company_id)));
create policy suppliers_insert on public.suppliers for insert to authenticated
  with check (((select public.has_permission(company_id, 'supplier.manage')) or (select public.has_permission(company_id, 'expense.create')))
              and (select public.company_can_write(company_id)));
create policy suppliers_update on public.suppliers for update to authenticated
  using ((select public.has_permission(company_id, 'supplier.manage')) and (select public.company_can_write(company_id)))
  with check ((select public.has_permission(company_id, 'supplier.manage')));
grant select, insert on public.suppliers to authenticated;
grant update (name, phone, note, is_active) on public.suppliers to authenticated;

-- ------------------------------------------------- Encaissements de créances
create table public.customer_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  customer_id uuid not null references public.customers(id),
  store_id uuid not null references public.stores(id),
  cash_session_id uuid references public.cash_sessions(id),
  method text not null check (method in ('cash','mtn_momo','orange_money','bank_transfer','cheque')),
  amount numeric(14,2) not null check (amount > 0),
  reference text check (reference is null or length(reference) <= 120),
  note text check (note is null or length(note) <= 300),
  status text not null check (status in ('confirmed','declared','rejected')),
  checked_by uuid references auth.users(id),
  checked_at timestamptz,
  client_id uuid unique,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index customer_payments_customer_idx on public.customer_payments(customer_id);
create index customer_payments_company_idx on public.customer_payments(company_id, created_at desc);
create index customer_payments_session_idx on public.customer_payments(cash_session_id);
create index customer_payments_store_idx on public.customer_payments(store_id);
create index customer_payments_created_by_idx on public.customer_payments(created_by);
create index customer_payments_checked_by_idx on public.customer_payments(checked_by);
alter table public.customer_payments enable row level security;
create policy customer_payments_read on public.customer_payments for select to authenticated
  using ((select public.can_access_store(store_id))
         and ((select public.has_permission(company_id, 'customer.payment')) or (select public.has_permission(company_id, 'sale.view'))));
grant select on public.customer_payments to authenticated;

-- ------------------------------------------------------------------ Dépenses
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id),
  category text not null check (category in ('rent','salaries','transport','utilities','telecom','taxes','supplies',
                                             'maintenance','marketing','bank_fees','purchases','other')),
  description text not null check (length(trim(description)) between 1 and 300),
  amount numeric(14,2) not null check (amount > 0),
  method text not null check (method in ('cash','mtn_momo','orange_money','bank_transfer','cheque')),
  reference text check (reference is null or length(reference) <= 120),
  supplier_id uuid references public.suppliers(id),
  expense_date date not null,
  cash_session_id uuid references public.cash_sessions(id),
  status text not null default 'recorded' check (status in ('recorded','cancelled')),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancel_reason text,
  client_id uuid unique,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index expenses_company_idx on public.expenses(company_id, expense_date desc);
create index expenses_store_idx on public.expenses(store_id);
create index expenses_supplier_idx on public.expenses(supplier_id);
create index expenses_session_idx on public.expenses(cash_session_id);
create index expenses_created_by_idx on public.expenses(created_by);
create index expenses_cancelled_by_idx on public.expenses(cancelled_by);
alter table public.expenses enable row level security;
create policy expenses_read on public.expenses for select to authenticated
  using ((select public.can_access_store(store_id))
         and (created_by = (select auth.uid()) or (select public.has_permission(company_id, 'finance.view'))
              or (select public.has_permission(company_id, 'expense.cancel'))));
grant select on public.expenses to authenticated;

-- ------------------------------------------------------- Solde des clients
create or replace function public.customer_balances(p_company uuid)
returns table (customer_id uuid, credit_total numeric, paid_total numeric, pending_total numeric, balance numeric, last_activity timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_permission(p_company, 'customer.payment') or public.has_permission(p_company, 'sale.view')
          or public.has_permission(p_company, 'customer.manage')) then
    raise exception 'Opération non autorisée.' using errcode = '42501';
  end if;
  return query
  with cr as (
    select s.customer_id, sum(p.amount) as amt, max(s.created_at) as last_at
    from public.sale_payments p join public.sales s on s.id = p.sale_id
    where s.company_id = p_company and p.method = 'credit' and p.status = 'confirmed' and s.status = 'completed'
    group by s.customer_id
  ), pay as (
    select cp.customer_id,
           sum(cp.amount) filter (where cp.status = 'confirmed') as paid,
           sum(cp.amount) filter (where cp.status = 'declared') as pending,
           max(cp.created_at) as last_at
    from public.customer_payments cp where cp.company_id = p_company
    group by cp.customer_id
  )
  select c.id, coalesce(cr.amt, 0), coalesce(pay.paid, 0), coalesce(pay.pending, 0),
         coalesce(cr.amt, 0) - coalesce(pay.paid, 0), greatest(cr.last_at, pay.last_at)
  from public.customers c
  left join cr on cr.customer_id = c.id
  left join pay on pay.customer_id = c.id
  where c.company_id = p_company;
end $$;

-- --------------------------------------------- Encaisser une créance client
create or replace function public.record_customer_payment(
  p_customer uuid, p_store uuid, p_method text, p_amount numeric,
  p_reference text default null, p_note text default null, p_client_id uuid default null)
returns public.customer_payments
language plpgsql security definer set search_path = '' as $$
declare
  v_c public.customers;
  v_p public.customer_payments;
  v_session uuid;
  v_balance numeric;
begin
  if p_client_id is not null then
    select * into v_p from public.customer_payments where client_id = p_client_id;
    if v_p.id is not null then return v_p; end if;
  end if;
  select * into v_c from public.customers where id = p_customer;
  if v_c.id is null or not public.is_company_member(v_c.company_id) then raise exception 'Client introuvable.'; end if;
  if not public.has_permission(v_c.company_id, 'customer.payment') then
    raise exception 'Vous n''avez pas le droit d''encaisser une créance.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_c.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.stores where id = p_store and company_id = v_c.company_id) or not public.can_access_store(p_store) then
    raise exception 'Magasin introuvable.';
  end if;
  if p_method not in ('cash','mtn_momo','orange_money','bank_transfer','cheque') then raise exception 'Moyen de paiement inconnu.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Le montant doit être positif.'; end if;
  if p_method in ('mtn_momo','orange_money') and coalesce(trim(p_reference), '') = '' then
    raise exception 'La référence de la transaction Mobile Money est obligatoire.';
  end if;
  -- Les paiements déclarés (à vérifier) sont déjà réservés sur la dette.
  select balance - pending_total into v_balance from public.customer_balances(v_c.company_id) where customer_id = p_customer;
  if round(p_amount, 2) > round(coalesce(v_balance, 0), 2) then
    raise exception 'Le montant dépasse ce que doit encore le client (% FCFA, paiements à vérifier déduits).', round(coalesce(v_balance, 0), 0);
  end if;
  if p_method = 'cash' then
    select id into v_session from public.cash_sessions where store_id = p_store and user_id = auth.uid() and status = 'open';
    if v_session is null then raise exception 'Ouvrez votre caisse dans ce magasin pour encaisser des espèces.'; end if;
  end if;
  insert into public.customer_payments (company_id, customer_id, store_id, cash_session_id, method, amount, reference, note, status, client_id, created_by)
  values (v_c.company_id, p_customer, p_store, v_session, p_method, round(p_amount, 2), nullif(trim(p_reference), ''),
          nullif(trim(p_note), ''), case when p_method = 'cash' then 'confirmed' else 'declared' end, p_client_id, auth.uid())
  returning * into v_p;
  return v_p;
end $$;

create or replace function public.check_customer_payment(p_payment uuid, p_confirm boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_p public.customer_payments;
begin
  select * into v_p from public.customer_payments where id = p_payment for update;
  if v_p.id is null or not public.can_access_store(v_p.store_id) then raise exception 'Paiement introuvable.'; end if;
  if not public.has_permission(v_p.company_id, 'payment.confirm') then
    raise exception 'Vous n''avez pas le droit de vérifier les paiements.' using errcode = '42501';
  end if;
  if v_p.status <> 'declared' then raise exception 'Ce paiement a déjà été vérifié.'; end if;
  update public.customer_payments set status = case when p_confirm then 'confirmed' else 'rejected' end,
    checked_by = auth.uid(), checked_at = now() where id = p_payment;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v_p.company_id, auth.uid(), case when p_confirm then 'customer_payment.confirm' else 'customer_payment.reject' end,
          'customer_payment', p_payment::text, jsonb_build_object('amount', v_p.amount, 'method', v_p.method));
end $$;

-- ------------------------------------------------------ Enregistrer une dépense
create or replace function public.record_expense(
  p_store uuid, p_category text, p_description text, p_amount numeric, p_method text,
  p_expense_date date default null, p_from_cash boolean default false, p_reference text default null,
  p_supplier uuid default null, p_client_id uuid default null)
returns public.expenses
language plpgsql security definer set search_path = '' as $$
declare
  v_store public.stores;
  v_e public.expenses;
  v_session uuid;
begin
  if p_client_id is not null then
    select * into v_e from public.expenses where client_id = p_client_id;
    if v_e.id is not null then return v_e; end if;
  end if;
  select * into v_store from public.stores where id = p_store;
  if v_store.id is null or not public.can_access_store(p_store) then raise exception 'Magasin introuvable.'; end if;
  if not public.has_permission(v_store.company_id, 'expense.create') then
    raise exception 'Vous n''avez pas le droit d''enregistrer une dépense.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_store.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Le montant doit être positif.'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'Décrivez la dépense.'; end if;
  if p_category not in ('rent','salaries','transport','utilities','telecom','taxes','supplies','maintenance','marketing','bank_fees','purchases','other') then
    raise exception 'Catégorie de dépense inconnue.';
  end if;
  if p_method not in ('cash','mtn_momo','orange_money','bank_transfer','cheque') then raise exception 'Moyen de paiement inconnu.'; end if;
  if coalesce(p_expense_date, (now() at time zone 'Africa/Douala')::date) > (now() at time zone 'Africa/Douala')::date then
    raise exception 'La date de la dépense ne peut pas être dans le futur.';
  end if;
  if p_supplier is not null and not exists (select 1 from public.suppliers where id = p_supplier and company_id = v_store.company_id) then
    raise exception 'Fournisseur introuvable.';
  end if;
  if p_from_cash then
    if p_method <> 'cash' then raise exception 'Seule une dépense en espèces peut sortir du tiroir-caisse.'; end if;
    select id into v_session from public.cash_sessions where store_id = p_store and user_id = auth.uid() and status = 'open';
    if v_session is null then raise exception 'Ouvrez votre caisse dans ce magasin pour payer depuis le tiroir.'; end if;
  end if;
  insert into public.expenses (company_id, store_id, category, description, amount, method, reference, supplier_id,
                               expense_date, cash_session_id, client_id, created_by)
  values (v_store.company_id, p_store, p_category, trim(p_description), round(p_amount, 2), p_method,
          nullif(trim(p_reference), ''), p_supplier,
          coalesce(p_expense_date, (now() at time zone 'Africa/Douala')::date), v_session, p_client_id, auth.uid())
  returning * into v_e;
  return v_e;
end $$;

create or replace function public.cancel_expense(p_expense uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_e public.expenses; v_open boolean;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'Le motif d''annulation est obligatoire.'; end if;
  select * into v_e from public.expenses where id = p_expense for update;
  if v_e.id is null or not public.can_access_store(v_e.store_id) then raise exception 'Dépense introuvable.'; end if;
  if not public.has_permission(v_e.company_id, 'expense.cancel') then
    raise exception 'Vous n''avez pas le droit d''annuler une dépense.' using errcode = '42501';
  end if;
  if not public.company_can_write(v_e.company_id) then
    raise exception 'Abonnement inactif : les opérations sont bloquées, la consultation reste possible.' using errcode = '42501';
  end if;
  if v_e.status <> 'recorded' then raise exception 'Cette dépense est déjà annulée.'; end if;
  if v_e.cash_session_id is not null then
    select status = 'open' into v_open from public.cash_sessions where id = v_e.cash_session_id;
    if not v_open then raise exception 'La caisse de cette dépense est clôturée : enregistrez plutôt une entrée d''espèces avec le motif.'; end if;
  end if;
  update public.expenses set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
  where id = p_expense;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (v_e.company_id, auth.uid(), 'expense.cancel', 'expense', p_expense::text,
          jsonb_build_object('amount', v_e.amount, 'category', v_e.category, 'reason', trim(p_reason)));
end $$;

-- ------------------------------- Résumé de caisse : dépenses et créances encaissées
create or replace function public._cash_summary(p_session uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with s as (select * from public.cash_sessions where id = p_session),
  pay as (
    select p.method, p.status, sum(p.amount) as amount
    from public.sale_payments p join public.sales sa on sa.id = p.sale_id
    where sa.cash_session_id = p_session
    group by p.method, p.status
  ),
  mv as (select type, sum(amount) as amount from public.cash_movements where session_id = p_session group by type),
  ex as (select coalesce(sum(amount), 0) as amount from public.expenses where cash_session_id = p_session and status = 'recorded'),
  dc as (select coalesce(sum(amount), 0) as amount from public.customer_payments where cash_session_id = p_session and method = 'cash' and status = 'confirmed')
  select jsonb_build_object(
    'opening', (select opening_amount from s),
    'cash_sales', coalesce((select sum(amount) from pay where method = 'cash' and status = 'confirmed'), 0),
    'cash_in', coalesce((select amount from mv where type = 'in'), 0),
    'cash_out', coalesce((select amount from mv where type = 'out'), 0),
    'refunds', coalesce((select amount from mv where type = 'refund'), 0),
    'expenses', (select amount from ex),
    'debt_collected', (select amount from dc),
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
      - (select amount from ex)
      + (select amount from dc)
  );
$$;
revoke all on function public._cash_summary(uuid) from public, anon, authenticated;

revoke execute on function public.customer_balances(uuid) from public, anon;
revoke execute on function public.record_customer_payment(uuid, uuid, text, numeric, text, text, uuid) from public, anon;
revoke execute on function public.check_customer_payment(uuid, boolean) from public, anon;
revoke execute on function public.record_expense(uuid, text, text, numeric, text, date, boolean, text, uuid, uuid) from public, anon;
revoke execute on function public.cancel_expense(uuid, text) from public, anon;
grant execute on function public.customer_balances(uuid) to authenticated;
grant execute on function public.record_customer_payment(uuid, uuid, text, numeric, text, text, uuid) to authenticated;
grant execute on function public.check_customer_payment(uuid, boolean) to authenticated;
grant execute on function public.record_expense(uuid, text, text, numeric, text, date, boolean, text, uuid, uuid) to authenticated;
grant execute on function public.cancel_expense(uuid, text) to authenticated;
