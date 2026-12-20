import '../theme.js';
import { createClient } from '@supabase/supabase-js';
import { normalize, matchesTerm, topics, costs, tripFacts, tripControls, filterTrips, gradeLevels, gradeLabel, reservedGroup, seasons, schoolSubjects } from '../catalog.js';

import { cardFiles } from './resources.js';
import { activityColumns, saveExisting } from './activity-save.js';
import { appLibrary } from './apps.js';
import { url, key } from '../supabase.js';
const $ = selector => document.querySelector(selector);
const examples = $('#examples') && JSON.parse($('#examples').textContent);
const states = {
  visibility: { draft:'Entwurf', published:'Öffentlich', archived:'Archiviert' }
};
const dialog = $('#editor');
const fields = $('#details').elements;
const statusKeys = Object.keys(states);
const editable = ['title','description','steps','materials','benefits','safety','topic','tags', ...statusKeys];
const note = $('#body');
const notes = new Map();
let items = [], selected, original, oldNote, pending = false;
const client = createClient(url, key, {auth:{
  storageKey:'wonderlynx2-admin-session',
  persistSession:!examples, autoRefreshToken:true, detectSessionInUrl:false
}});
let sessionUser;
let demoMode = false;
let columns = activityColumns;
const blank = { visibility:'draft' };

function message(target, text = '', error = false) {
  $(target).textContent = text;
  $(target).classList.toggle('error', error);
}

function explain(error) {
  if (error.message === 'Migration 08-grades.sql fehlt.' || error.message === 'Migration 09-seasons-subjects.sql fehlt.') return error.message;
  if (error.code === 'invalid_credentials') return 'Prüfe deine E-Mail-Adresse und dein Passwort.';
  if (error.code === 'email_not_confirmed') return 'Bestätige zuerst deine E-Mail-Adresse in Supabase.';
  if (error.code === '42501') return 'Für diese Aktion fehlt dir die Berechtigung.';
  if (error.code === 'PGRST116') return 'Nicht gespeichert. Prüfe deine Zugriffsrechte und versuche es erneut. Deine Änderungen bleiben im Formular.';
  if (error.code === '23505') return 'Nicht gespeichert. Dieser Eintrag ist bereits vorhanden.';
  if (error.code === 'PGRST301' || error.status === 401) return 'Prüfe die Sitzung und den öffentlichen Projektschlüssel. Melde dich erneut an.';
  if (error.status === 429) return 'Zu viele Versuche. Bitte warte einen Moment.';
  return 'Die Aktion konnte nicht bestätigt werden. Prüfe die Verbindung zu Supabase und aktualisiere die Liste vor dem nächsten Versuch.' +
    (error.code ? ' Fehlercode ' + error.code : '');
}

for (const [k, labels] of Object.entries(states)) {
  const filter = $('#by-' + k);
  filter.add(new Option('Alle',''));
  for (const [value, text] of Object.entries(labels)) {
    filter.add(new Option(text,value));
    fields[k].add(new Option(text,value));
  }
}
fields.topic.add(new Option('Auswählen …',''));
for (const [k,[label]] of Object.entries(topics)) {
  fields.topic.add(new Option(label,k));
  $('#by-topic').add(new Option(label,k));
}
if (new URL(location.href).searchParams.get('topic') === 'trips') $('#by-topic').value = 'trips';
const tripFilters = tripControls($('#trip-filters'),render);
const tripFields = $('#trip-fields');
for (const [value,text] of Object.entries(costs)) fields.cost.add(new Option(text,value));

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
  else if (!examples) img.src = '../images/' + file + (['WL-109.webp','WL-110.webp'].includes(file) ? '?v=2' : '');
  else img.src = examples.media[file] ? 'data:image/webp;base64,' + examples.media[file] : fallback;
}

function clearFilters() {
  $('#search').value = '';
  for (const filter of $('.filters').querySelectorAll('select')) filter.value = '';
  tripFilters.reset();
}

