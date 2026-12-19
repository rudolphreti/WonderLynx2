// The publishable key is intended for browsers. Row access is enforced by Supabase RLS.
export const url = 'https://zthyzpbkqeapkgmmhitb.supabase.co';
export const key = 'sb_publishable_vBCFOsClTmN3CDr8Li-r6Q_-fgbrdiD';

export async function publishedActivities() {
  const endpoint = new URL('/rest/v1/wl_activities', url);
  endpoint.search = new URLSearchParams({
    select: 'id,ref,title,description,steps,materials,benefits,safety,topic,tags,images,legacy_ids,visibility',
    visibility: 'eq.published',
    order: 'ref.asc.nullslast,title.asc,id.asc'
  });
  const result = await fetch(endpoint, {
    headers: { apikey: key }, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000)
  });
  if (!result.ok) throw new Error('Public catalog HTTP ' + result.status);
  const rows = await result.json();
  if (!Array.isArray(rows) || rows.some(row => row.visibility !== 'published')) {
    throw new Error('Invalid public catalog response');
  }
  return rows.map(({ legacy_ids, ...row }) => ({ ...row, legacyIds: legacy_ids ?? [] }));
}
