import { createClient } from '@supabase/supabase-js';
import { normalize, topics, gradeTags, normalTags, gradesOf } from '../catalog.js';

import { url, key } from '../supabase.js';
const $ = selector => document.querySelector(selector);
const examples = $('#examples') && JSON.parse($('#examples').textContent);
const states = {
  readiness: { unknown:'Nie ustalono', idea:'Pomysł', in_progress:'W opracowaniu', ready:'Gotowy', needs_revision:'Do poprawy' },
  trial_status: { unknown:'Brak informacji', not_tried:'Niewypróbowany', tried:'Wypróbowany' },
  visibility: { draft:'Szkic', published:'Publiczny', archived:'Archiwum' }
};
const dialog = $('#editor');
const fields = $('#details').elements;
const statusKeys = Object.keys(states);
const editable = ['title','description','steps','materials','benefits','safety','topic','tags', ...statusKeys];
const note = $('#body');
const notes = new Map();
let client, items = [], selected, original, oldNote, pending = false;
let demoMode = false;
const blank = { readiness:'unknown', trial_status:'unknown', visibility:'draft' };

function message(target, text = '', error = false) {
  $(target).textContent = text;
  $(target).classList.toggle('error', error);
}

function explain(error) {
  if (error.code === 'invalid_credentials') return 'Sprawdź adres e-mail i hasło do aplikacji.';
  if (error.code === 'email_not_confirmed') return 'Najpierw potwierdź adres e-mail w Supabase.';
  if (error.code === '42501') return 'Brak uprawnień do tej operacji.';
  if (error.code === 'PGRST116' || error.code === '23505') return 'Nie zapisano. Dane zmieniły się lub nie masz uprawnień. Odśwież listę i sprawdź kartę.';
  if (error.code === 'PGRST301' || error.status === 401) return 'Sprawdź sesję i klucz publiczny projektu. Zaloguj się ponownie.';
  if (error.status === 429) return 'Za dużo prób. Odczekaj chwilę przed kolejną.';
  return 'Nie można potwierdzić operacji. Sprawdź połączenie z Supabase i odśwież listę przed ponowieniem.' +
    (error.code ? ' Kod: ' + error.code : '');
}

for (const [k, labels] of Object.entries(states)) {
  const filter = $('#by-' + k);
  filter.add(new Option('Wszystkie',''));
  for (const [value, text] of Object.entries(labels)) {
    filter.add(new Option(text,value));
    fields[k].add(new Option(text,value));
  }
  filter.onchange = render;
}
fields.topic.add(new Option('Wybierz…',''));
for (const [k,[label]] of Object.entries(topics)) fields.topic.add(new Option(label,k));

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function thumbnail(img,a) {
  const file = a.images?.[0];
  const fallback = $('.brand img').src;
  img.onerror = () => { img.onerror = null; img.src = fallback; };
  if (!/^WL-\d{3,}\.webp$/.test(file)) img.src = fallback;
  else if (!examples) img.src = '../images/' + file;
  else img.src = examples.media[file] ? 'data:image/webp;base64,' + examples.media[file] : fallback;
}

function clearFilters() {
  $('#search').value = '';
  $('#by-tag').value = $('#by-grade').value = '';
  for (const k of statusKeys) $('#by-' + k).value = '';
}

function updateTags() {
  const filter = $('#by-tag');
  const previous = filter.value;
  const tags = new Set(items.flatMap(a => normalTags(a.tags)));
  filter.replaceChildren(new Option('Wszystkie',''));
  for (const tag of [...tags].sort((a,b) => a.localeCompare(b,'de-AT'))) {
    filter.add(new Option(tag,tag));
  }
  if (tags.has(previous)) filter.value = previous;
}

function gradePicker(title) {
  const group = element('div', '', 'grade-picker');
  group.setAttribute('role','group');
  group.setAttribute('aria-label','Klasy · ' + title);
  for (const [index,tag] of gradeTags.entries()) {
    const label = element('label');
    const box = element('input');
    box.type = 'checkbox';
    box.value = tag;
    box.setAttribute('aria-label','Klasa ' + (index + 1) + ' · ' + title);
    label.append(box, String(index + 1));
    group.append(label);
  }
  return group;
}

