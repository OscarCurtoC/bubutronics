// Account and synchronisation with Supabase. Last write wins, per record.
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { useLayoutEffect, useReducer } from '../vendor/preact-htm.js';
import * as store from './store.js';

const PERSON = 'b:person';
const CURSOR = 'b:cursor';
const OVERLAP_MS = 2 * 60 * 1000; // Re-reads a little, in case a slow write landed out of order.
const PAGE = 1000;
const RETRY_MS = 15000;

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);
const saved = localStorage.getItem(PERSON);

/** status: local | loading | out | in */
export const session = {
  status: !isConfigured ? 'local' : saved ? 'in' : 'loading',
  person: saved ?? 'a',
  ready: !isConfigured || Boolean(localStorage.getItem(CURSOR)),
  online: navigator.onLine,
  error: '',
  fresh: false, // True once this visit has heard from the server.
};

const listeners = new Set();
const update = (changes) => { Object.assign(session, changes); listeners.forEach((fn) => fn()); };
// Layout effect: a plain one subscribes after painting and would miss a change that arrives before that.
export function useSession() {
  const [, force] = useReducer((n) => n + 1, 0);
  useLayoutEffect(() => { listeners.add(force); return () => listeners.delete(force); }, []);
  return session;
}
export function setLocalPerson(person) { localStorage.setItem(PERSON, person); update({ person }); }

let client;
let channel;
let running = null;
let again = false;
let retry;

const loadScript = () => new Promise((resolve, reject) => {
  const tag = document.createElement('script');
  tag.src = new URL('../vendor/supabase.js', import.meta.url).href;
  tag.onload = resolve;
  tag.onerror = () => reject(new Error('No se ha podido cargar la conexión.'));
  document.head.append(tag);
});

export async function start() {
  if (!isConfigured) return;
  window.addEventListener('online', () => { update({ online: true }); sync(); });
  window.addEventListener('offline', () => update({ online: false }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  store.setOnLocalChange(() => sync());
  try {
    await loadScript();
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    client.auth.onAuthStateChange((event, current) => {
      // Supabase deadlocks if its client is awaited inside this callback.
      setTimeout(() => {
        if (event === 'SIGNED_OUT') { stopLive(); update({ status: 'out' }); }
        else if (current && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) enter(current.user.id);
        else if (event === 'INITIAL_SESSION' && !localStorage.getItem(PERSON)) update({ status: 'out' });
        else if (event === 'INITIAL_SESSION' && navigator.onLine) checkSession();
      });
    });
  } catch (e) {
    update({ status: saved ? 'in' : 'out', error: e.message });
  }
}

/** Without a session but with data on the device: only send to the login when it is really gone. */
async function checkSession() {
  const { data, error } = await client.auth.getSession();
  if (!data.session && !error) update({ status: 'out' });
}

let entering = false;
async function enter(userId) {
  if (entering || channel) return;
  entering = true;
  try {
    const { data, error } = await client.from('members').select('person').eq('user_id', userId).maybeSingle();
    if (error) {
      if (!localStorage.getItem(PERSON)) update({ status: 'out', error: 'No se ha podido comprobar la cuenta. Revisa la conexión y vuelve a intentarlo.' });
      return;
    }
    if (!data) {
      await client.auth.signOut({ scope: 'local' });
      update({ status: 'out', error: 'Esta cuenta no tiene acceso a Bubutronics.' });
      return;
    }
    localStorage.setItem(PERSON, data.person);
    update({ status: 'in', person: data.person, error: '' });
    startLive();
    await sync();
  } finally { entering = false; }
}

export async function signIn(email, password) {
  if (!client) throw new Error('Sin conexión. Vuelve a intentarlo cuando tengas internet.');
  update({ error: '' });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.status === 400 ? 'El correo o la contraseña no son correctos.' : 'No se ha podido entrar. Revisa la conexión y vuelve a intentarlo.');
  await enter(data.user.id);
  if (session.error) throw new Error(session.error);
}

export async function signOut() {
  stopLive();
  await client?.auth.signOut({ scope: 'local' }).catch(() => {});
  store.clearDevice();
  update({ status: 'out', ready: false, fresh: false, error: '' });
}

function startLive() {
  if (channel) return;
  channel = client.channel('records')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, ({ new: row }) => { if (row?.id) store.applyRemote([row]); })
    .subscribe((status) => { if (status === 'SUBSCRIBED') sync(); });
}
function stopLive() { if (channel) client.removeChannel(channel); channel = null; }

/** Sends what is pending and fetches what is new. Overlapping calls are merged into one more pass. */
export function sync() {
  if (!client || session.status !== 'in' || !navigator.onLine) return Promise.resolve();
  if (running) { again = true; return running; }
  clearTimeout(retry);
  running = (async () => {
    try {
      do { again = false; await push(); await pull(); } while (again);
      startLive(); // No-op when already live; recovers it after starting offline.
      update({ ready: true, fresh: true, error: '' });
    } catch {
      update({ error: 'Hay cambios sin sincronizar. Se reintentará solo.' });
      retry = setTimeout(sync, RETRY_MS);
    } finally { running = null; }
  })();
  return running;
}

async function push() {
  const queue = store.pending();
  for (let i = 0; i < queue.length; i += 200) {
    const batch = queue.slice(i, i + 200);
    const { error } = await client.from('records').upsert(batch.map(({ record: { id, kind, data, deleted } }) => ({ id, kind, data, deleted })));
    if (error) throw error;
    store.markSent(batch);
  }
}

async function pull() {
  const cursor = localStorage.getItem(CURSOR);
  const since = cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : '1970-01-01T00:00:00Z';
  let newest = cursor ?? '1970-01-01T00:00:00Z';
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await client.from('records').select('id,kind,data,deleted,updated_at').gte('updated_at', since).order('updated_at').order('id').range(offset, offset + PAGE - 1);
    if (error) throw error;
    store.applyRemote(data);
    if (data.length) newest = data.at(-1).updated_at;
    if (data.length < PAGE) break;
  }
  localStorage.setItem(CURSOR, newest);
}
