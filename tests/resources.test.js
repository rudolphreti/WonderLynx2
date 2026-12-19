import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classroomExercise, prepare, results } from '../catalog.js';
import { examples } from '../admin/edition.mjs';
import { driveLink, readSources, selectSources } from '../admin/resources.js';

test('private URLs accept file identifiers only', () => {
  for (const id of ['','..','/view','file123456?','file123456#','https://example.org','a'.repeat(181),null]) {
    assert.equal(driveLink(id),null);
  }
  assert.equal(driveLink('valid-id_12345'),'https://drive.google.com/file/d/valid-id_12345/view');
});
test('admin can filter by project, organization, folder and words in any order', () => {
  const local = {activity_id:null,folder:'Organisation',kind:'PNG',label:'Pfeil'};
  const card = {activity_id:'a',folder:'Kunst',kind:'PDF',label:'Bücher lesen',project:'WL-016',caption:'Wort und Bild'};
  const rows = [local,card];
  const query = (activity='',folder='',query='') => selectSources(rows,{activity,folder,query});
  assert.deepEqual(query('local'),[local]);
  assert.deepEqual(query('a','Kunst','bild buecher WL-016'),[card]);
  assert.deepEqual(query('a','Organisation'),[]);
  assert.deepEqual(query('','','png'),[local]);
  assert.deepEqual(query(),rows);
});
test('read all pages in deterministic order and surface failures', async () => {
  const data = Array.from({length:401},(_,i)=>({position:i}));
  const client = {
    from(name){assert.equal(name,'wl_drive_resources');return this;},
    select(){return this;},order(){return this;},
    range(i,j){return {data:data.slice(i,j+1)};}
  };
  assert.deepEqual(await readSources(client),data);
  client.range = () => ({error:new Error('access denied')});
  await assert.rejects(readSources(client),/access denied/);
});
test('six printable worksheets, identity guard and searchable content', () => {
  const cards = examples().map(prepare);
  const extended = cards.filter(classroomExercise);
  assert.deepEqual(extended.map(c=>c.ref).sort(),['WL-089','WL-091','WL-100','WL-110','WL-113','WL-122']);
  for (const card of extended) {
    const sheet = classroomExercise(card);
    assert.ok(sheet.title && sheet.materials && sheet.question && sheet.steps.length===3);
    assert.equal(classroomExercise({...card,id:'unrelated'}),null);
    assert.ok(results(cards,{query:sheet.title}).includes(card));
  }
  assert.equal(results(cards,{query:'Arbeitsblatt'}).length >= 6,true);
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
