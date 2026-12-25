# Vision POC notes (A3.62, 25 Dec 2026)

## What was tried

A real browser inference proof with **SmolVLM-256M-Instruct**
(https://huggingface.co/HuggingFaceTB/SmolVLM-256M-Instruct, license **apache-2.0**,
revision `d039ab0d4b9311b617e8ffec1d06c8464364aeb3`).

- Weights were downloaded from the official repo (onnx, uint8 set, ~260 MB):
  `decoder_model_merged_uint8.onnx` (137 MB), `vision_encoder_uint8.onnx` (94 MB),
  `embed_tokens_uint8.onnx` (28 MB), plus the config/tokenizer JSON files.
- `tools/vision-poc.html` loads them with the vendored `vendor/transformers.js`
  (`AutoProcessor` + `AutoModelForVision2Seq`, dtype `uint8`, device `wasm`) from a
  local folder (`env.localModelPath = '/model/'`), so no frame or video ever leaves
  the machine.
- The weights are NOT committed to git. To run the page, put the files in
  `/model/SmolVLM-256M-Instruct/` next to the repo and serve the parent folder.

## Result: BLOCKED

Loading the model in headless Chrome was killed by the sandbox memory limit
(1607 MiB) twice, with 1 thread and a reduced JS heap as well:

    killed: out of memory (limit 1607 MiB)

So no inference output exists. Nothing in this repository claims that the app
understands a video: the only provider that runs is the clearly named test
fixture (`createTestProvider`, kind `test`).

## What is still needed

- A device or machine with more RAM than this sandbox (a phone with WebGPU, or a
  laptop), or
- a small self-hosted server running a vision model (Qwen2.5-VL-3B is Apache-2.0
  but needs several GB of memory).

## Providers and plan schema

- `js/anime/vision-provider.js` - `createProvider`, `analyseFrames`, `createTestProvider`
- `js/anime/vision-plan.js` - `validateVisionPlan`, `buildVisionPlan`, `groupReadings`
- `tests/anime-vision-plan.test.mjs` - 15 tests for the contract, timeouts and the
  no-demo-fallback rule.

## A3.63 — what else was tried (25 Dec 2026)

| Attempt | Result |
|---|---|
| WebGPU adapter in headless Chrome (`--enable-unsafe-webgpu --enable-features=Vulkan`) | adapter **found**, but `shader-f16` is **not** supported |
| q4f16 weights + WebGPU | model **loaded in 7 s**, then every frame failed with: `Program Gather requires f16 but the device does not support it.` |
| q4 weights + WebGPU (264 MB) | sandbox **OOM** (1607 MiB limit) |
| uint8 weights + WASM | sandbox **OOM** (twice, even with 1 thread) |
| `npm install @huggingface/transformers` for a Node run | registry **not reachable** (ECONNREFUSED through the sandbox proxy) |

So no inference output exists yet. `tools/vision-poc.html` now prints the device
capabilities (WebGPU, adapter, `shader-f16`, WASM) and picks the backend itself:
q4f16 on WebGPU when the device supports half precision, otherwise uint8 on WASM.
On a phone with WebGPU + `shader-f16` (most recent Android Chrome builds on a GPU
phone) the first path is the one to try.

## A3.63 — MP4 export attempt (25 Dec 2026)

Chrome's MediaRecorder accepts `video/mp4;codecs=avc1.42E01E,opus` and
`video/mp4;codecs=vp9,opus` in this sandbox, and a real MP4 is produced:

    anime.mp4  73,100 bytes
    Video: h264 (Constrained Baseline) 720x1280 9:16, 29.13 fps
    Audio: opus 48000 Hz stereo

But the audio in the MP4 arrives **about 1.35 s late**: the source markers at
0.05 / 1.5 / 2.9 s appear at 1.427 / 2.827 s, while the same recording in WebM
is +7 ms. Measured with `tools/visual/sync-check.py` on both containers:

    webm: mean offset  +7.0 ms   drift 0.0
    mp4 : mean offset +1352.0 ms drift -50.0   (vp9-in-mp4: +1354 ms)

So MP4 recording was reverted and the app still exports WebM (VP9 + Opus),
which keeps the verified +7 ms sync. The MP4 audio delay is a Chrome muxer
behaviour we could not fix from the page.

## A3.63 — MP4 by remux (ffmpeg.wasm) — not verified

A second MP4 route was tried: record WebM as usual, then remux to MP4 with
ffmpeg.wasm (`-c copy -movflags +faststart`) from
`@ffmpeg/core@0.12.6` (32 MB wasm) + `@ffmpeg/ffmpeg@0.12.10`.

The remux of a 3 s WebM did not finish inside the 280 s sandbox limit and
produced no ffmpeg log, so nothing is committed: the 32 MB wasm was removed
from `vendor/` and the app keeps exporting WebM.

So the sprint's MP4 goal is **not met**: the app exports WebM (VP9 + Opus) with
the original audio at +7 ms, and no MP4 file has been produced with correct
audio sync.
