// sw.js - caches the app so it works offline and installs to the home screen.
//
// Two caches on purpose:
//   APP_CACHE     small files, wiped and refilled on every version bump
//   VENDOR_CACHE  the big library files, filled once and kept across versions
//                 so a new version never re-downloads the 28 MB .wasm file.
//
// Fetch: app files are network-first (new code arrives straight away), the
// library files are cache-first (they never change for a given version).

const CACHE_VERSION = 'v8';
const APP_CACHE = 'shorts-editor-app-' + CACHE_VERSION;
const VENDOR_CACHE = 'shorts-editor-vendor-v1'; // do NOT bump with the app version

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

// Large, never-changing files from vendor/. Saved once, then reused.
const VENDOR_FILES = [
  './vendor/transformers.js',
  './vendor/ort-wasm-simd-threaded.jsep.mjs',
  './vendor/ort-wasm-simd-threaded.jsep.wasm',
];

// --- install ----------------------------------------------------------

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // 1. The app files for this version, always fresh.
    const appCache = await caches.open(APP_CACHE);
    await appCache.addAll(APP_FILES);

    // 2. The library files, but only the ones that are not saved yet.
    const vendorCache = await caches.open(VENDOR_CACHE);
    await Promise.all(VENDOR_FILES.map(async (file) => {
      try {
        const saved = await vendorCache.match(file);
        if (saved) return; // already here from an earlier version
        const response = await fetch(file, { cache: 'no-store' });
        if (response && response.ok) await vendorCache.put(file, response);
      } catch (err) {
        // Offline or the file is missing: the page will fetch it when needed.
      }
    }));

    await self.skipWaiting();
  })());
});

// --- activate ---------------------------------------------------------

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map((name) => {
      // Old app caches go. The vendor cache stays.
      if (name.startsWith('shorts-editor-app-') && name !== APP_CACHE) return caches.delete(name);
      if (name === 'shorts-editor-v7' || name === 'shorts-editor-v6' || name === 'shorts-editor-v5') {
        return caches.delete(name);
      }
      return undefined;
    }));
    await self.clients.claim();
  })());
});

// --- fetch ------------------------------------------------------------

function isVendorFile(url) {
  return VENDOR_FILES.some((file) => url.pathname.endsWith(file.slice(2)));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Library files: cache first, so they are never downloaded twice.
  if (isVendorFile(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(VENDOR_CACHE);
      const saved = await cache.match(request);
      if (saved) return saved;

      const response = await fetch(request);
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    })());
    return;
  }

  // App files: network first, cache as the fallback.
  event.respondWith(
    fetch(request, { cache: 'no-store' })
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(APP_CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const saved = await caches.match(request);
        if (saved) return saved;
        const index = await caches.match('./index.html');
        return index || Response.error();
      })
  );
});
