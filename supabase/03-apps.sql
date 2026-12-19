-- Schema for the app library. Data and personal notes are imported separately.
alter table public.wl_activities add column if not exists app_ids uuid[] not null default '{}';

create table if not exists public.wl_apps (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  label text not null check (length(btrim(label)) between 1 and 80),
  url text check (length(url) <= 2048 and url ~* '^https://[a-z0-9.-]+([/?#][^[:space:]]*)?$'),
  status text not null default 'idea' check (status in ('idea','review','active')),
  revision integer not null default 0,
  check (status <> 'active' or url is not null)
);
alter table public.wl_apps enable row level security;
revoke all on public.wl_apps from public, anon, authenticated;
grant select on public.wl_apps to anon, authenticated;
grant insert (name,label,url,status), update (name,label,url,status,revision)
  on public.wl_apps to authenticated;

do $policies$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='wl_apps' and policyname='wl_apps_read') then
    create policy wl_apps_read on public.wl_apps for select to anon, authenticated
      using (status = 'active' and exists (
        select 1 from public.wl_activities a
        where a.visibility = 'published' and wl_apps.id = any(a.app_ids)
      ));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='wl_apps' and policyname='wl_apps_edit') then
    create policy wl_apps_edit on public.wl_apps for all to authenticated
      using ((select exists (select 1 from public.wl_admins where user_id = auth.uid())))
      with check ((select exists (select 1 from public.wl_admins where user_id = auth.uid())));
  end if;
end
$policies$;
notify pgrst, 'reload schema';
