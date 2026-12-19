import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apps, examples } from '../admin/edition.mjs';
import { matchMentions, readTrials } from '../admin/documents.js';
import { publishedActivities, webAddress } from '../supabase.js';
import { prepare, resolveId, results } from '../catalog.js';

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
    assert.equal(a.visibility,'draft');
    assert.equal(a.trial_status,'unknown');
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
  assert.equal(one('WL-130').readiness,'idea');
  assert.equal(apps.find(a => a.name === 'Komponisten').status,'idea');
  assert.equal(resolveId(cards,'WL-004').id,one('WL-004').id);
  assert.equal(resolveId(cards,'activity-astronomische-apps-erkunden-45').ref,'WL-007');
});

test('documents yield review suggestions only, on full names, old names and whole WL codes', () => {
  const list = [one('WL-005'),{...one('WL-011'),aliases:['Bechersuche']}];
  for (const doc of ['Anton, BECHERSUCHE!', 'WL-005 + WL-011', 'ANTON und Gegenstände verstecken und suchen']) {
    assert.equal(matchMentions(doc,list).length,2);
  }
  assert.deepEqual(matchMentions('Antonina plant WL-0050.',list),[]);
  assert.equal(list[0].trial_status,'unknown');
});

test('reviewed trials require both identifiers and only fill empty grades', () => {
  const first = one('WL-004'), second = one('WL-005');
  const items = [first, {...second,tags:['Experiment','1. Klasse'],trial_status:'not_tried'}];
  const header = 'WonderLynx-Trials-v1\tid\tklasy\tpotwierdzenie';
  const line = 'WL-004\t' + first.id + '\t234\tWycieczka';
  const report = [header,line,'WL-005\t'+second.id+'\t34\tTest','WL-006\t'+first.id+'\t4\tTest'].join('\r\n');
  const {matches,missing} = readTrials(report,[...items,one('WL-006')]);
  assert.deepEqual(missing,['WL-006']);
  assert.deepEqual(matches[0].item.addGrades,['2. Klasse','3. Klasse','4. Klasse']);
  assert.deepEqual(matches[1].item.addGrades,[]);
  assert.ok(matches[1].conflict);
  assert.equal(first.trial_status,'unknown');
  for (const bad of [line,report+'\n'+line,report.replace('234\t','55\t'),report.replace('234\t','34\tpublished\t')]) {
    assert.throws(()=>readTrials(bad,items));
  }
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