function updateTags() {
  const filter = $('#by-tag');
  const previous = filter.value;
  const tags = new Set(items.flatMap(a => a.tags));
  filter.replaceChildren(new Option('Alle',''));
  for (const tag of [...tags].sort((a,b) => a.localeCompare(b,'de-AT'))) {
    filter.add(new Option(tag,tag));
  }
  if (tags.has(previous)) filter.value = previous;
}

function choicePicker(title, options) {
  const group = element('div', '', 'grade-picker');
  group.setAttribute('role','group');
  group.setAttribute('aria-label',title);
  for (const tag of options) {
    const label = element('label');
    const box = element('input');
    box.type = 'checkbox';
    box.value = tag;
    box.setAttribute('aria-label',(typeof tag === 'number' ? gradeLabel(tag) : tag) + ' · ' + title);
    label.append(box, String(tag));
    group.append(label);
  }
  return group;
}

function markValues(group, values) {
  for (const box of group.querySelectorAll('input')) box.checked = values.some(value => String(value) === box.value);
}

function chosenValues(group) {
  return Array.from(group.querySelectorAll('input:checked'), box => box.value);
}

const gradePicker = title => choicePicker('Klassen · ' + title,gradeLevels);
const chosenGrades = group => chosenValues(group).map(Number);
const editorGrades = gradePicker('Projekt');
const editorSeasons = choicePicker('Jahreszeiten',seasons);
const editorSubjects = choicePicker('Schulfächer',schoolSubjects);
$('#editor-subjects').append(editorSubjects);
for (const season of seasons) $('#by-season').add(new Option(season,season));
for (const subject of schoolSubjects) $('#by-subject').add(new Option(subject,subject));
$('#editor-seasons').append(editorSeasons);
$('#editor-grades').append(editorGrades);
for (const grade of gradeLevels) $('#by-grade').add(new Option(gradeLabel(grade), grade));

const rows = new WeakMap();
const edits = new Map();
let reviewing = false, committing = false;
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
  const undo = element('button','Zurück','undo-row');
  undo.type = 'button';
  undo.setAttribute('aria-label','Änderungen verwerfen · ' + a.title);
  undo.onclick = () => {
    edits.delete(a);
    message('#save-status');
    syncRow(a);
    render();
  };
  title.append(button,undo,element('small','','row-error error'));
  row.append(title);
  for (const key of statusKeys) {
    const cell = element('td');
    const label = element('label');
    const caption = $('#head-' + key).textContent;
    const select = element('select');
    select.dataset.field = key;
    for (const [value,text] of Object.entries(states[key])) select.add(new Option(text,value));
    select.onchange = () => stage(a, {[key]:select.value});
    label.append(element('span',caption,'mobile-label'), select);
    cell.append(label);
    row.append(cell);
  }
  const cell = element('td');
  const grades = gradePicker(a.title);
  grades.onchange = () => stage(a, {grades:chosenGrades(grades)});
  cell.append(element('span','Klassen','mobile-label'), grades);
  row.append(cell);
  rows.set(a,row);
  syncRow(a);
  return row;
}

function syncRow(a) {
  const row = rows.get(a);
  const view = draft(a);
  const edit = edits.get(a);
  row.classList.toggle('changed', !!edit);
  row.classList.toggle('failed', !!edit?.error);
  row.querySelector('.undo-row').hidden = !edit;
  row.querySelector('.row-error').textContent = edit?.error ?? '';
  const title = row.querySelector('.name');
  title.textContent = view.title;
  title.prepend(element('small', [a.ref,topics[view.topic]?.[0]].filter(Boolean).join(' · ')));
  if (view.topic === 'trips' && tripFacts(view.trip)) title.append(element('small',tripFacts(view.trip),'trip-facts'));
  thumbnail(row.querySelector('img'),a);
  for (const select of row.querySelectorAll('select')) {
    const key = select.dataset.field;
    select.setAttribute('aria-label',$('#head-' + key).textContent + ' · ' + a.title);
    select.value = select.className = view[key];
    select.classList.toggle('modified', !!edit && key in edit.changes);
  }
  const group = row.querySelector('.grade-picker');
  group.classList.toggle('modified', view.grades.join() !== a.grades.join());
  markValues(group, view.grades);
}

