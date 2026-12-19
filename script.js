import { classroomExercise, gradesOf, tagGroups, prepare, resolveId, results, topics, tripControls, tripFacts } from './catalog.js';

const $ = selector => document.querySelector(selector);
const paths = {
  lock: 'M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 15v2',
  compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.5 7.5l-3 6-6 3 3-6Z',
  heart: 'M12 21C9 18 2 14 2 8.5A5.5 5.5 0 0 1 12 5a5.5 5.5 0 0 1 10 3.5C22 14 15 18 12 21Z',
  shuffle: 'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 4-2h2m-3-3 3 3-3 3',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  filter: 'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm6 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  sort: 'M7 3v18m-4-4 4 4 4-4M17 21V3m-4 4 4-4 4 4',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  close: 'M6 6l12 12M6 18 18 6',
  all: 'm12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4ZM4 2v4M2 4h4',
  trips: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  nature: 'M5 18C-2 4 16 7 20 3c1 10 0 19-12 16M3 22 15 11',
  art: 'M13 21a9 9 0 1 1 8-10c0 5-7 1-7 5 0 2 3 5-1 5ZM8 9h.4M13 7h.4M17 10h.4M7 14h.4',
  music: 'M9 17V5l12-2v12M9 17c0 4-7 5-7 1s7-5 7-1Zm12-2c0 4-7 5-7 1s7-5 7-1ZM9 9l12-2',
  sport: 'M16 4a1.8 1.8 0 1 1-3.6 0A1.8 1.8 0 1 1 16 4ZM5 11l3-4 5 1 3 4h5M13 8l-3 6 5 2v5M10 14l-3 5H2',
  science: 'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
  tech: 'M6 5h12a2 2 0 0 1 2 2v9H4V7a2 2 0 0 1 2-2ZM2 19h20M10 9l-2 2 2 2m4-4 2 2-2 2',
  social: 'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM1 20c0-7 14-7 14 0m1-16c5 0 5 8 0 8m1 3q5 0 5 5',
};

function icon(name) {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

const grid = $('#activities-grid');
const dialog = $('#detail');
const filters = $('#filters');
const search = $('#search-input');
const tripFilters = tripControls($('#trip-filters'), render);
const startTopic = new URL(location.href).searchParams.get('topic');
const state = { topic: startTopic === 'trips' ? 'trips' : '', tags: [], pilot: false, saved: false };
let activities = [], visible = [], favorites = new Set(), storageKey, media;
let loading = false, reloadRequested = false, failed = false;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function control(text, className, action, symbol) {
  const button = element('button', text, className);
  button.type = 'button';
  if (symbol) button.insertAdjacentHTML('afterbegin', icon(symbol));
  button.onclick = action;
  return button;
}

function picture(a) {
  const img = element('img');
  img.alt = '';
  img.loading = 'lazy';
  const file = a.images?.[0];
  img.src = media?.[a.ref] ?? (/^WL-\d{3,}\.webp$/.test(file) ? 'images/' + file + (['WL-109.webp','WL-110.webp'].includes(file) ? '?v=2' : '') : 'images/lynx.webp');
  img.onerror = () => { img.onerror = null; img.src = $('img[fetchpriority]').src; };
  return img;
}

function mark(button, a) {
  const saved = favorites.has(a.id);
  button.setAttribute('aria-pressed', saved);
  button.setAttribute('aria-label', (saved ? 'Aus Merkliste entfernen – ' : 'Merken – ') + a.title);
  button.title = saved ? 'Aus Merkliste entfernen' : 'Merken';
}

function heart(a) {
  const button = control('', 'heart circle', () => {
    if (favorites.has(a.id)) favorites.delete(a.id);
    else favorites.add(a.id);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...favorites]));
    } catch {
      $('#message').textContent = 'Deine Merkliste ist nur in diesem Fenster verfügbar.';
    }
    mark(button, a);
    if (state.saved) render();
    else {
      const card = document.getElementById(a.id);
      if (card) mark(card.querySelector('.heart'), a);
      $('#saved-count').textContent = activities.filter(item => favorites.has(item.id)).length;
    }
  }, 'heart');
  mark(button, a);
  return button;
}

