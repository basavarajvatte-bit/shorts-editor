# Real image-generation options for character artwork — research notes (Phase 3)

Goal: know what could really draw a **consistent anime character** on an Android
phone browser, and say honestly what does not work.

| Option | License | Size | Hardware | Browser / Android | Offline | Verdict |
|---|---|---|---|---|---|---|
| **Procedural Canvas art** (what the app uses) | our own code | 0 | any | works everywhere | yes | **available** — but it is drawing code, not a model |
| **SD 1.5 / SDXL (Stable Diffusion)** via WebGPU (e.g. stable-diffusion.cpp wasm, transformers.js style) | CreativeML OpenRAIL / SDXL licence | 2–7 GB weights | 8 GB+ VRAM / strong GPU | no — phone browser memory (≈1.5 GB tab limit) cannot hold the weights | only after a huge download | **not feasible on a phone browser** |
| **SD-Turbo / SDXL-Turbo** (1–4 step) | non-commercial research licence | 2–6 GB | still needs a GPU | same memory problem | no | not feasible |
| **LCM / Tiny-SD (0.5B)** | research licences vary | 0.5–1 GB | mid GPU | marginal; downloads are large | no | not tested, licence unclear |
| **Anime-specific checkpoints** (e.g. AnythingV5, Counterfeit) | CreativeML OpenRAIL-M | 2–4 GB | GPU | no | no | not feasible on phone |
| **ControlNet / IP-Adapter** (reference-image consistency) | OpenRAIL | +1–2 GB on top of SD | GPU | no | no | needs the base model first |
| **External image APIs** (paid, key based) | vendor terms | — | — | works, but needs a key and network | no | not connected (no paid API, no keys) |
| **On-device ML Kit / MediaPipe** | Apache 2.0 | small | any | works | yes | image *segmentation* only — cannot draw a character |

## What this means for the app

* The **only working provider is the procedural Canvas art engine**. It is
  honest drawing code; it is **not** AI image generation and the UI says so.
* A local image model cannot run in a phone browser tab today: the smallest
  usable checkpoints are 0.5–2 GB and need a GPU, and a phone tab runs out of
  memory long before that.
* The provider seam (`js/anime/art/provider.js`) is ready: a future provider only
  has to implement `generate({ task, prompt, ... })` and set `available: true`.
  `requestArtwork()` throws a clear error for anything unavailable — no fake
  results.

## Provider adapter (implemented)

`providerStatus(registry)` lists each provider with `available`, `needsKey`,
`offline` and whether it can generate artwork.
`requestArtwork(registry, id, task, request)` accepts the tasks
`character`, `reference-view`, `expression-sheet`, `turnaround` and throws a
readable error when the provider cannot do it.
