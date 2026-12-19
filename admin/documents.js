import { unzipSync, strFromU8 } from 'fflate';
import { normalize } from '../catalog.js';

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
    for (const [item,sources] of findings) {
      const row = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.disabled = item.trial_status === 'tried';
      const text = document.createElement('span');
      text.textContent = [item.ref, item.title, box.disabled && 'Już wypróbowane'].filter(Boolean).join(' · ');
      const source = document.createElement('small');
      source.textContent = sources.join(' / ');
      text.append(source);
      row.append(box,text);
      results.append(row);
      picked.set(item,box);
    }
    message('#doc-result','Przeczytane pliki: ' + count + '. Pasujące projekty: ' + findings.size +
      '. Pominięte pliki: ' + skipped.length + (skipped.length ? ' (' + skipped.slice(0,5).join(', ') + (skipped.length>5?'…':'') + ').' : '.'));
  }
  for (const el of files) el.onchange = () => check(el.files);
}
