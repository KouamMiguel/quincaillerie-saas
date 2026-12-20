-- Droits explicites sur les tables (les règles RLS filtrent ensuite les lignes).
-- TRUNCATE / TRIGGER / REFERENCES retirés : TRUNCATE contourne la RLS.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

grant select on public.plans to anon, authenticated;
grant insert, update, delete on public.plans to authenticated;

grant select on public.platform_admins to authenticated;

grant select, insert, update on public.platform_settings to authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

grant select on public.companies to authenticated;

grant select, insert on public.stores to authenticated;
grant update (name, city, address, phone, is_active) on public.stores to authenticated;

grant select on public.company_members to authenticated;
grant select on public.role_permissions to authenticated;
grant select on public.subscriptions to authenticated;
grant select on public.subscription_payments to authenticated;
grant select on public.subscription_events to authenticated;
grant select on public.audit_log to authenticated;