function badge(a) {
  const title = topics[a.topic]?.[0] ?? 'Aktivität';
  const label = element('span', title, 'badge ' + a.topic);
  label.insertAdjacentHTML('afterbegin', icon(a.topic ?? 'all'));
  return label;
}

function gradeLine(tags) {
  const grades = gradesOf(tags);
  if (!grades.length) return null;
  const line = element('p', '', 'grade-line');
  for (const grade of grades) {
    if (line.childElementCount) line.append(' · ');
    line.append(element('span', grade));
  }
  return line;
}

function card(a) {
  const item = element('article', '', 'activity-card');
  item.id = a.id;
  const link = element('a');
  link.href = address(a.id);
  link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openCard(a);
  };
  const caption = element('div', '', 'caption');
  caption.append(badge(a), element('h3', a.title));
  if (a.topic === 'trips' && tripFacts(a.trip)) caption.append(element('p',tripFacts(a.trip),'trip-facts'));
  if (a.invitation) caption.append(element('p', a.invitation, 'invitation'));
  if (classroomExercise(a)) caption.append(element('small','Mit Arbeitsblatt','sheet-label'));
  const grades = gradeLine(a.tags);
  if (grades) caption.append(grades);
  link.append(picture(a), caption);
  item.append(link, heart(a));
  return item;
}

function find(overrides = {}) {
  return results(activities, {
    ...state, tripFilters: tripFilters.values(), query: search.value, sort: $('#sort').value,
    favorites: state.saved ? favorites : null, ...overrides
  });
}

function reset(saved = false) {
  search.value = '';
  Object.assign(state, { topic: '', tags: [], pilot: false, saved });
  $('#topics').scrollLeft = 0;
  render();
}

function render() {
  const trips = state.topic === 'trips';
  $('#trip-options').hidden = !trips;
  $('.sort').hidden = trips;
  if (!trips) tripFilters.reset();
  if (!media) {
    const url = new URL(location.href);
    if (trips) url.searchParams.set('topic','trips');
    else if (url.searchParams.get('topic') === 'trips') url.searchParams.delete('topic');
    if (url.href !== location.href) history.replaceState(history.state,'',url);
  }
  visible = find();
  const availableSaved = activities.filter(a => favorites.has(a.id)).length;
  $('#saved-count').textContent = availableSaved;
  $('#discover').setAttribute('aria-pressed', !state.saved);
  $('#saved').setAttribute('aria-pressed', state.saved);
  $('#heading').textContent = state.saved ? 'Merkliste' : trips ? 'Ausflüge' :
    (state.topic || state.tags.length || search.value || state.pilot ? 'Ergebnisse' : 'Alle Aktivitäten');
  $('#count').textContent = visible.length;
  $('#random').disabled = !visible.length;
  for (const child of $('#topics').children) {
    child.setAttribute('aria-pressed', child.dataset.topic === state.topic);
  }
  const selected = $('#selected');
  selected.replaceChildren();
  if (state.pilot) selected.append(control('Pilotideen', 'chip', () => { state.pilot = false; render(); }, 'close'));
  for (const tag of state.tags) {
    selected.append(control(tag + ' (' + visible.length + ')', 'chip', () => {
      state.tags = state.tags.filter(t => t !== tag);
      render();
    }, 'close'));
  }
  grid.replaceChildren(...visible.map(card));
  grid.setAttribute('aria-busy', 'false');
  $('#empty').hidden = !!visible.length;
  if (!activities.length && !media) {
    $('#empty h3').textContent = failed ? 'Der Katalog konnte nicht geladen werden.' :
      'Noch keine Aktivitäten veröffentlicht.';
    $('#empty button').textContent = 'Erneut laden';
    $('#empty button').onclick = refreshCatalog;
    return;
  }
  const noSaved = state.saved && !availableSaved;
  $('#empty h3').textContent = noSaved ? 'Deine Merkliste ist noch leer.' : 'Keine passenden Aktivitäten gefunden.';
  $('#empty button').textContent = noSaved ? 'Aktivitäten entdecken' : 'Alle Filter zurücksetzen';
  $('#empty button').onclick = () => reset(state.saved && !noSaved);
}

