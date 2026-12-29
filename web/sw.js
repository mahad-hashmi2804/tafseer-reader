/* Comparative Tafseer service worker. Paths are relative to this file, so it works at a site root (Vercel) and under a
   GitHub Pages subpath. The build stamps VERSION; a new version refreshes the app shell.
   Caches:  ct-shell-<v>  app shell and small indexes (precached)
            ct-saved      surahs the reader chose to save offline (only the page adds or removes these)
            ct-run        pages and data already visited, capped at about 30 MB, oldest dropped first
            ct-fonts      Google font files (not their CSS)
   Never cached: /api/*, the Quran Foundation relay, Supabase, other sites. */
const VERSION = '{{version}}', SHELL = 'ct-shell-' + VERSION, CAP = 30 * 1024 * 1024;
const SHELL_FILES = ['./', 'index.html', 'assets/app.js?v=' + VERSION, 'assets/style.css?v=' + VERSION, 'assets/owncopy.js', 'assets/icon.svg', 'manifest.webmanifest',
  'assets/icons/icon-192.png', 'data/catalog.json', 'data/sources.json', 'data/sidx/files.json'];
const scope = new URL(self.registration.scope);
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES.map(f => new Request(f, {cache: 'reload'})))).catch(() => {})); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ct-shell-') && k !== SHELL || k === 'ct-run' && ks.some(x => x.startsWith('ct-shell-') && x !== SHELL)).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); if (e.data === 'trim') trim(); });
let puts = 0;
async function trim() {   // keep ct-run under the cap: drop the oldest entries first
  const c = await caches.open('ct-run'), ks = await c.keys(), rows = [];
  for (const k of ks) { const r = await c.match(k); rows.push([k, +(r.headers.get('x-ct-time') || 0), +(r.headers.get('x-ct-size') || 0)]); }
  rows.sort((a, b) => a[1] - b[1]); let tot = rows.reduce((t, r) => t + r[2], 0);
  for (const [k, , sz] of rows) { if (tot <= CAP) break; await c.delete(k); tot -= sz; }
}
async function runPut(req, res) {
  try { const b = await res.clone().blob(), h = new Headers(res.headers); h.set('x-ct-time', Date.now()); h.set('x-ct-size', b.size);
    await (await caches.open('ct-run')).put(req, new Response(b, {status: res.status, statusText: res.statusText, headers: h})); if (++puts % 15 === 0) trim(); } catch (e) {}
}
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url); if (req.method !== 'GET') return;
  if (u.hostname === 'fonts.gstatic.com') return e.respondWith(caches.open('ct-fonts').then(async c => (await c.match(req)) || fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; })));
  if (u.origin !== scope.origin || !u.pathname.startsWith(scope.pathname)) return;
  const rel = u.pathname.slice(scope.pathname.length);
  if (rel.startsWith('api/')) return;
  if (req.mode === 'navigate') {   // network first, so a new build shows at once; offline: the cached page (any path: the app routes it)
    return e.respondWith(fetch(req).then(r => { if (r.ok) caches.open(SHELL).then(c => c.put('index.html', r.clone())); return r; })
      .catch(async () => (await caches.match('index.html', {cacheName: SHELL})) || (await caches.match(new URL('index.html', scope).href)) || Response.error()));
  }
  if (rel.startsWith('data/') || rel.startsWith('assets/')) {   // cache first (saved, shell, visited), then the network
    return e.respondWith((async () => {
      const own = /^assets\/(app\.js|style\.css)$/.test(rel);   // the app's code and styles are versioned: match the exact version, never an older copy
      const hit = await caches.match(req, {ignoreSearch: !own}); if (hit) return hit;
      const r = await fetch(req); if (r.ok && !rel.startsWith('assets/vendor/supabase')) runPut(req, r.clone()); return r;
    })());
  }
});
