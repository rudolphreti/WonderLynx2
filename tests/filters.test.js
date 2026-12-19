import test from 'node:test';
import assert from 'node:assert/strict';
import { freeTags, gradesOf, prepare, results, seasonsOf, tagGroups, topics } from '../catalog.js';
import { examples } from '../admin/edition.mjs';
import { reconcile } from '../admin/activity-save.js';

const cards = examples().map(prepare);
const make = (id, topic, tags) => prepare({id, title:'Mit etwas Zeit', topic, tags});

test('seven topics cover the catalogue in display order, including former Wissen cards', () => {
  assert.deepEqual(Object.values(topics).map(([name]) => name), [
    'Ausflüge','Kreativität','Musik','Bewegung','Natur','IT/Technologie','Gesellschaft'
  ]);
  assert.ok(cards.every(a => Object.hasOwn(topics, a.topic)));
  for (const [topic, refs] of Object.entries({
    art:[16,60,91,105,113], music:[40], sport:[95],
    nature:[6,7,18,38,68,104,119,128,129], tech:[19,24,33,70],
    social:[28,29,34,39,42,84,93,116,118,127]
  })) {
    for (const n of refs) {
      const ref = 'WL-' + String(n).padStart(3,'0');
      assert.equal(cards.find(a => a.ref === ref).topic,topic,ref);
    }
  }
});

test('IT matches whole words and IT/Technologie, Technik remains searchable as a tag', () => {
  const projects = [make('1','tech',[]),make('2','nature',['Technik']),make('3','art',['IT'])];
  assert.deepEqual(results(projects,{query:'IT'}).map(a => a.id), ['1','3']);
  assert.deepEqual(results(projects,{query:'Technologie'}).map(a => a.id), ['1']);
  assert.deepEqual(results(projects,{query:'Technik'}).map(a => a.id), ['2']);
  assert.equal(cards.find(a => a.ref === 'WL-062').topic,'art');
  const shared = cards.find(a => a.ref === 'WL-109');
  assert.equal(shared.topic,'social');
  assert.match(shared.title,/Gemeinsamkeiten/);
  assert.match(shared.description,/Hobbys.*Wortwolke/);
  assert.match(shared.steps,/Spitznamen/);
  assert.ok(shared.tags.includes('Interessen') && !shared.tags.includes('Programmieren'));
});

test('de-AT groups include umlauts, hide empty initials and count one hit per card', () => {
  const fixtures = [
    make('1','art',['Zeichnen','Öl','Äpfel','Öl','1. Klasse','Apfel']),
    make('2','art',['Äpfel','Zeichnen','Obst']),
    make('3','sport',['Obst','Yoga'])
  ];
  const groups = tagGroups(fixtures,new Set());
  assert.deepEqual([...groups.keys()],['0–9','A','O','Y','Z']);
  assert.deepEqual(groups.get('A'),[{tag:'Apfel',count:1},{tag:'Äpfel',count:2}]);
  assert.deepEqual(groups.get('O'),[{tag:'Obst',count:2},{tag:'Öl',count:1}]);
  assert.deepEqual([...tagGroups(fixtures,new Set(),'oel')],[['O',[{tag:'Öl',count:1}]]]);
  assert.equal(tagGroups([],new Set()).size,0);
});

test('AND selection, removing tags, bookmarks, trip limits and search constrain the same counts', () => {
  const fixtures = [
    {...make('1','trips',['Wien','Natur','Frühling']),trip:{km:1}},
    {...make('2','trips',['Wien','Natur','Winter']),trip:{km:2}},
    {...make('3','trips',['Wien','Natur','Boot']),trip:{km:8}},
    make('4','art',['Wien','Kunst']),
    {...make('5','trips',['Natur','Wald']),trip:{km:1}},
    {...make('6','trips',['Wien','Park']),trip:{km:2}},
  ];
  const selected = new Set(['Natur','Frühling']);
  const options = {query:'Wien',topic:'trips',tripFilters:{km:'5'},favorites:new Set(['1','2','3','4','5'])};
  const remaining = () => tagGroups(results(fixtures,{...options,tags:[...selected]}),selected);
  assert.deepEqual([...remaining().values()].flat(),[{tag:'Wien',count:1}]);
  selected.delete('Frühling');
  assert.deepEqual([...remaining().values()].flat(),[
    {tag:'Frühling',count:1},{tag:'Wien',count:2},{tag:'Winter',count:1}
  ]);
});

test('seasons are editable independently of grades and regular tags', () => {
  const tags = ['Wald','Herbst','3. Klasse'];
  assert.deepEqual(freeTags(tags),['Wald']);
  assert.deepEqual(seasonsOf(tags),['Herbst']);
  assert.deepEqual(gradesOf(tags),['3. Klasse']);
  const current = {tags:['Wald','Herbst','4. Klasse']};
  const change = reconcile({tags},current,{tags:['Wald','Sommer','3. Klasse']});
  assert.deepEqual(change,{changes:{tags:['Wald','Sommer','4. Klasse']},conflicts:[]});
  assert.deepEqual(reconcile({tags},{tags:['Wald','Winter']},{tags:['Wald','Sommer']}).conflicts,['tags']);
  for (const tag of ['Frühling','Sommer','Herbst','Winter']) {
    assert.ok(results(cards,{tags:[tag]}).length);
  }
});
