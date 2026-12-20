-- Split the Austrian primary-school curriculum and seasons from free keywords.
-- NULL marks rows that predate this migration. An editor's later empty selection is final.
begin;
set local lock_timeout = '4s';
alter table public.wl_activities
  add column if not exists seasons text[] check (seasons <@ array['Frühling', 'Sommer', 'Herbst', 'Winter']),
  add column if not exists subjects text[] check (subjects <@ array[
    'Deutsch', 'Mathematik', 'Sachunterricht', 'Lebende Fremdsprache',
    'Musik', 'Kunst und Gestaltung', 'Technik und Design', 'Bewegung und Sport',
    'Religion', 'Verkehrs- und Mobilitätsbildung'
  ]);

-- In addition to existing labels, link the learning task on each reviewed card
-- by its stable reference. More specific keywords such as Physik stay searchable.
with curriculum(position, subject, labels, refs) as (
  values
    (1, 'Deutsch', array['Deutsch'], array[
      'WL-005', 'WL-011', 'WL-013', 'WL-016', 'WL-028', 'WL-029', 'WL-031', 'WL-033', 'WL-036', 'WL-037',
      'WL-044', 'WL-049', 'WL-050', 'WL-052', 'WL-054', 'WL-056', 'WL-061', 'WL-067', 'WL-086', 'WL-088',
      'WL-090', 'WL-091', 'WL-097', 'WL-100', 'WL-106', 'WL-109', 'WL-121', 'WL-123', 'WL-127', 'WL-144',
      'WL-150', 'WL-154', 'WL-162', 'WL-169', 'WL-202'
    ]),
    (2, 'Mathematik', array['Mathematik', 'Mathe'], array[
      'WL-001', 'WL-005', 'WL-017', 'WL-041', 'WL-042', 'WL-082', 'WL-093', 'WL-099', 'WL-116', 'WL-132',
      'WL-147', 'WL-158', 'WL-167', 'WL-200'
    ]),
    (3, 'Sachunterricht', array['Sachunterricht'], array[
      'WL-003', 'WL-004', 'WL-006', 'WL-007', 'WL-010', 'WL-012', 'WL-018', 'WL-019', 'WL-020', 'WL-022',
      'WL-023', 'WL-024', 'WL-028', 'WL-031', 'WL-034', 'WL-036', 'WL-038', 'WL-039', 'WL-041', 'WL-042',
      'WL-043', 'WL-044', 'WL-045', 'WL-047', 'WL-049', 'WL-051', 'WL-057', 'WL-064', 'WL-065', 'WL-068',
      'WL-070', 'WL-074', 'WL-075', 'WL-076', 'WL-077', 'WL-082', 'WL-084', 'WL-086', 'WL-089', 'WL-097',
      'WL-104', 'WL-105', 'WL-106', 'WL-108', 'WL-109', 'WL-110', 'WL-112', 'WL-115', 'WL-116', 'WL-117',
      'WL-118', 'WL-119', 'WL-124', 'WL-127', 'WL-128', 'WL-129', 'WL-138', 'WL-139', 'WL-140', 'WL-141',
      'WL-142', 'WL-143', 'WL-144', 'WL-145', 'WL-146', 'WL-147', 'WL-148', 'WL-149', 'WL-151', 'WL-152',
      'WL-153', 'WL-156', 'WL-157', 'WL-158', 'WL-159', 'WL-160', 'WL-163', 'WL-164', 'WL-165', 'WL-166',
      'WL-167', 'WL-168', 'WL-169', 'WL-170', 'WL-171', 'WL-172', 'WL-173', 'WL-174', 'WL-175', 'WL-176',
      'WL-177', 'WL-178', 'WL-179', 'WL-180', 'WL-181', 'WL-182', 'WL-183', 'WL-184', 'WL-186', 'WL-188',
      'WL-189', 'WL-191', 'WL-192', 'WL-193', 'WL-194', 'WL-195', 'WL-196', 'WL-197', 'WL-198', 'WL-199',
      'WL-200', 'WL-201', 'WL-203', 'WL-204', 'WL-205'
    ]),
    (4, 'Lebende Fremdsprache', array['Lebende Fremdsprache', 'Englisch'], array[
      'WL-043', 'WL-067'
    ]),
    (5, 'Musik', array['Musik'], array[
      'WL-098'
    ]),
    (6, 'Kunst und Gestaltung', array['Kunst und Gestaltung', 'Kunst', 'Bildnerische Erziehung'], array[
      'WL-007', 'WL-016', 'WL-017', 'WL-020', 'WL-021', 'WL-037', 'WL-045', 'WL-051', 'WL-055', 'WL-056',
      'WL-059', 'WL-077', 'WL-094', 'WL-096', 'WL-098', 'WL-105', 'WL-107', 'WL-110', 'WL-111', 'WL-120',
      'WL-121', 'WL-126', 'WL-130', 'WL-131', 'WL-133', 'WL-136', 'WL-137', 'WL-146', 'WL-157', 'WL-183',
      'WL-195'
    ]),
    (7, 'Technik und Design', array['Technik und Design', 'Technik', 'Design', 'Werken'], array[
      'WL-010', 'WL-017', 'WL-022', 'WL-059', 'WL-060', 'WL-061', 'WL-070', 'WL-085', 'WL-092', 'WL-094',
      'WL-110', 'WL-112', 'WL-120', 'WL-121', 'WL-125', 'WL-126', 'WL-133', 'WL-136', 'WL-138', 'WL-145',
      'WL-199'
    ]),
    (8, 'Bewegung und Sport', array['Bewegung und Sport', 'Bewegung', 'Sport', 'Turnen'], array[
      'WL-027', 'WL-095', 'WL-108', 'WL-150', 'WL-196'
    ]),
    (9, 'Religion', array['Religion'], array[]::text[]),
    (10, 'Verkehrs- und Mobilitätsbildung', array['Verkehrs- und Mobilitätsbildung'], array[
      'WL-041', 'WL-118', 'WL-192'
    ])
), calendar as (
  select array['Frühling', 'Sommer', 'Herbst', 'Winter'] as labels
)
update public.wl_activities as a
set seasons = coalesce(a.seasons, array(
      select season from unnest(calendar.labels) with ordinality as item(season, n)
      where season = any(a.tags) order by n
    )),
    subjects = coalesce(a.subjects, array(
      select subject from curriculum where labels && a.tags or a.ref = any(refs) order by position
    )),
    tags = array(
      select tag from unnest(a.tags) with ordinality as item(tag, n)
      where not tag = any(calendar.labels)
        and not exists (select 1 from curriculum where tag = any(labels))
      order by n
    )
from calendar
where a.seasons is null or a.subjects is null;

alter table public.wl_activities
  alter column seasons set default '{}', alter column seasons set not null,
  alter column subjects set default '{}', alter column subjects set not null;

-- Prevent old clients from putting these values back into the tag picker.
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.wl_activities'::regclass
                 and conname = 'wl_tags_without_curriculum') then
    alter table public.wl_activities add constraint wl_tags_without_curriculum
      check (not tags && array[
        'Frühling', 'Sommer', 'Herbst', 'Winter', 'Deutsch',
        'Mathematik', 'Sachunterricht', 'Lebende Fremdsprache', 'Musik', 'Kunst und Gestaltung',
        'Technik und Design', 'Bewegung und Sport', 'Religion', 'Verkehrs- und Mobilitätsbildung', 'Mathe',
        'Englisch', 'Kunst', 'Bildnerische Erziehung', 'Technik', 'Design',
        'Werken', 'Bewegung', 'Sport', 'Turnen'
      ]);
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
