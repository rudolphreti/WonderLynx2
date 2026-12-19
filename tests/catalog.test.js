import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize, prepare, resolveId, results, topics } from '../catalog.js';
import { compare } from '../tools/import.ts';

const entries = JSON.parse(readFileSync(new URL('../data.json', import.meta.url))).activities;
const catalog = entries.map(prepare);

test('all 124 activities have unique identities and public fields only', () => {
  assert.equal(entries.length, 124);
  for (const field of ['ref', 'id', 'title']) {
    assert.equal(new Set(entries.map(a => a[field])).size, 124);
  }
  const allowed = ['ref', 'id', 'title', 'description', 'legacyIds', 'tags', 'images', 'materials', 'benefits'];
  for (const a of entries) {
    assert.ok(Object.keys(a).every(key => allowed.includes(key)));
    assert.ok(a.description.trim() && a.tags.length);
  }
});

test('Experiment unifies old and new tags and both search spellings', () => {
  const matches = results(catalog, { tags: ['Experiment'] });
  assert.equal(matches.length, 18);
  for (const ref of ['WL-119', 'WL-024', 'WL-070', 'WL-065', 'WL-117']) {
    assert.ok(matches.some(a => a.ref === ref));
  }
  assert.ok(catalog.every(a => !a.tags.includes('Experimente')));
  assert.deepEqual(results(catalog, { query: 'Experimente' }), results(catalog, { query: 'Experiment' }));
});

test('one distinct WebP illustration and one topic per reference', () => {
  const refs = Object.values(topics).flatMap(([, refs]) => refs);
  assert.equal(new Set(refs).size, 124);
  assert.equal(refs.length, 124);
  const pictures = new Set();
  for (let n = 1; n <= 124; n++) {
    assert.ok(refs.includes(n));
    const filename = 'WL-' + String(n).padStart(3, '0') + '.webp';
    const bytes = readFileSync(new URL('../images/' + filename, import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    pictures.add(bytes.toString('base64'));
  }
  assert.equal(pictures.size, 124);
  for (const a of catalog) {
    assert.ok(a.topic);
    assert.deepEqual(a.images, [a.ref + '.webp']);
    assert.ok(!('summary' in a || 'legacyContent' in a || 'pilot' in a));
  }
});

test('all 54 old links resolve, including both project aliases and the union of tags', () => {
  const aliases = catalog.flatMap(a => a.legacyIds);
  assert.equal(new Set(aliases).size, 54);
  for (const a of catalog) {
    assert.equal(resolveId(catalog, a.id), a);
    for (const link of a.legacyIds) assert.equal(resolveId(catalog.toReversed(), link), a);
  }
  const project = resolveId(catalog, 'activity-wonderlynx-projektbeteiligung-26');
  assert.equal(resolveId(catalog, 'activity-wonderlynx-projektbeteiligung-50'), project);
  assert.equal(new Set(project.tags).size, 7);
});

test('search includes materials, normalizes umlauts and ranks titles first', () => {
  assert.equal(normalize('  Bücher '), normalize('Buecher'));
  assert.ok(results(catalog, { query: 'Metronome' }).length >= 1);
  assert.ok(results(catalog, { query: 'Stethoskope' }).length >= 2);
  assert.equal(results(catalog, { query: 'Kunst' })[0].name.includes('kunst'), true);
});

test('tags, bookmarks and topics must match the same result', () => {
  const a = catalog[0];
  const options = { tags: a.tags.slice(0, 2), favorites: new Set([a.id]), topic: a.topic };
  assert.deepEqual(results(catalog, options), [a]);
  assert.deepEqual(results(catalog, { ...options, tags: [a.tags[0], 'Unknown'] }), []);
});

const csv = '\ufeffref,Aktivität,Kurzbeschreibung\r\n';
const one = 'WL-001,Bücher,"Eins, zwei"\r\n';
const two = 'WL-002,Übung,Drei\r\n';
const draft = {
  ref: 'WL-001', id: '85554bb2-9457-43ce-976a-600e11672fab', legacyIds: [],
  title: 'Bu\u0308cher', summary: 'Eins,  zwei', pilot: false, legacyContent: null
};
const registry = { language: 'de-AT', schemaVersion: 'staging-1', activities: [
  draft, { ...draft, title: 'Übung', summary: 'Drei', ref: 'WL-002', id: 'cff75aaa-9775-46c5-b1df-e89f96d70db7' }
] };
const run = rows => compare(csv + rows, registry, { activities: [] });

test('published short descriptions match without legacy content or duplicate text', () => {
  const card = { ref: draft.ref, id: draft.id, legacyIds: [], title: 'Bücher',
    description: 'Eins, zwei', tags: ['Lesen'] };
  const { report, activities } = compare(csv + one + two, registry, { activities: [card] });
  assert.deepEqual(report.conflicts, []);
  assert.equal(report.matched, 1);
  assert.equal(activities[0].description, undefined);
  assert.deepEqual(activities[0].tags, card.tags);
});

test('CSV ordering, BOM, whitespace and Unicode differences do not affect identities', () => {
  const a = run(one + two);
  assert.deepEqual(a.report.conflicts, []);
  assert.deepEqual(a, run(two + one));
  assert.equal(a.activities[0].id, draft.id);
});

test('a change or deletion requires review and never replaces an ID', () => {
  const result = run(one.replace('Bücher', 'Alt'));
  assert.deepEqual(result.report.conflicts, ['WL-001: title', 'WL-002: missing CSV row']);
  assert.equal(result.activities[0].id, draft.id);
  assert.throws(() => run(one + one), /Duplicate CSV/);
  assert.throws(() => compare('X,Y,Z\na,b,c', registry, {activities: []}), /header/);
});
