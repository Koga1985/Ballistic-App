// Offline support: the app itself is cached, so it opens with no signal.
// Map tiles you have looked at are kept too (up to MAX_TILES). Weather and
// terrain-height requests always go to the network.
// Bump VERSION whenever a file below changes, so phones pick up the update.
const VERSION = 'v42';
const CACHE = `ballistic-app-${VERSION}`;
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/atmosphere.js',
  './js/bullets.js',
  './js/chrono.js',
  './js/hunting.js',
  './js/reticle.js',
  './js/compass.js',
  './js/dragtables.js',
  './js/solver.js',
  './js/store.js',
  './js/units.js',
  './js/weather.js',
  './js/loaddev.js',
  './js/share.js',
  './js/geo.js',
  './js/sun.js',
  './js/kestrel.js',
  './js/wez.js',
  './js/voice.js',
  './js/help.js',
  './js/cardimage.js',
  './js/scopes.js',
  './js/suppressors.js',
  './js/cartridges.js',
  './js/ui-checkup.js',
  './js/ui-compare.js',
  './js/ui-progress.js',
  './js/ui-recipes.js',
  './js/version.js',
  './js/ui-fieldtest.js',
  './js/ui-core.js',
  './js/ui-shoot.js',
  './js/ui-cards.js',
  './js/ui-rifles.js',
  './js/ui-map.js',
  './js/ui-hunts.js',
  './js/ui-settings.js',
  './vendor/qrcode.js',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/leaflet.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== TILE_CACHE && k !== OFFLINE_MAPS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const TILE_CACHE = 'ballistic-app-tiles';
// Areas saved for offline use (USGS maps only): never trimmed.
const OFFLINE_MAPS = 'ballistic-app-offline-maps';
const TILE_HOSTS = /(^|\.)tile\.openstreetmap\.org$|(^|\.)tile\.opentopomap\.org$|^basemap\.nationalmap\.gov$/;
const MAX_TILES = 4000;

async function trimTiles(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_TILES) await Promise.all(keys.slice(0, keys.length - MAX_TILES).map((k) => cache.delete(k)));
}

// Tiles: cache first; ask for a CORS response so it can be stored without
// the huge quota charge of an opaque one.
async function tile(request) {
  const saved = await (await caches.open(OFFLINE_MAPS)).match(request.url);
  if (saved) return saved;
  const cache = await caches.open(TILE_CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  try {
    const res = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
    if (res.ok) {
      await cache.put(request.url, res.clone());
      trimTiles(cache);
    }
    return res;
  } catch {
    return fetch(request);
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (TILE_HOSTS.test(url.hostname)) {
    e.respondWith(tile(e.request));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Cache first, refreshed in the background.
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      const net = fetch(e.request)
        .then((res) => {
          if (res.ok) cache.put(e.request, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
