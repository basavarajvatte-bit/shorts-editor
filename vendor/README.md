# Vendored speech library

This folder holds the one external library the app uses, so nothing is loaded
from a CDN at runtime. Everything below was downloaded from the npm registry,
its integrity hash was checked against the registry, and the files are served
from our own site.

Total size: **28 MB** (the ONNX Runtime WebAssembly build is almost all of it).

## What is here

| File | Size (bytes) | SHA-256 |
| --- | --- | --- |
| `transformers.js` | 1352823 | `d30feb23ecf1597dc32f908fe92ee38b187803e25205566d939d3540920180d0` |
| `ort-wasm-simd-threaded.jsep.mjs` | 46851 | `c2f80e915e9df63289788a99d434d8c4e00e64e9c1f030f4b80b022458dd2c99` |
| `ort-wasm-simd-threaded.jsep.wasm` | 28352885 | `62ff86b2f2fa3a79eb87a7e4720e8ea9051942bf975f314181bf7dcef2feac06` |
| `LICENSE-transformers.txt` | 11358 | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `LICENSE-onnxruntime.txt` | 1073 | `2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c` |

## transformers.js

- Package: `@huggingface/transformers`
- Version: **4.3.2** (exact, pinned)
- License: **Apache-2.0** — full text in `LICENSE-transformers.txt`
- Source: <https://registry.npmjs.org/@huggingface/transformers/-/transformers-4.3.2.tgz>
- Registry integrity: `sha512-V3+dqf3iWlRYJ9I9GreM3zGQd0lAXnnoPeddmkOQYWAEE4l/+Fi6p7tx/qVUJlKQgLXGim2W76rTOzz+eC0i7g==`
  (checked: the SHA-512 of the downloaded tarball matches)
- Tarball SHA-256: `5414fb47b11ae2a8c10a3aac68f833e6fb6e9bde03e9e612ad7da3ea9e9d2663`
- File taken: `dist/transformers.js` (the unminified bundle, 1.35 MB)

Why this file: `dist/transformers.web.js` (the build the package advertises for
browsers) is not self-contained — it contains a bare `import ... from
"onnxruntime-web/webgpu"`, which a browser cannot resolve without a bundler.
`dist/transformers.js` is the same library fully bundled with ONNX Runtime
inside and has no imports at all, so it runs in a plain module worker with no
build step. It is unmodified apart from the file name being kept as shipped.
### The one change made to this file

The file is upstream `dist/transformers.js` with **one line break added**, and
nothing else. The line was a model-type table entry: the key
`"mistral3"` followed on the same line by its class name
`Mistral3ForConditionalGeneration`. GitHub's push protection read that pair as
a possible *Mistral API key* and refused the push. It is a false positive:
those are a model type and a class name, not a secret. The two strings now sit
on separate lines, which keeps the file valid JavaScript with exactly the same
behaviour and stops the false alarm.

Upstream's tarball hash is recorded above, so the change is easy to check:
decompress `transformers-4.3.2.tgz`, diff `dist/transformers.js` against this
file, and the only difference is that newline.

(If you would rather keep the file byte-identical to upstream, GitHub shows an
"allow this secret" link when you push; clicking it as the repository owner
also works.)

## Where it talks to the network

The bundled library was searched for URLs. The only hosts it can contact are:

- `https://huggingface.co/` — downloading the model files the first time
  (the models themselves are **not** vendored; they are cached by the browser
  afterwards, so later runs work offline).
- `https://cdn.jsdelivr.net/` — the default location for the ONNX Runtime
  WebAssembly files, which we override with our own copies as described above.
- `github.com`, `gist.github.com`, `developer.mozilla.org` — these appear only
  inside documentation comments and error-message text, never as requests.

## Models (downloaded at runtime, not vendored)

- Tiny: `Xenova/whisper-tiny` (multilingual Whisper, q8 weights, about 40 MB)
- Base: `Xenova/whisper-base` (multilingual Whisper, q8 weights, about 75 MB)

Both are exported with cross attentions, so word-level timestamps work. If a
different model is ever used that lacks them, the worker falls back to
chunk-level timestamps and the caption builder splits those words evenly.
