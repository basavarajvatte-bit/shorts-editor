// sw.js - caches the app files so it can be installed and opened offline.
// Fetch is network first, so new code reaches the phone without a cache bump.

const CACHE_VERSION = 'v7';
const CACHE_NAME = 'shorts-editor-' + CACHE_VERSION;

const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './js/app.js',
  './js/player.js',
  './js/project.js',
  './js/timeline.js',
  './js/overlayRenderer.js',
  './js/exporter.js',
  './js/audioMix.js',
  './js/timelineAudio.js',
  './js/captionBuilder.js',
  './js/captionWorker.js',
  './js/deviceCheck.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  // Network first: always try the real file, and keep the cache fresh.
  // no-store skips the browser HTTP cache, which GitHub Pages keeps for 10 minutes.
  event.respondWith(
    fetch(request, { cache: 'no-store' })
      .then((response) => {
        // Only cache good, same-origin responses.
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => {
        // No network: serve the saved copy.
        return caches.match(request)
          .then((cached) => cached || caches.match('./index.html'))
          .then((cached) => cached || Response.error());
      })
  );
});
