// Offline support: cache the whole app once, serve it from cache, swap caches when VERSION changes.
const VERSION = 'slinkey-c2e0793f65';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/clock.js',
  './js/jam.js',
  './js/quiz.js',
  './js/practice.js',
  './js/views/quiz.js',
  './js/views/jam.js',
  './js/course.js',
  './js/chords.js',
  './js/voicing.js',
  './js/views/chord.js',
  './js/groove.js',
  './js/grooves.js',
  './js/views/groove.js',
  './js/grooves/soul-rock.js',
  './js/grooves/jazz-caribbean.js',
  './js/grooves/latin-africa.js',
  './js/grooves/arab-eurasia.js',
  './js/views/sketch.js',
  './js/metronome.js',
  './js/schedule.js',
  './js/store.js',
  './js/ui.js',
  './js/views/library.js',
  './js/views/neck.js',
  './js/views/progress.js',
  './js/views/session.js',
  './js/views/setup.js',
  './js/views/today.js',
  './fonts/archivo-800.woff2',
  './fonts/archivo-900.woff2',
  './fonts/geist.woff2',
  './fonts/geist-mono-500.woff2',
  './icons/favicon.svg',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => /^(slinkey|woodshed)-/.test(k) && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      if (request.mode === 'navigate') return fetch(request).catch(() => cache.match('./index.html'));
      return fetch(request);
    }),
  );
});
