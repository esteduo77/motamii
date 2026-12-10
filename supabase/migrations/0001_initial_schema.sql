-- Motamii Studio: initial Supabase schema
-- Apply with the Supabase SQL Editor or Supabase CLI.
-- All user-owned rows are protected by Row Level Security.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Mon projet',
  project_type text not null default 'site'
    check (project_type in ('site', 'app', 'game')),
  document jsonb not null default '{"version":1,"blocks":[]}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_owner_updated_idx
  on public.projects(owner_id, updated_at desc);

create table if not exists public.project_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  document jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists project_versions_project_created_idx
  on public.project_versions(project_id, created_at desc);

create table if not exists public.cloud_variables (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 100),
  value jsonb not null default 'null'::jsonb,
  updated_at timestamptz not null default now(),
  unique(project_id, key)
);

create table if not exists public.cloud_records (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  collection text not null check (char_length(collection) between 1 and 100),
  record_key text not null check (char_length(record_key) between 1 and 150),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(project_id, collection, record_key)
);

-- Multiplayer foundation. Room membership and gameplay authorization
-- must be enforced by trusted server-side logic before public launch.
create table if not exists public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  host_id uuid not null references auth.users(id) on delete cascade,
  room_code text not null unique,
  status text not null default 'waiting'
    check (status in ('waiting', 'running', 'closed')),
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_room_players (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default 'Joueur',
  joined_at timestamptz not null default now(),
  primary key(room_id, user_id)
);

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_versions enable row level security;
alter table public.cloud_variables enable row level security;
alter table public.cloud_records enable row level security;
alter table public.game_rooms enable row level security;
alter table public.game_room_players enable row level security;

-- Profiles: a user can read and update their own profile.
create policy "Profiles are readable by their owner"
  on public.profiles for select to authenticated
  using (auth.uid() = id);
create policy "Users can create their own profile"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- Projects: private to their owner by default.
create policy "Owners can read their projects"
  on public.projects for select to authenticated
  using (auth.uid() = owner_id);
create policy "Owners can create projects"
  on public.projects for insert to authenticated
  with check (auth.uid() = owner_id);
create policy "Owners can update their projects"
  on public.projects for update to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Owners can delete their projects"
  on public.projects for delete to authenticated
  using (auth.uid() = owner_id);

-- Child records inherit ownership through the parent project.
create policy "Project owners manage versions"
  on public.project_versions for all to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = auth.uid()
  ))
  with check (
    created_by = auth.uid() and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "Project owners manage cloud variables"
  on public.cloud_variables for all to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = auth.uid()
  ));

create policy "Project owners manage cloud records"
  on public.cloud_records for all to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = auth.uid()
  ));

create policy "Project owners manage game rooms"
  on public.game_rooms for all to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = auth.uid()
  ))
  with check (
    host_id = auth.uid() and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "Room hosts manage player rows"
  on public.game_room_players for all to authenticated
  using (exists (
    select 1 from public.game_rooms r
    join public.projects p on p.id = r.project_id
    where r.id = room_id and p.owner_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.game_rooms r
    join public.projects p on p.id = r.project_id
    where r.id = room_id and p.owner_id = auth.uid()
  ));

-- No public policies are created. Public sharing and multiplayer access
-- require a separate, explicit permission model before enabling them.
