// Pocket Scan service worker: instant loading offline, and receiving photos shared from other apps.
const CACHE = 'pocketscan-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE && n !== 'pocketscan-share').map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const form = await e.request.formData(); const files = form.getAll('photos');
      const c = await caches.open('pocketscan-share');
      await Promise.all(files.map((f, i) => c.put(`./shared/${Date.now()}-${i}`, new Response(f, { headers: { 'content-type': f.type, 'x-name': encodeURIComponent(f.name || 'photo.jpg') } }))));
      return Response.redirect('./?shared=1', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // stale-while-revalidate: open instantly from cache, fetch the newest version in the background
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
