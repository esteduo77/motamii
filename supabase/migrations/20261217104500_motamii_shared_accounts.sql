-- Motamii shared account foundation
-- One Supabase Auth user is the canonical identity across Motamii platforms.
-- Additive migration: keeps existing auth.users. Drive data in another Supabase project is not migrated here.

create table if not exists public.motamii_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  share_code uuid not null unique default gen_random_uuid(),
  display_name text,
  avatar_url text,
  locale text not null default 'fr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.motamii_profiles
  add column if not exists share_code uuid not null default gen_random_uuid(),
  add column if not exists display_name text,
  add column if not exists avatar_url text,
  add column if not exists locale text not null default 'fr',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists motamii_profiles_share_code_uidx
  on public.motamii_profiles (share_code);

alter table public.motamii_profiles enable row level security;
alter table public.motamii_profiles force row level security;

drop policy if exists "Users can read their own Motamii profile"
  on public.motamii_profiles;
create policy "Users can read their own Motamii profile"
  on public.motamii_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own Motamii profile"
  on public.motamii_profiles;
create policy "Users can update their own Motamii profile"
  on public.motamii_profiles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.motamii_profiles from anon, authenticated;
grant select on table public.motamii_profiles to authenticated;
grant update (display_name, avatar_url, locale)
  on table public.motamii_profiles to authenticated;

create or replace function public.motamii_create_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.motamii_profiles (user_id, display_name)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), '')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.motamii_create_profile()
  from public, anon, authenticated;

drop trigger if exists motamii_auth_profile on auth.users;
create trigger motamii_auth_profile
  after insert on auth.users
  for each row execute function public.motamii_create_profile();

-- Backfill profiles for accounts that existed before this migration.
insert into public.motamii_profiles (user_id, display_name)
select
  id,
  nullif(btrim(raw_user_meta_data ->> 'display_name'), '')
from auth.users
on conflict (user_id) do nothing;

create or replace function public.motamii_touch_profile_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.motamii_touch_profile_updated_at()
  from public, anon, authenticated;

drop trigger if exists motamii_profiles_updated_at
  on public.motamii_profiles;
create trigger motamii_profiles_updated_at
  before update on public.motamii_profiles
  for each row execute function public.motamii_touch_profile_updated_at();

comment on table public.motamii_profiles is
  'Shared Motamii account profile. Identity is auth.users.id; never use profile metadata for authorization.';
