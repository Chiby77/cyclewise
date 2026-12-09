-- CycleWise database schema for Supabase.
-- Safe to run more than once: it creates missing tables/columns and policies.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  goal text default 'Track My Cycle',
  period_length integer default 5,
  cycle_length integer default 28,
  luteal_phase integer default 14,
  measurement_system text default 'SI',
  app_lock_enabled boolean default false,
  updated_at timestamptz default now()
);

-- v2 columns (CycleWise 2.0)
alter table public.profiles add column if not exists pregnancy_lmp date;
alter table public.profiles add column if not exists onboarded boolean default false;
alter table public.profiles add column if not exists water_goal_ml integer default 2000;

create table if not exists public.daily_logs (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  flow text,
  symptoms jsonb default '[]'::jsonb,
  moods jsonb default '[]'::jsonb,
  sex_activity jsonb default '[]'::jsonb,
  physical_activity jsonb default '[]'::jsonb,
  other_factors jsonb default '[]'::jsonb,
  discharge text,
  digestion jsonb default '[]'::jsonb,
  tests jsonb,
  weight real,
  temperature real,
  sleep_minutes integer,
  water_ml integer,
  note text,
  updated_at timestamptz default now(),
  constraint daily_logs_user_id_log_date_key unique (user_id, log_date)
);

-- Older projects created `tests` as text and had no (user_id, log_date) uniqueness.
do $$
begin
  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'daily_logs' and column_name = 'tests') = 'text' then
    alter table public.daily_logs
      alter column tests type jsonb using (case when tests is null or tests = '' then null else tests::jsonb end);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'daily_logs_user_id_log_date_key') then
    alter table public.daily_logs add constraint daily_logs_user_id_log_date_key unique (user_id, log_date);
  end if;
end $$;

create index if not exists daily_logs_user_updated on public.daily_logs (user_id, updated_at);

alter table public.profiles enable row level security;
alter table public.daily_logs enable row level security;

drop policy if exists "profiles are private" on public.profiles;
create policy "profiles are private" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "logs are private" on public.daily_logs;
create policy "logs are private" on public.daily_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