function showFilters() {
  const selection = new Set(state.tags);
  const pilot = $('#pilot');
  const input = $('#tag-search');
  const list = $('#tags');
  const chosen = $('#chosen-tags');
  input.value = '';
  pilot.checked = state.pilot;

  function chip(tag, count, active) {
    const button = control(tag + ' (' + count + ')', 'chip', () => {
      if (active) selection.delete(tag);
      else selection.add(tag);
      input.value = '';
      draw();
      // Rebuilding the list removes the focused button. Keep keyboard navigation
      // in the dialog and make the next matching choices immediately visible.
      (active ? input : chosen.lastElementChild).focus({preventScroll:true});
      chosen.scrollTop = chosen.scrollHeight;
    }, active ? 'close' : null);
    button.setAttribute('aria-pressed', active);
    return button;
  }

  function draw() {
    const matches = find({tags:[...selection], pilot:pilot.checked});
    $('#apply').textContent = matches.length + ' Treffer anzeigen';
    chosen.replaceChildren(...Array.from(selection, tag => chip(tag, matches.length, true)));
    chosen.hidden = !selection.size;
    const groups = tagGroups(matches, selection, input.value);
    const columns = element('div', '', 'tag-columns');
    for (const [letter, options] of groups) {
      const group = element('div', '', 'tag-group');
      group.setAttribute('role','group');
      group.setAttribute('aria-label',letter);
      group.append(element('h3',letter), ...options.map(({tag,count}) => chip(tag,count,false)));
      columns.append(group);
    }
    list.replaceChildren(groups.size ? columns : element('p', !matches.length
      ? 'Keine Treffer. Entferne einen Filter.'
      : input.value ? 'Kein passendes Schlagwort gefunden.' : 'Keine weiteren Schlagwörter.'));
    list.scrollTop = 0;
  }
  input.oninput = draw;
  $('#clear-tags').onclick = () => {
    selection.clear();
    pilot.checked = false;
    input.value = '';
    draw();
  };
  pilot.onchange = draw;
  $('#cancel-filters').onclick = () => filters.close();
  $('#filters form').onsubmit = event => {
    event.preventDefault();
    state.tags = [...selection];
    state.pilot = pilot.checked;
    filters.close();
    render();
  };
  draw();
  filters.showModal();
}

function address(id) {
  const url = new URL(location.href);
  if (media) url.hash = id ? "id=" + id : "";
  else if (id) url.searchParams.set("id", id);
  else url.searchParams.delete("id");
  return url;
}

function openCard(a) {
  history.pushState({ fromGrid: true }, "", address(a.id));
  display(a);
}

function worksheet(exercise) {
  const box = element('section','','worksheet');
  box.append(element('strong','Arbeitsblatt · WonderLynx'),element('h3',exercise.title),
    element('p',exercise.materials));
  const steps = element('ol');
  for (const step of exercise.steps) steps.append(element('li',step));
  box.append(steps,element('p',exercise.question,'question'));
  const print = control('Arbeitsblatt drucken','pill primary', () => {
    // Print outside the modal so long content is not clipped by its scroll container.
    const copy = box.cloneNode(true);
    copy.id = 'print-sheet';
    copy.querySelector('button').remove();
    document.querySelector('#print-sheet')?.remove();
    document.body.append(copy);
    window.addEventListener('afterprint', () => copy.remove(), {once:true});
    window.print();
  });
  box.append(print);
  return box;
}

