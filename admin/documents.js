import { unzipSync, strFromU8 } from 'fflate';
import { normalize, gradesOf, gradeTags } from '../catalog.js';

const limit = 8 * 1024 * 1024;
const plain = /\.(txt|md|csv|tsv)$/i;
const office = /\.(docx|odt|xlsx|pdf)$/i;

async function pdfText(data) {
  const blob = PDF_EMBEDDED ? URL.createObjectURL(new Blob([PDF_EMBEDDED],{type:'text/javascript'})) : null;
  let reader, timer;
  try {
    reader = new Worker(blob || 'pdf.js');
    return await new Promise((resolve,reject) => {
      timer = setTimeout(() => reject(Error('timeout')),20000);
      // The PDF parser also announces readiness with an internal object.
      reader.onmessage = e => { if (typeof e.data === 'string') resolve(e.data); };
      reader.onerror = reject;
      reader.postMessage(data,[data.buffer]);
    });
  } finally {
    clearTimeout(timer);
    reader?.terminate();
    if (blob) URL.revokeObjectURL(blob);
  }
}

async function documentText(file, bytes) {
  if (/\.pdf$/i.test(file.name)) return pdfText(bytes);
  if (plain.test(file.name)) return strFromU8(bytes);
  const target = /^(word\/document\.xml|content\.xml|xl\/(sharedStrings|worksheets\/sheet\d+)\.xml)$/;
  let length = 0;
  const xml = unzipSync(bytes, {filter: entry => {
    if (!target.test(entry.name)) return false;
    length += entry.originalSize;
    if (length > limit) throw Error('size');
    return true;
  }});
  if (!Object.keys(xml).length) throw Error('format');
  return Object.values(xml).map(data => {
    const source = strFromU8(data);
    if (/<!DOCTYPE/i.test(source)) throw Error('doctype');
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    if (doc.querySelector('parsererror')) throw Error('xml');
    return [...doc.getElementsByTagNameNS('*','p'), ...doc.getElementsByTagNameNS('*','si'),
      ...doc.getElementsByTagNameNS('*','is')].map(node => node.textContent).join('\n');
  }).join('\n');
}

