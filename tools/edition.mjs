// Build the private, one-shot SQL in a directory outside the checkout.
// The optional second input is a private { "WL-...": "note to append" } JSON file.
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baseline, changes, additions, apps } from '../admin/edition.mjs';

const root = realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const [, , target, notesFile] = process.argv;
if (!target || !relative(root,realpathSync(dirname(resolve(target)))).startsWith('..' + sep)) {
  throw Error('Provide an output path outside the repository');
}
const notes = notesFile ? JSON.parse(readFileSync(notesFile,'utf8')) : {};
const identify = ref => {
  const item = baseline.find(a => a.ref === ref);
  if (!item) throw Error('Missing reference ' + ref);
  return item;
};
const edits = Object.entries(changes).map(([ref,{extraTags=[],app_ids=[],...patch}]) => {
  const old = identify(ref);
  const fields = Object.keys(patch);
  for (const field of fields) {
    if (!['title','description','steps','materials','benefits','safety'].includes(field)) throw Error(field);
  }
  return {ref,id:old.id,extraTags,app_ids,patch,before:Object.fromEntries(fields.map(k => [k,old[k] ?? null]))};
});
const privateNotes = Object.entries(notes).map(([ref,body]) => {
  if (typeof body !== 'string' || !body.trim()) throw Error('Empty note ' + ref);
  return {ref,id:identify(ref).id,body};
});
function json(rows) {
  const value = '[\n' + rows.map(row=>JSON.stringify(row)).join(',\n') + '\n]';
  if (/\$(data|edition)\$/.test(value)) throw Error('Invalid delimiter');
  return '$data$' + value + '$data$::jsonb';
}
const schema = readFileSync(new URL('../supabase/03-apps.sql',import.meta.url),'utf8');
const sql = `-- WonderLynx2 · krok 03 · Prywatny plik do SQL Editor w projekcie WonderLynx2.
-- Po krokach 01 i 02. Uruchom cały plik jako postgres. Zmiany w już publicznych kartach będą widoczne od razu.
-- Nie publikuje szkiców. Chroni poprzednie zmiany redakcyjne. Wynik pokazuje pominięte pola.
begin;
${schema}
create table if not exists public.wl_migrations (
  version text primary key,
  applied_at timestamptz not null default now(),
  conflicts text[] not null default '{}'
);
alter table public.wl_migrations enable row level security;
revoke all on public.wl_migrations from public, anon, authenticated;
do $edition$
declare
  apps constant jsonb := ${json(apps)};
  changes constant jsonb := ${json(edits)};
  additions constant jsonb := ${json(additions)};
  notes constant jsonb := ${json(privateNotes)};
  entry jsonb;
  field text;
  card public.wl_activities%rowtype;
  skipped text[] := '{}';
begin
  if not exists (select 1 from public.wl_admins)
     or (select count(*) from pg_class where oid in ('public.wl_activities'::regclass,'public.wl_notes'::regclass,'public.wl_admins'::regclass)
         and relrowsecurity) <> 3 then
    raise exception 'Sprawdź projekt i uprawnienia RLS.';
  end if;
  insert into public.wl_migrations(version) values ('03-apps') on conflict do nothing;
  if not found then return; end if;
  insert into public.wl_apps(id,name,label,url,status)
    select id,name,label,url,status from jsonb_to_recordset(apps)
      as a(id uuid,name text,label text,url text,status text);
  insert into public.wl_activities(id,ref,title,description,steps,materials,safety,topic,tags,images,readiness,app_ids)
    select id,ref,title,description,steps,materials,safety,topic,tags,images,coalesce(readiness,'unknown'),app_ids
    from jsonb_to_recordset(additions) as c(id uuid,ref text,title text,description text,steps text,
      materials text,safety text,topic text,tags text[],images text[],readiness text,app_ids uuid[]);
  for entry in select value from jsonb_array_elements(changes) loop
    select * into strict card from public.wl_activities
      where ref = entry->>'ref' and id = (entry->>'id')::uuid for update;
    for field in select jsonb_object_keys(entry->'patch') loop
      if to_jsonb(card)->field = entry->'before'->field then
        card := jsonb_populate_record(card,jsonb_build_object(field,entry->'patch'->field));
      elsif to_jsonb(card)->field is distinct from entry->'patch'->field then
        skipped := array_append(skipped,card.ref || ' ' || field);
      end if;
    end loop;
    update public.wl_activities a set
      title=card.title, description=card.description, steps=card.steps, materials=card.materials,
      benefits=card.benefits, safety=card.safety,
      tags=card.tags || array(select t from jsonb_array_elements_text(entry->'extraTags') as x(t) where not (t=any(card.tags))),
      app_ids=card.app_ids || array(select t::uuid from jsonb_array_elements_text(entry->'app_ids') as x(t) where not (t::uuid=any(card.app_ids)))
    where a.id=card.id;
  end loop;
  for entry in select value from jsonb_array_elements(notes) loop
    select * into strict card from public.wl_activities
      where ref=entry->>'ref' and id=(entry->>'id')::uuid;
    insert into public.wl_notes as n(activity_id,body) values (card.id,entry->>'body')
    on conflict (activity_id) do update set body=concat_ws(chr(10)||chr(10),nullif(n.body,''),excluded.body)
      where strpos(n.body,excluded.body)=0;
  end loop;
  update public.wl_migrations set conflicts=skipped where version='03-apps';
end
$edition$;
commit;

select count(*) as activities,
       count(*) filter (where visibility='published') as published,
       count(*) filter (where trial_status='tried') as tried,
       (select count(*) from public.wl_apps) as apps,
       (select conflicts from public.wl_migrations where version='03-apps') as skipped_fields
from public.wl_activities;
`;
writeFileSync(target,sql,{flag:'wx',mode:0o600});
