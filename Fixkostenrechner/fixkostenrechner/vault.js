// Verschlüsselung (PBKDF2 + AES-GCM) und Speicher (IndexedDB).
// Im Speicher liegen nur: Versionsnummer, Durchläufe, Salt, IV, Schreibzähler und der verschlüsselte Block.

export const ITERATIONS = 600000;
export const MIN_PASSWORD = 10;
const DB = 'fixkostenrechner', STORE = 'tresor', KEY = 'daten', APP = 'Fixkostenrechner';
const enc = new TextEncoder(), dec = new TextDecoder();

const b64 = buf => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/* ---------- Verschlüsselung ---------- */
export async function deriveLock(password, salt = crypto.getRandomValues(new Uint8Array(16)), iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); // Schlüssel ist nicht auslesbar
  return { key, salt, iterations };
}
const header = r => enc.encode(`${APP}|1|${r.iterations}|${b64(r.salt)}`);

export async function seal(lock, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // bei jedem Speichern neu
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header(lock) }, lock.key, enc.encode(text));
  return { v: 1, iterations: lock.iterations, salt: lock.salt, iv, data: new Uint8Array(data) };
}
// Wirft bei falschem Passwort oder veränderten Daten.
export async function open(lock, rec) {
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv, additionalData: header(rec) }, lock.key, rec.data));
}

/* ---------- Backup-Datei ---------- */
export const packBackup = (rec, created) => JSON.stringify({
  app: APP, v: 1, erstellt: created, verfahren: 'PBKDF2-SHA256/AES-256-GCM',
  iterations: rec.iterations, salt: b64(rec.salt), iv: b64(rec.iv), data: b64(rec.data),
});
export function unpackBackup(text) {
  const o = JSON.parse(text);
  if (o?.app !== APP || o.v !== 1) throw new Error('Keine Backup-Datei dieser App');
  if (!Number.isInteger(o.iterations) || o.iterations < ITERATIONS || o.iterations > 5000000) throw new Error('Ungültige Backup-Datei');
  const rec = { v: 1, iterations: o.iterations, salt: unb64(o.salt), iv: unb64(o.iv), data: unb64(o.data) };
  if (rec.salt.length !== 16 || rec.iv.length !== 12) throw new Error('Ungültige Backup-Datei');
  return { rec, created: typeof o.erstellt === 'string' ? o.erstellt : '' };
}

/* ---------- Speicher ---------- */
let dbp;
function db() {
  return dbp ??= new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => { r.result.onclose = () => { dbp = null; }; ok(r.result); };
    r.onerror = () => { dbp = null; fail(r.error); };
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((ok, fail) => {
    const t = d.transaction(STORE, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined);
    let out;
    t.oncomplete = () => ok(out);
    t.onerror = t.onabort = () => fail(t.conflict || t.error || new Error('Speicherfehler'));
    fn(t.objectStore(STORE), v => { out = v; }, t);
  });
}
export const load = () => tx('readonly', (s, set) => { s.get(KEY).onsuccess = e => set(e.target.result || null); });
// rev verhindert, dass ein zweites Fenster neuere Daten überschreibt.
export const store = (rec, rev) => tx('readwrite', (s, set, t) => {
  s.get(KEY).onsuccess = e => {
    if ((e.target.result?.rev || 0) !== rev) { t.conflict = Object.assign(new Error('conflict'), { conflict: true }); t.abort(); return; }
    s.put({ ...rec, rev: rev + 1 }, KEY); set(rev + 1);
  };
});
export const wipe = () => tx('readwrite', s => { s.clear(); });