// Keep the last saved record intact for filters, statistics and conflict checks.
function draft(a) {
  return {...a, ...edits.get(a)?.changes};
}

function stage(a, values) {
  const changes = {...edits.get(a)?.changes, ...values};
  for (const key of Object.keys(changes)) {
    if (JSON.stringify(changes[key]) === JSON.stringify(a[key])) delete changes[key];
  }
  if (Object.keys(changes).length) edits.set(a, {changes});
  else edits.delete(a);
  message('#save-status');
  syncRow(a);
  if (reviewing && !edits.has(a)) render();
  else updateBatch();
}

function updateBatch() {
  const total = edits.size;
  $('#batch').hidden = !total;
  $('#refresh').disabled = !!total;
  $('#refresh').title = total ? 'Speichere oder verwirf zuerst die Änderungen.' : '';
  if (!total) return;
  let publish = 0, withdraw = 0, hidden = 0, errors = 0;
  for (const [a, {changes, error}] of edits) {
    if (changes.visibility === 'published') publish++;
    if (changes.visibility && a.visibility === 'published') withdraw++;
    if (!rows.get(a).isConnected) hidden++;
    if (error) errors++;
  }
  const impact = [];
  if (publish) impact.push('Zur Veröffentlichung: ' + publish);
  if (withdraw) impact.push('Aus dem Katalog entfernen: ' + withdraw);
  if (hidden) impact.push('Ausgeblendet: ' + hidden);
  if (errors) impact.push('Speicherfehler: ' + errors);
  $('#batch-count').textContent = 'Geänderte Projekte: ' + total;
  message('#batch-impact', impact.join(' · ') || 'Noch nicht gespeichert', errors > 0);
  $('#review').textContent = reviewing ? 'Zurück zur Liste' : 'Änderungen anzeigen';
  $('#review').setAttribute('aria-pressed', reviewing);
  $('#commit').textContent = errors ? 'Erneut speichern' : 'Änderungen speichern';
}

$('#review').onclick = () => {
  reviewing = !reviewing;
  render();
  $('#projects').scrollIntoView({block:'start'});
};

$('#discard').onclick = () => {
  const changed = [...edits.keys()];
  edits.clear();
  changed.forEach(syncRow);
  render();
  notify('Tabellenänderungen verworfen.');
};

function refreshPublicCatalog() {
  if (!demoMode && 'BroadcastChannel' in window) {
    const channel = new BroadcastChannel('wonderlynx-catalog');
    channel.postMessage('refresh');
    channel.close();
  }
}

