import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedActivities } from '../supabase.js';
import { prepare, results, normalTags, gradesOf, resolveId } from '../catalog.js';

test('admin classes round-trip separately from existing tags and are searchable', () => {
  const tags = ['Physik', '1. Klasse', 'Experiment', '3. Klasse'];
  assert.deepEqual(normalTags(tags), ['Physik','Experiment']);
  assert.deepEqual(gradesOf(tags), ['1. Klasse','3. Klasse']);
  assert.deepEqual(gradesOf(['Experiment']), []);
  const a = prepare({ref: null, id:'1', title:'Idee', topic:'art', tags});
  assert.equal(a.topic, 'art');
  assert.deepEqual(results([a], {tags:['3. Klasse']}), [a]);
  assert.deepEqual(results([a], {tags:['4. Klasse']}), []);
  assert.equal(prepare({...a,ref:'WL-001',topic:'sport'}).topic, 'sport');
});

test('public Supabase request includes only published projects and no notes or administrative fields', async t => {
  t.mock.method(globalThis, 'fetch', async (endpoint, options) => {
    assert.equal(endpoint.pathname, '/rest/v1/wl_activities');
    assert.equal(endpoint.searchParams.get('visibility'),'eq.published');
    const fields = endpoint.searchParams.get('select').split(',');
    assert.ok(fields.includes('steps') && fields.includes('safety'));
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
