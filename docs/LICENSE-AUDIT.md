# License and distribution audit (A4.13)

This is a factual audit of what is bundled in the repository. **It is not legal advice.**
Unresolved questions are listed at the end.

## Bundled third-party code

| Path | Project | License | Notes |
|---|---|---|---|
| `vendor/espeak/espeak-ng.js`, `espeak-ng.data`, `COPYING` | espeak-ng (WASM build) | **GPL-3.0** | Hindi + English voice engine (2.7 MB). `COPYING` is the full GPL text. |
| `vendor/mespeak/*` | meSpeak (eSpeak asm.js port) | **GPL-3.0** | English fallback voice (3.1 MB). `LICENSE.txt` included. |
| `vendor/mux/mp4-muxer.mjs` + `LICENSE-mp4-muxer.txt` | mp4-muxer | MIT | MP4 muxing for export |
| `vendor/mux/mp4box.all.min.js` | mp4box.js | BSD-3-Clause | AAC demux for the audio-copy export |
| `vendor/mux/webm-muxer.mjs` | webm-muxer | MIT | WebM muxing for the Opus-copy export |

The rest of the application (HTML/JS/CSS in `js/`, pages, tests, docs) is original work from this project.

## What GPL-3.0 means for this app

- espeak-ng and meSpeak are **GPL-3.0**. The app loads them as separate script files
  (`<script>` / dynamic `import`), not by copying their code into our files.
- Even as a separate file served alongside the page, GPL-3.0 obligations apply to the
  **combined work** if it is distributed: the distributor must
  1. provide the GPL-3.0 licence text (done: `vendor/espeak/COPYING`, `vendor/mespeak/LICENSE.txt`),
  2. state the copyright notices (in the files themselves),
  3. provide the **complete corresponding source** of the GPL parts,
  4. not add restrictions that conflict with GPL-3.0.
- Because the app is served from a public repository (source is public and identical to what is
  served), points 1-3 are satisfied for our own hosting. **A packaged distribution (APK, app
  store, zip) would need the GPL texts and source offer shipped with it.**
- **The project as a whole therefore cannot be labelled "MIT" or "permissively licensed"**:
  it is a combined work that includes GPL-3.0 components.

## Not bundled / not used

- No paid API, no API keys in source.
- No Mithi / Piper model weights are committed (both were blocked by memory in the test sandbox).
- No copyrighted music or sound effects.

## Unresolved questions (need a lawyer / owner decision)

1. Whether a static web app that dynamically loads GPL-3.0 WASM modules counts as a single
   "combined work" for GPL purposes (the common reading is yes).
2. Whether distributing the app as an Android APK (WebView) changes the obligations
   (it would: the GPL texts and a source offer must be shipped).
3. If the project must stay permissive, the Hindi voice provider would need to be replaced by a
   permissively licensed engine — none of the neural candidates fit in memory here (see
   `docs/HINDI-VOICE-NOTES.md`), so that is a product decision.