// The anonymous catalog never loads the admin client or requests private attachments.
const sessionKey = 'wonderlynx2-admin-session';
function addAttachments(content, id) {
  try {
    if (media || !id || !localStorage.getItem(sessionKey)) return;
  } catch { return; }
  const host = element('section','','attachments');
  host.hidden = true;
  content.append(host);
  import('./admin/card-files.js').then(module => module.attach(host,id)).catch(() => {
    if (!host.isConnected || !dialog.open) return;
    host.hidden = false;
    host.replaceChildren(control('Anhänge erneut laden','chip',() => {
      host.remove();
      syncUrl();
    }));
  });
}
dialog.addEventListener('close', () => {
  if (!dialog.open) dialog.querySelector('.attachments')?.remove();
});
window.addEventListener('storage', event => {
  if (event.key === sessionKey || event.key === null) {
    dialog.querySelector('.attachments')?.remove();
    if (dialog.open && event.newValue) syncUrl();
  }
});

function display(a) {
  const article = $('#detail article');
  const cover = control('', 'cover', () => {
    $('#zoom img').src = cover.firstChild.src;
    $('#zoom img').alt = a.title;
    $('#zoom').showModal();
  });
  cover.ariaLabel = 'Illustration vergrößern';
  cover.append(picture(a));
  const content = element('div', '', 'content');
  const title = element('h2', a.title);
  title.id = 'detail-title';
  content.append(badge(a), title);
  if (a.summary) content.append(element('p', a.summary, 'summary'));
  if (a.description) content.append(element('p', a.description, 'description'));
  if (a.topic === 'trips') {
    const info = element('section','','trip-info');
    info.append(element('h3','Anfahrt ab der Schule'));
    info.append(element('p',tripFacts(a.trip),'trip-facts'));
    info.append(element('p',a.trip?.route || 'Die genaue Verbindung planen wir gemeinsam.'));
    if (a.trip?.note) info.append(element('p',a.trip.note));
    if (a.trip?.asOf) info.append(element('small','Planungsstand ' + a.trip.asOf.split('-').reverse().join('.') +
      ' · Zeiten mit Fußweg. Bitte Fahrplan und Preise prüfen. Extras können etwas kosten.'));
    content.append(info);
  }
  addAttachments(content,a.id);
  const grades = gradeLine(a.tags);
  if (grades) content.append(grades);
  for (const [heading, value] of [
    ['Das brauchst du', a.materials], ['So geht’s', a.steps], ['Das lernst du', a.benefits], ['Pass gut auf', a.safety]
  ]) {
    if (value) content.append(element('h3', heading), element('p', value));
  }
  const exercise = classroomExercise(a);
  if (exercise) content.append(worksheet(exercise));
  const resources = element('div', '', 'resources');
  for (const app of a.apps ?? []) {
    // When this catalog is itself the activity, try the search in the current tab.
    if (app.url === new URL('./', location.href).href) {
      resources.append(control(app.label, 'pill primary', () => {
        dialog.addEventListener('close', () => {
          reset();
          search.focus();
          search.scrollIntoView({block:'center'});
        }, {once:true});
        closeCard();
      }, 'search'));
      continue;
    }
    const link = element('a');
    link.href = app.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.append(element('strong', app.label), element('small',app.name + ' · ' + new URL(app.url).hostname));
    resources.append(link);
  }
  if (resources.childElementCount) content.append(element('h3','Apps und Materialien'),resources);
  // Only cards already visible to this reader can be suggested.
  const group = ['Ankeruhr','Astronomie'].find(tag => a.tags.includes(tag));
  if (group) {
    const related = element('div', '', 'related');
    for (const other of activities.filter(it => it.id !== a.id && it.tags.includes(group))) {
      const link = element('a', other.title + ' ›');
      link.href = address(other.id);
      link.onclick = event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        history.replaceState(history.state,'',link.href);
        display(other);
        $('#detail .close').focus({preventScroll:true});
      };
      related.append(link);
    }
    if (related.childElementCount) content.append(element('h3','Mehr zum Thema ' + group),related);
  }
  const links = element('div', '', 'links');
  for (const tag of a.tags) links.append(control(tag, 'chip', () => {
    search.value = '';
    Object.assign(state, { topic: '', saved: false, pilot: false });
    state.tags = [tag];
    render();
    closeCard();
  }));
  content.append(links);
  article.replaceChildren(cover, heart(a), content);
  dialog.showModal();
  dialog.scrollTop = 0;
}

