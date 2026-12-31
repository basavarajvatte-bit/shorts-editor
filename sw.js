// sw.js - caches the app so it works offline and installs to the home screen.
//
// Two caches on purpose:
//   APP_CACHE     small files, wiped and refilled on every version bump
//   VENDOR_CACHE  the big library files, saved the first time the Captions
//                 worker asks for them and kept across versions, so the
//                 28 MB .wasm is downloaded once and never again.
//
// Install only fetches the small app files, so the first visit is light.
// Fetch: app files are network-first (new code arrives straight away), the
// library files are cache-first (they never change for a given version).

// The meSpeak voice engine (vendor/mespeak, ~3 MB) is NOT precached: it loads on
// first use only, so installs stay small.
const CACHE_VERSION = 'v147';
const APP_CACHE = 'shorts-editor-app-' + CACHE_VERSION;
const VENDOR_CACHE = 'shorts-editor-vendor-v1'; // do NOT bump with the app version

const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './js/app.js',
  './js/player.js',
  './js/project.js',
  './js/history.js',
  './js/storage.js',
  './js/fileCheck.js',
  './js/ai/schema.js',
  './js/ai/parse.js',
  './js/ai/validate.js',
  './js/ai/apply.js',
  './js/ai/guide.js',
  './js/ai/projectInfo.js',
  './js/ai/contactSheet.js',
  './js/ai/panel.js',
  './js/ai/easing.js',
  './js/ai/evaluate.js',
  './js/ai/render.js',
  './js/ai/grades.js',
  './js/ai/grade2d.js',
  './js/ai/effects.js',
  './js/ai/gradeStats.js',
  './js/ai/analysis.js',
  './js/ai/lut.js',
  './js/anime/rig.js',
  './js/anime/scene.js',
  './js/anime/lipsync.js',
  './js/anime/recorder.js',
  './js/anime/draw.js',
  './js/anime/ui.js',
  './js/anime/main.js',
  './js/anime/source-video.js',
  './js/anime/convert.js',
  './js/anime/anime-filter.js',
  './js/anime/audio-copy.js',
  './js/anime/webm-opus.js',
  './js/anime/youtube-link.js',
  './js/anime/progress.js',
  './js/anime/anime-script.js',
  './js/anime/hanuman-sample.js',
  './art.html',
  './js/anime/art/gallery.js',
  './js/anime/art/assets.js',
  './js/anime/art/provider.js',
  './js/anime/art/face.js',
  './js/anime/art/character.js',
  './js/anime/art/background.js',
  './js/anime/art/identity.js',
  './js/anime/art/character-store.js',
  './js/anime/art/identity-gallery.js',
  './identity.html',
  './design.html',
  './quality.html',
  './js/anime/art/design-parser.js',
  './js/anime/art/design-studio.js',
  './js/anime/art/quality-gallery.js',
  './js/anime/creator.js',
  './creator.html',
  './creator-sandbox.html',
  './vendor/mux/webm-muxer.mjs',
  './vendor/mux/mp4-muxer.mjs',
  './vendor/mux/mp4box.all.min.js',
  './js/anime/vision-plan.js',
  './js/anime/vision-provider.js',
  './convert.html',
  './js/anime/clock.js',
  './js/anime/audio.js',
  './js/anime/story-parser.js',
  './js/anime/character-registry.js',
  './js/anime/character-prompt-parser.js',
  './js/anime/character-design.js',
  './js/anime/expression-system.js',
  './js/anime/character-bridge.js',
  './js/anime/pose-system.js',
  './js/anime/animation-engine.js',
  './js/anime/background-system.js',
  './js/anime/depth-system.js',
  './js/anime/camera-system.js',
  './js/anime/storyboard-system.js',
  './js/anime/project-store.js',
  './js/anime/director.js',
  './director.html',
  './js/anime/director/director-ui.js',
  './js/anime/director/story-director.js',
  './js/anime/director/story-render.js',
  './js/anime/director/story-understanding.js',
  './js/anime/director/scene-segmenter.js',
  './js/anime/director/dialogue-director.js',
  './js/anime/dialogue/dialogue-engine.js',
  './js/anime/dialogue/audio-timeline.js',
  './js/anime/dialogue/voice-provider.js',
  './js/anime/dialogue/mespeak-provider.js',
  './js/anime/dialogue/espeak-provider.js',
  './js/anime/dialogue/hinglish.js',
  './js/anime/art/scene-export.js',
  './js/anime/art/camera.js',
  './js/anime/art/environment.js',
  './js/anime/art/rig.js',
  './js/anime/art/rig-draw.js',
  './js/anime/anime-spec.js',
  './js/anime/character-look.js',
  './js/anime/character-art.js',
  './js/anime/ui-state.js',
  './js/anime/composition.js',
  './js/anime/rig-solver.js',
  './js/anime/body-rig.js',
  './js/anime/production-format.js',
  './js/anime/production-bridge.js',
  './js/anime/executor.js',
  './js/anime/saved-characters.js',
  './js/anime/character-library.js',
  './js/anime/gemini.js',
  './js/anime/fox-sample.js',
  './js/anime/yuki-sample.js',
  './js/anime/studio-ui.js',
  './photo-reel.html',
  './js/anime/photo-reel.js',
  './images/aarav.jpg',
  './images/shivaji-maharaj.jpg',
  './images/meera.jpg',
  './css/studio-ui.css',
  './images/card-aarav.jpg',
  './images/card-meera.jpg',
  './js/anime/naruto-sample.js',
  './js/anime/holi-sample.js',
  './js/anime/basic-baby.js',
  './js/anime/hanuman-full.js',
  './js/anime/paris-baby.js',
  './js/anime/paris-mega.js',
  './executor.html',
  './js/anime/test-hooks.js',
  './anime.html',
  './css/anime.css',
  './js/ai/glRender.js',
  './js/timeline.js',
  './js/overlayRenderer.js',
  './js/exporter.js',
  './js/audioMix.js',
  './js/timelineAudio.js',
  './js/captionBuilder.js',
  './js/captionWorker.js',
  './js/dialog.js',
  './js/deviceCheck.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  // Added in v137: modules the pages already import, which were missing here,
  // so those pages could not open offline. tests/anime-sw-precache.test.mjs
  // walks the imports of every page and fails if any of them is not in this list.
  './js/anime/art/rig-studio.js',
  './js/anime/art/rig-gallery.js',
  './js/anime/art/environment-studio.js',
  './js/anime/art/cinematic-gallery.js',
  './js/anime/art/transitions.js',
  './js/anime/dialogue/voice-test.js',
  './js/anime/dialogue/diagnostic.js',
  // The ComfyUI adapter is not wired into a page yet. It is small and kept
  // precached so the optional backend can be turned on offline.
  './js/comfyui/client.js',
  './js/comfyui/config.js',
  './js/comfyui/job-manager.js',
  './js/comfyui/prompt-mapping.js',
  './js/comfyui/ui-state.js',
  './js/comfyui/websocket.js',
  './js/comfyui/workflow-builder.js',
  './js/comfyui/workflow-templates.js',
  // Anime Studio 2.0 Phase 1: production foundation (pure modules).
  './js/anime/manifest.js',
  './js/anime/shot-spec.js',
  './js/anime/shot-graph.js',
  './js/anime/production-intelligence.js',
  // Anime Studio 2.0 Phase 2: production integration.
  './js/anime/asset-registry.js',
  './js/anime/production.js',
  './js/anime/production-store.js',
  './js/anime/production-runner.js',
  './js/anime/director/story-to-shots.js',
  // Anime Studio 2.0 Phase 3: permanent character identity + reference images.
  './js/anime/character-profile.js',
  './js/anime/character-store.js',
  './js/anime/character-continuity.js',
  './js/anime/character-expressions.js',
  './js/anime/last-promise.js',
];

// Large, never-changing files from vendor/. NOT downloaded at install time:
// the first use of Captions pulls them in and they stay in VENDOR_CACHE.
const VENDOR_FILES = [
  './vendor/transformers.js',
  './vendor/ort-wasm-simd-threaded.jsep.mjs',
  './vendor/ort-wasm-simd-threaded.jsep.wasm',
];

// --- install ----------------------------------------------------------

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Only the small app files. The big library files are saved on first use
    // of Captions, so nobody downloads 28 MB just by opening the app.
    const appCache = await caches.open(APP_CACHE);
    await appCache.addAll(APP_FILES);
    await self.skipWaiting();
  })());
});

// --- activate ---------------------------------------------------------

// Which old caches may be deleted. The current app cache and the vendor cache
// are never touched; every older app cache and the very old names go.
function oldCachesToDelete(names, appCache) {
  return names.filter((name) => {
    if (name === appCache) return false;
    if (name.startsWith('shorts-editor-app-')) return true;
    return name === 'shorts-editor-v7' || name === 'shorts-editor-v6' || name === 'shorts-editor-v5';
  });
}

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const stale = oldCachesToDelete(await caches.keys(), APP_CACHE);
    await Promise.all(stale.map((name) => caches.delete(name)));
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
