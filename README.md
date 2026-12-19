# Shorts Editor

A free, mobile-first web app for editing 9:16 vertical videos in the browser — no login, no backend, no build step.

**Live app:** https://basavarajvatte-bit.github.io/shorts-editor/

Open it in Chrome on Android, then use "Add to Home screen" to install it.

## Phases

| Phase | What it adds | Status |
| --- | --- | --- |
| 1 | Skeleton — import, 9:16 preview, Fit/Fill, play/seek, device check, PWA | Done |
| 2 | Timeline | Planned |
| 3 | Text | Planned |
| 4 | Export | Planned |
| 5 | Audio | Planned |
| 6 | Auto-captions | Planned |
| 7 | Polish | Planned |

## Files

- `index.html` — page layout
- `style.css` — dark theme, mobile-first styles
- `js/app.js` — startup and button wiring
- `js/player.js` — video element and canvas drawing
- `js/deviceCheck.js` — capability check
- `manifest.json`, `sw.js`, `icons/` — installable app (PWA)
