import { normalize } from '../catalog.js';
import { webAddress } from '../supabase.js';

const statuses = {idea:'Idee',review:'Zu prüfen',active:'Aktiv'};
const $ = selector => document.querySelector(selector);
const dialog = $('#library');
const form = $('#app-form');
const fields = form.elements;

export function appLibrary({records, save, message, element, explain, modified}) {
  let apps, editing, original, saving = false, picked = [];
  function values() {
    return { name:fields.appName.value.trim(), label:fields.label.value.trim(),
      url:fields.url.value.trim() || null, status:fields.status.value };
  }
  const dirty = () => !form.hidden && JSON.stringify(values()) !== original;
  const leave = () => !saving && (!dirty() || confirm('Ungespeicherte Änderungen an der App verwerfen?'));
  function draw() {
    form.hidden = true;
    $('#migration').hidden = !!apps;
    $('#app-list').hidden = !apps;
    const list = $('#app-rows');
    list.replaceChildren();
    if (!apps) return;
    const query = normalize($('#app-search').value);
    for (const app of apps) {
      if (!normalize(app.name + ' ' + app.label).includes(query)) continue;
      const button = element('button');
      const text = element('span',app.name);
      text.append(element('small',app.label));
      button.append(text,element('span',statuses[app.status],'pill ' + app.status));
      button.onclick = () => edit(app);
      list.append(button);
    }
    if (!list.childElementCount) list.textContent = 'Keine passenden Apps gefunden.';
  }
  function preview() {
    const data = values();
    const url = webAddress(data.url);
    const test = $('#test-link');
    test.hidden = !url;
    if (url) test.href = url;
    else test.removeAttribute('href');
    fields.url.required = data.status === 'active';
    const linked = records().filter(a => a.app_ids?.includes(editing.id));
    const visible = linked.filter(a => a.visibility === 'published').length;
    $('#impact').textContent = 'Verknüpfte Projekte: ' + linked.length + ', davon öffentlich: ' + visible +
      '. Änderungen gelten sofort für alle verknüpften Projekte. Im Katalog erscheinen nur aktive Links.';
  }
  function edit(app) {
    editing = app;
    $('#app-list').hidden = true;
    form.hidden = false;
    message('#app-result');
    fields.appName.value = app.name ?? '';
    fields.label.value = app.label ?? '';
    fields.url.value = app.url ?? '';
    fields.status.value = app.status ?? 'idea';
    original = JSON.stringify(values());
    preview();
    dialog.scrollTop = 0;
    fields.appName.focus();
  }
  $('#apps').onclick = () => {
    $('#app-search').value = '';
    draw();
    dialog.showModal();
  };
  $('#app-search').oninput = draw;
  $('#add-app').onclick = () => edit({});
  form.oninput = preview;
  $('#app-cancel').onclick = () => { if (leave()) draw(); };
  dialog.querySelector('.exit').onclick = () => { if (leave()) dialog.close(); };
  dialog.oncancel = event => { if (!leave()) event.preventDefault(); };
  form.onsubmit = async event => {
    event.preventDefault();
    const data = values();
    if (!data.name || !data.label) return message('#app-result','Gib einen Namen und einen Schaltflächentext ein.',true);
    if ((data.url || data.status === 'active') && !webAddress(data.url)) {
      return message('#app-result','Gib eine gültige HTTPS-Adresse ohne Anmeldedaten ein.',true);
    }
    if (saving) return;
    $('#app-form fieldset').disabled = saving = true;
    message('#app-result','Speichere…');
    try {
      const row = await save(editing,data);
      if (editing.id) Object.assign(editing,row);
      else apps.push(row);
      apps.sort((a,b) => a.name.localeCompare(b.name,'de-AT'));
      $('#app-search').value = '';
      draw();
    } catch (error) { message('#app-result',explain(error),true); }
    finally { $('#app-form fieldset').disabled = saving = false; }
  };

  const select = $('#choose-app');
  function showPicked(ids) {
    picked = [...ids];
    $('#app-picker').hidden = !apps;
    const list = $('#chosen-apps');
    list.replaceChildren();
    select.replaceChildren(new Option('Auswählen …',''));
    if (!apps) return;
    for (const id of picked) {
      const app = apps.find(a => a.id === id);
      const row = element('div','','chosen');
      const name = element('span',app?.name || 'App nicht verfügbar');
      if (app) {
        name.append(element('small',statuses[app.status] + ' · ' + app.label));
        if (webAddress(app.url)) {
          const preview = element('a','Link prüfen ↗');
          preview.href = app.url;
          preview.target = '_blank';
          preview.rel = 'noopener noreferrer';
          name.append(preview);
        }
      }
      const remove = element('button','Verknüpfung lösen');
      remove.type = 'button';
      remove.onclick = () => { showPicked(picked.filter(key => key !== id)); modified(); };
      row.append(name,remove);
      list.append(row);
    }
    for (const app of apps) {
      if (!picked.includes(app.id)) select.add(new Option(app.name + ' · ' + statuses[app.status],app.id));
    }
  }
  select.onchange = () => {
    if (select.value) showPicked([...picked, select.value]);
    modified();
  };
  return {
    reset(data) {
      apps = data;
      editing = null;
      form.reset();
      form.hidden = true;
      $('#app-rows').replaceChildren();
      showPicked([]);
    },
    showPicked, ids:() => [...picked], pending:() => saving || (dialog.open && dirty()),
    search:a => (apps || []).filter(app => a.app_ids?.includes(app.id)).map(app => app.name).join(' ')
  };
}
