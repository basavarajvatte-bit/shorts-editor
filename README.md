# Shorts Editor

A free, mobile-first web app for editing 9:16 vertical videos in the browser — no login, no backend, no build step.

**Live app:** https://basavarajvatte-bit.github.io/shorts-editor/

Open it in Chrome on Android, then use "Add to Home screen" to install it.

## Phases

| Phase | What it adds | Status |
| --- | --- | --- |
| 1 | Skeleton — import, 9:16 preview, Fit/Fill, play/seek, device check, PWA | Done |
| 2 | Timeline — up to 5 clips, segments, split, trim, delete, move, undo | Done |
| 3 | Text — text overlays, fonts, colours, drag on the preview, timing | Done |
| 4 | Export | Planned |
| 5 | Audio | Planned |
| 6 | Auto-captions | Planned |
| 7 | Polish | Planned |

## Files

- `index.html` — page layout
- `style.css` — dark theme, mobile-first styles
- `js/app.js` — startup, buttons and messages
- `js/project.js` — timeline data model (pure logic, no DOM)
- `js/player.js` — one hidden video per clip, timeline playback, canvas drawing
- `js/timeline.js` — the strip of clip blocks, text bars and the playhead
- `js/overlayRenderer.js` — draws text overlays on a canvas (reused by export)
- `js/deviceCheck.js` — capability check
- `tests/project.test.mjs` — tests for `js/project.js`
- `tests/overlayRenderer.test.mjs` — tests for `js/overlayRenderer.js`
- `manifest.json`, `sw.js`, `icons/` — installable app (PWA)

## Tests

The data model has plain Node tests, no libraries:

```
node tests/project.test.mjs
node tests/overlayRenderer.test.mjs
```
