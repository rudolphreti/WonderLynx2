import { readFileSync } from 'node:fs';
import { classify, prepare } from '../catalog.js';

const json = path => JSON.parse(readFileSync(new URL(path,import.meta.url)));
export const {apps, changes, additions} = json('./edition.json');
export const baseline = json('../data.json').activities.filter(a => !['WL-079','WL-080'].includes(a.ref));

export function examples() {
  return [...baseline,...additions].map(a => {
    const {extraTags = [],...patch} = changes[a.ref] ?? {};
    const card = {visibility:'draft', app_ids:[], ...a, ...patch,
      topic:prepare(a).topic, tags:[...new Set([...(patch.tags ?? a.tags),...extraTags])]};
    return {...card,...classify(card)};
  });
}
