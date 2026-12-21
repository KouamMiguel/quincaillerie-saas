-- Solution de secours : la clé Anthropic peut être stockée chiffrée dans Supabase Vault (nom : anthropic_api_key).
-- Lecture réservée au rôle service_role (fonction serveur). Jamais accessible aux utilisateurs de l'application.
create or replace function public._ai_api_key()
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'anthropic_api_key' order by created_at desc limit 1;
$$;
revoke execute on function public._ai_api_key() from public, anon, authenticated;
grant execute on function public._ai_api_key() to service_role;