$('#commit').onclick = async () => {
  if (committing || !edits.size) return;
  committing = true;
  const entries = [...edits.entries()];
  const controls = [$('#apps'), $('#logout'), $('#new'), $('#refresh'), ...document.querySelectorAll('#batch button')];
  for (const control of controls) control.disabled = true;
  $('#projects').inert = $('#stats').inert = $('.filters').inert = $('#trip-filters').inert = true;
  message('#save-status');
  let done = 0, refresh = false;
  const progress = () => { $('#commit').textContent = 'Speichere ' + done + ' / ' + entries.length; };
  progress();

  // Save each project once. A failed write must never roll back a successful one.
  async function saveOne([a, edit]) {
    const row = rows.get(a);
    row.setAttribute('aria-busy','true');
    try {
      const saved = await saveActivity(a, edit.changes);
      if (a.visibility === 'published' || saved.visibility === 'published') refresh = true;
      Object.assign(a,saved);
      edits.delete(a);
    } catch (e) {
      edit.conflict = e.code === 'WL_CONFLICT' ? e : null;
      edit.error = edit.conflict
        ? 'Das Projekt wurde inzwischen geändert. Klicke auf den Titel, um die Versionen zu vergleichen.'
        : explain(e);
    } finally {
      row.removeAttribute('aria-busy');
      syncRow(a);
      done++;
      progress();
    }
  }

  try {
    for (let i = 0; i < entries.length; i += 4) {
      await Promise.all(entries.slice(i,i+4).map(saveOne));
    }
  } finally {
    committing = false;
    for (const control of controls) control.disabled = false;
    $('#projects').inert = $('#stats').inert = $('.filters').inert = $('#trip-filters').inert = false;
    items.sort((a,b) => a.title.localeCompare(b.title,'de-AT'));
    updateTags();
    render();
  }
  if (refresh) refreshPublicCatalog();
  const saved = entries.length - edits.size;
  if (edits.size) notify('Gespeichert: ' + saved + '. Nicht gespeichert: ' + edits.size + '. Prüfe die markierten Projekte.',true);
  else notify((demoMode ? 'In der Demo gespeichert: ' : 'Gespeicherte Projekte: ') + saved);
};

function render() {
  if (!edits.size) reviewing = false;
  const stats = $('#stats');
  stats.replaceChildren();
  for (const [label,k,value] of [
    ['Alle Projekte'], ['Entwürfe','visibility','draft'],
    ['Öffentlich','visibility','published']
  ]) {
    const button = element('button',label);
    button.append(element('b',String(items.filter(a=>!k || a[k] === value).length)));
    button.onclick = () => {
      reviewing = false;
      clearFilters();
      if (k) $('#by-' + k).value = value;
      render();
    };
    stats.append(button);
  }
  const terms = normalize($('#search').value).split(' ');
  const tag = $('#by-tag').value;
  const grade = $('#by-grade').value;
  const season = $('#by-season').value;
  const subject = $('#by-subject').value;
  const topic = $('#by-topic').value;
  const trips = topic === 'trips' && !reviewing;
  $('#trip-filters').hidden = !trips;
  if (topic !== 'trips') tripFilters.reset();
  let matches = items.filter(a => {
    if (reviewing) return edits.has(a);
    if (topic && topic !== a.topic) return false;
    if (grade === 'unassigned' ? a.grades.length : grade && !a.grades.includes(Number(grade))) return false;
    if (season === 'unassigned' ? a.seasons.length : season && !a.seasons.includes(season)) return false;
    if (subject === 'unassigned' ? a.subjects.length : subject && !a.subjects.includes(subject)) return false;
    if (tag && !a.tags.includes(tag)) return false;
    const text = normalize([a.ref,a.title,a.description,topics[a.topic]?.[0],a.trip?.route,library.search(a),...a.grades.map(gradeLabel),...a.seasons,...a.subjects,...a.tags].join(' '));
    return terms.every(t=>matchesTerm(text,t)) && statusKeys.every(k => {
      const value = $('#by-' + k).value;
      return !value || a[k] === value;
    });
  });
  if (trips) matches = filterTrips(matches,tripFilters.values());
  $('#count').textContent = 'Treffer: ' + matches.length;
  const body = $('#cards');
  const next = matches.map(a => rows.get(a) || makeRow(a));
  // Reuse inputs so editing does not move keyboard focus.
  if (body.childElementCount !== next.length || next.some((row,i) => row !== body.children[i])) {
    body.replaceChildren(...next);
  }
  $('#no-results').hidden = !!matches.length;
  updateBatch();
}

const sources = cardFiles({
  host:$('#card-files'), records:()=>items, connection:()=>demoMode ? null : client,
  explain, busy, changed:refreshPublicCatalog
});


