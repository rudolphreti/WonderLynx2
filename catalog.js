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
  const text = [activity.ref, title, ...tools, summary, description, steps, materials, benefits, ...tags, topics[topic]?.[0]].join(' ');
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
