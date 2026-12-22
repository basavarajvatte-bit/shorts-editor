# A2.0 — Repository audit and feasibility

Written before any A2 code. Nothing here changes A1.

## 1. What A1 is today

| File | Lines | Job |
| --- | --- | --- |
| `js/anime/rig.js` | 150 | character parameters, `evaluatePose(params, t, mouth)`, closed-form blinking, `POSE_EPSILON` |
| `js/anime/draw.js` | 347 | `drawCharacter()` in a logical 360x640 space: back hair, body, collar, ribbon, neck, head group, face beziers, blush, eyes, brows, nose, mouth, bangs, locks, ahoge; `long` and `bob` |
| `js/anime/scene.js` | 300 | petals and clouds (closed form), camera keyframes (uses `js/ai/easing.js`), `drawScene()` with sunset/night/plain, cached gradients |
| `js/anime/lipsync.js` | 120 | `envelopeFromSamples`, `mouthAt` (RMS window, gated, 40/90 ms) |
| `js/anime/clock.js` | 160 | idle / silent / audio modes; rAF draws, the audio clock says what time it is |
| `js/anime/audio.js` | 230 | decode, envelope once, waveform, record with cancel, playback |
| `js/anime/recorder.js` | 300 | `pickMime`, `exportSize`, and the export engine (fixed 30 fps, captureStream(0), sound) |
| `js/anime/ui.js` | 57 | swatches, toggles, status |
| `js/anime/main.js` | 430 | the page wiring, `renderAt(t)`, export, `window.__anime` |
| `anime.html`, `css/anime.css` | 110 / 250 | the page |

Tests: `anime-pure` 45, `anime-clock` 19. Determinism is proven: 20 times render byte-identical.

**The important property:** `renderAt(t)` is a pure function of the parameters and `t`. That is the foundation A2 must keep.

## 2. What A2 can reuse, and what has to change

**Reuse as it is:** `rig.js`, `draw.js` (the character), `scene.js` maths, `lipsync.js`,
`clock.js`, `recorder.js` (export), `ui.js`.

**Change (additively, not by rewriting):**

| Need | Change |
| --- | --- |
| Many characters on screen | `drawCharacter` takes a position and a scale; add `drawCast(ctx, cast, t)` |
| Expressions and poses | a new `expression-system.js` that returns an *overlay* pose (brows, mouth shape, eye openness) on top of `evaluatePose` |
| Multi-scene story | a scene list, each with its own background, cast, camera and audio; `renderAt(t)` becomes `renderScene(scene, t)` and a scene index |
| Backgrounds beyond 3 | more `drawScene` presets; keep the same signature |
| Export of a long story | the same `runExport`, driven scene by scene inside one recording |

The A1 page keeps working: `anime.html` is not modified by A2 until a new page is proven.

## 3. Open-source projects: what is actually useful

| Project | Licence (checked) | Useful how |
| --- | --- | --- |
| OpenToonz | **BSD 3-Clause**, third-party folders have their own licences | A **desktop C++ application**. Cannot run in a browser. Useful as a *reference* for the Xsheet/timeline model and the scene file format; not embeddable. |
| Tahoma2D | **Modified BSD** (based on Toonz Studio Ghibli Version), third-party separate | Same: a desktop app, reference only. |
| AnimateDiff | **Apache-2.0 for the code; model weights have their own terms** | Needs Python + a GPU. Cannot run on GitHub Pages. Useful only as an *optional external provider* behind an endpoint the user runs. |

Licence sources: OpenToonz `LICENSE.txt` (BSD-3-Clause), Tahoma2D `LICENSE.txt` and its
README (modified BSD), AnimateDiff `LICENSE.txt` (Apache-2.0). Model weights are **not**
covered by those licences and must be checked per model before any use.

**No code or weights from these projects go into this repository.** None of them can run
in a static browser app.

## 4. Which AI features can run where

| Feature | In the browser, free | Needs external compute |
| --- | --- | --- |
| Story understanding (rule-based, Hindi/Hinglish/English) | **yes** — a parser with a keyword and grammar table | better quality with an LLM |
| Character design from a description | **yes** — deterministic mapping of words to parameters | — |
| Backgrounds | **yes** — procedural presets | painted backgrounds via text-to-image |
| Expressions, poses, limited animation | **yes** | — |
| Lip-sync from recorded sound | **yes** — already built (A1.3) | viseme quality better with a model |
| Speech recognition | **yes** — Whisper tiny is already vendored in this repo for Captions | — |
| Speech generation | **no for export** — `speechSynthesis` cannot be recorded; only a provider or a human voice can be exported | TTS via a self-hosted model |
| Text-to-image / image-to-video | **no** | yes (GPU) |
| Background removal | chroma key in the browser | AI matting externally |
| Upscaling | **no** | yes |

**Honest position:** no AI model is connected now. The default path is the deterministic
renderer, which is what A1 already does. An LLM can be added later as an *optional*
provider the user configures; the app must never pretend a model is running.

## 5. Android-first plan (phases)

- **A2.1** story parser → structured screenplay (pure, tested on Hindi/Hinglish/English).
- **A2.2** character registry + designs (pure, persisted).
- **A2.3** expressions, poses, limited animation (layers on `evaluatePose`).
- **A2.4** backgrounds with depth layers, time of day, weather, parallax.
- **A2.5** storyboard and per-shot editor (UI, IndexedDB save).
- **A2.6** provider architecture (`ai-provider.js`): built-in renderer, optional local
  server, optional endpoint; keys never in the frontend.
- **A2.7** dialogue, audio timeline, lip-sync across scenes.
- **A2.8** full-story export (one recording, scene by scene) with 9:16 / 1:1 / 16:9.
- **A2.9** Android testing, performance, fixes.

Each phase: its own commit, its own tests, A1 tests re-run, browser test, honest report.

## 6. Storage, memory and performance — the real limits

1. **GitHub Pages is static.** No server, no database, no inference. Everything heavy must
   be optional and external.
2. **Export is real time.** `MediaRecorder` records as it plays, so a 60 s story takes at
   least 60 s. A 3-minute story on a phone is a long wait; the UI must say so.
3. **Joining clips in the browser is hard.** There is no free remuxer in the repo, so a
   story should be recorded **in one pass**, scene after scene, inside one `MediaRecorder`.
   Recording each scene separately would give separate files, not one video.
4. **Memory.** A 1080x1920 frame is ~8 MB. Nothing may keep frames; only the current frame
   exists. Long stories must not build arrays of canvases.
5. **Storage.** Projects go in **IndexedDB** (not localStorage, which is a few MB). Video
   blobs stay in memory until downloaded.
6. **Performance.** A1 renders ~0.3 ms per frame headless at 720x1280; a phone will be far
   slower. Two characters plus a detailed background could be 3–5x the work. Preview
   quality may need a smaller canvas on a slow phone.

## 7. Licensing and originality

- The character in A1 is **original** (no studio artwork, no franchise likeness).
- A2 must keep that: designs come from parameters, never from copied art.
- OpenToonz (BSD-3), Tahoma2D (modified BSD) and AnimateDiff (Apache-2.0 code) are
  **not vendored**. Their licences allow reuse with attribution, but none of them can run
  here, so they stay out.
- Model weights are a separate licence from code and are never bundled.
- No API keys in frontend code; no paid service without the owner's approval.

## 8. What A2.0 did not do

No code was written for A2. Nothing in A1 was changed. A2.1 has not started.
