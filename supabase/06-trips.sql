-- Optional planning information. Keep the existing visibility rules and edit_version trigger.
begin;
set local lock_timeout = '4s';
alter table public.wl_activities add column if not exists trip jsonb
  check (trip is null or (
    jsonb_typeof(trip) = 'object'
    and (not trip ? 'cost' or trip->>'cost' in ('free','paid','variable'))
    and (not trip ? 'km' or (jsonb_typeof(trip->'km') = 'number' and (trip->>'km')::numeric >= 0))
    and (not trip ? 'transfers' or (trip->>'transfers') ~ '^[0-9]+$')
    and (not trip ? 'max' or (trip->>'max') ~ '^[0-9]+$')
    and (not trip ? 'min' or (trip ? 'max' and (trip->>'min') ~ '^[0-9]+$'
      and (trip->>'min')::int <= (trip->>'max')::int))
  ));
notify pgrst, 'reload schema';
commit;
