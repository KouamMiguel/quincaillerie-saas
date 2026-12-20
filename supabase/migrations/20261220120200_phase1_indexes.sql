-- Index sur les clés étrangères signalées par l'outil d'analyse Supabase
create index if not exists audit_log_actor_idx on public.audit_log(actor_id);
create index if not exists platform_settings_updated_by_idx on public.platform_settings(updated_by);
create index if not exists subscription_events_actor_idx on public.subscription_events(actor_id);
create index if not exists subscription_payments_plan_idx on public.subscription_payments(plan_id);
create index if not exists subscription_payments_recorded_by_idx on public.subscription_payments(recorded_by);
