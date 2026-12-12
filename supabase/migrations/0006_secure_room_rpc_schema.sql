-- Keep privileged room RPC implementations outside exposed API schemas.
alter function public.motamii_create_game_room(text, text, integer) set schema private;
alter function public.motamii_join_game_room(text) set schema private;
alter function public.motamii_leave_game_room(uuid) set schema private;

alter function private.motamii_create_game_room(text, text, integer) set search_path = '';
alter function private.motamii_join_game_room(text) set search_path = '';
alter function private.motamii_leave_game_room(uuid) set search_path = '';

revoke all on function private.motamii_create_game_room(text, text, integer) from public, anon;
revoke all on function private.motamii_join_game_room(text) from public, anon;
revoke all on function private.motamii_leave_game_room(uuid) from public, anon;
grant execute on function private.motamii_create_game_room(text, text, integer) to authenticated;
grant execute on function private.motamii_join_game_room(text) to authenticated;
grant execute on function private.motamii_leave_game_room(uuid) to authenticated;

create or replace function public.motamii_create_game_room(
  p_app_id text,
  p_room_name text default 'Salon de jeu',
  p_max_players integer default 8
)
returns jsonb
language sql
security invoker
set search_path = ''
as 'select private.motamii_create_game_room($1, $2, $3)';

create or replace function public.motamii_join_game_room(p_room_code text)
returns jsonb
language sql
security invoker
set search_path = ''
as 'select private.motamii_join_game_room($1)';

create or replace function public.motamii_leave_game_room(p_room_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as 'select private.motamii_leave_game_room($1)';

revoke all on function public.motamii_create_game_room(text, text, integer) from public, anon;
revoke all on function public.motamii_join_game_room(text) from public, anon;
revoke all on function public.motamii_leave_game_room(uuid) from public, anon;
grant execute on function public.motamii_create_game_room(text, text, integer) to authenticated;
grant execute on function public.motamii_join_game_room(text) to authenticated;
grant execute on function public.motamii_leave_game_room(uuid) to authenticated;

comment on schema private is 'Helpers et fonctions privilégiées Motamii non exposés par la Data API.';
