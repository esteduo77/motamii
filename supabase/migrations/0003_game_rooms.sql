create table if not exists public.motamii_game_rooms (
  id uuid primary key default gen_random_uuid(),
  app_id text not null check (char_length(app_id) between 1 and 120),
  room_name text not null default 'Salon de jeu' check (char_length(room_name) between 1 and 80),
  owner_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'running', 'closed')),
  max_players integer not null default 8 check (max_players between 2 and 16),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists motamii_game_rooms_owner_idx
  on public.motamii_game_rooms (owner_id, created_at desc);

create table if not exists public.motamii_game_room_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.motamii_game_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  player_role text not null default 'player' check (player_role in ('owner', 'player')),
  joined_at timestamptz not null default now(),
  constraint motamii_game_room_players_unique unique (room_id, user_id)
);

create index if not exists motamii_game_room_players_user_idx
  on public.motamii_game_room_players (user_id, joined_at desc);

alter table public.motamii_game_rooms enable row level security;
alter table public.motamii_game_room_players enable row level security;

-- Keep authorization helpers outside exposed schemas and avoid recursive RLS policies.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.is_motamii_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $
  select (select auth.uid()) is not null
    and exists (
      select 1 from public.motamii_game_room_players p
      where p.room_id = p_room_id and p.user_id = (select auth.uid())
    );
$;

create or replace function private.is_motamii_room_owner(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $
  select (select auth.uid()) is not null
    and exists (
      select 1 from public.motamii_game_rooms r
      where r.id = p_room_id and r.owner_id = (select auth.uid())
    );
$;

revoke all on function private.is_motamii_room_member(uuid) from public, anon;
revoke all on function private.is_motamii_room_owner(uuid) from public, anon;
grant execute on function private.is_motamii_room_member(uuid) to authenticated;
grant execute on function private.is_motamii_room_owner(uuid) to authenticated;

drop policy if exists "Room members can read their rooms" on public.motamii_game_rooms;
create policy "Room members can read their rooms"
  on public.motamii_game_rooms
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or private.is_motamii_room_member(id)
  );

drop policy if exists "Users can create their own game rooms" on public.motamii_game_rooms;
create policy "Users can create their own game rooms"
  on public.motamii_game_rooms
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "Room owners can update their rooms" on public.motamii_game_rooms;
create policy "Room owners can update their rooms"
  on public.motamii_game_rooms
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "Room owners can delete their rooms" on public.motamii_game_rooms;
create policy "Room owners can delete their rooms"
  on public.motamii_game_rooms
  for delete to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Room participants can read the player list" on public.motamii_game_room_players;
create policy "Room participants can read the player list"
  on public.motamii_game_room_players
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_motamii_room_owner(room_id)
    or private.is_motamii_room_member(room_id)
  );

drop policy if exists "Room owners can add participants" on public.motamii_game_room_players;
create policy "Room owners can add participants"
  on public.motamii_game_room_players
  for insert to authenticated
  with check (private.is_motamii_room_owner(room_id));

drop policy if exists "Participants can leave and owners can remove them" on public.motamii_game_room_players;
create policy "Participants can leave and owners can remove them"
  on public.motamii_game_room_players
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_motamii_room_owner(room_id)
  );

create or replace function public.motamii_add_room_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.motamii_game_room_players (room_id, user_id, player_role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

drop trigger if exists motamii_add_room_owner_after_insert on public.motamii_game_rooms;
create trigger motamii_add_room_owner_after_insert
  after insert on public.motamii_game_rooms
  for each row execute function public.motamii_add_room_owner();

grant select, insert, update, delete on public.motamii_game_rooms to authenticated;
grant select, insert, delete on public.motamii_game_room_players to authenticated;

comment on table public.motamii_game_rooms is
  'Salons de jeu Motamii. Aucun projet de l’éditeur n’est enregistré ici.';
comment on table public.motamii_game_room_players is
  'Participants des salons de jeu. Les accès sont limités aux membres et au propriétaire.';