function checkGrades(group, tags) {
  for (const box of group.querySelectorAll('input')) box.checked = tags.includes(box.value);
}

function chosenGrades(group) {
  return Array.from(group.querySelectorAll('input:checked'), box => box.value);
}

const editorGrades = gradePicker('Projekt');
$('#editor-grades').append(editorGrades);
for (const [i,tag] of gradeTags.entries()) $('#by-grade').add(new Option('Klasa ' + (i+1), tag));
$('#by-grade').onchange = render;

const rows = new WeakMap();
const quickJobs = new Map();
let toastTimer;
function notify(text, error = false) {
  clearTimeout(toastTimer);
  message('#save-status', text, error);
  toastTimer = setTimeout(() => message('#save-status'), error ? 8500 : 2400);
}

function makeRow(a) {
  const row = element('tr');
  const title = element('th');
  title.scope = 'row';
  const button = element('button','','card');
  const image = element('img');
  image.alt = '';
  image.loading = 'lazy';
  button.append(image, element('span','','name'));
  button.onclick = () => openEditor(a);
  title.append(button);
  row.append(title);
  for (const key of statusKeys) {
    const cell = element('td');
    const label = element('label');
    const caption = $('#head-' + key).textContent;
    const select = element('select');
    select.dataset.field = key;
    for (const [value,text] of Object.entries(states[key])) select.add(new Option(text,value));
    select.onchange = () => {
      if (key === 'visibility' && select.value === 'published' && !confirmPublication(a.title)) {
        select.value = quickJobs.get(a)?.values.visibility ?? a.visibility;
        return;
      }
      select.className = select.value;
      queueChange(a, key, select.value);
    };
    label.append(element('span',caption,'mobile-label'), select);
    cell.append(label);
    row.append(cell);
  }
  const cell = element('td');
  const grades = gradePicker(a.title);
  grades.onchange = () => queueChange(a,'tags',[...normalTags(a.tags), ...chosenGrades(grades)]);
  cell.append(element('span','Klasy','mobile-label'), grades);
  row.append(cell);
  rows.set(a,row);
  syncRow(a);
  return row;
}

function syncRow(a) {
  const row = rows.get(a);
  const title = row.querySelector('.name');
  title.textContent = a.title;
  title.prepend(element('small', [a.ref,topics[a.topic]?.[0]].filter(Boolean).join(' · ')));
  thumbnail(row.querySelector('img'),a);
  for (const select of row.querySelectorAll('select')) {
    const key = select.dataset.field;
    select.setAttribute('aria-label',$('#head-' + key).textContent + ' · ' + a.title);
    select.value = select.className = a[key];
  }
  checkGrades(row.querySelector('.grade-picker'), a.tags);
}

function confirmPublication(title) {
  return demoMode || confirm('Opublikować „' + title + '”? Projekt będzie dostępny dla wszystkich na stronie WonderLynx.');
}

// A single writer per row keeps consecutive checkbox changes in order even on a slow connection.
function queueChange(a, field, value) {
  let job = quickJobs.get(a);
  if (!job) {
    job = {values:{}, saving:false};
    quickJobs.set(a,job);
    rows.get(a).setAttribute('aria-busy','true');
    rows.get(a).querySelector('button').disabled = true;
    $('#logout').disabled = $('#refresh').disabled = true;
  }
  job.values[field] = value;
  if (!job.saving) {
    clearTimeout(job.timer);
    job.timer = setTimeout(() => flushRow(a,job), field === 'tags' ? 250 : 0);
  }
}

async function flushRow(a,job) {
  job.saving = true;
  const name = a.ref || a.title;
  try {
    while (Object.keys(job.values).length) {
      const changes = job.values;
      job.values = {};
      for (const key in changes) {
        if (JSON.stringify(changes[key]) === JSON.stringify(a[key])) delete changes[key];
      }
      if (!Object.keys(changes).length) continue;
      Object.assign(a, await saveActivity(a,changes));
    }
    notify(name + (demoMode ? ' · Zapisano w demo' : ' · Zapisano'));
  } catch (e) {
    notify(name + ' · ' + explain(e),true);
  } finally {
    quickJobs.delete(a);
    const row = rows.get(a);
    row.removeAttribute('aria-busy');
    row.querySelector('button').disabled = false;
    $('#logout').disabled = $('#refresh').disabled = quickJobs.size > 0;
    syncRow(a);
    updateTags();
    render();
  }
}

