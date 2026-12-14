/* tango-srs Service Worker(ビルド時に scripts/sw-plugin.ts が生成する) */
const BUILD_ID = __BUILD_ID__;
const PRECACHE = __PRECACHE__;
const CACHE_PREFIX = 'tango-srs-';
const CACHE_NAME = CACHE_PREFIX + BUILD_ID;
const SCOPE = self.registration.scope; // 例: https://user.github.io/tango-srs/

self.addEventListener('install', (event) => {
  // 新しい版は待機状態にとどめ、画面の「更新があります」のタップで有効にする
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE.map((p) => new URL(p, SCOPE).href))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'GET_BUILD_ID' && event.ports[0]) {
    event.ports[0].postMessage(BUILD_ID);
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  if (url.pathname.endsWith('/sw.js')) return;

  if (req.mode === 'navigate') {
    // 画面(HTML)はネットワーク優先。オフラインならキャッシュの index.html
    event.respondWith(
      fetch(req).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(new URL('index.html', SCOPE).href)) || Response.error();
      }),
    );
    return;
  }

  // JS / CSS / 初期データはキャッシュ優先
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
      return hit || fetch(req);
    }),
  );
});
