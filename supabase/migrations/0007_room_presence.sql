-- Private Realtime channels: only authenticated members of a room can subscribe
-- or publish presence/broadcast messages on that room's channel.
drop policy if exists "Room members can receive private realtime presence" on realtime.messages;
create policy "Room members can receive private realtime presence"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.topic() like 'motamii-room:%'
    and split_part(realtime.topic(), ':', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.is_motamii_room_member(split_part(realtime.topic(), ':', 2)::uuid)
  );

drop policy if exists "Room members can publish private realtime presence" on realtime.messages;
create policy "Room members can publish private realtime presence"
  on realtime.messages
  for insert
  to authenticated
  with check (
    realtime.topic() like 'motamii-room:%'
    and split_part(realtime.topic(), ':', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.is_motamii_room_member(split_part(realtime.topic(), ':', 2)::uuid)
  );
