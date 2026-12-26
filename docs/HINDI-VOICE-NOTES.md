# Hindi voice — candidate comparison (A4.12)

Measured in this sandbox (Chrome headless, memory limit **1607 MiB**).

| Engine | License | Size | Hindi | Browser test here | Verdict |
|---|---|---|---|---|---|
| **espeak-ng (WASM)** | GPL-3.0 | **2.7 MB** (js 0.83 + data 1.9) | yes (`hi` voice, IPA `n_ə_m_ˈʌ_s_t_eː`) | **works**: 84,601 samples (3.84 s) for one Hindi line, 22050 Hz | **USED** |
| Piper hi_IN pratham medium (VITS ONNX) | MIT (voice model) | 63.5 MB + json | yes (espeak G2P) | **OOM** — killed at 1607 MiB (Chrome); in Node, onnxruntime-web could not allocate the 63 MB model buffer | BLOCKED (memory) |
| Mithi v1 Edge | Apache-2.0 | 40.8 MB onnx + pyodide + ORT | 11 languages | init OK (6 s) → synthesis **OOM** at 1607 MiB | BLOCKED (memory) |
| sherpa-onnx WASM | Apache-2.0 | runtime ~10 MB + same Piper model | yes via Piper model | not run: same 63 MB model → same memory problem | NOT RUN |
| IndicF5 (AI4Bharat) | — | ~1.3 GB + reference audio | yes | not practical in a phone browser | NOT RUN |
| meSpeak (eSpeak asm.js) | GPL-3.0 | 3.1 MB | **no** (English voice only) | works, English only | fallback |
| browser speechSynthesis | — | 0 | device voices | 0 voices in this environment | not usable here |

## espeak-ng notes

- Provider: `js/anime/dialogue/espeak-provider.js` (id `espeak-ng`), files in `vendor/espeak/`.
- Voice: `hi` for Devanagari text, `en` for Latin text (`espeakVoiceFor`).
- The espeak callback must **return 0** to keep going; returning 1 stops after the first
  100 ms buffer (2206 samples). That was the bug that made it look like 0.1 s of audio.
- Output: Int16 PCM 22050 Hz → Float32 → same audio-envelope lip-sync + MP4 Opus muxing as before.
- Quality: robotic formant voice. It is real Hindi speech, not a neural voice.

## Verified Hindi MP4

`story-hindi.mp4` — Rahul/Amit Hindi dialogue (3 lines), espeak-ng voice:
6.02 s · 1280×720 · 24 fps · 144 frames · VP9 + Opus 48 kHz mono ·
mean −28.1 dB / max −4.3 dB (not silent) · 0 black frames · first speech at 0 ms (line 1 starts at 0.00 s).
