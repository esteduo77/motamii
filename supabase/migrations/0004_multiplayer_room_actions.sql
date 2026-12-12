alter table public.motamii_game_rooms
  add column if not exists room_code text;

create unique index if not exists motamii_game_rooms_room_code_uidx
  on public.motamii_game_rooms (room_code)
  where room_code is not null;

create or replace function public.motamii_create_game_room(
  p_app_id text,
  p_room_name text default 'Salon de jeu',
  p_max_players integer default 8
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user_id uuid := auth.uid();
  v_room public.motamii_game_rooms;
  v_code text;
begin
  if v_user_id is null then
    raise exception 'Connexion requise pour créer un salon.';
  end if;
  if p_app_id is null or char_length(btrim(p_app_id)) not between 1 and 120 then
    raise exception 'Identifiant d’application invalide.';
  end if;
  if p_room_name is null or char_length(btrim(p_room_name)) not between 1 and 80 then
    raise exception 'Nom de salon invalide.';
  end if;
  if p_max_players is null or p_max_players not between 2 and 16 then
    raise exception 'Le salon doit accepter entre 2 et 16 joueurs.';
  end if;

  loop
    v_code := upper(encode(gen_random_bytes(5), 'hex'));
    exit when not exists (
      select 1 from public.motamii_game_rooms r where r.room_code = v_code
    );
  end loop;

  insert into public.motamii_game_rooms (app_id, room_name, owner_id, max_players, room_code)
  values (btrim(p_app_id), btrim(p_room_name), v_user_id, p_max_players, v_code)
  returning * into v_room;

  insert into public.motamii_game_room_players (room_id, user_id, player_role)
  values (v_room.id, v_user_id, 'owner');

  return jsonb_build_object(
    'room_id', v_room.id,
    'room_code', v_room.room_code,
    'room_name', v_room.room_name,
    'app_id', v_room.app_id,
    'status', v_room.status,
    'max_players', v_room.max_players
  );
end;
$fn$;

create or replace function public.motamii_join_game_room(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user_id uuid := auth.uid();
  v_room public.motamii_game_rooms;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Connexion requise pour rejoindre un salon.';
  end if;
  if p_room_code is null or char_length(btrim(p_room_code)) not between 6 and 20 then
    raise exception 'Code de salon invalide.';
  end if;

  select * into v_room
  from public.motamii_game_rooms r
  where r.room_code = upper(btrim(p_room_code))
    and r.status = 'waiting'
  for update;

  if not found then
    raise exception 'Salon introuvable ou déjà fermé.';
  end if;

  if exists (
    select 1 from public.motamii_game_room_players p
    where p.room_id = v_room.id and p.user_id = v_user_id
  ) then
    return jsonb_build_object('room_id', v_room.id, 'room_code', v_room.room_code, 'status', 'already-joined');
  end if;

  select count(*) into v_count
  from public.motamii_game_room_players p
  where p.room_id = v_room.id;

  if v_count >= v_room.max_players then
    raise exception 'Ce salon est complet.';
  end if;

  insert into public.motamii_game_room_players (room_id, user_id, player_role)
  values (v_room.id, v_user_id, 'player');

  return jsonb_build_object(
    'room_id', v_room.id,
    'room_code', v_room.room_code,
    'room_name', v_room.room_name,
    'app_id', v_room.app_id,
    'status', 'joined'
  );
end;
$fn$;

create or replace function public.motamii_leave_game_room(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user_id uuid := auth.uid();
  v_room public.motamii_game_rooms;
begin
  if v_user_id is null then
    raise exception 'Connexion requise pour quitter un salon.';
  end if;
  if p_room_id is null then
    raise exception 'Identifiant de salon manquant.';
  end if;

  select * into v_room
  from public.motamii_game_rooms r
  where r.id = p_room_id
  for update;

  if not found then
    raise exception 'Salon introuvable.';
  end if;

  if v_room.owner_id = v_user_id then
    update public.motamii_game_rooms
    set status = 'closed', updated_at = now()
    where id = p_room_id;
    delete from public.motamii_game_room_players
    where room_id = p_room_id;
    return jsonb_build_object('status', 'closed');
  end if;

  delete from public.motamii_game_room_players
  where room_id = p_room_id and user_id = v_user_id;

  if not found then
    raise exception 'Tu ne fais pas partie de ce salon.';
  end if;

  return jsonb_build_object('status', 'left');
end;
$fn$;

revoke all on function public.motamii_create_game_room(text, text, integer) from public, anon;
revoke all on function public.motamii_join_game_room(text) from public, anon;
revoke all on function public.motamii_leave_game_room(uuid) from public, anon;
grant execute on function public.motamii_create_game_room(text, text, integer) to authenticated;
grant execute on function public.motamii_join_game_room(text) to authenticated;
grant execute on function public.motamii_leave_game_room(uuid) to authenticated;

comment on column public.motamii_game_rooms.room_code is
  'Code d’invitation aléatoire communiqué aux joueurs pour rejoindre un salon en attente.';
