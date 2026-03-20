const CACHE_NAME = 'invitation-cache-v1';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/service-worker.js'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const requestURL = new URL(event.request.url);

  // For navigation requests (HTML), try cache first then network, fallback to cached index.html
  if (event.request.mode === 'navigate' || (event.request.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      caches.match(event.request).then(cached => cached || fetch(event.request).then(res => {
        // put a copy in cache
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return res;
      }).catch(() => caches.match('/index.html')))
    );
    return;
  }

  // Runtime caching strategy for known external CDNs (network-first, then cache)
  const cdnHosts = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
  if (cdnHosts.some(host => requestURL.hostname.includes(host))) {
    event.respondWith(
      fetch(event.request).then(networkRes => {
        if (networkRes && networkRes.status === 200 && event.request.method === 'GET') {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then(cache => {
            try { cache.put(event.request, copy); } catch (e) { /* can't cache cross-origin sometimes */ }
          });
        }
        return networkRes;
      }).catch(() => caches.match(event.request))
    );
    return;
  }

  // Default cache-first then network fallback for other resources
  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request).then(networkResponse => {
        if (event.request.method === 'GET' && networkResponse && networkResponse.status === 200) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => {
            try { cache.put(event.request, copy); } catch (e) { /* some requests can't be cached */ }
          });
        }
        return networkResponse;
      }).catch(() => {
        // fallback for images or other assets could be implemented here
      });
    })
  );
});
