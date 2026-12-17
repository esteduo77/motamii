-- Harden existing World synchronization trigger functions.
-- These functions are invoked by database triggers; application roles do not
-- need direct EXECUTE permission to make the triggers run.
-- Fully qualify objects and use an empty search_path to prevent object shadowing.

create or replace function public.motamii_sync_world_island_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.motamii_world_island_directory
    (owner_id, nickname, latitude, longitude, updated_at)
  values (
    new.user_id,
    coalesce(
      nullif(
        left(
          btrim((
            select u.raw_user_meta_data ->> 'nickname'
            from auth.users as u
            where u.id = new.user_id
          )),
          24
        ),
        ''
      ),
      'Joueur Motamii'
    ),
    new.latitude,
    new.longitude,
    new.updated_at
  )
  on conflict (owner_id) do update
    set nickname = excluded.nickname,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        updated_at = excluded.updated_at;

  return new;
end;
$$;

revoke all on function public.motamii_sync_world_island_location()
  from public, anon, authenticated;

create or replace function public.motamii_sync_world_island_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.motamii_world_island_directory
  set display_name = coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'nickname'), ''),
    'Joueur Motamii'
  )
  where owner_id = new.id;

  return new;
end;
$$;

revoke all on function public.motamii_sync_world_island_profile()
  from public, anon, authenticated;
