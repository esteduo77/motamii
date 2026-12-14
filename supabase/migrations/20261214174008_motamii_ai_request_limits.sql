create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.motamii_ai_request_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  window_kind text not null check (window_kind in ('minute', 'day')),
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (user_id, window_kind, window_start)
);

alter table private.motamii_ai_request_limits enable row level security;
revoke all on private.motamii_ai_request_limits from public, anon, authenticated;

create or replace function private.motamii_consume_ai_quota()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  minute_count integer;
  daily_count integer;
  minute_start timestamptz := date_trunc('minute', now());
  day_start timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
begin
  if current_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  insert into private.motamii_ai_request_limits(user_id, window_kind, window_start, request_count)
  values (current_user_id, 'day', day_start, 1)
  on conflict (user_id, window_kind, window_start)
  do update set request_count = private.motamii_ai_request_limits.request_count + 1
  returning request_count into daily_count;

  insert into private.motamii_ai_request_limits(user_id, window_kind, window_start, request_count)
  values (current_user_id, 'minute', minute_start, 1)
  on conflict (user_id, window_kind, window_start)
  do update set request_count = private.motamii_ai_request_limits.request_count + 1
  returning request_count into minute_count;

  delete from private.motamii_ai_request_limits
  where window_start < now() - interval '3 days';

  return jsonb_build_object(
    'allowed', minute_count <= 5 and daily_count <= 30,
    'minute_count', minute_count,
    'daily_count', daily_count
  );
end;
$$;

grant usage on schema private to authenticated;
revoke all on function private.motamii_consume_ai_quota() from public, anon;
grant execute on function private.motamii_consume_ai_quota() to authenticated;

create or replace function public.motamii_consume_ai_quota()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.motamii_consume_ai_quota();
$$;

revoke all on function public.motamii_consume_ai_quota() from public, anon;
grant execute on function public.motamii_consume_ai_quota() to authenticated;
