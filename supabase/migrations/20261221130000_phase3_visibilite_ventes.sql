-- Un vendeur sans le droit « sale.view » ne voit que ses propres ventes.
drop policy sales_read on public.sales;
create policy sales_read on public.sales for select to authenticated
  using ((select public.can_access_store(store_id))
         and (seller_id = (select auth.uid()) or (select public.has_permission(company_id, 'sale.view'))));

drop policy sale_items_read on public.sale_items;
create policy sale_items_read on public.sale_items for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id
                 and (select public.can_access_store(s.store_id))
                 and (s.seller_id = (select auth.uid()) or (select public.has_permission(s.company_id, 'sale.view')))));

drop policy sale_payments_read on public.sale_payments;
create policy sale_payments_read on public.sale_payments for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id
                 and (select public.can_access_store(s.store_id))
                 and (s.seller_id = (select auth.uid()) or (select public.has_permission(s.company_id, 'sale.view')))));
