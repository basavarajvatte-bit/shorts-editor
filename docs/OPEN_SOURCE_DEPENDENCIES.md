# Dependencies and their licences

This project ships **no third-party JavaScript libraries** in the anime app.
Everything is written here, using only browser APIs.

## What the app actually uses

| API | Where it comes from | Licence |
| --- | --- | --- |
| Canvas 2D | the browser | part of the platform |
| Web Audio (`AudioContext`, `MediaStreamAudioDestinationNode`) | the browser | platform |
| `MediaRecorder`, `canvas.captureStream` | the browser | platform |
| `getUserMedia` | the browser | platform |
| IndexedDB | the browser | platform |
| Service Worker | the browser | platform |

## The one vendored library

`vendor/` holds **transformers.js** for the Captions feature (Phase 6). It is
Apache-2.0, is cached only when Captions is first used, and is documented with
its version and SHA-256 in `vendor/README.md`. It is **not** used by the anime
pipeline.

## Rules for adding anything new

1. Permissive licence only (MIT, Apache-2.0, BSD, ISC, CC0) unless the owner
   approves a copyleft obligation in writing.
2. A browser-ready build, or a hand-adapted algorithm — this project has no
   bundler.
3. Measure the download and memory cost before adding it.
4. Record it in `THIRD_PARTY_NOTICES.md` and `LICENSES/`.
5. Never commit model weights.
