// Local-first store. Every record lives on the device, so the app opens and works
// without signal; sync.js sends the pending ones when there is a connection.
import { useLayoutEffect, useReducer } from '../vendor/preact-htm.js';

const REC = 'b:rec:';
const OUT = 'b:out:';
const records = new Map();
const outbox = new Map(); // id → revision token
const listeners = new Set();
const cache = new Map();
let onLocalChange = () => {};

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

function load() {
  records.clear(); outbox.clear(); cache.clear();
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    try {
      if (key.startsWith(REC)) records.set(key.slice(REC.length), JSON.parse(localStorage.getItem(key)));
      else if (key.startsWith(OUT)) outbox.set(key.slice(OUT.length), localStorage.getItem(key));
    } catch { /* A damaged entry is ignored; the server copy replaces it. */ }
  }
}
load();

const emit = () => { cache.clear(); listeners.forEach((fn) => fn()); };
const save = (key, value) => {
  try { localStorage.setItem(key, value); } catch { window.dispatchEvent(new CustomEvent('b:storage-full')); }
};

// Another tab of the same browser changed something.
let reloadTimer;
window.addEventListener('storage', (e) => {
  if (e.key && !e.key.startsWith(REC) && !e.key.startsWith(OUT)) return;
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => { load(); emit(); }, 30);
});

function write(id, kind, data, deleted) {
  const record = { id, kind, data, deleted };
  const revision = newId();
  records.set(id, record);
  outbox.set(id, revision);
  save(REC + id, JSON.stringify(record));
  save(OUT + id, revision);
}

/** Creates or replaces a record and returns its id. */
export function put(kind, data, id = newId()) {
  const { id: _ignored, ...clean } = data;
  write(id, kind, clean, false);
  emit(); onLocalChange();
  return id;
}
export function patch(id, changes) {
  const current = records.get(id);
  if (!current) return;
  put(current.kind, { ...current.data, ...changes }, id);
}
/** Deletes one or more records and returns a function that brings them back. */
export function remove(...ids) {
  const before = ids.map((id) => records.get(id)).filter((r) => r && !r.deleted);
  for (const r of before) write(r.id, r.kind, r.data, true);
  emit(); onLocalChange();
  return () => { for (const r of before) write(r.id, r.kind, r.data, false); emit(); onLocalChange(); };
}

/** Live records of a kind, as flat objects with their id. */
export function all(kind) {
  if (!cache.has(kind)) cache.set(kind, [...records.values()].filter((r) => r.kind === kind && !r.deleted).map((r) => ({ ...r.data, id: r.id })));
  return cache.get(kind);
}
export const get = (id) => { const r = records.get(id); return r && !r.deleted ? { ...r.data, id } : null; };
export const settings = () => get('settings');

export function useStore() {
  const [, force] = useReducer((n) => n + 1, 0);
  useLayoutEffect(() => { listeners.add(force); return () => listeners.delete(force); }, []);
}

// ---------- Used by sync.js

export const setOnLocalChange = (fn) => { onLocalChange = fn; };
export const pending = () => [...outbox].map(([id, revision]) => ({ revision, record: records.get(id) })).filter((x) => x.record);
export const pendingCount = () => outbox.size;
export function markSent(sent) {
  for (const { record, revision } of sent) {
    // Edited again while it was travelling: keep it queued.
    if (outbox.get(record.id) !== revision) continue;
    outbox.delete(record.id);
    localStorage.removeItem(OUT + record.id);
  }
}
export function applyRemote(rows) {
  let changed = false;
  for (const { id, kind, data, deleted } of rows) {
    if (outbox.has(id)) continue; // The local edit is newer and about to be sent.
    const text = JSON.stringify({ id, kind, data, deleted });
    const current = records.get(id);
    if (current && JSON.stringify(current) === text) continue;
    records.set(id, { id, kind, data, deleted });
    save(REC + id, text);
    changed = true;
  }
  if (changed) emit();
}
export function clearDevice() {
  for (const key of Object.keys(localStorage)) if (key.startsWith('b:')) localStorage.removeItem(key);
  load(); emit();
}

// ---------- Backup file

export const exportData = () => ({ app: 'bubutronics', version: 1, date: new Date().toISOString(), records: [...records.values()].filter((r) => !r.deleted && r.kind !== 'push') });
export function importData(file) {
  if (file?.app !== 'bubutronics' || !Array.isArray(file.records)) throw new Error('Este archivo no es una copia de Bubutronics.');
  const valid = file.records.filter((r) => typeof r.id === 'string' && typeof r.kind === 'string' && r.data && typeof r.data === 'object');
  for (const r of valid) write(r.id, r.kind, r.data, false);
  emit(); onLocalChange();
  return valid.length;
}
