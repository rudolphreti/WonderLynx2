// Stable WL references keep classification independent of title and display order.
export const topics = {
  trips: ['Ausflüge', [4, 13, 54, 71]],
  art: ['Kreativität', [1, 2, 10, 14, 16, 17, 21, 22, 27, 50, 51, 58, 59, 60, 62, 78, 79, 80, 83, 90, 91, 94, 105, 110, 113, 114, 124]],
  music: ['Musik', [3, 20, 35, 40, 46, 48, 52, 53, 61, 63, 72, 73, 74, 75, 81, 85, 87, 88, 92, 122]],
  sport: ['Bewegung', [8, 9, 15, 26, 30, 32, 66, 69, 95, 101, 102, 103, 108]],
  nature: ['Natur', [6, 7, 18, 23, 38, 64, 65, 68, 76, 77, 89, 96, 104, 115, 117, 119]],
  tech: ['IT/Technologie', [5, 19, 24, 25, 33, 37, 41, 49, 67, 70, 98, 99, 100, 107, 120, 121]],
  social: ['Gesellschaft', [11, 12, 28, 29, 31, 34, 36, 39, 42, 43, 44, 45, 47, 55, 56, 57, 82, 84, 86, 93, 97, 106, 109, 111, 112, 116, 118, 123]],
};

export function normalize(value) {
  return value.normalize('NFC').toLocaleLowerCase('de-AT')
    .replaceAll('ä', 'ae').replaceAll('ü', 'ue').replaceAll('ö', 'oe')
    .replaceAll('ß', 'ss').trim().replace(/\s+/g, ' ')
    .replace(/\bexperimente\b/g, 'experiment');
}

export const gradeLevels = [1, 2, 3, 4];
export const gradeLabel = grade => grade + '. Klasse';
export const isGradeLabel = text => /^[1-4]\.\s*Klasse$/i.test(text);

// Old exports can still contain grade labels among the keywords.
export function separateGrades({grades, tags}) {
  const values = grades ?? tags.filter(isGradeLabel).map(tag => Number(tag[0]));
  return {grades:gradeLevels.filter(grade => values.includes(grade)), tags:tags.filter(tag => !isGradeLabel(tag))};
}

export const seasons = ['Frühling', 'Sommer', 'Herbst', 'Winter'];
export const schoolSubjects = [
  'Deutsch', 'Mathematik', 'Sachunterricht', 'Lebende Fremdsprache',
  'Musik', 'Kunst und Gestaltung', 'Technik und Design', 'Bewegung und Sport',
  'Religion', 'Verkehrs- und Mobilitätsbildung'
];
const aliases = {
  Mathe:'Mathematik', Englisch:'Lebende Fremdsprache',
  Kunst:'Kunst und Gestaltung', 'Bildnerische Erziehung':'Kunst und Gestaltung',
  Technik:'Technik und Design', Design:'Technik und Design', Werken:'Technik und Design',
  Bewegung:'Bewegung und Sport', Sport:'Bewegung und Sport', Turnen:'Bewegung und Sport'
};
const seasonNames = new Map(seasons.map(s => [normalize(s),s]));
const subjectNames = new Map([...schoolSubjects.map(s => [normalize(s),s]),
  ...Object.entries(aliases).map(([name,s]) => [normalize(name),s])]);

export function reservedGroup(tag) {
  if (isGradeLabel(tag)) return 'Klassen';
  if (seasonNames.has(normalize(tag))) return 'Jahreszeiten';
  if (subjectNames.has(normalize(tag))) return 'Schulfächer';
}

// Only old exports lack these fields. An explicit empty selection must stay empty.
export function classify(activity) {
  const {grades, tags} = separateGrades(activity);
  const selectedSeasons = activity.seasons ?? tags.map(tag => seasonNames.get(normalize(tag)));
  const selectedSubjects = activity.subjects ?? tags.map(tag => subjectNames.get(normalize(tag)));
  return {
    grades, seasons:seasons.filter(s => selectedSeasons.includes(s)),
    subjects:schoolSubjects.filter(s => selectedSubjects.includes(s)),
    tags:tags.filter(tag => !reservedGroup(tag))
  };
}

// The search term IT should not match words like „mit“ or „Zeit“.
export const matchesTerm = (text, term) => term === 'it' ? /\bit\b/u.test(text) : text.includes(term);

const collator = new Intl.Collator('de-AT', {numeric:true});
function groupLabel(tag) {
  const first = tag.trim().normalize('NFD').charAt(0).toLocaleUpperCase('de-AT');
  if (/[0-9]/.test(first)) return '0–9';
  return /[A-Z]/.test(first) ? first : '#';
}

