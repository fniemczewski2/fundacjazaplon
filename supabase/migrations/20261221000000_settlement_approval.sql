-- Zatwierdzanie rozliczeń: ustawienia (zatwierdzaj automatycznie, adresy powiadomień), projekty z osobami
-- zatwierdzającymi oraz dane o przebiegu zatwierdzania w tabeli settlements.
-- Uruchom po 20261113_staff_roles.sql. Dostęp do nowych tabel wyłącznie przez API (klucz service_role).

create table if not exists public.settlement_settings (
  id           integer primary key check (id = 1),
  auto_approve boolean not null default true,
  notify_emails text[] not null default '{}',
  updated_at   timestamptz not null default now(),
  updated_by   text
);
alter table public.settlement_settings enable row level security;
revoke all on table public.settlement_settings from anon, authenticated;
-- Domyślnie zachowanie bez zmian: zatwierdzanie automatyczne, bez adresów powiadomień.
insert into public.settlement_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.settlement_projects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 2 and 120),
  -- Nazwa znormalizowana (bez wielkości liter, polskich znaków i nadmiarowych spacji), liczona w aplikacji.
  name_key   text not null unique check (char_length(name_key) between 2 and 120),
  approvers  text[] not null default '{}' check (cardinality(approvers) <= 10),
  created_at timestamptz not null default now()
);
alter table public.settlement_projects enable row level security;
revoke all on table public.settlement_projects from anon, authenticated;

-- Nowy status: wniosek czeka na osobę zatwierdzającą projektu.
do $$
declare
  c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.settlements'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%status%'
  loop
    execute format('alter table public.settlements drop constraint %I', c);
  end loop;
end $$;

alter table public.settlements
  add constraint settlements_status_check
  check (status in ('awaiting_approval', 'new', 'accepted', 'paid', 'rejected'));

alter table public.settlements
  add column if not exists project_name text,
  add column if not exists project_id uuid references public.settlement_projects (id) on delete set null,
  -- Migawka osób zatwierdzających z chwili złożenia wniosku (późniejsza zmiana ustawień jej nie zmienia).
  add column if not exists approvers text[],
  add column if not exists approval_expires_at timestamptz,
  add column if not exists approval_reminded_at timestamptz,
  add column if not exists approval_mail_error text,
  add column if not exists approved_by text,
  add column if not exists approved_at timestamptz,
  add column if not exists approval_note text,
  add column if not exists staff_notified_at timestamptz,
  add column if not exists staff_notify_error text;

alter table public.settlements drop constraint if exists settlements_approval_len;
alter table public.settlements add constraint settlements_approval_len check (
  (project_name is null or char_length(project_name) <= 120)
  and (approval_note is null or char_length(approval_note) <= 1000)
  and (approval_mail_error is null or char_length(approval_mail_error) <= 300)
  and (staff_notify_error is null or char_length(staff_notify_error) <= 300)
);

create index if not exists settlements_awaiting_idx
  on public.settlements (created_at)
  where status = 'awaiting_approval';
