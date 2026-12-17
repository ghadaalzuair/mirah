// مرآة service worker: offline support for the app shell. User data never passes through here (it lives in IndexedDB).
// Same-origin files: network first (fresh after deploys), falling back to the cache offline.
// Fonts are self-hosted (assets/fonts) and precached with the app shell.
const VERSION = 'mirah-dev';
const SHELL = ['./', './index.html', './manifest.webmanifest', './src/main.js', './src/app.js', './src/styles/app.css',
  './src/core/color.js', './src/core/sampling.js', './src/core/palette.js', './src/core/filetype.js', './src/data/db.js', './src/data/repo.js',
  './src/media/image.js', './src/ui/icons.js', './src/ui/dom.js', './src/ui/stage.js',
  './src/screens/discover.js', './src/screens/color.js', './src/screens/compare.js', './src/screens/library.js',
  './assets/word.svg', './assets/fonts/readex-pro-arabic-wght.woff2', './assets/fonts/readex-pro-latin-wght.woff2', './assets/fonts/readex-pro-latin-ext-wght.woff2', './assets/icons/favicon.svg', './assets/icons/icon-192.png', './assets/icons/icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(req).then((r) => { if (r.ok) caches.open(VERSION).then((c) => c.put(req, r.clone())); return r; })
    .catch(async () => (await caches.match(req)) || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
