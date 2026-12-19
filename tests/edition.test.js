import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apps, examples } from '../admin/edition.mjs';
import { publishedActivities, webAddress } from '../supabase.js';
import { invitation, prepare, resolveId, results } from '../catalog.js';

const cards = examples();
const one = ref => cards.find(a => a.ref === ref);
test('all 128 projects retain separate references, topics, illustrations and valid app links', () => {
  assert.equal(cards.length,128);
  assert.equal(new Set(cards.map(a => a.id)).size,128);
  assert.equal(new Set(cards.map(a => a.ref)).size,128);
  assert.equal(new Set(apps.map(a=>a.id)).size,apps.length);
  const pictures = new Set();
  for (const a of cards) {
    assert.ok(a.topic && a.title.trim() && a.description.trim());
    assert.ok(a.description.length <= 140, a.ref);
    const opening = invitation(a.description);
    assert.ok(opening && a.description.startsWith(opening) && opening !== a.description, a.ref);
    assert.equal(a.visibility,'draft');
    assert.ok(!('readiness' in a || 'trial_status' in a));
    assert.deepEqual(a.images,[a.ref + '.webp']);
    pictures.add(readFileSync(new URL('../images/'+a.images[0],import.meta.url),'base64'));
    assert.equal(new Set(a.app_ids).size,a.app_ids.length);
    for (const id of a.app_ids) assert.ok(apps.some(app => app.id === id));
  }
  assert.equal(pictures.size,128);
  for (const app of apps) if (app.status === 'active') assert.ok(webAddress(app.url));
  assert.equal(cards.filter(a => a.tags.includes('Ankeruhr')).length,4);
  assert.equal(cards.filter(a => a.tags.includes('Astronomie')).length,5);
  assert.equal(one('WL-005').title,'ANTON');
  assert.equal(apps.find(a => a.name === 'Komponisten').status,'idea');
  assert.equal(resolveId(cards,'WL-004').id,one('WL-004').id);
  assert.equal(resolveId(cards,'activity-astronomische-apps-erkunden-45').ref,'WL-007');
});

test('the first sentence stays intact and WonderLynx asks the child for an idea', () => {
  assert.equal(invitation('„Eins, zwei, drei!“ Klatsche mit.'), '„Eins, zwei, drei!“');
  assert.equal(invitation(), '');
  assert.equal(invitation('Lang '.repeat(24) + 'genug. Noch ein Satz.'), '');
  const idea = prepare(one('WL-121'));
  assert.match(idea.title, /WonderLynx/);
  assert.match(idea.invitation, /von dir/);
  assert.match(idea.steps, /Papierknopf/);
  assert.equal(resolveId(cards,'activity-wonderlynx-projektbeteiligung-26'), one('WL-121'));
});

test('German admin keeps visibility and grades without trial controls', () => {
  const page = readFileSync(new URL('../admin/page.html',import.meta.url),'utf8');
  assert.match(page, /<html lang="de-AT">/);
  assert.match(page, /id="head-visibility">Sichtbarkeit/);
  assert.match(page, /<legend>Klassen<\/legend>/);
  assert.doesNotMatch(page, /readiness|trial_status|confirm-trials|lang="pl"/);
});

test('the public reader filters unsafe, unrelated and unapproved apps and respects card order', async t => {
  const ids = ['b','c','d','a'];
  const sample = {name:'Noten', label:'Üben',status:'active',url:'https://example.org'};
  const data = [{...sample,id:'a'},{...sample,id:'b'},{...sample,id:'c',status:'idea'},
    {...sample,id:'d',url:'http://example.org'},{...sample,id:'unused'}];
  t.mock.method(globalThis,'fetch',async endpoint => {
    if (endpoint.pathname.endsWith('wl_apps')) {
      assert.equal(endpoint.searchParams.get('status'),'eq.active');
      return Response.json(data);
    }
    return Response.json([{title:'Musik',tags:[],visibility:'published',app_ids:ids}]);
  });
  const result = await publishedActivities();
  assert.deepEqual(result[0].apps.map(a=>a.id),['b','a']);
  assert.equal(results(result.map(prepare),{query:'Noten'}).length,1);
  for (const url of ['http://example.org','https://user:pass@bad.example','javascript:alert(1)','data:text/html,test','//example.org',null]) {
    assert.equal(webAddress(url),null);
  }
});

test('existing Supabase still serves the public catalog before installing step 03', async t => {
  t.mock.method(globalThis,'fetch',async endpoint => endpoint.searchParams.get('select').includes('app_ids')
    ? Response.json({code:'42703'},{status:400}) : Response.json([{id:'original',visibility:'published'}]));
  const [a] = await publishedActivities();
  assert.equal(a.id,'original');
  assert.deepEqual(a.apps,[]);
});
