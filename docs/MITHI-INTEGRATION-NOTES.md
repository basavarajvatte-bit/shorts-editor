# Mithi v1 Edge — browser integration notes (A4.11)

Source: https://huggingface.co/Oomni/mithi-v1-edge (Apache-2.0)
Official browser demo: https://huggingface.co/spaces/Oomni/mithi-v1-edge-demo (static JS space)

## What the official browser implementation actually is

The demo is a **static JS space** (no Python server). Its files:

| File | Size | Role |
|---|---|---|
| `worker.mjs` | 6 KB | orchestrates everything (init, synth) |
| `engine.mjs` | 19 KB | `MithiEngine` — runs the ONNX graphs |
| `espeak_g2p.mjs` | 2 KB | phonemizer for Indian languages |
| `decoder_worker.mjs` | 1 KB | second worker for the decoder graph |
| `vendor/ort/ort.wasm.min.mjs` + `ort-wasm-simd-threaded.mjs` | 50 KB + 20 KB | onnxruntime-web 1.20.1 wrapper (the .wasm itself comes from jsdelivr) |
| `vendor/espeak/espeak-ng.js` + `.data` | 0.83 + 1.91 MB | espeak-ng (GPL-3.0) for G2P |
| `mithi_py.zip` | 0.14 MB | the `mithi_tts` Python package |
| `mithi_en.zip` | 1.43 MB | English G2P data |
| **pyodide** (from jsdelivr) | ~10 MB | the text front-end runs as Python in the browser |

Model files (`onnx/`, gzipped, **40.8 MB** total):

| File | Size |
|---|---|
| `bert.onnx.gz` | 10.51 MB |
| `decoder.onnx.gz` | 17.83 MB |
| `writer_kv.onnx.gz` | 2.82 MB |
| `writer_step.onnx.gz` | 3.21 MB |
| `reader.onnx.gz` | 2.47 MB |
| `writer_mem.onnx.gz` | 0.38 MB |
| `spiece.model.gz` | 2.24 MB |
| `depth.bin.gz` | 1.03 MB |
| `old2new.npy.gz` | 0.25 MB |
| `depth.json`, `mithi.json`, `voices.json` | small |

Voices (from `app.js`): satvik, charvi, anirban, ahana, nakul, vaidehi, vasant, malini, siddhant, jahnavi (10).
Languages: hi, en, bn, gu, kn, ml, mr, or, pa, ta, te (11).
Output: 24 kHz mono PCM.
Runtime: onnxruntime-web WASM with `numThreads = 1` (works without cross-origin isolation; the demo sets COOP/COEP only to get threads).

## What was tried here (all measured)

1. Downloaded the official demo files + the 40.8 MB of model files (42 MB folder).
2. Served them locally and ran the official `worker.mjs` in headless Chrome
   (`--no-sandbox --disable-dev-shm-usage --js-flags=--max-old-space-size=256 --disable-gpu`).
3. **Init succeeded**: "progress Downloading the model 38/38 MB" → "Starting the text front end" → **READY in 6 s**.
4. **First synthesis (Hindi, voice `charvi`) OOM-killed the sandbox**: `oom_killed: true`,
   "killed: out of memory (limit 1607 MiB)".

A first attempt without the memory flags OOM-killed during init as well.

## Blocker

This sandbox has a **1607 MiB** memory limit. The Mithi browser stack needs
Chrome + pyodide (Python in WASM) + onnxruntime-web + a second decoder worker + 40.8 MB of
model weights in memory at the same time. That does not fit here, so **no Mithi speech could be
generated or verified in this environment**.

It may well work on a real phone with 4–8 GB RAM — that is **unverified**.

## State in the app

`js/anime/dialogue/voice-provider.js` lists a `mithi` provider that reports
`available: false` with this blocker as its note. Nothing is faked, nothing is downloaded
automatically. The A4.10 meSpeak provider (English, offline, GPL-3.0) still works.