const library = appLibrary({
  records:() => items, message, element, explain, modified:updateSaveLabel,
  save:async (app,values) => {
    if (demoMode) return {...values,id:app.id || crypto.randomUUID()};
    const table = client.from('wl_apps');
    const update = app.id ? table.update({...values,revision:app.revision + 1})
      .eq('id',app.id).eq('revision',app.revision) : table.insert(values);
    const {data,error} = await update.select().single();
    if (error) throw error;
    refreshPublicCatalog();
    render();
    return data;
  }
});

async function load() {
  if (!demoMode) {
    const projects = () => client.from('wl_activities').select(columns).order('title');
    let result = await projects();
    if (result.error?.code === '42703' && columns === activityColumns) {
      // Older databases may lack app_ids or edit_version.
      columns = '*';
      result = await projects();
    }
    const {data,error} = result;
    if (error) throw error;
    let apps;
    if (data.length === 0 || data[0].app_ids) {
      const response = await client.from('wl_apps').select('*').order('name');
      if (response.error && response.error.code !== 'PGRST205') throw response.error;
      apps = response.data;
    }
    library.reset(apps);
    if (data.some(a => !Array.isArray(a.grades))) {
      throw new Error('Migration 08-grades.sql fehlt.');
    }
    if (data.some(a => !Array.isArray(a.seasons) || !Array.isArray(a.subjects))) {
      throw new Error('Migration 09-seasons-subjects.sql fehlt.');
    }
    items = data;
  }
  items.sort((a,b)=>a.title.localeCompare(b.title,'de-AT'));
  updateTags();
  render();
}

function loginBusy(busy) {
  for (const el of $('#login').elements) el.disabled = busy;
  $('#logout').disabled = busy;
}

async function start(mode) {
  demoMode = mode === 'demo';
  loginBusy(true);
  $('#retry-session').hidden = true;
  message('#login-error');
  if (mode === 'restore') {
    $('#welcome').hidden = true;
    $('#restoring').hidden = false;
  }
  try {
    if (demoMode) {
      items = structuredClone(examples.demo);
      library.reset(structuredClone(examples.apps ?? []));
    } else {
      const {data,error} = mode === 'restore'
        ? await client.auth.getSession()
        : await client.auth.signInWithPassword({
          email: $('#email').value.trim(), password: $('#password').value
        });
      if (error) throw error;
      if (!data.session) return;
      // Supabase RLS checks the authenticated user on every opening, including restores.
      sessionUser = data.session.user.id;
      const check = await client.from('wl_admins').select('user_id').eq('user_id',sessionUser).maybeSingle();
      if (check.error) throw check.error;
      if (!check.data) {
        sessionUser = undefined;
        await client.auth.signOut({scope:'local'});
        message('#login-error','Dieses Konto hat keine Administratorrechte.',true);
        return;
      }
    }
    await load();
    $('#publication').textContent = demoMode
      ? 'Demo. Änderungen und Veröffentlichungen gelten nur für diesen Tab.'
      : 'Nach der Veröffentlichung ist das Projekt öffentlich sichtbar. Bitte keine Daten von Kindern eintragen.';
    $('#logout').textContent = demoMode ? 'Demo beenden' : 'Abmelden';
    $('#info').hidden = !demoMode;
    $('#dashboard').hidden = $('#logout').hidden = false;
  } catch (e) {
    // A temporary connection failure must not discard a valid session.
    $('#retry-session').hidden = !(sessionUser || mode === 'restore');
    $('#logout').hidden = !sessionUser;
    message('#login-error',explain(e),true);
  } finally {
    $('#password').value = '';
    $('#restoring').hidden = true;
    $('#welcome').hidden = !$('#dashboard').hidden;
    loginBusy(false);
  }
}
$('#login').onsubmit = event => { event.preventDefault(); start('login'); };
$('#retry-session').onclick = () => start('restore');
if (examples) $('#demo').onclick = () => start('demo');
client.auth.onAuthStateChange((event,session) => {
  // Another tab signed out or switched accounts. Discard its private view, including dialogs.
  if (sessionUser && (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && session?.user.id !== sessionUser))) {
    document.body.hidden = true;
    window.onbeforeunload = null;
    location.reload();
  }
});
if (!examples) {
  $('#remember-info').hidden = false;
  start('restore');
}
window.addEventListener('pageshow', event => {
  if (event.persisted && !demoMode) location.reload();
});
$('#logout').onclick = async () => {
  if (edits.size && !confirm('Abmelden und ungespeicherte Änderungen verwerfen?')) return;
  edits.clear();
  $('#dashboard').hidden = $('#logout').hidden = true;
  $('#welcome').hidden = false;
  $('#login').reset();
  $('#retry-session').hidden = true;
  message('#login-error');
  clearFilters();
  items = [];
  updateTags();
  notes.clear();
  sources.reset();
  library.reset();
  message('#notice');
  message('#save-status');
  render();
  loginBusy(true);
  sessionUser = undefined;
  try { if (!demoMode) await client.auth.signOut({scope:'local'}); }
  finally { loginBusy(false); }
};
$('.filters').oninput = () => { reviewing = false; render(); };
$('#reset').onclick = () => { reviewing = false; clearFilters(); render(); };
$('#new').onclick = () => openEditor({...blank,topic:$('#by-topic').value,tags:[],grades:[],seasons:[],subjects:[]});
$('#refresh').onclick = async () => {
  $('#apps').disabled = $('#refresh').disabled = $('#logout').disabled = $('#new').disabled = $('#cards').inert = true;
  try { await load(); message('#notice','Aktualisiert'); }
  catch(e) { message('#notice',explain(e),true); }
  finally { $('#apps').disabled = $('#refresh').disabled = $('#logout').disabled = $('#new').disabled = $('#cards').inert = false; }
};