function render() {
  const stats = $('#stats');
  stats.replaceChildren();
  for (const [label,k,value] of [
    ['Wszystkie projekty'], ['Gotowe do zajęć','readiness','ready'],
    ['Wypróbowane','trial_status','tried'], ['Szkice','visibility','draft'],
    ['Publiczne','visibility','published']
  ]) {
    const button = element('button',label);
    button.append(element('b',String(items.filter(a=>!k || a[k] === value).length)));
    button.onclick = () => {
      clearFilters();
      if (k) $('#by-' + k).value = value;
      render();
    };
    stats.append(button);
  }
  const terms = normalize($('#search').value).split(' ');
  const tag = $('#by-tag').value;
  const grade = $('#by-grade').value;
  const matches = items.filter(a => {
    if (grade === 'unassigned' ? gradesOf(a.tags).length : grade && !a.tags.includes(grade)) return false;
    if (tag && !a.tags.includes(tag)) return false;
    const text = normalize([a.ref,a.title,a.description,...a.tags].join(' '));
    return terms.every(t=>text.includes(t)) && statusKeys.every(k => {
      const value = $('#by-' + k).value;
      return !value || a[k] === value;
    });
  });
  $('#count').textContent = 'Wyniki: ' + matches.length;
  const body = $('#cards');
  const next = matches.map(a => rows.get(a) || makeRow(a));
  // Leave other focused inputs in place during autosave.
  if (body.childElementCount !== next.length || next.some((row,i) => row !== body.children[i])) {
    body.replaceChildren(...next);
  }
  $('#no-results').hidden = !!matches.length;
}

async function load() {
  if (!demoMode) {
    const { data,error } = await client.from('wl_activities').select('*').order('title');
    if (error) throw error;
    items = data;
  }
  items.sort((a,b)=>a.title.localeCompare(b.title,'de-AT'));
  updateTags();
  render();
}

function loginBusy(busy) {
  for (const el of $('#login').elements) el.disabled = busy;
}

async function endSession() {
  const active = client;
  client = null;
  if (active) {
    try { await active.auth.signOut({scope:'local'}); }
    finally { await active.auth.stopAutoRefresh(); }
  }
}

