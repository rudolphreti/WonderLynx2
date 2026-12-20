import { classroomExercise, gradeLevels, gradeLabel, seasons, schoolSubjects, filterFields, matchesGroups, tagGroups, prepare, resolveId, results, topics, tripControls, tripFacts } from './catalog.js';

const $ = selector => document.querySelector(selector);
const paths = {
  lock: 'M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 15v2',
  shuffle: 'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 4-2h2m-3-3 3 3-3 3',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  filter: 'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm6 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  close: 'M6 6l12 12M6 18 18 6',
  school: 'M2 9l10-6 10 6M4 8v13h16V8M9 21v-6h6v6M12 8v3M10.5 9.5h3',
  all: 'm12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4ZM4 2v4M2 4h4',
  trips: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  nature: 'M5 18C-2 4 16 7 20 3c1 10 0 19-12 16M3 22 15 11',
  art: 'M13 21a9 9 0 1 1 8-10c0 5-7 1-7 5 0 2 3 5-1 5ZM8 9h.4M13 7h.4M17 10h.4M7 14h.4',
  music: 'M9 17V5l12-2v12M9 17c0 4-7 5-7 1s7-5 7-1Zm12-2c0 4-7 5-7 1s7-5 7-1ZM9 9l12-2',
  sport: 'M16 4a1.8 1.8 0 1 1-3.6 0A1.8 1.8 0 1 1 16 4ZM5 11l3-4 5 1 3 4h5M13 8l-3 6 5 2v5M10 14l-3 5H2',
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
const groups = {
  grades: { id:'grade', values:gradeLevels, label:gradeLabel },
  seasons: { id:'season', values:seasons, label:value => value },
  subjects: { id:'subject', values:schoolSubjects, label:value => value }
};
const emptyFilters = () => ({ tags:[], grades:[], seasons:[], subjects:[], pilot:false });
const state = { topic: startTopic === 'trips' ? 'trips' : '', ...emptyFilters() };
let activities = [], visible = [], media;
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

function badge(a) {
  const title = topics[a.topic]?.[0] ?? 'Aktivität';
  const label = element('span', title, 'badge ' + a.topic);
  label.insertAdjacentHTML('afterbegin', icon(a.topic ?? 'all'));
  return label;
}

function gradeLine(grades) {
  if (!grades.length) return null;
  const line = element('p', '', 'grade-line');
  for (const grade of grades) {
    if (line.childElementCount) line.append(' · ');
    line.append(element('span', gradeLabel(grade)));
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
  link.append(picture(a), caption);
  item.append(link);
  return item;
}

function find(overrides = {}) {
  return results(activities, {
    ...state, topic:state.topic || 'school', tripFilters:tripFilters.values(), query:search.value, ...overrides
  });
}

function reset(topic = '', selection = {}) {
  search.value = '';
  Object.assign(state, emptyFilters(), {topic}, selection);
  tripFilters.reset();
  $('#topics').scrollLeft = 0;
  render();
}

function render() {
  const trips = state.topic === 'trips';
  $('#trip-options').hidden = !trips;
  $('#topics').hidden = trips;
  $('#school').setAttribute('aria-pressed', !trips);
  $('#trips').setAttribute('aria-pressed', trips);
  $('#hero-title').textContent = trips ? 'Wohin geht’s' : 'Was machen wir';
  search.placeholder = trips ? 'Ziel, Ort oder Thema' : 'Aktivität, Thema oder Material';
  if (!media) {
    $('.hero p').textContent = trips ? 'Finde ein Ziel und schau nach, wie du von der Schule dorthin kommst.'
      : 'Such dir ein Thema aus oder lass dich von einer Zufallsidee überraschen.';
    const url = new URL(location.href);
    if (trips) url.searchParams.set('topic','trips');
    else if (url.searchParams.get('topic') === 'trips') url.searchParams.delete('topic');
    if (url.href !== location.href) history.replaceState(history.state,'',url);
  }
  visible = find();
  $('#heading').textContent = trips ? 'Ausflüge' :
    (state.topic || state.tags.length || filterFields.some(field => state[field].length) || search.value || state.pilot ? 'Ergebnisse' : 'Alle Aktivitäten');
  $('#count').textContent = visible.length;
  $('#random').disabled = !visible.length;
  for (const child of $('#topics').children) {
    child.setAttribute('aria-pressed', child.dataset.topic === state.topic);
  }
  const selected = $('#selected');
  selected.replaceChildren();
  if (state.pilot) selected.append(control('Pilotideen', 'chip', () => { state.pilot = false; render(); }, 'close'));
  for (const field of filterFields) {
    for (const value of state[field]) {
      selected.append(control(groups[field].label(value), 'chip selected-group', () => {
        state[field] = state[field].filter(item => item !== value);
        render();
      }, 'close'));
    }
  }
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
  $('#empty h3').textContent = 'Keine passenden Aktivitäten gefunden.';
  $('#empty button').textContent = 'Alle Filter zurücksetzen';
  $('#empty button').onclick = () => reset(trips ? 'trips' : '');
}

function showFilters() {
  const selection = new Set(state.tags);
  const draft = Object.fromEntries(filterFields.map(field => [field, [...state[field]]]));
  const compact = matchMedia('(max-width: 880px), (max-height: 680px)');
  const panels = $('#filter-groups');
  const groupButtons = {};
  const inSection = activities.filter(a => (a.topic === 'trips') === (state.topic === 'trips'));
  function expand(field, open) {
    const {id} = groups[field];
    $('#' + id + '-heading').setAttribute('aria-expanded', open);
    $('#' + id + '-options').hidden = !open;
  }
  function fitGroups() {
    panels.classList.toggle('compact', compact.matches);
    const active = filterFields.find(field => draft[field].length) || 'grades';
    for (const field of filterFields) expand(field, !compact.matches || field === active);
  }
  for (const field of filterFields) {
    const {id, values, label} = groups[field];
    const heading = $('#' + id + '-heading');
    const options = $('#' + id + '-options');
    heading.onclick = () => {
      const open = options.hidden;
      if (compact.matches) for (const other of filterFields) expand(other, false);
      expand(field, open);
    };
    groupButtons[field] = new Map();
    for (const value of values) {
      // Only offer subjects assigned in this public section. Always allow deselection.
      if (field === 'subjects' && !draft[field].includes(value) && !inSection.some(a => a[field].includes(value))) continue;
      const button = control('', 'chip', () => {
        const chosen = draft[field];
        draft[field] = chosen.includes(value) ? chosen.filter(item => item !== value) : [...chosen, value];
        draw();
      });
      button.value = value;
      if (field === 'grades') button.append(value + '.', element('span', 'Klasse', 'grade-word'));
      else button.append(label(value));
      button.append(element('span', '', 'option-count'));
      groupButtons[field].set(value, button);
    }
    options.replaceChildren(...groupButtons[field].values());
    if (!options.childElementCount) options.append(element('p','Noch keine Schulfächer zugeordnet.'));
  }
  fitGroups();
  compact.addEventListener('change', fitGroups);
  filters.onclose = () => compact.removeEventListener('change', fitGroups);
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
    const candidates = find({...emptyFilters(), tags:[...selection], pilot:pilot.checked});
    for (const field of filterFields) {
      const {id, label} = groups[field];
      const heading = $('#' + id + '-heading');
      heading.classList.toggle('has-selection', !!draft[field].length);
      // Counts include the other filters but ignore selections in this same OR group.
      const pool = candidates.filter(a => matchesGroups(a, draft, field));
      for (const [value, button] of groupButtons[field]) {
        const count = pool.filter(a => a[field].includes(value)).length;
        const active = draft[field].includes(value);
        button.setAttribute('aria-pressed', active);
        button.setAttribute('aria-label', label(value) + ' (' + count + ')');
        button.lastElementChild.textContent = '(' + count + ')';
        button.disabled = !count && !active;
      }
    }
    const matches = candidates.filter(a => matchesGroups(a, draft));
    $('#apply').textContent = matches.length + ' Treffer anzeigen';
    chosen.replaceChildren(...Array.from(selection, tag => chip(tag, matches.length, true)));
    chosen.hidden = !selection.size;
    const letters = tagGroups(matches, selection, input.value);
    const columns = element('div', '', 'tag-columns');
    for (const [letter, options] of letters) {
      const group = element('div', '', 'tag-group');
      group.setAttribute('role','group');
      group.setAttribute('aria-label',letter);
      group.append(element('h4',letter), ...options.map(({tag,count}) => chip(tag,count,false)));
      columns.append(group);
    }
    list.replaceChildren(letters.size ? columns : element('p', !matches.length
      ? 'Keine Treffer. Entferne einen Filter.'
      : input.value ? 'Kein passendes Schlagwort gefunden.' : 'Keine weiteren Schlagwörter.'));
    list.scrollTop = 0;
  }
  input.oninput = draw;
  $('#clear-tags').onclick = () => {
    selection.clear();
    for (const field of filterFields) draft[field] = [];
    pilot.checked = false;
    input.value = '';
    draw();
  };
  pilot.onchange = draw;
  $('#cancel-filters').onclick = () => filters.close();
  $('#filters form').onsubmit = event => {
    event.preventDefault();
    state.tags = [...selection];
    Object.assign(state, draft);
    state.pilot = pilot.checked;
    filters.close();
    render();
  };
  draw();
  filters.showModal();
  filters.scrollTop = 0;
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
  const grades = gradeLine(a.grades);
  if (grades) content.append(grades);
  function followFilter(field, value) {
    reset(a.topic === 'trips' ? 'trips' : '', {[field]:[value]});
    closeCard();
  }
  const facts = element('dl', '', 'classifications');
  for (const [field,label] of [['seasons','Jahreszeiten'],['subjects','Schulfächer']]) {
    if (!a[field].length) continue;
    const values = element('dd');
    for (const value of a[field]) {
      values.append(control(value, '', () => followFilter(field, value)));
    }
    facts.append(element('dt',label), values);
  }
  if (facts.childElementCount) content.append(facts);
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
  for (const tag of a.tags) links.append(control(tag, 'chip', () => followFilter('tags', tag)));
  content.append(links);
  article.replaceChildren(cover, content);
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
  if (a) {
    if ((a.topic === 'trips') !== (state.topic === 'trips')) reset(a.topic === 'trips' ? 'trips' : '');
    display(a);
  }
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
  if (data.private) {
    document.title = 'WonderLynx · Private Vorschau';
    document.body.classList.add('preview');
    $('#edition').textContent = 'Private Vorschau · Entwürfe';
    $('.hero p').textContent = 'Private Vorschau · Alle Ideen sind Entwürfe.';
  }

  for (const key of ['', ...Object.keys(topics).filter(key => key !== 'trips')]) {
    const button = control(key ? topics[key][0] : 'Alle', 'pill ' + key, () => {
      state.topic = state.topic === key ? '' : key;
      render();
    }, key || 'all');
    button.dataset.topic = key;
    $('#topics').append(button);
  }
  search.oninput = render;
  $('#filter').onclick = showFilters;
  $('#school').onclick = () => reset();
  $('.brand').onclick = event => { event.preventDefault(); reset(); };
  $('#trips').onclick = () => reset('trips');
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