function tripValues() {
  if (fields.topic.value !== 'trips') return null;
  const trip = {};
  for (const field of tripFields.elements) {
    if (field.value.trim()) trip[field.name] = field.type === 'number' ? field.valueAsNumber : field.value.trim();
  }
  return Object.keys(trip).length ? trip : null;
}

function snapshot() {
  return {
    ...Object.fromEntries(editable.map(k=>[k,fields[k].value])),
    trip:tripValues(), apps:library.ids(), grades:chosenGrades(editorGrades),
    seasons:chosenValues(editorSeasons), subjects:chosenValues(editorSubjects)
  };
}
function dirty() {
  return dialog.open && (JSON.stringify(original)!==JSON.stringify(snapshot()) ||
    (oldNote !== undefined && note.value !== (oldNote ?? '')));
}
function close() {
  if (pending || (dirty() && !confirm('Ungespeicherte Änderungen verwerfen?'))) return;
  sources.reset();
  dialog.close();
  clearConflict();
  selected = original = oldNote = undefined;
  $('#details').reset();
  note.value = '';
}
window.onbeforeunload = event => {
  if (pending || committing || edits.size || dirty() || library.pending() || sources.pending()) { event.preventDefault(); event.returnValue = true; }
};
dialog.oncancel = event => { event.preventDefault(); close(); };
$('#close').onclick = $('#cancel').onclick = close;
function busy(value) {
  pending = value;
  $('#close').disabled = value;
  $('#details fieldset').disabled = value || !$('#conflict').hidden;
  note.disabled = $('#save-note').disabled = value || oldNote === undefined;
}

async function openEditor(a) {
  selected = a;
  clearConflict();
  message('#result');
  message('#note-result');
  $('#edit-title').textContent = a.id ? 'Projekt bearbeiten' : 'Neues Projekt';
  thumbnail($('#image'),a);
  fillForm(draft(a));
  note.value = '';
  oldNote = undefined;
  busy(false);
  $('#private').hidden = !a.id;
  dialog.showModal();
  sources.open(a.id);
  dialog.scrollTop = 0;
  if (edits.get(a)?.conflict) showConflict(edits.get(a).conflict);
  if (a.id) await loadNote(a);
}