async function start(demoRequested) {
  demoMode = demoRequested;
  loginBusy(true);
  message('#login-error');
  try {
    if (demoMode) {
      items = structuredClone(examples.demo);
    } else {
      client = createClient(url,key,{auth:{
        persistSession:false, detectSessionInUrl:false, autoRefreshToken:true
      }});
      const {data,error} = await client.auth.signInWithPassword({
        email: $('#email').value.trim(), password: $('#password').value
      });
      if (error) throw error;
      const check = await client.from('wl_admins').select('user_id').eq('user_id',data.user.id).maybeSingle();
      if (check.error) throw check.error;
      if (!check.data) {
        message('#login-error','To konto nie ma uprawnień administratora.',true);
        return;
      }
    }
    await load();
    $('#mode').textContent = demoMode ? 'Demo' : 'Supabase';
    $('#publication').textContent = demoMode
      ? 'Tryb demonstracyjny. Zapis i zmiana widoczności działają tylko w tej karcie.'
      : 'Po publikacji treść projektu będzie widoczna na stronie. Nie wpisuj danych dzieci.';
    $('#logout').textContent = demoMode ? 'Wyjdź' : 'Wyloguj';
    $('#info').textContent = demoMode
      ? 'Tryb demonstracyjny · Zmiany pozostają tylko w tej karcie do chwili wyjścia lub odświeżenia.'
      : 'Zmiany w tabeli zapisują się automatycznie. Na stronie widać tylko projekty oznaczone jako „Publiczny”.';
    $('#dashboard').hidden = $('#logout').hidden = false;
    $('#welcome').hidden = true;
  } catch (e) {
    message('#login-error',explain(e),true);
  } finally {
    $('#password').value = '';
    try { if (!$('#welcome').hidden) await endSession(); }
    finally { loginBusy(false); }
  }
}
$('#login').onsubmit = event => { event.preventDefault(); start(false); };
if (examples) $('#demo').onclick = () => start(true);
window.addEventListener('pageshow', event => {
  if (event.persisted && !demoMode) location.reload();
});
$('#logout').onclick = async () => {
  $('#dashboard').hidden = $('#logout').hidden = true;
  $('#welcome').hidden = false;
  $('#mode').textContent = 'Administracja';
  $('#login').reset();
  clearFilters();
  items = [];
  updateTags();
  notes.clear();
  message('#notice');
  message('#save-status');
  render();
  loginBusy(true);
  try { await endSession(); }
  finally { loginBusy(false); }
};
$('#search').oninput = render;
$('#by-tag').onchange = render;
$('#reset').onclick = () => { clearFilters(); render(); };
$('#new').onclick = () => openEditor({...blank,tags:[]});
$('#refresh').onclick = async () => {
  $('#refresh').disabled = $('#logout').disabled = $('#new').disabled = $('#cards').inert = true;
  try { await load(); message('#notice','Odświeżono'); }
  catch(e) { message('#notice',explain(e),true); }
  finally { $('#refresh').disabled = $('#logout').disabled = $('#new').disabled = $('#cards').inert = false; }
};

function snapshot() {
  return { ...Object.fromEntries(editable.map(k=>[k,fields[k].value])), grades: chosenGrades(editorGrades) };
}
function dirty() {
  return dialog.open && (JSON.stringify(original)!==JSON.stringify(snapshot()) ||
    (oldNote !== undefined && note.value !== (oldNote ?? '')));
}
function close() {
  if (pending || (dirty() && !confirm('Porzucić niezapisane zmiany?'))) return;
  dialog.close();
  selected = original = oldNote = undefined;
  $('#details').reset();
  note.value = '';
}
window.onbeforeunload = event => {
  if (pending || quickJobs.size || dirty()) { event.preventDefault(); event.returnValue = true; }
};
dialog.oncancel = event => { event.preventDefault(); close(); };
$('#close').onclick = $('#cancel').onclick = close;
function busy(value) {
  pending = value;
  $('#details fieldset').disabled = $('#close').disabled = value;
  note.disabled = $('#save-note').disabled = value || oldNote === undefined;
}

async function openEditor(a) {
  selected = a;
  message('#result');
  message('#note-result');
  $('#edit-title').textContent = a.id ? 'Edycja projektu' : 'Nowy projekt';
  thumbnail($('#image'),a);
  fillForm(a);
  note.value = '';
  oldNote = undefined;
  busy(false);
  $('#private').hidden = !a.id;
  dialog.showModal();
  dialog.scrollTop = 0;
  if (a.id) await loadNote(a);
}

async function loadNote(a) {
  message('#note-result','Wczytywanie…');
  try {
    let value = notes.get(a.id) ?? null;
    if (!demoMode) {
      const {data,error} = await client.from('wl_notes').select('body').eq('activity_id',a.id).maybeSingle();
      if (error) throw error;
      value = data?.body ?? null;
    }
    if (selected !== a) return;
    oldNote = value;
    note.value = value ?? '';
    busy(pending);
    message('#note-result');
  } catch (e) {
    if (selected === a) message('#note-result',explain(e),true);
  }
}

