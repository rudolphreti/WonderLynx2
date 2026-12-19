import { normalize } from '../catalog.js';

// Only a Drive file identifier can enter the link. Titles and descriptions stay plain text.
export function driveLink(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{10,180}$/.test(id)
    ? 'https://drive.google.com/file/d/' + id + '/view' : null;
}

export async function readSources(client, activity) {
  if (!activity) return [];
  const rows = [];
  const pageSize = 200;
  for (let offset = 0;; offset += pageSize) {
    const { data, error } = await client.from('wl_drive_resources')
      .select('drive_id,activity_id,label,kind,folder,caption,position,revision')
      .eq('activity_id',activity)
      .order('position').order('drive_id').range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data.filter(row => row.activity_id === activity));
    if (data.length < pageSize) return rows;
  }
}

function node(tag, text = '', className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  if (tag === 'button') el.type = 'button';
  return el;
}

export function fileTitle(row, index) {
  const name = row.label.replace(/\.(png|jpe?g|pdf|mp[34])$/i,'');
  if (!/^(?:[\da-f]{8}-[\da-f-]{20,}|chatgpt[- ]|dall[·-]?e |image[-_]|img[-_])/i.test(name)) return name.replaceAll('_',' ').replace(/ +/g,' ').trim() || row.label;
  return (row.caption.split(/\.\s/)[0].replace(/\.$/,'') || row.folder) + ' · ' + (index + 1);
}

// Both the catalog and editor render the same links. Only the editor supplies a move action.
export function showFiles(host, rows, edit) {
  host.replaceChildren();
  host.hidden = !rows.length;
  if (!rows.length) return;
  const heading = node('strong', (edit ? 'Załączniki prywatne' : 'Private Anhänge') + ' (' + rows.length + ')');
  const list = node('ul','','file-list');
  host.append(heading);
  if (rows.length > 8) {
    const search = node('input');
    search.type = 'search';
    search.placeholder = edit ? 'Szukaj w załącznikach' : 'Anhänge durchsuchen';
    search.setAttribute('aria-label',search.placeholder);
    search.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
    search.oninput = () => {
      const terms = normalize(search.value).split(' ');
      let count = 0;
      for (const [i, item] of Array.from(list.children).entries()) {
        const r = rows[i];
        const value = normalize([item.textContent,r.folder,r.label,r.caption].join(' '));
        item.hidden = !terms.every(t => value.includes(t));
        if (!item.hidden) count++;
      }
      result.hidden = count > 0;
    };
    const result = node('small',edit ? 'Brak wyników' : 'Keine Treffer');
    result.hidden = true;
    result.setAttribute('role','status');
    host.append(search,result);
  }
  for (const [i,r] of rows.entries()) {
    const item = node('li');
    const href = driveLink(r.drive_id);
    const link = node(href ? 'a' : 'span','','file-link');
    if (href) Object.assign(link,{href, target:'_blank', rel:'noopener noreferrer'});
    const title = fileTitle(r,i);
    link.title = r.label;
    const body = node('span',title);
    const first = r.caption.split(/\.\s/)[0].replace(/\.$/,'');
    const details = title.startsWith(first + ' · ') ? r.caption.slice(first.length).replace(/^\.\s*/,'') : r.caption;
    if (details && details !== title) {
      const caption = node('small',details);
      caption.lang = 'pl';
      body.append(caption);
    }
    link.append(node('b',r.kind),body);
    item.append(link);
    if (edit) edit(item,r,title);
    list.append(item);
  }
  host.append(list);
}

export function cardFiles({ host, records, connection, explain, busy, changed }) {
  let sequence = 0, saving = false;
  function reset() {
    sequence++;
    host.hidden = true;
    host.replaceChildren();
  }
  async function open(id) {
    reset();
    const turn = sequence;
    const client = connection();
    if (!client || !id) return;
    try {
      const rows = await readSources(client,id);
      if (turn !== sequence) return;
      showFiles(host,rows,(item,r,title) => {
        const move = node('button','…','move-file');
        move.title = 'Przenieś do innego projektu';
        move.setAttribute('aria-label',move.title + ' – ' + title);
        item.append(move);
        move.onclick = () => {
          const actions = node('div','','file-actions');
          const choices = node('select');
          choices.setAttribute('aria-label','Projekt docelowy');
          choices.add(new Option('Wybierz projekt',''));
          for (const a of records()) {
            if (a.id && a.id !== id) choices.add(new Option([a.ref,a.title].filter(Boolean).join(' · '),a.id));
          }
          const save = node('button','Przenieś','primary');
          save.disabled = true;
          choices.onchange = () => { save.disabled = !choices.value; };
          const cancel = node('button','Anuluj');
          const error = node('small','','error');
          error.setAttribute('role','alert');
          cancel.onclick = () => { actions.remove(); move.hidden = false; move.focus(); };
          save.onclick = async () => {
            if (!choices.value || saving || turn !== sequence) return;
            saving = true;
            busy(true);
            try {
              const result = await client.from('wl_drive_resources')
                .update({activity_id:choices.value,revision:r.revision + 1})
                .eq('drive_id',r.drive_id).eq('activity_id',id).eq('revision',r.revision).select('revision').single();
              if (result.error) throw result.error;
              changed();
              if (turn === sequence) await open(id);
            } catch (e) {
              error.textContent = explain(e);
            } finally { saving = false; busy(false); }
          };
          actions.append(choices,save,cancel,error);
          move.hidden = true;
          item.append(actions);
          choices.focus();
        };
      });
    } catch (e) {
      if (turn !== sequence) return;
      const retry = node('button','Ponów próbę');
      retry.onclick = () => open(id);
      host.hidden = false;
      host.append(node('small','Nie wczytano załączników. ' + explain(e)),retry);
    }
  }
  return {open, reset, pending:()=>saving};
}
