-- Phase 8 : revue de performance (conseiller Supabase) — index des clés étrangères non couvertes.
create index if not exists ai_analyses_created_by_idx on public.ai_analyses(created_by);
create index if not exists ai_analyses_store_idx on public.ai_analyses(store_id);
create index if not exists company_invitations_accepted_by_idx on public.company_invitations(accepted_by);
create index if not exists company_invitations_invited_by_idx on public.company_invitations(invited_by);
