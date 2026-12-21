-- Beta narzędzi: główny wyłącznik, lista wyłączonych narzędzi i lista osób z dostępem.
-- Tabele są dostępne wyłącznie dla funkcji serwerowej (klucz service_role omija RLS).
-- RLS jest włączone bez żadnych polityk, a uprawnienia anon i authenticated są odebrane.

create table if not exists public.tools_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  disabled_tools text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into public.tools_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.tools_access (
  email text primary key check (email = lower(email) and length(email) <= 254),
  added_by text,
  added_at timestamptz not null default now()
);

alter table public.tools_settings enable row level security;
alter table public.tools_access enable row level security;

revoke all on public.tools_settings from anon, authenticated;
revoke all on public.tools_access from anon, authenticated;
