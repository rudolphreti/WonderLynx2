import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const text = (name: string) => readFileSync(name, 'utf8');
const source = (name: string) => text(join(root, name));
const label = z.string().trim().min(1);
const ref = z.string().regex(/^WL-\d{3}$/);
const identity = z.object({
  ref, id: z.uuid(), title: label, legacyIds: z.array(label)
});
const content = z.object({
  description: label, materials: label, benefits: label, tags: z.array(label)
});
const publicCard = identity.extend({
  ...content.shape, materials: label.optional(), benefits: label.optional()
});
const draft = identity.extend({
  summary: label, pilot: z.boolean(), legacyContent: content.nullable()
});
const csvRow = z.object({ ref, Aktivität: label, Kurzbeschreibung: label });
const clean = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim();

function assertUnique(values: string[], field: string) {
  if (new Set(values).size !== values.length) throw Error('Duplicate ' + field);
}

function checkIdentities(items: z.infer<typeof identity>[]) {
  assertUnique(items.map(a => a.ref), 'reference');
  assertUnique(items.map(a => a.id), 'UUID');
  assertUnique(items.flatMap(a => a.legacyIds), 'legacy address');
}

// Match by persistent reference only. Reordering a spreadsheet must not change any URL.
export function compare(csv: string, registry: unknown, existing: unknown) {
  const { activities: drafts } = z.object({
    schemaVersion: z.literal('staging-1'), language: z.literal('de-AT'),
    activities: z.array(draft).nonempty()
  }).parse(registry);
  const { activities: published } = z.object({
    activities: z.array(publicCard)
  }).parse(existing);
  const rows = z.array(csvRow).nonempty().parse(parse(csv, {
    bom: true, skip_empty_lines: true,
    columns(header: string[]) {
      if (header.join('|') !== 'ref|Aktivität|Kurzbeschreibung') throw Error('Unexpected CSV header');
      return header;
    }
  }));
  checkIdentities(drafts);
  checkIdentities(published);
  assertUnique(rows.map(r => r.ref), 'CSV reference');
  const input = new Map(rows.map(r => [r.ref, r]));
  const registered = new Map(drafts.map(d => [d.ref, d]));
  const live = new Map(published.map(a => [a.ref, a]));
  const conflicts: string[] = [];
  for (const r of rows) {
    const d = registered.get(r.ref);
    if (!d) { conflicts.push(r.ref + ': unregistered'); continue; }
    if (clean(r.Aktivität) !== clean(d.title)) conflicts.push(r.ref + ': title');
    if (clean(r.Kurzbeschreibung) !== clean(d.summary)) conflicts.push(r.ref + ': summary');
  }
  for (const d of drafts) {
    if (!input.has(d.ref)) conflicts.push(d.ref + ': missing CSV row');
    if (d.legacyContent && !live.has(d.ref)) conflicts.push(d.ref + ': missing public entry');
  }
  for (const a of published) {
    const d = registered.get(a.ref);
    if (!d || d.id !== a.id) {
      conflicts.push(a.ref + ': identity or content');
      continue;
    }
    if (clean(a.title) !== clean(d.title)) conflicts.push(a.ref + ': title');
    if (clean(a.description) !== clean(d.legacyContent?.description ?? d.summary)) {
      conflicts.push(a.ref + ': description');
    }
    for (const field of ['materials', 'benefits'] as const) {
      if (d.legacyContent && clean(a[field] ?? '') !== clean(d.legacyContent[field])) {
        conflicts.push(a.ref + ': ' + field);
      }
    }
    // Keep editorial additions while checking that no historical tag was lost.
    const oldTags = d.legacyContent?.tags ?? [];
    if (oldTags.some(tag => !a.tags.includes(tag === 'Experimente' ? 'Experiment' : tag))) {
      conflicts.push(a.ref + ': tags');
    }
    if (JSON.stringify(a.legacyIds.toSorted()) !== JSON.stringify(d.legacyIds.toSorted())) {
      conflicts.push(a.ref + ': legacyIds');
    }
  }
  // Explicit field allowlist for a local preview. Never copy source metadata or notes.
  const activities = drafts.map(({ id, ref, title, summary, pilot, legacyIds }) => {
    const a = live.get(ref);
    return {
      id, ref, title, summary, pilot, legacyIds, tags: a?.tags ?? [],
      description: a && clean(a.description) !== clean(summary) ? a.description : undefined,
      materials: a?.materials, benefits: a?.benefits,
      images: [ref + '.webp']
    };
  });
  const report = {
    csv: rows.length, registered: drafts.length, matched: drafts.filter(d => live.has(d.ref)).length,
    draftOnly: drafts.filter(d => !live.has(d.ref)).length,
    oldLinks: drafts.flatMap(d => d.legacyIds).length, pilot: drafts.filter(d => d.pilot).length,
    conflicts
  };
  return { activities, report };
}

type Activity = ReturnType<typeof compare>['activities'][number];

function uri(name: string, mime: string) {
  return 'data:' + mime + ';base64,' + readFileSync(join(root, name)).toString('base64');
}

function preview(activities: Activity[]) {
  const media = Object.fromEntries(activities.map(a => [a.ref, uri('images/' + a.images[0], 'image/webp')]));
  const data = JSON.stringify({ activities, media, private: true }).replaceAll('<', '\\u003c');
  const css = source('styles.css').replace('fonts/nunito.woff2', uri('fonts/nunito.woff2', 'font/woff2'));
  const js = source('script.js').replace('./catalog.js', uri('catalog.js', 'text/javascript'));
  return source('index.html')
    .replaceAll('images/mark.svg', uri('images/mark.svg', 'image/svg+xml'))
    .replace('images/lynx.webp', uri('images/lynx.webp', 'image/webp'))
    .replace('<script src="theme.js"></script>', () => '<script>' + source('theme.js') + '</script>')
    .replace('<link rel="stylesheet" href="styles.css">', () =>
      '<style>/*\n' + source('fonts/OFL.txt') + '\n*/\n' + css + '</style>')
    .replace('<script type="module" src="script.js"></script>', () =>
      '<script id="catalog-data" type="application/json">' + data + '</script>\n<script type="module">' + js + '</script>');
}

function main() {
  const [csv, staging, output, ...rest] = process.argv.slice(2);
  if (!csv || !staging || rest.length) throw Error('Usage: npm run catalog -- input.csv registry.json [../private.html]');
  const { activities, report } = compare(text(csv), JSON.parse(text(staging)), JSON.parse(source('data.json')));
  console.log(report);
  if (report.conflicts.length) { process.exitCode = 1; return; }
  if (!output) return;
  const path = join(realpathSync(dirname(output)), basename(output));
  if (!relative(root, path).startsWith('..' + sep) || !path.endsWith('.html')) {
    throw Error('Choose a new private HTML file outside the repository');
  }
  writeFileSync(path, preview(activities), { flag: 'wx', mode: 0o600 });
  console.log('Private HTML file created:', path);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