function closeCard() {
  if (history.state?.fromGrid) history.back();
  else {
    history.replaceState(null, "", address(null));
    dialog.close();
  }
}

function syncUrl() {
  const id = (media ? new URLSearchParams(location.hash.slice(1)) : new URL(location.href).searchParams).get("id");
  const a = resolveId(activities, id);
  $('#zoom').close();
  if (a) display(a);
  else dialog.close();
}

function setActivities(rows) {
  activities = rows.map(prepare);
  const tags = new Set(activities.flatMap(a => a.tags));
  state.tags = state.tags.filter(tag => tags.has(tag));
  $('#pilot-option').hidden = !activities.some(a => a.pilot);
}

async function refreshCatalog() {
  if (loading) { reloadRequested = true; return; }
  loading = true;
  grid.setAttribute('aria-busy','true');
  $('#empty button').disabled = true;
  try {
    const { publishedActivities } = await import('./supabase.js');
    setActivities(await publishedActivities());
    failed = false;
  } catch (error) {
    console.error(error);
    setActivities([]);
    failed = true;
  } finally {
    loading = false;
    $('#empty button').disabled = false;
  }
  if (filters.open) filters.close();
  render();
  syncUrl();
  if (reloadRequested) {
    reloadRequested = false;
    await refreshCatalog();
  }
}

async function start() {
  const embedded = $('#catalog-data');
  const data = embedded ? JSON.parse(embedded.textContent) : {};
  media = data.media;
  storageKey = data.private ? 'wonderlynx:preview' : 'wonderlynx:favorites';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  favorites = new Set(Array.isArray(saved) ? saved : []);
  if (data.private) {
    document.title = 'WonderLynx · Private Vorschau';
    document.body.classList.add('preview');
    $('#edition').textContent = 'Private Vorschau · Entwürfe';
    $('.hero p').textContent = 'Private Vorschau · Alle Ideen sind Entwürfe.';
  }

  for (const key of ['', ...Object.keys(topics)]) {
    const button = control(key ? topics[key][0] : 'Alle', 'pill ' + key, () => {
      state.topic = state.topic === key ? '' : key;
      render();
    }, key || 'all');
    button.dataset.topic = key;
    $('#topics').append(button);
  }
  search.oninput = render;
  $('#sort').onchange = render;
  $('#filter').onclick = showFilters;
  $('#discover').onclick = () => reset();
  $('.brand').onclick = event => { event.preventDefault(); reset(); };
  $('#saved').onclick = () => reset(true);
  $('#random').onclick = () => openCard(visible[Math.floor(Math.random() * visible.length)]);
  $('#random').ariaLabel = 'Zufallsidee';
  for (const mode of ['grid', 'list']) {
    $('#' + mode).onclick = () => {
      grid.classList.toggle('list', mode === 'list');
      $('#grid').setAttribute('aria-pressed', mode === 'grid');
      $('#list').setAttribute('aria-pressed', mode === 'list');
    };
  }
  $('#detail .close').onclick = closeCard;
  $('#zoom .close').onclick = () => $('#zoom').close();
  dialog.oncancel = event => { event.preventDefault(); closeCard(); };
  for (const modal of document.querySelectorAll('dialog')) {
    modal.onclick = event => {
      if (event.target === modal) modal === dialog ? closeCard() : modal.close();
    };
  }
  $('footer a').onclick = event => { event.preventDefault(); window.scrollTo(0, 0); };
  window.onpopstate = syncUrl;
  if (embedded) {
    setActivities(data.activities);
    render();
    syncUrl();
  } else {
    $('#random').disabled = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshCatalog();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) refreshCatalog(); });
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel('wonderlynx-catalog');
      channel.onmessage = () => { if (!document.hidden) refreshCatalog(); };
    }
    await refreshCatalog();
  }
}

start().catch(error => {
  console.error(error);
  $('#message').textContent = 'Katalog konnte nicht geladen werden. Bitte lade die Seite erneut.';
});
