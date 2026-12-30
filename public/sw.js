/* Najpierw sieć, pamięć podręczna tylko bez połączenia: gra nigdy nie startuje ze starej wersji, gdy serwer odpowiada. */
const CACHE = 'dust-arena-v1';
const MAX_ENTRIES = 80;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('dust-arena-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range')) return;
  // Serwer deweloperski Vite: bez ingerencji
  if (url.port === '5180') return;
  e.respondWith(networkFirst(e, request));
});

async function networkFirst(e, request) {
  const page = request.mode === 'navigate';
  try {
    // no-cache omija przeterminowany index.html z pamięci HTTP
    const res = page ? await fetch(request.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' }) : await fetch(request);
    if (res.ok && res.type === 'basic') e.waitUntil(store(request, res.clone()));
    return res;
  } catch (err) {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request, { ignoreSearch: page });
    if (hit) return hit;
    throw err;
  }
}

async function store(request, res) {
  const cache = await caches.open(CACHE);
  await cache.put(request, res);
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await cache.delete(k);
}
