// The publishable key is intended for browsers. Row access is enforced by Supabase RLS.
export const url = 'https://zthyzpbkqeapkgmmhitb.supabase.co';
export const key = 'sb_publishable_vBCFOsClTmN3CDr8Li-r6Q_-fgbrdiD';

export function webAddress(value) {
  if (typeof value !== 'string' || !/^https:\/\/[^/]/i.test(value) || /[\s\\]/.test(value)) return null;
  try {
    const target = new URL(value);
    if (target.username || target.password || target.port) return null;
    return target.href;
  } catch { return null; }
}

function read(table, params) {
  const endpoint = new URL('/rest/v1/' + table, url);
  endpoint.search = new URLSearchParams(params);
  return fetch(endpoint, {
    headers: { apikey: key }, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000)
  });
}

export async function publishedActivities() {
  const select = 'id,ref,title,description,steps,materials,benefits,safety,topic,tags,images,legacy_ids,visibility';
  const params = {visibility:'eq.published', order:'ref.asc.nullslast,title.asc,id.asc'};
  let result = await read('wl_activities', {...params,select:select + ',app_ids,trip'});
  // Pages may be deployed before the owner runs the database migration.
  if (result.status === 400 && (await result.json()).code === '42703') {
    result = await read('wl_activities', {...params,select:select + ',app_ids'});
    if (result.status === 400 && (await result.json()).code === '42703') {
      result = await read('wl_activities', {...params,select});
    }
  }
  if (!result.ok) throw new Error('Public catalog HTTP ' + result.status);
  const rows = await result.json();
  if (!Array.isArray(rows) || rows.some(row => row.visibility !== 'published')) {
    throw new Error('Invalid public catalog response');
  }
  const apps = new Map();
  if (rows.some(row => row.app_ids?.length)) {
    try {
      const links = await read('wl_apps', {select:'id,name,label,url,status',status:'eq.active'});
      if (!links.ok) throw Error('HTTP ' + links.status);
      for (const app of await links.json()) {
        const url = webAddress(app.url);
        if (app.status === 'active' && url && app.name && app.label) apps.set(app.id, {...app,url});
      }
    } catch { console.warn('Anwendungen konnten nicht geladen werden.'); }
  }
  return rows.map(({ legacy_ids, app_ids, ...row }) => ({
    ...row, legacyIds: legacy_ids ?? [], apps:(app_ids ?? []).map(id => apps.get(id)).filter(Boolean)
  }));
}
