-- Grades are a separate set of school years. Keep the existing RLS and version trigger.
begin;
set local lock_timeout = '4s';
alter table public.wl_activities add column if not exists grades smallint[] not null default '{}'
  check (grades <@ array[1,2,3,4]::smallint[] and cardinality(grades) <= 4);

-- Preserve the order of the remaining keywords and any existing grade assignments.
update public.wl_activities as activity
set grades = array(
      select n::smallint from generate_series(1,4) as n
      where n = any(activity.grades) or (n || '. Klasse') = any(activity.tags)
      order by n
    ),
    tags = array(
      select tag from unnest(activity.tags) with ordinality as item(tag, position)
      where tag not in ('1. Klasse','2. Klasse','3. Klasse','4. Klasse')
      order by position
    )
where tags && array['1. Klasse','2. Klasse','3. Klasse','4. Klasse'];

-- An old editor must not put grade labels back into the keywords.
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.wl_activities'::regclass
                 and conname = 'wl_tags_without_grades') then
    alter table public.wl_activities add constraint wl_tags_without_grades
      check (not tags && array['1. Klasse','2. Klasse','3. Klasse','4. Klasse']);
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
