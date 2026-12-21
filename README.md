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
| 4 | Export — MP4 or WebM file, recorded in real time | Done |
| 5 | Audio — original volume and mute, background music with fade out | Done |
| 6 | Auto-captions — Whisper runs in the browser, no server | Done |
| 7 | Polish | Planned |

## Files

- `index.html` — page layout
- `style.css` — dark theme, mobile-first styles
- `js/app.js` — startup, buttons and messages
- `js/project.js` — timeline data model (pure logic, no DOM)
- `js/player.js` — one hidden video per clip, timeline playback, canvas drawing
- `js/timeline.js` — the strip of clip blocks, text bars and the playhead
- `js/overlayRenderer.js` — draws text overlays on a canvas (reused by export)
- `js/exporter.js` — records the timeline to a video file with MediaRecorder
- `js/audioMix.js` — music position, fade and volume maths (pure)
- `js/timelineAudio.js` — turns the clips into one mono 16 kHz array (pure part)
- `js/captionBuilder.js` — recognised words into short cues (pure)
- `js/captionWorker.js` — Whisper in a worker, using the vendored library
- `js/history.js` — the undo/redo stack (pure)
- `js/storage.js` — autosave to IndexedDB, restore, storage size
- `js/fileCheck.js` — the plain-English checks on chosen files
- `js/ai/schema.js` — every field of the Edit Script format (the one source of truth)
- `js/ai/parse.js` — pasted text to a script object
- `js/ai/validate.js` — checks and normalises a script, in plain English
- `js/ai/apply.js` — applies a script as one undo step
- `js/ai/guide.js` — the guide for Claude, built from the schema
- `js/ai/projectInfo.js` — the project summary Claude reads
- `js/ai/contactSheet.js` — the frame grid picture
- `js/ai/panel.js` — the AI Edit panel
- `js/ai/grades.js` — the grade maths and the 18 looks
- `js/ai/grade2d.js` — the grade, vignette, grain and letterbox on a 2D canvas
- `js/ai/effects.js` — the 13 effects
- `js/ai/glRender.js` — the WebGL2 grade and effects shader
- `docs/RENDER-PARITY.md` — the one formula per parameter, used by both paths
- `js/dialog.js` — the in-app confirm dialog
- `js/deviceCheck.js` — capability check
- `tests/project.test.mjs` — tests for `js/project.js`
- `tests/overlayRenderer.test.mjs` — tests for `js/overlayRenderer.js`
- `tests/exporter.test.mjs` — tests for the export helpers
- `tests/audioMix.test.mjs` — tests for the music maths
- `tests/captionBuilder.test.mjs` — tests for the cue rules
- `tests/timelineAudio.test.mjs` — tests for the audio slicing
- `tests/history.test.mjs` — tests for the undo/redo stack
- `tests/storage.test.mjs` — tests for the saved-data format
- `tests/fileCheck.test.mjs` — tests for the import checks
- `vendor/` — the one external library (transformers.js), see `vendor/README.md`
- `manifest.json`, `sw.js`, `icons/` — installable app (PWA)

## Tests

The data model has plain Node tests, no libraries:

```
node tests/project.test.mjs
node tests/overlayRenderer.test.mjs
node tests/exporter.test.mjs
node tests/audioMix.test.mjs
node tests/captionBuilder.test.mjs
node tests/timelineAudio.test.mjs
node tests/history.test.mjs
node tests/storage.test.mjs
node tests/fileCheck.test.mjs
node tests/ai-schema-parse.test.mjs
node tests/ai-validate-apply.test.mjs
node tests/ai-stage1.test.mjs
node tests/ai-stage2.test.mjs
node tests/ai-stage3.test.mjs
node tests/ai-gradestats.test.mjs
node tests/ai-lut.test.mjs
```

## AI Edit scripts

Phase 8 adds a way to edit by talking to a chat AI. Tap **AI Edit**, copy the
guide and the project info to Claude, describe the video you want, then paste
the script Claude sends back, tap **Check** and **Apply**. The script is checked
first and applied as one undo step. Everything still happens on the phone: the
script is just text you paste in.

