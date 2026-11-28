create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  google_refresh_token text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Refresh tokens are server credentials. Do not expose this table through the
-- client-facing Supabase API; server code uses the service-role key instead.
revoke all on table public.profiles from anon, authenticated;
grant all on table public.profiles to service_role;
