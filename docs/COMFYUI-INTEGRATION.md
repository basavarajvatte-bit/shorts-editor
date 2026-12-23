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
