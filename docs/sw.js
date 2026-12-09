// MailRoom service worker: makes the app installable and opens the app shell offline.
// Gmail and Google sign-in requests are never cached.
const CACHE = 'mailroom-v2';
const SHELL = ['./', 'index.html', 'app.js?v=3', 'manifest.webmanifest', 'icons/logo.svg', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // network first, so updates show up straight away; fall back to the cached shell offline
  e.respondWith(
    // no-cache: always ask GitHub Pages whether the file changed, instead of using the browser's 10-minute copy
    fetch(e.request.url, { cache: 'no-cache' }).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
