// Stable WL references keep classification independent of title and display order.
export const topics = {
  nature: ['Natur', [23, 64, 65, 76, 77, 89, 96, 115, 117]],
  art: ['Kreativität', [1, 2, 10, 14, 17, 21, 22, 27, 50, 51, 58, 59, 78, 79, 80, 83, 90, 110, 114, 124]],
  music: ['Musik', [3, 20, 35, 46, 48, 52, 53, 61, 63, 72, 73, 74, 75, 81, 85, 87, 88, 92, 122]],
  sport: ['Bewegung', [8, 9, 15, 26, 30, 32, 66, 69, 71, 101, 102, 103, 108]],
  science: ['Wissen', [4, 6, 7, 13, 16, 18, 28, 29, 33, 34, 38, 39, 40, 42, 60, 68, 70, 82, 84, 91, 93, 95, 104, 105, 113, 116, 118, 119]],
  tech: ['Technik', [5, 19, 24, 25, 37, 41, 49, 62, 67, 98, 99, 100, 107, 109, 120, 121]],
  social: ['Miteinander', [11, 12, 31, 36, 43, 44, 45, 47, 54, 55, 56, 57, 86, 94, 97, 106, 111, 112, 123]],
};

export function normalize(value) {
  return value.normalize('NFC').toLocaleLowerCase('de-AT')
    .replaceAll('ä', 'ae').replaceAll('ü', 'ue').replaceAll('ö', 'oe')
    .replaceAll('ß', 'ss').trim().replace(/\s+/g, ' ')
    .replace(/\bexperimente\b/g, 'experiment');
}

// Grade tags are stored with the activity and edited separately from free-form tags.
export const gradeTags = [1, 2, 3, 4].map(number => number + '. Klasse');
export const normalTags = tags => tags.filter(t => !gradeTags.includes(t));
export const gradesOf = tags => gradeTags.filter(t => tags.includes(t));

export function prepare(activity) {
  const ref = Number(activity.ref?.slice(3));
  const topic = Object.hasOwn(topics, activity.topic) ? activity.topic :
    Object.keys(topics).find(key => topics[key][1].includes(ref));
  const { title, description, steps, materials, tags, summary, benefits } = activity;
  const tools = (activity.apps ?? []).flatMap(app => [app.name, app.label]);
  const exercise = classroomExercise(activity);
  const text = [activity.ref, title, ...tools, exercise && 'Arbeitsblatt', exercise?.title, exercise?.materials, ...(exercise?.steps ?? []), exercise?.question, summary, description, steps, materials, benefits, ...tags, topics[topic]?.[0]].join(' ');
  return { ...activity, topic, search: normalize(text), name: normalize(title) };
}

export function results(activities, { query = '', topic, tags = [], favorites, sort, pilot }) {
  const terms = normalize(query).split(' ');
  const matches = activities.filter(a =>
    (!topic || topic === a.topic) && (!pilot || a.pilot) &&
    (!favorites || favorites.has(a.id)) && tags.every(tag => a.tags.includes(tag)) &&
    terms.every(term => a.search.includes(term))
  );
  const inTitle = a => terms.every(term => a.name.includes(term));
  return matches.sort((a, b) => {
    if (sort === 'az') return a.title.localeCompare(b.title, 'de-AT') || a.id.localeCompare(b.id);
    return Number(inTitle(b)) - Number(inTitle(a));
  });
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
    'Warum braucht ihr für die vier Flächen in der ersten Karte vier Farben?']],
  ['WL-122', ['577e26d0-6928-5d39-9bed-997c3384fd3f', 'Vier Töne, ein Name',
    'Chromatisches Glockenspiel oder Keyboard, Papier mit Notenlinien',
    ['Schreibt im Violinschlüssel vier Noten. Beginnt auf der dritten Linie mit einem b-Vorzeichen. Es folgen der zweite Zwischenraum und der dritte Zwischenraum.',
     'Setzt die letzte Note wieder auf die dritte Linie, diesmal mit einem Auflösungszeichen. Lest die vier deutschen Notennamen.',
     'Spielt die Folge langsam. Vergleicht den ersten und den letzten Ton. Welcher Komponist steckt in der Tonfolge?'],
    'Wie verändert das Auflösungszeichen den Klang? Zeichnet die vier Noten und schreibt die Buchstaben darunter.']]
]);

export function classroomExercise(activity) {
  const match = activitiesWithExercises.get(activity.ref);
  if (!match || match[0] !== activity.id) return null;
  const [,title,materials,steps,question] = match;
  return {title,materials,steps,question};
}
