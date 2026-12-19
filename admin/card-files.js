import { createClient } from '@supabase/supabase-js';
import { url, key } from '../supabase.js';
import { readSources, showFiles } from './resources.js';

const client = createClient(url, key, {auth:{
  storageKey:'wonderlynx2-admin-session', persistSession:true,
  autoRefreshToken:true, detectSessionInUrl:false
}});

let current;
function clear() {
  current?.remove();
  current = undefined;
}
client.auth.onAuthStateChange((event,session) => {
  if (!session || event === 'SIGNED_OUT' || (current?.user && current.user !== session.user.id)) clear();
});
window.addEventListener('pagehide',clear);

export async function attach(host,id) {
  if (!host.isConnected) return;
  clear();
  current = host;
  const {data:{session}} = await client.auth.getSession();
  if (!session || current !== host || !host.isConnected) return;
  host.user = session.user.id;
  // RLS restricts reads to administrators even for valid non-admin sessions.
  const rows = await readSources(client,id);
  if (current === host && host.isConnected) showFiles(host,rows);
}
