// Hält die App ohne Netz bereit. Mit Netz wird immer die neue Fassung geladen.
// VERSION bei jeder Veröffentlichung hier und in app.js erhöhen: Erst die geänderte sw.js löst auf den Geräten das Update aus.
const VERSION = 15, LAGER = 'aufmass-' + VERSION;
const DATEIEN = ['./', 'index.html', 'stil.css', 'logik.js', 'geraet.js', 'austausch.js', 'ab.js', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(LAGER).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const alt = (await caches.keys()).filter(k => /^aufmass(-\d+)?$/.test(k) && k !== LAGER);
  await Promise.all(alt.map(k => caches.delete(k))); await self.clients.claim();
  // Fassungen vor 15 laden sich nicht selbst neu. Der Zusatz in der Adresse erzwingt ein echtes Laden.
  if (alt.includes('aufmass')) for (const c of await self.clients.matchAll({ type: 'window' })) { const u = new URL(c.url); u.searchParams.set('v', VERSION); c.navigate(u.href).catch(() => {}); }
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: beim Server nachfragen, sonst liefert der Browser bis zu zehn Minuten lang alte Dateien.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(LAGER).then(c => c.put(e.request, k))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
