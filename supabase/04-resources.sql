-- Schema only. Never bundle the private file inventory with the site.
create table if not exists public.wl_drive_resources (
  drive_id text primary key check (drive_id ~ '^[A-Za-z0-9_-]{10,180}$'),
  activity_id uuid references public.wl_activities(id) on delete set null,
  label text not null check (length(btrim(label)) > 0),
  folder text not null,
  kind text not null,
  caption text not null,
  position integer not null,
  revision integer not null default 0
);
create index if not exists wl_drive_resources_by_activity on public.wl_drive_resources(activity_id);
alter table public.wl_drive_resources enable row level security;
revoke all on public.wl_drive_resources from public, anon, authenticated;
grant select, update (activity_id, revision) on public.wl_drive_resources to authenticated;
drop policy if exists wl_resources_admin on public.wl_drive_resources;
create policy wl_resources_admin on public.wl_drive_resources for all to authenticated
  using ((select exists (select 1 from public.wl_admins where user_id = auth.uid())))
  with check ((select exists (select 1 from public.wl_admins where user_id = auth.uid())));
notify pgrst, 'reload schema';
