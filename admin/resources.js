import { normalize } from '../catalog.js';

// Only a Drive file identifier can enter the link. Titles and descriptions stay plain text.
export function driveLink(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{10,180}$/.test(id)
    ? 'https://drive.google.com/file/d/' + id + '/view' : null;
}

export function selectSources(rows, { activity, folder, query }) {
  const terms = normalize(query).split(' ');
  return rows.filter(r => {
    if (activity && activity !== (r.activity_id ?? 'local')) return false;
    if (folder && folder !== r.folder) return false;
    const value = normalize([r.label, r.folder, r.kind, r.caption, r.project].join(' '));
    return terms.every(t => value.includes(t));
  });
}

export async function readSources(client) {
  const rows = [];
  const pageSize = 200;
  for (;;) {
    const { data, error } = await client.from('wl_drive_resources')
      .select('drive_id,activity_id,label,kind,folder,caption,position,revision')
      .order('position').order('drive_id').range(rows.length, rows.length + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export function resourcesPanel({ $, element, records, connection, explain }) {
  const dialog = $('#sources');
  const filter = $('#source-activity'), folder = $('#source-folder'), search = $('#source-query');
  const list = $('#source-list'), status = $('#source-status'), exit = $('#source-close');
  const retry = $('#source-retry');
  let rows = [], sequence = 0, saving = false;
  function reset() {
    sequence++;
    rows = [];
    list.replaceChildren();
    filter.replaceChildren();
    folder.replaceChildren();
    search.value = status.textContent = '';
    retry.hidden = true;
  }
  function show() {
    const matches = selectSources(rows, {activity:filter.value, folder:folder.value, query:search.value});
    status.textContent = 'Materiały: ' + matches.length + ' / ' + rows.length;
    const fragment = document.createDocumentFragment();
    for (const r of matches) {
      const row = element('section','','source-item');
      const address = driveLink(r.drive_id);
      const link = element(address ? 'a' : 'span', r.label + (address ? ' ↗' : ''));
      if (address) {
        link.href = address;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      const assign = element('button','Zmień przypisanie');
      const info = element('small',r.project);
      const controls = element('div','','source-actions');
      controls.append(info,assign);
      assign.onclick = () => {
        const choices = filter.cloneNode(true);
        choices.removeAttribute('id');
        choices.setAttribute('aria-label','Przypisz do projektu');
        choices.remove(0);
        choices.value = r.activity_id ?? 'local';
        const save = element('button','Zapisz','primary');
        const cancel = element('button','Anuluj');
        const errorBox = element('p','','error');
        errorBox.setAttribute('role','alert');
        cancel.onclick = () => controls.replaceChildren(info,assign);
        save.onclick = async () => {
          const activity_id = choices.value === 'local' ? null : choices.value;
          if (activity_id === r.activity_id) return cancel.onclick();
          const client = connection();
          if (!client || saving) return;
          saving = dialog.querySelector('.source-body').inert = exit.disabled = true;
          try {
            const result = await client.from('wl_drive_resources')
              .update({activity_id,revision:r.revision + 1})
              .eq('drive_id',r.drive_id).eq('revision',r.revision).select('revision').single();
            if (result.error) throw result.error;
            Object.assign(r,{activity_id,revision:result.data.revision,project:choices.selectedOptions[0].text});
            show();
            status.textContent += ' · Zapisano przypisanie.';
          } catch (e) {
            errorBox.textContent = explain(e);
          } finally {
            saving = dialog.querySelector('.source-body').inert = exit.disabled = false;
          }
        };
        controls.replaceChildren(choices, save, cancel, errorBox);
        choices.focus();
      };
      row.append(element('small',r.folder + ' · ' + r.kind),link,element('p',r.caption),controls);
      fragment.append(row);
    }
    list.replaceChildren(fragment);
  }
  async function open(id = '') {
    reset();
    const turn = sequence;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    const client = connection();
    if (!client) {
      status.textContent = 'Prywatne materiały są dostępne po zalogowaniu do Supabase.';
      return;
    }
    status.textContent = 'Pobieranie materiałów…';
    try {
      const sources = await readSources(client);
      if (sequence !== turn || !dialog.open) return;
      const names = new Map(records().map(a=>[a.id,[a.ref,a.title].filter(Boolean).join(' · ')]));
      filter.add(new Option('Wszystkie projekty',''));
      filter.add(new Option('Organizacja','local'));
      for (const [key,label] of names) filter.add(new Option(label,key));
      filter.value = id;
      folder.add(new Option('Wszystkie foldery',''));
      for (const label of [...new Set(sources.map(r=>r.folder))].sort()) folder.add(new Option(label,label));
      rows = sources.map(r=>({...r,project:r.activity_id ? names.get(r.activity_id) ?? 'Brak projektu' : 'Organizacja'}));
      show();
    } catch (e) {
      if (sequence !== turn || !dialog.open) return;
      status.textContent = ['PGRST205','42P01'].includes(e.code)
        ? 'Brakuje tabeli materiałów. Uruchom prywatny import 04 w Supabase.'
        : explain(e);
      retry.hidden = false;
      retry.onclick = () => open(id);
    }
  }
  filter.onchange = folder.onchange = search.oninput = show;
  dialog.oncancel = event => { if (saving) event.preventDefault(); };
  dialog.onclose = reset;
  exit.onclick = () => dialog.close();
  $('#sources-open').onclick = () => open();
  return { open, reset, pending:()=>saving };
}