Stage 0 covered the script format, the checker, the guide, the project info, the
contact sheet and the panel. Stage 1 added speed, still frames, colour cards,
transform with movement over time, the three fit modes, fades, and the canvas
shapes 9:16, 1:1, 4:5 and 16:9. Stage 2 adds colour grading in the documented
order, the 18 built-in looks, all 13 effects, masks, vignette, grain,
letterbox and adjustment ranges. The grade and the effects run on WebGL2 when the phone
has it, with the 2D canvas as the fallback; a Speed test button in the device
check reports the frame rate and which engine ran. Stage 2e adds the grading analysis (numbers and a diagnosis per clip), the
"auto" grade and "matchTo", the eight-band HSL tool, a grading cookbook in the guide and a
Scopes panel (RGB histograms, a luma curve and a plain readout), and Stage 2g
adds hold-to-compare, a split divider, contact sheets in Original / Graded /
Before-After, .cube LUT import with a strength slider, and a Looks preview strip
(every look on the current frame at 0.6, tap a tile to copy its name). Stage 3 adds the 21 transitions, with the incoming clip overlapping the one
before it, a sound crossfade and a shadow video element when both clips come
from the same file. Layers arrive in a later stage.

## Privacy

Everything stays on your phone. Your clips, music, text and captions are never
uploaded anywhere: the editing, the recording and the export all happen inside
the browser, and the autosave writes to the phone's own storage (IndexedDB).
The only thing that leaves the phone is the Whisper speech model, which is
downloaded once from huggingface.co when you first make captions, and nothing
about your video is sent with it.

## Autosave

About one second after each change, the project is saved on the phone: the clip
list, trims, text, captions and audio settings as small data, and each video or
song file once as a Blob. When you open the app again it asks whether to
continue where you left off. The "Saved on this phone" line shows how much room
the project takes, and "Delete saved project" removes it. Clear all removes it
too. Files are only saved when they fit with 20% of the free space left, so a
very large video may need to be added again.

## How captions work

"Captions" reads the speech in your timeline with Whisper, running entirely in
the browser (transformers.js with ONNX Runtime, both served from this site). It
decodes each clip's audio, lays it out in timeline order (respecting trims,
splits and order, ignoring the music), and sends it to a worker. The worker
processes the audio in 30 second chunks with a 5 second overlap, then the
results become short cues of at most 6 words and 2.8 seconds.

The model weights are **not** part of this site: the first run downloads them
from huggingface.co (about 40 MB for Tiny, 75 MB for Base) and the browser
caches them, so later runs work offline. Use Wi-Fi the first time. Hindi and
Marathi are less accurate on the Tiny model.

Captions work offline only after the first successful Captions run on Wi-Fi:
the model files are saved by the browser during that run, and from then on the
phone can make captions with no connection at all.

Captions are drawn with the same code as text overlays, so they appear in the
preview and in the exported file, and they are never part of the editor UI.
If you edit the clips after generating, the panel warns you that the timing may
be wrong; nothing is moved or deleted automatically.

## Using it on a phone

- Every button is at least 44 px tall with 8 px gaps, so it is easy to hit.
- The page keeps clear of the notch and the rounded corners, and a swipe down
  at the top does not reload the page.
- The **Zoom** slider under the timeline goes from 1x to 6x, for lining up a
  cut exactly. The playhead stays in view.
- Split, Trim and Delete give a short vibration on phones that allow it, and
  nothing when the phone is set to reduce motion.
- The toast and the export progress are read out by screen readers, and
  controls show a clear outline when you move through them with a keyboard.

## How export works

Export is real time: the timeline plays from the start while a clean canvas
(video frame plus text, without any editor UI) is recorded with
`MediaRecorder`, together with the clips' sound through Web Audio. A 30 second
video therefore takes about 30 seconds to export. Keep the app open and the
screen on; the phone screen stays awake through the Screen Wake Lock API where
the browser supports it. The file is MP4 (H.264 + AAC) where the browser can
record it, otherwise WebM.
