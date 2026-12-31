// Legt alle App-Dateien auf dem Handy ab und liefert sie danach ohne Netz aus.
// Nach jeder Änderung an einer Datei die Versionsnummer erhöhen.
const PREFIX = 'fixkostenrechner-';
const CACHE = PREFIX + 'v2';
const FILES = ['./', 'index.html', 'style.css', 'neon.css', 'calc.js', 'vault.js', 'ui.js', 'app.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const allowed = new Set(FILES.map(f => new URL(f, self.registration.scope).href));

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  url.search = ''; url.hash = '';
  if (e.request.method !== 'GET' || !allowed.has(url.href)) return e.respondWith(Response.error()); // nichts anderes laden
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(url.href);
    if (hit) return hit;
    const res = await fetch(url.href, { cache: 'reload' });
    if (res.ok) await cache.put(url.href, res.clone());
    return res;
  })());
});
