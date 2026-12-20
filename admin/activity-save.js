import { seasonsOf, freeTags } from '../catalog.js';

const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const fields = ['title','description','steps','materials','benefits','safety','topic','trip','tags','grades','app_ids','visibility'];

export const activityColumns = ['id','ref','images','edit_version',...fields].join(',');

// Keep concurrent edits to unrelated fields. Publishing always requires reviewing
// the current contents, even if the only local edit was a visibility change.
export function reconcile(base, current, proposed) {
  const changes = {...proposed};
  const conflicts = new Set();
  const publishing = proposed.visibility === 'published' && current.visibility !== 'published';
  for (const key of fields) {
    if (same(current[key], changes[key])) delete changes[key];
    if (same(base[key], current[key])) continue;
    if (key === 'visibility' || publishing) conflicts.add(key);
    if (!(key in changes)) continue;
    if (key === 'tags') {
      // Seasons and free-form keywords share a field.
      const merged = [];
      for (const part of [freeTags, seasonsOf]) {
        const old = part(base.tags), latest = part(current.tags), wanted = part(changes.tags);
        if (!same(wanted,old) && !same(latest,old) && !same(wanted,latest)) conflicts.add(key);
        merged.push(...(same(wanted,old) ? latest : wanted));
      }
      changes.tags = merged;
      if (same(merged,current.tags)) delete changes.tags;
    } else conflicts.add(key);
  }
  if (!Object.keys(changes).length) conflicts.clear();
  return {changes, conflicts:[...conflicts]};
}

export async function saveExisting(client, base, proposed) {
  const table = client.from('wl_activities');
  const columns = base.edit_version == null ? '*' :
    'trip' in base ? activityColumns : activityColumns.replace(',trip,', ',');
  for (let attempt = 0; attempt < 2; attempt++) {
    const {data:current,error} = await table.select(columns).eq('id',base.id).single();
    if (error) throw error;
    const {changes,conflicts} = reconcile(base,current,proposed);
    if (conflicts.length) throw {code:'WL_CONFLICT',current,changes,conflicts};
    if (!Object.keys(changes).length) return current;

    let update = table.update(changes).eq('id',base.id).eq('visibility',current.visibility);
    if (current.edit_version != null) {
      update = update.eq('edit_version',current.edit_version);
    } else {
      // Older installations without migration 05 retain the previous guards.
      const publishing = changes.visibility === 'published';
      if (current.app_ids && (publishing || 'app_ids' in changes)) {
        update = update.eq('app_ids','{' + current.app_ids.join(',') + '}');
      }
      if (current.grades && (publishing || 'grades' in changes)) {
        update = update.eq('grades','{' + current.grades.join(',') + '}');
      }
      if (publishing || 'tags' in changes) {
        update = update.eq('tags','{' + current.tags.map(t=>JSON.stringify(t)).join(',') + '}');
      }
    }
    const result = await update.select(columns).single();
    if (!result.error) return result.data;
    if (result.error.code !== 'PGRST116' || attempt) throw result.error;
    // The row may have changed between the read and the write. Compare again.
  }
}
