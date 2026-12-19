import { createClient } from '@supabase/supabase-js';
import { normalize, topics } from '../catalog.js';

const url = 'https://zthyzpbkqeapkgmmhitb.supabase.co';
const key = 'sb_publishable_vBCFOsClTmN3CDr8Li-r6Q_-fgbrdiD';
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
  $('#by-tag').value = '';
  for (const k of statusKeys) $('#by-' + k).value = '';
}

function updateTags() {
  const filter = $('#by-tag');
  const previous = filter.value;
  const tags = new Set(items.flatMap(a => a.tags));
  filter.replaceChildren(new Option('Wszystkie',''));
  for (const tag of [...tags].sort((a,b) => a.localeCompare(b,'de-AT'))) {
    filter.add(new Option(tag,tag));
  }
  if (tags.has(previous)) filter.value = previous;
}

function render() {
  const stats = $('#stats');
  stats.replaceChildren();
  for (const [label,k,value] of [
    ['Wszystkie projekty'], ['Gotowe do zajęć','readiness','ready'],
    ['Wypróbowane','trial_status','tried'], ['Szkice','visibility','draft']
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
  const matches = items.filter(a => {
    if (tag && !a.tags.includes(tag)) return false;
    const text = normalize([a.ref,a.title,a.description,...a.tags].join(' '));
    return terms.every(t=>text.includes(t)) && statusKeys.every(k => {
      const value = $('#by-' + k).value;
      return !value || a[k] === value;
    });
  });
  $('#count').textContent = 'Wyniki: ' + matches.length;
  $('#cards').replaceChildren(...matches.map(a=>{
    const button = element('button','','card');
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    thumbnail(image,a);
    const name = element('span',a.title,'name');
    name.prepend(element('small', [a.ref,topics[a.topic]?.[0]].filter(Boolean).join(' · ')));
    button.append(image,name);
    for (const k of statusKeys) button.append(element('span',states[k][a[k]],'pill ' + a[k]));
    button.append(element('span','›'));
    button.onclick = () => openEditor(a);
    return button;
  }));
  if (!matches.length) $('#cards').textContent = 'Brak projektów spełniających te warunki.';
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
      : 'Po publikacji w bazie powyższe pola będą publiczne. Nie wpisuj danych dzieci.';
    $('#logout').textContent = demoMode ? 'Wyjdź' : 'Wyloguj';
    $('#info').textContent = demoMode
      ? 'Tryb demonstracyjny · Zmiany pozostają tylko w tej karcie do chwili wyjścia lub odświeżenia.'
      : 'Połączono z Supabase. Zapisy zmieniają bazę. Strona na GitHub Pages wciąż korzysta z osobnego katalogu.';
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
  return Object.fromEntries(editable.map(k=>[k,fields[k].value]));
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
  if (pending || dirty()) { event.preventDefault(); event.returnValue = true; }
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
  for (const k of editable) fields[k].value = k === 'tags' ? a.tags.join(', ') : a[k] ?? '';
  original = snapshot();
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
    if (!creating && values[k] === original[k]) continue;
    changes[k] = k === 'tags'
      ? [...new Set(values[k].split(',').map(t=>t.trim()).filter(Boolean))]
      : values[k].trim() || null;
  }
  if (!Object.keys(changes).length) return message('#result','Brak zmian w projekcie.');
  if (!demoMode && values.visibility === 'published' && !confirm('Zapis udostępni treść projektu w publicznym API bazy. Kontynuować?')) return;
  busy(true);
  message('#result','Zapisywanie…');
  try {
    let saved;
    if (demoMode) {
      saved = {...selected,...changes,id:selected.id ?? crypto.randomUUID()};
    } else {
      const table = client.from('wl_activities');
      let query;
      if (creating) {
        query = table.insert(changes);
      } else {
        // Compare long text and arrays in memory. Keep them out of URLs and request logs.
        const current = await table.select('*').eq('id',selected.id).single();
        if (current.error) throw current.error;
        const edited = values.visibility === 'published' ? editable : Object.keys(changes);
        if (edited.some(k => JSON.stringify(current.data[k]) !== JSON.stringify(selected[k]))) {
          throw {code:'PGRST116'};
        }
        query = table.update(changes).eq('id',selected.id).eq('visibility',selected.visibility);
        for (const k of ['readiness','trial_status']) {
          if (changes[k] !== undefined) query = query.eq(k,selected[k]);
        }
      }
      const {data,error} = await query.select().single();
      if (error) throw error;
      saved = data;
    }
    if (creating) items.push(saved);
    else items[items.indexOf(selected)] = saved;
    selected = saved;
    for (const k of editable) fields[k].value = k === 'tags' ? saved.tags.join(', ') : saved[k] ?? '';
    original = snapshot();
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