async function loadNote(a) {
  message('#note-result','Wird geladen …');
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
  if (a.id) return saveExisting(client,a,changes);
  const {data,error} = await client.from('wl_activities').insert(changes).select(columns).single();
  if (error) throw error;
  return data;
}

const labels = {
  title:'Titel',description:'Kurzbeschreibung',steps:'Ablauf',materials:'Material',benefits:'Lernziele',
  safety:'Sicherheit',topic:'Kategorie',tags:'Schlagwörter',grades:'Klassen',seasons:'Jahreszeiten',subjects:'Schulfächer',app_ids:'Apps',
  trip:'Ausflug ab der Schule',visibility:'Sichtbarkeit'
};
function fieldText(key,value) {
  if (key === 'trip') return [tripFacts(value),value?.route,value?.note,value?.asOf].filter(Boolean).join(' · ') || '—';
  if (key === 'app_ids') return library.search({app_ids:value}) || '—';
  if (key === 'grades') return value.map(gradeLabel).join(', ') || '—';
  if (['tags','seasons','subjects'].includes(key)) return value.join(', ') || '—';
  if (key === 'topic') return topics[value]?.[0] || '—';
  return states[key]?.[value] || value || '—';
}
function clearConflict() {
  $('#conflict').hidden = true;
  $('#versions').replaceChildren();
  $('#keep-local').onclick = $('#use-current').onclick = null;
}
function showConflict({current,changes,conflicts}) {
  const box = $('#conflict');
  const overlap = conflicts.filter(key => key in changes);
  const versions = $('#versions');
  versions.replaceChildren();
  for (const key of conflicts) {
    versions.append(element('strong',labels[key]), element('p','Gespeichert · ' + fieldText(key,current[key])));
    if (key in changes) versions.append(element('p','Deine Version · ' + fieldText(key,changes[key])));
  }
  box.hidden = false;
  $('#keep-local').hidden = !overlap.length;
  $('#use-current').textContent = overlap.length ? 'Gespeicherte Version übernehmen' : 'Aktuelle Version prüfen';
  $('#details fieldset').disabled = true;
  message('#result','Nicht gespeichert. Vergleiche die geänderten Felder unten.',true);
  function resolve(keepLocal) {
    const retained = {...changes};
    if (!keepLocal) for (const key of overlap) delete retained[key];
    // Never carry an unreviewed publication across a remote content change.
    if (retained.visibility === 'published') delete retained.visibility;
    const staged = edits.has(selected);
    Object.assign(selected,current);
    edits.delete(selected);
    clearConflict();
    busy(false);
    if (staged) {
      stage(selected,retained);
      fillForm(draft(selected));
    } else {
      fillForm(selected);
      setFields({...selected,...retained});
      updateSaveLabel();
      syncRow(selected);
    }
    updateTags();
    render();
    message('#result',staged ? 'Prüfe das Projekt und speichere die Änderungen in der Tabelle.' :
      'Das Formular zeigt die aktuelle Version. Prüfe die Änderungen vor dem Speichern.');
    dialog.scrollTop = 0;
  }
  $('#keep-local').onclick = () => resolve(true);
  $('#use-current').onclick = () => resolve(false);
  box.scrollIntoView({block:'center'});
}

function setFields(a) {
  for (const k of editable) fields[k].value = k === 'tags' ? a.tags.join(', ') : a[k] ?? '';
  for (const field of tripFields.elements) field.value = a.trip?.[field.name] ?? '';
  library.showPicked(a.app_ids ?? []);
  markValues(editorGrades, a.grades);
  markValues(editorSeasons, a.seasons);
  markValues(editorSubjects, a.subjects);
}
function fillForm(a) {
  setFields(a);
  original = snapshot();
  updateSaveLabel();
}

