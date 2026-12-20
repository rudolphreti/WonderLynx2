import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, matchesGroups, prepare, reservedGroup, results, schoolSubjects, seasons, tagGroups, topics } from '../catalog.js';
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

test('IT matches whole words and IT/Technologie, Technik remains searchable as part of the subject', () => {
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
    make('1','art',['Zeichnen','Öl','Äpfel','Öl','1. Klasse','3D','Apfel']),
    make('2','art',['Äpfel','Zeichnen','Obst']),
    make('3','sport',['Obst','Yoga'])
  ];
  const groups = tagGroups(fixtures,new Set());
  assert.deepEqual([...groups.keys()],['0–9','A','O','Y','Z']);
  assert.deepEqual(groups.get('0–9'),[{tag:'3D',count:1}]);
  assert.deepEqual(groups.get('A'),[{tag:'Apfel',count:1},{tag:'Äpfel',count:2}]);
  assert.deepEqual(groups.get('O'),[{tag:'Obst',count:2},{tag:'Öl',count:1}]);
  assert.deepEqual([...tagGroups(fixtures,new Set(),'oel')],[['O',[{tag:'Öl',count:1}]]]);
  assert.equal(tagGroups([],new Set()).size,0);
});

test('AND selection, removing tags, trip limits and search constrain the same counts', () => {
  const fixtures = [
    {...make('1','trips',['Wien','Natur','Frühling']),trip:{km:1}},
    {...make('2','trips',['Wien','Natur','Winter']),trip:{km:2}},
    {...make('3','trips',['Wien','Natur','Boot']),trip:{km:8}},
    make('4','art',['Wien','Kunst']),
    {...make('5','trips',['Natur','Wald']),trip:{km:1}},
    {...make('6','trips',['Wien','Park']),trip:{km:2}},
  ];
  const selected = new Set(['Natur']);
  const options = {query:'Wien',topic:'trips',tripFilters:{km:'5'},seasons:['Frühling']};
  const remaining = () => tagGroups(results(fixtures,{...options,tags:[...selected]}),selected);
  assert.deepEqual([...remaining().values()].flat(),[{tag:'Wien',count:1}]);
  options.seasons = [];
  assert.deepEqual([...remaining().values()].flat(),[{tag:'Wien',count:2}]);
});

test('older keywords are classified once, including colloquial names, with no duplicate options', () => {
  const legacy = {tags:['3. Klasse','Frühling','Wald','Herbst','Kunst','Musik','Biologie','Kunst und Gestaltung']};
  assert.deepEqual(classify(legacy),{
    grades:[3], seasons:['Frühling','Herbst'], subjects:['Musik','Kunst und Gestaltung'], tags:['Wald','Biologie']
  });
  assert.deepEqual(classify({...legacy,subjects:[],seasons:[]}),{
    grades:[3],seasons:[],subjects:[],tags:['Wald','Biologie']
  });
  assert.equal(reservedGroup('fruehling'),'Jahreszeiten');
  assert.equal(reservedGroup('  Mathe '),'Schulfächer');
  assert.equal(reservedGroup('Kunstgeschichte'),undefined);
  assert.equal(reservedGroup('Klassengemeinschaft'),undefined);
  assert.equal(reservedGroup('Verkehrs- und Mobilitätsbildung'),'Schulfächer');
  for (const value of [...schoolSubjects,...seasons]) assert.ok(reservedGroup(value));
  assert.ok(cards.every(a => !a.tags.some(reservedGroup)));
  for (const season of seasons) {
    assert.ok(results(cards,{seasons:[season]}).length);
    assert.deepEqual(results(cards,{tags:[season]}),[]);
  }
});

test('subjects and seasons are OR within each group, AND between groups and keywords', () => {
  const items = [
    make('a','nature',['Physik','Experiment','Sommer','Sachunterricht','Musik','2. Klasse']),
    make('b','nature',['Physik','Experiment','Herbst','Mathematik','3. Klasse']),
    make('c','nature',['Physik','Experiment','Winter','Mathematik','2. Klasse']),
    make('d','nature',['Physik','Experiment','Herbst','Technik','3. Klasse']),
    make('e','nature',['Experiment','Sommer','Musik','2. Klasse']),
    make('f','nature',['Physik','Experiment','Musik','2. Klasse'])
  ];
  const selection = {grades:[2,3],seasons:['Herbst','Sommer'],subjects:['Musik','Mathematik'],tags:['Experiment','Physik']};
  assert.deepEqual(results(items,selection).map(a => a.id),['a','b']);
  assert.ok(matchesGroups(items[2],selection,'seasons'));
  assert.ok(matchesGroups(items[3],selection,'subjects'));
  assert.deepEqual(results(items,{query:'Musik Sommer'}).map(a => a.id),['a','e']);
  assert.deepEqual(results(items,{tags:['Mathematik']}),[]);
});

test('independent edits can merge, but two conflicting subject selections require review', () => {
  const base = {grades:[3],tags:['Wald'],subjects:['Deutsch'],seasons:['Sommer']};
  const current = {...base,grades:[4],seasons:['Herbst'],tags:['Natur']};
  const changes = {subjects:['Sachunterricht']};
  assert.deepEqual(reconcile(base,current,changes),{changes,conflicts:[]});
  assert.deepEqual(reconcile(base,current,{seasons:['Winter']}).conflicts,['seasons']);
  assert.deepEqual(reconcile(base,{...base,subjects:[]},changes).conflicts,['subjects']);
  assert.deepEqual(reconcile(base,{...base,subjects:[]},{tags:[]}).conflicts,[]);
});