async function saveActivity(a, changes) {
  if (demoMode) return {...a, ...changes, id:a.id ?? crypto.randomUUID()};
  const table = client.from('wl_activities');
  let query;
  if (!a.id) {
    query = table.insert(changes);
  } else {
    // Check text in memory. Guard status and grade changes in the UPDATE itself.
    const publishing = changes.visibility === 'published';
    const compare = publishing ? editable : Object.keys(changes).filter(k => !statusKeys.includes(k) && k !== 'tags');
    if (compare.length) {
      const current = await table.select('*').eq('id',a.id).single();
      if (current.error) throw current.error;
      if (compare.some(k => JSON.stringify(current.data[k]) !== JSON.stringify(a[k]))) {
        throw {code:'PGRST116'};
      }
    }
    query = table.update(changes).eq('id',a.id).eq('visibility',a.visibility);
    for (const key of ['readiness','trial_status']) {
      if (publishing || key in changes) query = query.eq(key,a[key]);
    }
    if (publishing || 'tags' in changes) {
      // PostgreSQL array literal. Preserve tags added by another editor.
      const tags = a.tags.map(tag => JSON.stringify(tag)).join(',');
      query = query.eq('tags','{' + tags + '}');
    }
  }
  const {data,error} = await query.select().single();
  if (error) throw error;
  if ('BroadcastChannel' in window && (a.visibility === 'published' || data.visibility === 'published')) {
    const channel = new BroadcastChannel('wonderlynx-catalog');
    channel.postMessage('refresh');
    channel.close();
  }
  return data;
}

function fillForm(a) {
  for (const k of editable) fields[k].value = k === 'tags' ? normalTags(a.tags).join(', ') : a[k] ?? '';
  checkGrades(editorGrades, a.tags);
  original = snapshot();
}

$('#details').onsubmit = async event => {
  event.preventDefault();
  const values = snapshot();
  if (!values.title.trim() || !values.description.trim()) {
    message('#result','Uzupełnij tytuł i konkretny opis zajęć.',true);
    return;
  }
  const creating = !selected.id;
  const changes = {};
  for (const k of editable) {
    if (k === 'tags') {
      const changedTags = creating || values.tags !== original.tags;
      if (!changedTags && JSON.stringify(values.grades) === JSON.stringify(original.grades)) continue;
      const tags = changedTags ? [...new Set(values.tags.split(',').map(t=>t.trim()).filter(Boolean))]
        : normalTags(selected.tags);
      if (gradesOf(tags).length) return message('#result','Wybierz klasy za pomocą pól wyboru nad opisem.',true);
      changes.tags = [...tags,...values.grades];
    } else if (creating || values[k] !== original[k]) {
      changes[k] = values[k].trim() || null;
    }
  }
  if (!Object.keys(changes).length) return message('#result','Brak zmian w projekcie.');
  if (values.visibility === 'published' && !confirmPublication(values.title)) return;
  busy(true);
  message('#result','Zapisywanie…');
  try {
    const saved = await saveActivity(selected,changes);
    if (creating) items.push(saved);
    else items[items.indexOf(selected)] = saved;
    selected = saved;
    fillForm(saved);
    items.sort((a,b)=>a.title.localeCompare(b.title,'de-AT'));
    updateTags();
    render();
    $('#edit-title').textContent = 'Edycja projektu';
    message('#result',demoMode ? 'Zapisano w demo.' : 'Projekt zapisany w Supabase.');
    if (oldNote === undefined) {
      $('#private').hidden = false;
      await loadNote(saved);
    }
  } catch (e) { message('#result',explain(e),true); }
  finally { busy(false); }
};

$('#private').onsubmit = async event => {
  event.preventDefault();
  if (oldNote === undefined || !selected.id || pending) return;
  const body = note.value;
  if (body === (oldNote ?? '')) return message('#note-result','Brak zmian w notatce.');
  busy(true);
  try {
    const id = selected.id;
    if (demoMode) notes.set(id,body);
    else {
      const table = client.from('wl_notes');
      if (oldNote !== null) {
        const current = await table.select('body').eq('activity_id',id).single();
        if (current.error) throw current.error;
        if (current.data.body !== oldNote) throw {code:'PGRST116'};
      }
      const query = oldNote === null ? table.insert({activity_id:id,body})
        : table.update({body}).eq('activity_id',id);
      const {error} = await query.select('activity_id').single();
      if (error) throw error;
    }
    oldNote = body;
    message('#note-result',demoMode ? 'Notatka zapisana w demo.' : 'Zapisano prywatną notatkę.');
  } catch(e) { message('#note-result',explain(e),true); }
  finally { busy(false); }
};
