import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classroomExercise, prepare, results } from '../catalog.js';
import { apps, examples } from '../admin/edition.mjs';
import { driveLink, readSources, fileTitle, cardFiles } from '../admin/resources.js';

test('private URLs accept file identifiers only', () => {
  for (const id of ['','..','/view','file123456?','file123456#','https://example.org','a'.repeat(181),null]) {
    assert.equal(driveLink(id),null);
  }
  assert.equal(driveLink('valid-id_12345'),'https://drive.google.com/file/d/valid-id_12345/view');
});
test('readable titles for exported files and generated image names', () => {
  assert.equal(fileTitle({label:'Buecher_und_Spiele.pdf'},0),'Buecher und Spiele');
  assert.equal(fileTitle({label:'12345678-9abc-4def-8901-deadbeefdeaf.png',caption:'Wzór. Uwagi.'},2),'Wzór · 3');
});
test('attachments replace the separate dialog and the return arrow opens the same tab', () => {
  const page = readFileSync(new URL('../admin/page.html',import.meta.url),'utf8');
  assert.match(page,/name="description"[^>]*><\/textarea><\/label>\s*<section id="card-files"/);
  assert.doesNotMatch(page,/id="sources|PUBLIC_LINK/);
  const build = readFileSync(new URL('../admin/build.mjs',import.meta.url),'utf8');
  assert.match(build,/id="catalog-back" href="\.\.\/" aria-label="Zurück zum Katalog"/);
  assert.doesNotMatch(build,/Otwórz katalog/);
});
test('a late response cannot reveal files after the editor closes', async () => {
  let finish;
  const host = {replaceChildren(){},hidden:false};
  const client = {
    from(){return this;},select(){return this;},eq(){return this;},order(){return this;},
    range(){return new Promise(resolve => {finish = resolve;});}
  };
  const editor = cardFiles({host, connection:()=>client});
  const loaded = editor.open('a');
  editor.reset();
  finish({data:[{activity_id:'a'}]});
  await loaded;
  assert.equal(host.hidden,true);
});
test('read all pages in deterministic order and surface failures', async () => {
  const data = Array.from({length:401},(_,i)=>({position:i,activity_id:i===5?'b':'a'}));
  const client = {
    from(name){assert.equal(name,'wl_drive_resources');return this;},
    select(){return this;},order(){return this;},
    eq(key,value){assert.equal(key,'activity_id');assert.equal(value,'a');return this;},
    range(i,j){return {data:data.slice(i,j+1)};}
  };
  assert.deepEqual(await readSources(null,undefined),[]);
  assert.deepEqual(await readSources(client,'a'),data.filter(row=>row.activity_id==='a'));
  client.range = () => ({error:new Error('access denied')});
  await assert.rejects(readSources(client,'a'),/access denied/);
});
test('Wunschmelodien links to the Glockenspiel app without a worksheet', () => {
  const song = prepare(examples().find(a => a.ref === 'WL-122'));
  const links = apps.filter(app => song.app_ids.includes(app.id) && app.status === 'active');
  assert.deepEqual(links.map(app => app.url), ['https://rudolphreti.github.io/song-base/']);
  assert.equal(classroomExercise(song), null);
  assert.deepEqual(results([song], {query:'Arbeitsblatt'}), []);
});

test('printable worksheets, identity guard and searchable content', () => {
  const cards = examples().map(prepare);
  const extended = cards.filter(classroomExercise);
  assert.deepEqual(extended.map(c=>c.ref).sort(),['WL-089','WL-091','WL-100','WL-110','WL-113']);
  for (const card of extended) {
    const sheet = classroomExercise(card);
    assert.ok(sheet.title && sheet.materials && sheet.question && sheet.steps.length===3);
    assert.equal(classroomExercise({...card,id:'unrelated'}),null);
    assert.ok(results(cards,{query:sheet.title}).includes(card));
  }
  const matches = results(cards,{query:'Arbeitsblatt'});
  assert.ok(extended.every(card => matches.includes(card)));
});
test('no private library in public client or anonymous grants', () => {
  const source = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
  for(const file of ['index.html','script.js','catalog.js','supabase.js']) {
    assert.doesNotMatch(source(file),/wl_drive_resources|drive_id|drive\.google\.com/);
  }
  const ddl = source('supabase/04-resources.sql');
  assert.match(ddl,/enable row level security/i);
  assert.match(ddl,/revoke all .* from public, anon, authenticated/i);
  assert.match(ddl,/wl_admins where user_id = auth.uid\(\)/);
  assert.doesNotMatch(ddl,/grant [^;]*\bto anon/i);
});
