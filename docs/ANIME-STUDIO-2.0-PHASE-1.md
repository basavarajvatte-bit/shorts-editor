# Anime Studio 2.0 — Phase 1: Intelligent Production Foundation

Phase 1 adds the production foundation the future AI layer will read and write
through. It is three pure modules (no DOM, no storage, no UI), plus the service
worker precache fix. Nothing in the existing executor, samples or renderers was
changed.

## 1. `js/anime/manifest.js` — the Production Manifest

One versioned record (`MANIFEST_VERSION = 1`) for a whole anime project:

- `project` — title, language, aspect, width, height, fps, duration
- `characters` — id, name, `identityHash` (the locked identity), reference asset
- `scenes` — ordered scenes, each with ordered shots (duration, shot type, transition, characters, tracks, assets)
- `assets` — every picture or sound the project points at, with a version
- `audio` — dialogue, music and sound effects placed on the timeline
- `render` — overall status and per-shot status
- `quality` — overall status and per-shot status
- `dependencies` — which shot needs which asset

Functions: `blankManifest`, `validateManifest`, `migrateManifest`,
`serializeManifest`, `parseManifest`, `manifestFromPlan`, `manifestDuration`,
`manifestShots`, `referencedAssets`, `manifestSummary`.

Rules: a manifest that fails validation is never written or read; an unknown
version is refused, not guessed; version 0 records migrate to version 1.

## 2. `js/anime/shot-spec.js` — the shared story and shot specification

A machine-readable description an AI Director can propose: scenes, shots,
duration, shot type, transition, character participation, action, expression,
dialogue, camera instructions, background and lighting, audio timing.

An AI proposal never changes production data directly:

```
proposeSpec(current, changes)  -> { kind: 'shot-spec-proposal', spec }
acceptProposal(current, proposal) -> { ok, spec } | { ok: false, errors }
```

`acceptProposal` validates first and returns a NEW spec; the current one is
untouched. `specToPlan` turns a valid spec into the production plan the
existing renderer already accepts (`production-format.js`, version 1).

Camera moves are saved as metadata; the current renderer does not move the
camera for them yet, so a validation warning says so.

## 3. `js/anime/shot-graph.js` — the shot graph and the ARS contract

Every shot (Always-Renderable Shot) can carry two independent tracks:

- **deterministic** — background (preset or asset), characters with a locked
  identity hash and a pose, camera, dialogue with viseme timing, timing
- **generative** — AI-made image/video/audio references with model, seed,
  prompt and provenance

Each track is `ready`, `partial`, `missing` or `not-used`. Each shot is
`ready` (deterministic track complete — the renderer can draw it today),
`generative-only` (only the generative track is complete), or `blocked`.

`canRender(node, knownAssets)` is true only for a `ready` shot. A still image
in the generative track is reported as "reference only — it cannot be rigged
by the deterministic renderer": nothing pretends an AI image is a rig.

The graph validates duplicate ids, zero durations, unknown dependencies,
self-dependencies, dependency cycles and asset references that are not in the
asset table.

## 4. Service worker — precache fix (`sw.js`, `CACHE_VERSION = 'v137'`)

The audit found 15 JS modules missing from `APP_FILES`. Seven of them were
imported by pages that could not open offline:

`art/rig-studio.js`, `art/rig-gallery.js`, `art/environment-studio.js`,
`art/cinematic-gallery.js`, `art/transitions.js`, `dialogue/voice-test.js`,
`dialogue/diagnostic.js`.

The other eight are the ComfyUI adapter (`js/comfyui/*`), not wired into a page
yet; they are precached too so the optional backend works offline later. The
three new Phase 1 modules are precached as well.

`oldCachesToDelete(names, appCache)` now holds the cleanup rule: older
`shorts-editor-app-*` caches and the very old `shorts-editor-v5/6/7` go, the
current app cache and the vendor cache stay.

## 5. Tests added

| File | Tests | What it proves |
|---|---|---|
| `tests/anime-manifest.test.mjs` | 24 | schema, migration, safe serialisation, plan → manifest, backward compatibility |
| `tests/anime-shot-spec.test.mjs` | 19 | spec validation, proposal never mutates, `specToPlan` is accepted by the existing validator |
| `tests/anime-shot-graph.test.mjs` | 22 | track states, ARS ready / generative-only / blocked, graph validation, cycles, asset refs |
| `tests/anime-sw-precache.test.mjs` | 10 | every module a page loads is precached, install precaches the list, activate deletes only old caches, offline fallback |

`tests/anime-sw-precache.test.mjs` runs the real `sw.js` in a small fake
service-worker world (`node:vm`), so the install / activate / fetch handlers are
tested as written.
