import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedActivities } from '../supabase.js';
import { prepare, results, separateGrades, resolveId } from '../catalog.js';

test('grades are separate from keywords and older grade labels remain readable', () => {
  const tags = ['Physik', '1. Klasse', 'Experiment', '3. Klasse'];
  assert.deepEqual(separateGrades({tags}), {grades:[1,3],tags:['Physik','Experiment']});
  const a = prepare({ref:null,id:'1',title:'Idee',topic:'art',tags});
  assert.deepEqual(a.grades,[1,3]);
  assert.deepEqual(a.tags,['Physik','Experiment']);
  assert.deepEqual(results([a], {grades:[3]}), [a]);
  assert.deepEqual(results([a], {grades:[4]}), []);
  assert.deepEqual(results([a], {tags:['3. Klasse']}), []);
  assert.equal(prepare({...a,ref:'WL-001',topic:'sport'}).topic, 'sport');
});

test('school and trips stay separate, matching any chosen grade and every keyword', () => {
  const cards = [['art',[1]],['tech',[3,4]],['art',[]],['trips',[4]],['music',[4]]].map(([topic,grades],i) =>
    prepare({id:i,topic,grades,title:'Projekt',tags:i===4 ? ['Spiel'] : ['Spiel','Wien']}));
  const ids = options => results(cards,options).map(a => a.id);
  assert.deepEqual(ids({topic:'school'}), [0,1,2,4]);
  assert.deepEqual(ids({topic:'school',grades:[1,4],tags:['Spiel','Wien']}), [0,1]);
  assert.deepEqual(ids({topic:'trips',grades:[4]}), [3]);
  assert.deepEqual(ids({topic:'music', grades:[3]}), []);
});

test('public Supabase request includes only published projects and no notes or administrative fields', async t => {
  t.mock.method(globalThis, 'fetch', async (endpoint, options) => {
    assert.equal(endpoint.pathname, '/rest/v1/wl_activities');
    assert.equal(endpoint.searchParams.get('visibility'),'eq.published');
    const fields = endpoint.searchParams.get('select').split(',');
    assert.ok(['steps','safety','grades','seasons','subjects'].every(field => fields.includes(field)));
    for (const field of ['*','trial_status','readiness','body']) assert.ok(!fields.includes(field));
    assert.deepEqual(Object.keys(options.headers), ['apikey']);
    assert.equal(options.credentials,'omit');
    return Response.json([{id:'1', visibility:'published',legacy_ids:['old']}]);
  });
  const rows = await publishedActivities();
  assert.equal(resolveId(rows,'old').id, '1');
});

test('empty publication list, unexpected drafts and an unavailable service have distinct outcomes', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([]));
  assert.deepEqual(await publishedActivities(),[]);
  request.mock.mockImplementation(async () => Response.json([{visibility:'draft'}]));
  await assert.rejects(publishedActivities(), /Invalid public catalog/);
  request.mock.mockImplementation(async () => new Response(null,{status:503}));
  await assert.rejects(publishedActivities(), /HTTP 503/);
});

test('trip limits include direct travel, use the upper estimate and never turn missing distances into zero', () => {
  const trips = [
    {km:10, min:20, max:30, transfers:0, cost:'free'},
    {km:2, min:25, max:35, transfers:1, cost:'paid'},
    {cost:'free'},
    null
  ].map((trip,i) => prepare({trip, topic:'trips',title:['Z','B','A','C'][i], tags:[],grades:[4]}));
  const titles = tripFilters => results(trips,{topic:'trips',tripFilters}).map(a=>a.title).join('');
  assert.equal(titles(), 'BZAC');
  assert.equal(titles({order:'az'}),'ABCZ');
  assert.equal(titles({order:'max'}),'ZBAC');
  assert.equal(titles({order:'transfers'}),'ZBAC');
  assert.equal(titles({km:'2'}),'B');
  assert.equal(titles({max:'30'}),'Z');
  assert.equal(titles({transfers:'0'}),'Z');
  assert.equal(titles({cost:'free'}),'ZA');
  assert.equal(titles({cost:'free',km:'5'}),'');
  assert.equal(results(trips,{tripFilters:{km:'5'}}).length,4);
  assert.equal(results(trips,{topic:'trips',grades:[1]}).length,0);
});

test('older catalogues without trip data still load the app links', async t => {
  t.mock.method(globalThis,'fetch',async endpoint => {
    const select = endpoint.searchParams.get('select').split(',');
    if (select.includes('trip')) return Response.json({code:'42703'},{status:400});
    if (endpoint.pathname.endsWith('wl_apps')) return Response.json([
      {id:'x',status:'active',url:'https://example.org/',label:'Ausprobieren',name:'Test'}
    ]);
    assert.ok(select.includes('app_ids'));
    return Response.json([{visibility:'published',app_ids:['x']}]);
  });
  assert.equal((await publishedActivities())[0].apps[0].name,'Test');
});

test('public client can read the previous schema while the database is being upgraded', async t => {
  t.mock.method(globalThis,'fetch',async endpoint => {
    const columns = endpoint.searchParams.get('select').split(',');
    assert.ok(columns.includes('grades'));
    if (columns.includes('subjects')) return Response.json({code:'42703'}, {status:400});
    return Response.json([{title:'Eis',topic:'nature',visibility:'published',grades:[2],tags:['Winter','Musik','Wasser']}]);
  });
  const [a] = (await publishedActivities()).map(prepare);
  assert.deepEqual([a.grades,a.seasons,a.subjects,a.tags],[[2],['Winter'],['Musik'],['Wasser']]);
});
