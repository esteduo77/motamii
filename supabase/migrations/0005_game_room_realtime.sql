create table if not exists public.motamii_game_room_events (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.motamii_game_rooms(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  event_name text not null check (char_length(event_name) between 1 and 64),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint motamii_game_room_events_payload_size
    check (octet_length(payload::text) <= 16000)
);

create index if not exists motamii_game_room_events_room_created_idx
  on public.motamii_game_room_events (room_id, created_at desc);

alter table public.motamii_game_room_events enable row level security;

drop policy if exists "Room members can read room events" on public.motamii_game_room_events;
create policy "Room members can read room events"
  on public.motamii_game_room_events
  for select to authenticated
  using (private.is_motamii_room_member(room_id));

drop policy if exists "Room members can send events as themselves" on public.motamii_game_room_events;
create policy "Room members can send events as themselves"
  on public.motamii_game_room_events
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and private.is_motamii_room_member(room_id)
  );

grant select, insert on public.motamii_game_room_events to authenticated;
revoke update, delete on public.motamii_game_room_events from authenticated, anon;

do $publication$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'motamii_game_room_events'
  ) then
    alter publication supabase_realtime add table public.motamii_game_room_events;
  end if;
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'motamii_game_room_players'
  ) then
    alter publication supabase_realtime add table public.motamii_game_room_players;
  end if;
end;
$publication$;

comment on table public.motamii_game_room_events is
  'Événements de jeu temps réel. Seuls les membres authentifiés du salon peuvent lire ou envoyer.';