// A title is evidence for review only. Never infer trial, readiness or publication.
export function matchMentions(text, items) {
  const clean = s => ' ' + normalize(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim() + ' ';
  const content = clean(text);
  const matches = [];
  for (const item of items) {
    const terms = [item.ref, item.title, ...item.aliases || []].filter(Boolean);
    const term = terms.find(t => clean(t).length > 4 && content.includes(clean(t)));
    if (term) matches.push({item,term});
  }
  return matches;
}

// A reviewed report is selected separately from ordinary, unverified documents.
export function readTrials(text, items) {
  const [header,...lines] = text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
  if (header !== 'WonderLynx-Trials-v1\tid\tklasy\tpotwierdzenie' || !lines.length || lines.length > 2000) throw Error('format');
  const byRef = new Map(items.map(item => [item.ref,item]));
  const seen = new Set(), matches = [], missing = [];
  for (const line of lines) {
    const [ref,id,grades,evidence,...extra] = line.split('\t');
    if (!/^WL-\d{3,}$/.test(ref) || seen.has(ref) || !id || !/^[1-4]{1,4}$/.test(grades) ||
        new Set(grades).size !== grades.length || !evidence?.trim() || evidence.length > 500 || extra.length) throw Error('row');
    seen.add(ref);
    const item = byRef.get(ref);
    if (!item || item.id !== id) { missing.push(ref); continue; }
    const current = gradesOf(item.tags);
    const addGrades = current.length ? [] : gradeTags.filter((_,i) => grades.includes(String(i+1)));
    const label = current.length ? 'Zachowane klasy' : 'Proponowane klasy';
    const conflict = item.trial_status === 'not_tried' || !['ready','unknown'].includes(item.readiness);
    matches.push({item:{...item,addGrades}, evidence, conflict,
      label:label + ' · ' + (current.length ? current : addGrades).map(t=>t[0]).join(', ')});
  }
  return {matches,missing};
}

export function documentsPanel({records, markTried, message}) {
  const dialog = document.querySelector('#documentation');
  const results = dialog.querySelector('#mentions');
  const save = dialog.querySelector('#confirm-trials');
  const files = dialog.querySelectorAll('input[type=file]');
  let version = 0;
  const picked = new Map();
  function reset() {
    version++;
    results.replaceChildren();
    picked.clear();
    save.disabled = true;
    message('#doc-result');
    for (const el of files) el.value = '';
  }
  dialog.onclose = reset;
  dialog.querySelector('.exit').onclick = () => dialog.close();
  document.querySelector('#documents').onclick = () => dialog.showModal();
  save.onclick = () => {
    const selection = [...picked].filter(([,box]) => box.checked).map(([a])=>a);
    if (!selection.length) return;
    markTried(selection);
    dialog.close();
  };
  results.onchange = () => { save.disabled = !results.querySelector('input:checked'); };
  function display(item, sources, reviewed = false, conflict = false) {
    const row = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.disabled = item.trial_status === 'tried' && item.readiness === 'ready' && !item.addGrades?.length;
    box.checked = reviewed && !box.disabled && !conflict;
    const text = document.createElement('span');
    text.textContent = [item.ref, item.title, box.disabled && 'Bez zmian', conflict && 'Sprawdź wcześniejszy status'].filter(Boolean).join(' · ');
    const source = document.createElement('small');
    source.textContent = sources.join(' / ');
    text.append(source);
    row.append(box,text);
    results.append(row);
    picked.set(item,box);
  }
  const report = dialog.querySelector('#trial-file');
  report.onchange = async () => {
    const [file] = report.files;
    reset();
    const run = version;
    try {
      if (!file || file.size > 2 * 1024 * 1024) throw Error('size');
      const text = await file.text();
      if (run !== version) return;
      const {matches,missing} = readTrials(text, records());
      for (const {item, evidence, label, conflict} of matches) display(item,[evidence,label],true,conflict);
      results.onchange();
      message('#doc-result','Dopasowane karty: ' + matches.length + '. ' +
        (missing.length ? 'Brak zgodnej karty: ' + missing.join(', ') + '. ' : '') +
        'Sprawdź zaznaczenia. Sprzeczne statusy wymagają ręcznego wyboru.', !!missing.length);
    } catch {
      if (run === version) message('#doc-result','Wybierz prawidłowy raport prób WonderLynx w formacie TSV do 2 MiB.',true);
    }
  };
  async function check(source) {
    const all = [...source];
    reset();
    const run = version;
    const items = records();
    const findings = new Map();
    const skipped = [];
    let total = 0, count = 0;
    for (const file of all) {
      if (run !== version) return;
      if (!(plain.test(file.name) || office.test(file.name)) || file.size > limit ||
        count >= 250 || total + file.size > 64 * 1024 * 1024) {
        skipped.push(file.name);
        continue;
      }
      total += file.size;
      message('#doc-result','Sprawdzam dokumenty… ' + (count + 1));
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (run !== version) return;
        const text = await documentText(file,bytes);
        if (run !== version) return;
        if (!text.trim()) throw Error('empty');
        for (const {item,term} of matchMentions(text,items)) {
          if (!findings.has(item)) findings.set(item,[]);
          findings.get(item).push(file.name + ' · „' + term + '”');
        }
        count++;
      } catch { skipped.push(file.name); }
    }
    if (run !== version) return;
    for (const [item,sources] of findings) display(item,sources);
    message('#doc-result','Przeczytane pliki: ' + count + '. Pasujące projekty: ' + findings.size +
      '. Pominięte pliki: ' + skipped.length + (skipped.length ? ' (' + skipped.slice(0,5).join(', ') + (skipped.length>5?'…':'') + ').' : '.'));
  }
  for (const el of files) if (el !== report) el.onchange = () => check(el.files);
}