// The input has already passed every active filter, including the selected tags.
// Searching inside the picker narrows the available choices only.
export function tagGroups(matches, selected, query = '') {
  const counts = new Map();
  const needle = normalize(query);
  for (const activity of matches) {
    for (const tag of new Set(activity.tags)) {
      if (!reservedGroup(tag) && !selected.has(tag) && matchesTerm(normalize(tag), needle)) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
  }
  const groups = new Map();
  for (const [tag, count] of [...counts].sort(([a],[b]) => collator.compare(a,b))) {
    const letter = groupLabel(tag);
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push({tag, count});
  }
  return groups;
}

const sentences = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('de-AT', { granularity: 'sentence' }) : null;

// Keep the invitation whole, even when the editor adds a longer description.
export function invitation(description) {
  const text = description?.trim();
  if (!text) return '';
  const first = sentences?.segment(text).containing(0).segment.trim()
    ?? text.match(/^.*?[.!?]“?(?=\s|$)/u)?.[0] ?? text;
  return first.length <= 90 ? first : '';
}

export function prepare(activity) {
  const ref = Number(activity.ref?.slice(3));
  const topic = Object.hasOwn(topics, activity.topic) ? activity.topic :
    Object.keys(topics).find(key => topics[key][1].includes(ref));
  const { title, description, steps, materials, summary, benefits } = activity;
  const classifications = classify(activity);
  const tools = (activity.apps ?? []).flatMap(app => [app.name, app.label]);
  const exercise = classroomExercise(activity);
  const text = [activity.ref, title, activity.trip?.route, ...tools, exercise && 'Arbeitsblatt', exercise?.title, exercise?.materials, ...(exercise?.steps ?? []), exercise?.question, summary, description, steps, materials, benefits, ...classifications.tags, ...classifications.grades.map(gradeLabel),
    ...classifications.seasons, ...classifications.subjects, topics[topic]?.[0]].join(' ');
  return { ...activity, topic, ...classifications, invitation: invitation(description), search: normalize(text), name: normalize(title) };
}

export const costs = {free:'Kostenlos', paid:'Kostenpflichtig', variable:'Je nach Angebot'};

// The longer travel estimate includes walking. Unspecified values always sort last.
export function filterTrips(items, {km, max, transfers, cost, order = 'km'} = {}) {
  const limits = Object.entries({km, max, transfers}).filter(([,n]) => n != null && n !== '');
  const value = a => a.trip?.[order] ?? Infinity;
  return items.filter(({trip}) =>
    (!cost || trip?.cost === cost) &&
    limits.every(([key,n]) => Number.isFinite(trip?.[key]) && trip[key] <= Number(n))
  ).sort((a,b) => value(a) - value(b) || a.title.localeCompare(b.title,'de-AT'));
}

export function tripFacts(trip) {
  if (!trip) return '';
  const {km, min, max, transfers, cost} = trip;
  const time = min != null && min !== max ? min + '–' + max : max;
  return [
    km != null && 'ca. ' + km.toLocaleString('de-AT') + ' km Luftlinie',
    max != null && 'ca. ' + time + ' Min.',
    transfers === 0 ? 'Direkt' : transfers != null && transfers + (transfers === 1 ? ' Umstieg' : ' Umstiege'),
    costs[cost]
  ].filter(Boolean).join(' · ');
}

// The public catalogue and the administration use identical limits and ordering.
export function tripControls(container, render) {
  const controls = {};
  for (const [key,label,options] of [
    ['km','Luftlinie ab Schule',[['','Alle Entfernungen'],...[2,5,10,20,50].map(n => [n,'Bis '+n+' km'])]],
    ['max','Anfahrt mit Fußweg',[['','Alle Zeiten'],...[20,30,45,60].map(n => [n,'Bis '+n+' Min.'])]],
    ['transfers','Umstiege',[['','Beliebig'],[0,'Ohne Umstieg'],[1,'Höchstens 1'],[2,'Höchstens 2']]],
    ['cost','Eintritt / Programm',[['','Alle Preise'],...Object.entries(costs)]],
    ['order','Sortieren nach',[['km','Nächste zuerst'],['max','Kürzeste Anfahrt'],['transfers','Wenigste Umstiege']]]
  ]) {
    const field = document.createElement('label');
    field.textContent = label;
    const select = document.createElement('select');
    select.name = key;
    for (const [value,text] of options) select.add(new Option(text,value));
    controls[key] = select;
    field.append(select);
    container.append(field);
  }
  container.onchange = render;
  const reset = () => { for (const select of Object.values(controls)) select.selectedIndex = 0; };
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Zurücksetzen';
  button.onclick = () => { reset(); render(); };
  container.append(button);
  return {
    reset,
    values: () => Object.fromEntries(Object.entries(controls).map(([key,select]) => [key,select.value]))
  };
}

// Choose any value in a group, but require a match in every active group.
export const filterFields = ['grades', 'seasons', 'subjects'];
export function matchesGroups(activity, selection, except) {
  return filterFields.every(field => field === except || !selection[field]?.length ||
    selection[field].some(value => activity[field].includes(value)));
}

export function results(activities, { query = '', topic, tags = [], pilot, tripFilters, ...selection }) {
  const terms = normalize(query).split(' ');
  const matches = activities.filter(a =>
    (topic === 'school' ? a.topic !== 'trips' : !topic || topic === a.topic) &&
    (!pilot || a.pilot) && matchesGroups(a, selection) &&
    tags.every(tag => a.tags.includes(tag)) &&
    terms.every(term => matchesTerm(a.search, term))
  );
  if (topic === 'trips') return filterTrips(matches, tripFilters);
  const inTitle = a => terms.every(term => matchesTerm(a.name, term));
  return matches.sort((a, b) => Number(inTitle(b)) - Number(inTitle(a)));
}

export function resolveId(activities, id) {
  return id ? activities.find(a => a.id === id || a.ref === id || a.legacyIds.includes(id)) : undefined;
}

// Original classroom exercises for existing public cards, never links to the source files.
// Match by immutable identity as well as reference. Only augment rows returned by the catalog.
const activitiesWithExercises = new Map([
  ['WL-089', ['987f137a-c625-51b3-a378-10d1e8b6ff16', 'Welche Schlaufe schafft die längste Blase?',
    'Zwei unterschiedlich große Schlaufen, fertige Seifenlösung, Papier und Stift',
    ['Vergleicht die Schlaufen zuerst im Trockenen. Welche wird die längere Blase erzeugen?',
     'Verwendet für beide Schlaufen dieselbe Lösung. Zieht jede Schlaufe dreimal gleich langsam durch die Luft.',
     'Notiert nach jedem Versuch, wie weit die Blase reicht. Zeichnet die längste Blase ein.'],
    'Was habt ihr gleich gehalten? Was würdet ihr beim nächsten Mal verändern?']],
  ['WL-091', ['b26a0e77-9b17-5118-b911-12cb5f74249e', 'Piratenpost rückwärts lesen',
    'Papier, Bleistift und ein zweites Blatt für die Lösung',
    ['Auf einer Flaschenpost steht „leSeg“. Beginne beim letzten Buchstaben und lies von rechts nach links.',
     'Entziffere nun den ganzen Satz „!ffihcS sad ni gietS“. Achte auch auf die Leerzeichen.',
     'Schreibe einen eigenen Satz rückwärts. Tauscht die Nachrichten und prüft mit dem Lösungsblatt.'],
    'Wie erkennt ihr beim Rückwärtslesen den Anfang eines Satzes?']],
  ['WL-100', ['36d9d440-cca4-56ca-ae84-8c628ccbcb5b', 'Ein Sprung mit der Leertaste',
    'Scratch mit einer Figur auf der Bühne',
    ['Notiere die y-Position deiner Figur. Starte mit dem Ereignis „Wenn Taste Leertaste gedrückt wird“.',
     'Ändere y um 40, warte 0,3 Sekunden und ändere y um −40. Teste den Sprung dreimal.',
     'Entferne die Pause und vergleiche die Bewegung. Setze sie wieder ein. Ändere jetzt nur den zweiten Wert auf −30.'],
    'Wo landet die Figur nach drei Sprüngen? Erkläre den Unterschied zum ersten Versuch.']],
  ['WL-110', ['68858520-b846-57f1-8384-24c0ed62bb85', 'Schaut der Drache wirklich zu dir?',
    'Fertig gefalteter Täuschungsdrache, ein zweiter Gegenstand und ein Blatt Papier',
    ['Stellt den Drachen und den zweiten Gegenstand nebeneinander. Zeichnet die Blickrichtung des Drachen ein.',
     'Betrachtet ihn zuerst von links, dann von rechts. Probiert es mit beiden Augen und anschließend mit einem geschlossenen Auge.',
     'Schaut seitlich auf den Kopf. Erkundet, welche Stellen nach innen gefaltet sind.'],
    'Was scheint sich zu bewegen? Was bleibt am Tisch an derselben Stelle?']],
  ['WL-113', ['8e543e9f-0d4f-5901-95da-a8bb18a6738e', 'Ein Bild mit vier Farben',
    'Papier, Lineal und vier Farbstifte',
    ['Zeichnet ein Rechteck mit einem Dreieck in der Mitte. Verbindet jede Dreiecksecke mit einem anderen Punkt am Rand. Die Linien dürfen sich nicht kreuzen.',
     'Benachbarte Flächen brauchen verschiedene Farben. Eine gemeinsame Ecke allein zählt nicht. Probiert zuerst drei Farben.',
     'Färbt nun auch die Mitte. Vergleicht eure Lösungen und zeichnet eine zweite Karte für ein anderes Team.'],
    'Warum braucht ihr für die vier Flächen in der ersten Karte vier Farben?']]
]);

export function classroomExercise(activity) {
  const match = activitiesWithExercises.get(activity.ref);
  if (!match || match[0] !== activity.id) return null;
  const [,title,materials,steps,question] = match;
  return {title,materials,steps,question};
}
