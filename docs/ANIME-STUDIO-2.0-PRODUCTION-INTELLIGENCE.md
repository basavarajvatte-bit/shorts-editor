# Anime Studio 2.0 — Production Intelligence Core

This milestone ports the useful, implementable ideas from the DeepSeek research/code review into the existing browser-first Anime Studio architecture. It deliberately does not copy the unverified Python/ComfyUI/LTX/Wan backend snippets.

## Added: `js/anime/production-intelligence.js`

- Explainable per-shot routing: deterministic, generative, or blocked.
- A generative route is eligible only when the caller declares a named backend and `runtimeVerified: true`; model names or placeholders do not qualify.
- Character continuity records use the project's existing explicit identity hashes and reference asset IDs. This is metadata continuity, not visual face recognition.
- Quality gate requires explicit render, identity, continuity and audio-sync evidence. Missing checks remain `not-run`, never PASS.
- Render-state transition validation, mixed queue planning and recovery listing for interrupted/failed shots.

## Safety and compatibility

- Pure ES module: no DOM, storage, network, Python, native dependencies or paid APIs.
- Does not change the current executor, renderer or AnimeScript contract.
- Does not claim LTX/Wan animation, ArcFace anime identity recognition, or end-to-end episode generation.
- Existing Production Manifest, Shot Spec and Shot Graph remain the source of production data. This module provides planning/evidence primitives and is not yet wired to the user-facing executor.

## Verification status

- Added unit tests in `tests/anime-production-intelligence.test.mjs`.
- Test execution is NOT RUN in this commit environment; no test pass is claimed.
- Browser/Android render, 30-second episode, real generative backend and audio-sync validation are NOT RUN.
