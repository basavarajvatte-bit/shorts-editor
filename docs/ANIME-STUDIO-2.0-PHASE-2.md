# Anime Studio 2.0 — Phase 2: production integration

Phase 2 wires the three Phase 1 modules (`manifest.js`, `shot-spec.js`,
`shot-graph.js`) into the real app: the executor, the director page and
IndexedDB. Nothing in the AnimeScript JavaScript path was changed.

## Modules

| File | Job |
|---|---|
| `js/anime/asset-registry.js` | what assets exist and whether each can be used: `available`, `missing`, `invalid`, `reference-only`, `generation-required`, `unsupported`, each with evidence |
| `js/anime/production.js` | plan → manifest + shot graph + execution state; shot-by-shot state changes; recovery; the production report |
| `js/anime/production-store.js` | IndexedDB persistence (one transaction per write), manifest backup, shot chunks + checkpoint |
| `js/anime/production-runner.js` | runs a production shot by shot with WebCodecs + webm-muxer, resumable |
| `js/anime/director/story-to-shots.js` | story → story plan → shot proposal → validation → approved shot spec |

## How a JSON plan runs now (executor.js)

1. `productionFromPlan(plan)` builds the manifest (`manifestFromPlan`), the asset
   registry (`registryFromManifest`), the shot graph (`graphFromPlan`) and the
   execution state. Every plan character gets a locked identity hash.
2. `saveProduction` writes manifest, spec, graph, assets and checkpoint in one
   IndexedDB transaction (database `anime-studio`, version 3).
3. `runProduction` encodes each shot with `VideoEncoder` into a WebM file. After
   every shot the encoded chunks and the checkpoint (shot done) are written in
   one transaction.
4. On STOP or an error the shot stays not-done and the production is
   `interrupted`; on the next page load the status line says which shot is next.
   Tapping RUN with the same plan restores the saved chunks of finished shots
   and continues from the next shot.
5. If the browser has no WebCodecs, the old real-time MediaRecorder path runs.

The AnimeScript path (`createAnime` / `renderAnime` in the sandbox) is unchanged.

## Storage

Database `anime-studio`, version 3 (`project-store.js`, `STORE_VERSION = 3`).
New stores: `manifests`, `manifestBackups`, `shotSpecs`, `shotGraphs`, `assets`,
`checkpoints`, `renderChunks`. Existing `projects` and `characters` are kept.

## Story to shots (director page)

After `createStoryPlan` the director page calls `shotsFromStoryPlan(plan)`: the
plan becomes a shot-spec proposal, the proposal is validated, and the approved
spec is saved to `shotSpecs`. The status line reports the result. Rule-based
parsing only — no language model runs.
