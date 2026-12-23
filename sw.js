// Garde l'appli disponible même sans réseau (dans la rue, dans le métro…), et la met à jour toute seule.
// Une version = un cache complet. La nouvelle version n'est utilisée qu'une fois TOUS ses fichiers téléchargés :
// si le réseau coupe en route, l'ancienne continue de marcher, sans jamais mélanger deux versions.
const VERSION = 'v1.29';
const BUILD = 2;   // 2e zip portant le même numéro : nom de cache différent, la mise à jour se fait quand même
const CACHE = 'budget-' + VERSION + '.' + BUILD;
const SHELL = ['./', './index.html', './style.css', './app.js', './config.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // « reload » : on va chercher les fichiers sur le site, jamais une vieille copie gardée par le navigateur
    const res = await Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r; })));
    await Promise.all(res.map((r, i) => c.put(SHELL[i], r)));
    // la bibliothèque Firebase (version figée) est reprise de l'ancienne version : pas besoin de la retélécharger
    for (const k of await caches.keys()) {
      if (k === CACHE || !k.startsWith('budget-')) continue;
      const old = await caches.open(k);
      for (const r of await old.keys()) if (r.url.includes('/firebasejs/') || r.url.includes('/lib/')) { const hit = await old.match(r); if (hit) await c.put(r, hit); }
    }
    await self.skipWaiting();   // prête : elle prend la main, la page se rechargera au bon moment
  })().catch(async err => { await caches.delete(CACHE); throw err; }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('budget-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION }); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const firebaseLib = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (!sameOrigin && !firebaseLib) return; // la base de données passe directement
  if (sameOrigin && url.pathname.endsWith('/sw.js')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const nav = req.mode === 'navigate';
    const hit = await c.match(nav ? './index.html' : req, { ignoreSearch: true });
    if (hit) return hit;
    // pas encore en cache (bibliothèque Excel, Firebase…) : réseau, puis on garde une copie dans CETTE version
    const res = await fetch(req);
    if (res.ok && (sameOrigin || firebaseLib)) c.put(req, res.clone());
    return res;
  })());
});
