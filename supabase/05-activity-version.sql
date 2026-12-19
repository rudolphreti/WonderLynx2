-- Detect concurrent writes without sending descriptions or notes in URL filters.
begin;
set local lock_timeout = '4s';
alter table public.wl_activities add column if not exists edit_version bigint not null default 0;

create or replace function public.wl_bump_activity_version()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.edit_version := old.edit_version + 1;
  return new;
end
$$;
revoke execute on function public.wl_bump_activity_version() from public, anon, authenticated;

create or replace trigger wl_bump_activity_version
before update on public.wl_activities
for each row execute function public.wl_bump_activity_version();
notify pgrst, 'reload schema';
commit;
