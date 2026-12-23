# ComfyUI integration - adapter only (no server tested yet)

Anime Studio stays a static GitHub Pages app. ComfyUI is a separate Python/PyTorch
server with a GPU. The browser talks to it over its HTTP and WebSocket API.

    Anime Studio (browser) -> js/comfyui adapter -> ComfyUI server -> images

## What exists now

- `js/comfyui/config.js` - validates the server address the user types, warns about
  https pages blocking an http server, lists the API paths.
- `js/comfyui/workflow-builder.js` - checks a workflow template and fills in the
  prompt, negative prompt, size, seed, steps, cfg and checkpoint name. Node ids come
  from the template, never invented.
- `js/comfyui/job-manager.js` - queued / running / completed / failed / cancelled,
  duplicate submissions refused, a queued job can never be reported as a finished
  image.
- `js/comfyui/client.js` - real calls to `/prompt`, `/history/{id}`, `/queue`,
  `/object_info`, `/interrupt` and `/view`, with a timeout and readable errors.
  `fetch` is injected, so the same code runs in tests with mocks.
- `tests/anime-comfyui.test.mjs` - 23 mocked tests.

## What is NOT done

- No ComfyUI server was reachable from this environment, so **no real generation
  has been tested**. Every test above uses mocked responses.
- The adapter is **not wired into the UI or the renderer yet**. No page imports
  `js/comfyui/`, so nothing is precached and `CACHE_VERSION` is unchanged.
- Generated artwork cannot be rigged. A static image is reference art, not an
  animated character; the vector body rig stays the animation path.

## Running ComfyUI on a GPU you already have

1. Install Python 3.10+ and PyTorch for your GPU (see
   https://docs.comfy.org/installation/system_requirements).
2. `git clone https://github.com/Comfy-Org/ComfyUI && pip install -r requirements.txt`
3. Put a model in `models/checkpoints/`, start with `python main.py --listen 0.0.0.0 --port 8188`.
4. Open the app from the same machine or a LAN address over http; an https page
   cannot call an http server.
5. If you expose it beyond your LAN, put it behind a tunnel or proxy with
   authentication. Never publish an unauthenticated ComfyUI port.

A phone cannot run this. A free GPU is not guaranteed to stay free, so no paid
service is required or assumed by this code.

## A3.1 additions

- `js/comfyui/websocket.js` - parses the official `/ws` frames (`status`, `progress`,
  `executing`, `executed`, `execution_error`) and reconnects on close. Tested with a
  fake WebSocket class, never a live server.
- `js/comfyui/workflow-templates.js` - four API-format workflows (character portrait,
  reference sheet, background, scene) built only from core nodes:
  CheckpointLoaderSimple -> CLIPTextEncode x2 -> EmptyLatentImage -> KSampler ->
  VAEDecode -> SaveImage. `checkAgainstObjectInfo()` reports nodes the server does
  not have.

## Still not done

- No page imports `js/comfyui/`, so there is **no settings UI, no generation panel and
  no asset storage wiring** yet. The adapter is not precached and `CACHE_VERSION`
  stays v56.
- No real ComfyUI server was reachable, so **no image has been generated for real**.
  Every test uses mocked responses.

## First real generation, step by step

1. On the machine with the GPU: install ComfyUI and put a model in `models/checkpoints/`.
2. Start it: `python main.py --listen 0.0.0.0 --port 8188`.
3. Check `curl http://GPU-IP:8188/object_info` returns JSON.
4. Wire the UI to `js/comfyui/client.js` (submit), `websocket.js` (progress) and
   `workflow-templates.js` (prompt), then press Create Anime with the server reachable.
5. Confirm one PNG lands in the ComfyUI `output/` folder before claiming success.

## Android user

The phone can only be a client. It cannot run ComfyUI. Use a tunnel or a LAN address,
and remember an https page cannot call an http server.

## A3.2 additions

- `js/comfyui/prompt-mapping.js` - `characterPrompt()` and `scenePrompt()` build the
  prompt from data the app already has (resolved hair, eye, skin, clothing, scene
  location/time/weather/light/mood/cast). A character with no saved design is marked
  `incomplete` instead of being invented. `describeMissing()` says in plain words which
  model or node is missing.
- `js/comfyui/ui-state.js` - the four settings states (disconnected, connecting,
  connected, error) and `generationLabel()`, which never shows a queued job as finished.

## Still not wired

- No HTML or page code imports `js/comfyui/` yet: there is **no settings panel, no
  generation panel, no asset storage and no renderer assignment**. Nothing is
  precached, so `CACHE_VERSION` stays v56.
- Real generation remains **BLOCKED**: no reachable ComfyUI server.

## Asset storage plan (not implemented)

Generated images should go into IndexedDB as Blobs, with a small metadata record
(id, type, workflow, prompt, seed, model, dimensions, jobId, createdAt) referenced
from the project. Base64 must not go into project JSON.