// Keep staged projects in the batch even if their full editor is opened.
function useBatch(values) {
  return selected.id && (edits.has(selected) || JSON.stringify(values.apps) !== JSON.stringify(original.apps) || statusKeys.some(key => values[key] !== original[key]) ||
    JSON.stringify(values.grades) !== JSON.stringify(original.grades));
}

function updateSaveLabel() {
  tripFields.hidden = tripFields.disabled = fields.topic.value !== 'trips';
  const values = snapshot();
  $('#save').textContent = useBatch(values) ? 'In Tabelle übernehmen' :
    values.visibility === 'published' ? 'Speichern und veröffentlichen' : 'Projekt speichern';
}
$('#details').oninput = updateSaveLabel;

$('#details').onsubmit = async event => {
  event.preventDefault();
  if (pending) return;
  const values = snapshot();
  if (!values.title.trim() || !values.description.trim()) {
    message('#result','Gib einen Titel und eine kurze Beschreibung ein.',true);
    return;
  }
  const creating = !selected.id;
  const changes = {};
  if (values.trip?.min != null && (values.trip.max == null || values.trip.min > values.trip.max)) {
    return message('#result','Gib eine maximale Anfahrtszeit an, die mindestens so lang wie die kürzeste ist.',true);
  }
  for (const key of ['grades','seasons','subjects']) {
    if (creating || JSON.stringify(values[key]) !== JSON.stringify(original[key])) changes[key] = values[key];
  }
  if (JSON.stringify(values.trip) !== JSON.stringify(original.trip)) changes.trip = values.trip;
  if (JSON.stringify(values.apps) !== JSON.stringify(original.apps)) changes.app_ids = values.apps;
  for (const k of editable) {
    if (k === 'tags') {
      if (!creating && values.tags === original.tags) continue;
      const tags = [...new Set(values.tags.split(',').map(t=>t.trim()).filter(Boolean))];
      const reserved = tags.find(reservedGroup);
      if (reserved) return message('#result','Für „' + reserved + '“ nutze bitte die Kästchen unter „' + reservedGroup(reserved) + '“.',true);
      changes.tags = tags;
    } else if (creating || values[k] !== original[k]) {
      changes[k] = values[k].trim() || null;
    }
  }
  if (!Object.keys(changes).length) return message('#result','Keine Änderungen am Projekt.');
  if (useBatch(values)) {
    stage(selected, changes);
    fillForm(draft(selected));
    message('#result','Änderungen in die Tabelle übernommen. Speichere sie unten in der Liste.');
    return;
  }
  busy(true);
  message('#result','Speichere…');
  try {
    const saved = await saveActivity(selected,changes);
    if (saved.visibility === 'published') refreshPublicCatalog();
    if (creating) items.push(saved);
    else items[items.indexOf(selected)] = saved;
    selected = saved;
    if (creating) sources.open(saved.id);
    fillForm(saved);
    items.sort((a,b)=>a.title.localeCompare(b.title,'de-AT'));
    updateTags();
    render();
    $('#edit-title').textContent = 'Projekt bearbeiten';
    message('#result',demoMode ? 'In der Demo gespeichert.' : 'Projekt in Supabase gespeichert.');
    if (oldNote === undefined) {
      $('#private').hidden = false;
      await loadNote(saved);
    }
  } catch (e) {
    if (e.code === 'WL_CONFLICT') showConflict(e);
    else message('#result',explain(e),true);
  }
  finally { busy(false); }
};

$('#private').onsubmit = async event => {
  event.preventDefault();
  if (oldNote === undefined || !selected.id || pending) return;
  const body = note.value;
  if (body === (oldNote ?? '')) return message('#note-result','Keine Änderungen an der Notiz.');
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
    message('#note-result',demoMode ? 'Notiz in der Demo gespeichert.' : 'Private Notiz gespeichert.');
  } catch(e) { message('#note-result',explain(e),true); }
  finally { busy(false); }
};
