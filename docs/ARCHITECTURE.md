# Architecture map

Short notes on how the app is built today and where the Edit Script system
(Phase 8) plugs in. Read this before adding to the script system.

Last updated: Phase 8, before Stage 0 code.

## 1. What exists today

Plain ES modules, no build step, served from GitHub Pages. `index.html` loads
one module (`js/app.js`), which imports the rest.

| File | Lines | Job |
| --- | --- | --- |
| `js/app.js` | ~2220 | Startup and all the wiring: every button, every panel, autosave triggers, export panel, captions panel, audio panel. Imports everything else. |
| `js/project.js` | ~790 | The data model, pure (no DOM): sources, segments, overlays, audio, captions, undo/redo through `js/history.js`. |
| `js/history.js` | ~57 | The undo/redo stack (pure). |
| `js/player.js` | ~750 | Plays the timeline, owns one hidden `<video>` per source, draws the preview and the clean export frame, Web Audio graph for clip sound and music. |
| `js/overlayRenderer.js` | ~187 | Draws text overlays onto any 2D context (used by preview and export). |
| `js/timeline.js` | ~314 | The strip under the preview: blocks, text bars, music bar, cue lane, playhead, zoom, scrubbing. |
| `js/exporter.js` | ~368 | Records the clean canvas with MediaRecorder; pure helpers for format, file name, size estimate, progress text. |
| `js/storage.js` | ~283 | Autosave to IndexedDB, restore, size line. Pure `serialiseProject` / `deserialiseProject`. |
| `js/captionBuilder.js` | ~106 | Recognised words → short cues (pure). |
| `js/timelineAudio.js` | ~60 | Clips → one 16 kHz mono array (pure part). |
| `js/captionWorker.js` | ~210 | Whisper in a module worker, using `vendor/transformers.js`. |
| `js/audioMix.js` | ~60 | Music gain, fade and position maths (pure). |
| `js/fileCheck.js` | ~62 | Plain-English checks on chosen files (pure). |
| `js/dialog.js` | ~207 | The in-app confirm dialog, `showDialog()` → Promise. |
| `js/deviceCheck.js` | ~83 | The capability list on the page. |
| `tests/*.test.mjs` | ~2100 | Nine files, run with plain `node tests/<name>.test.mjs`. |
| `vendor/` | 29 MB | transformers.js 4.3.2 + ONNX Runtime Web wasm. See `vendor/README.md`. |

## 2. How a frame is produced today

```
project.js  (segments, overlays, captions, audio)
     │
     ├── player.js  currentTime() ──┐
     │                              ├── draw()               → preview canvas
     │                              └── drawCleanFrame()     → export canvas
     └── overlayRenderer.drawOverlay()  (called by both)
```

Two paths call the same drawing code, but the video frame itself is drawn twice
by two small functions inside `player.js`. The dashed selection box is added
only in `draw()` (preview), never in `drawCleanFrame()`.

Export never re-reads the project: it records the clean canvas in real time
while the player plays the timeline.

## 3. Where Phase 8 plugs in

New folder `js/ai/`. Nothing in it may touch the DOM except the panel modules.

```
script text (pasted)
      │
      ▼
js/ai/schema.js ────────── one source of truth: every field, type, range,
      │                     default, keyframe flag, status, description, example
      ├── js/ai/validator.js   text → { ok, script, errors[], warnings[] }
      │        (reads schema; rejects status !== "live")
      ├── js/ai/guide.js       schema → the "guide for Claude" text
      │
      ▼
js/ai/engine.js  applies a checked script to the project
      │          (replace or update; one undo step)
      ▼
js/ai/evaluate.js  evaluateFrame(project, t) → plain frame description
      │           (pure: no DOM, no canvas; the only place time → values)
      ▼
js/ai/render.js    renderFrame(ctx, frame, width, height)
      │           one function for preview and export
      ├── js/ai/gl/…        WebGL2 video layer + shaders (from Stage 2)
      └── 2D fallback       ctx.filter and maths
      ▼
player.js draw() and drawCleanFrame() both call renderFrame()
```

Planned files, added as the stages need them:

- `js/ai/schema.js` — data only.
- `js/ai/validator.js` — pure.
- `js/ai/engine.js` — pure (takes the project and a script, returns the new
  project data; the caller applies it and pushes one history step).
- `js/ai/evaluate.js` — pure.
- `js/ai/easing.js`, `js/ai/looks.js`, `js/ai/grades.js` — pure parameter data
  and maths.
- `js/ai/render.js` — the single render path; the only ai module that touches a
  canvas.
- `js/ai/guide.js`, `js/ai/projectInfo.js`, `js/ai/contactSheet.js` — the tools
  that let Claude see the project.
- `js/ai/panel.js` — the "AI Edit" panel (DOM).
- `js/ui/…` — only if the panel code needs its own modules.

## 4. Rules this phase must not break

- Scripts are data. No `eval`, no `new Function`, no `innerHTML` from script
  text, no dynamic `import`, no fetching URLs named by a script.
- `evaluate.js` is the only place where a time becomes values, and it stays
  free of DOM and canvas.
- One render function for preview and export, so what is seen is what is
  exported. The selection box stays preview-only.
- A missing field means the neutral value. Out-of-range numbers are clamped
  with a warning, unless the field is marked strict.
- Everything a script can do must exist in `schema.js` with a status; anything
  not `"live"` is rejected by the validator and never offered to Claude as
  usable.
- Media is addressed by label only (V1, I1, A1, F1, L1). Labels are fixed for
  the life of the project.
- Coordinates are fractions of the canvas, or "px at 1080 wide", so the same
  frame renders at preview scale and export scale.
- Every new app file goes into `APP_FILES` in `sw.js`, and `CACHE_VERSION` is
  bumped each stage. Footer reads "Phase 8 · stage N".

## 5. Things that already fit Phase 8

- **One undo step:** `project.js` snapshots segments, overlays, audio and
  captions together, with `beginUndoGroup`/`endUndoGroup`. Applying a script
  can use one group and be a single undo.
- **Restore path:** `project.restoreProject(data)` already replaces the whole
  model and clears history — the natural target for `mode: "replace"`.
- **Captions:** cues and style already exist and render through
  `overlayRenderer`; a script only needs to write them.
- **Text:** overlays already have position, size, colour, font, outline, box and
  timing — the Stage 0 text layer maps onto them.
- **Export:** the clean-canvas path already exists, so a new renderer only has
  to replace the drawing inside `draw()` and `drawCleanFrame()`.
- **Autosave:** serialisation is versioned and tested, so new fields must be
  added there with a version bump.

## 6. Known debt

- `js/app.js` is still one large file (Phase 7 Task 8 was not run). Phase 8
  therefore keeps all new logic in `js/ai/` and only wires it into `app.js`.
- `js/player.js` draws the video frame in two places; Stage 2 replaces both
  with `js/ai/render.js`.

## 7. Open questions for the stage plan

The pasted Phase 8 brief stopped at section 5.11, so sections 6 to 15 are
missing, including **section 13 (the stage list)** and **section 15 (the report
format)**. Until those arrive, the only stage boundaries I can rely on are the
"(Stage N)" notes inside section 5:

- Stage 0 — text layers, script format, validator, engine, guide, AI panel.
- Stage 1 — canvas aspects other than 9:16.
- Stage 2 — WebGL2 render path, LUTs, masks.
- Stage 3 — transitions.
- Stage 4 — image, shape, video layers, progress bar, chroma key, richer text.
- Stage 7 — looks preview (mentioned as optional).

This list is inferred from those notes, not from section 13, so it may not match
the real plan.
