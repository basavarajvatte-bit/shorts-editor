# Anime Studio: the audio clock design (for A1.3)

Written before any audio code, so the plan can be reviewed first. Nothing here
changes A1.1 or A1.2: the pure maths and the drawing stay as they are.

## The rule in one line

**requestAnimationFrame draws; the audio clock says what time it is.** Two
clocks, each with one job, and the picture always follows the sound.

## Why not one clock

- If rAF drove the time while audio played, the two would drift apart (rAF is
  throttled, drops frames, and stops when the tab is hidden).
- If the audio clock drove the drawing, the page would stop animating when
  there is no audio, and scrubbing would fight the sound.
- So: rAF decides *when to draw*, the audio clock decides *what time to draw*.
  With no audio loaded, rAF also decides the time, exactly as A1.2 does today.

## The three modes

| Mode | Time comes from | Used when |
| --- | --- | --- |
| `idle` | the last value set by the scrubber | before anything is loaded |
| `silent` | `t += delta` from rAF, wrapped at the loop length | no audio, or the user chose to animate silently |
| `audio` | `audio.currentTime - startedAt - outputLatency` | audio is loaded and playing |

`renderAt(t)` and `evaluatePose()` are unchanged: they already take a time and
return a picture. That is what keeps A1.2 intact.

## The clock object (planned: js/anime/clock.js, pure enough to test)

```js
createClock({ loop, getAudioTime, fps })
  mode()            'idle' | 'silent' | 'audio'
  now()             the time to draw at, in seconds
  play(), pause(), stop(), seek(t)
  onEnded(fn)       called once when the audio reaches its end
  tick(deltaMs)     called from rAF; returns the time to draw
```

- `play()`: if audio is loaded, create a **new** `AudioBufferSourceNode`
  (a buffer source can only be started once), connect it, and start it at the
  current position: `source.start(0, position)`. Record
  `startedAt = ctx.currentTime - position`. If no audio, switch to `silent`.
- `now()` in `audio` mode: `startedAt` is fixed at play, so
  `t = ctx.currentTime - startedAt`. **No accumulation anywhere**, so drift
  cannot build up: the error is at most one frame.
- `pause()`: read `now()` into `position`, stop the source. `resume()` is
  `play()` from `position`.
- `stop()`: `position = 0`, stop the source, render the first frame.
- `source.onended`: if we did not stop it ourselves, the sound reached the end:
  set `position = duration`, switch to `idle`, call `onEnded` once, and render
  the last frame.
- `seek(t)`: `position = t`; if playing, stop the old source and start a new
  one at the new position (so scrubbing while playing stays in sync).

## Lip-sync

1. Decode once with `AudioContext.decodeAudioData` (A1.3).
2. `envelope = envelopeFromChannels(buffer channels, sampleRate, 30)` — the
   tested A1.1 function, computed **once**, never per frame.
3. Each frame: `mouth = mouthAt(envelope, clock.now(), 30)`, then
   `renderAt(clock.now())`.
4. When paused or scrubbing, `mouthAt` at the scrubbed time gives the exact
   frame, so a scrub and an export agree.
5. Silence gives 0 by construction (the gate in A1.1), so a quiet moment closes
   the mouth with no special case.

**Latency:** what you hear lags `currentTime` by the device's output latency.
`now()` subtracts `ctx.outputLatency || ctx.baseLatency || 0` so the mouth
matches the sound, not the clock. If the value is missing, it subtracts 0.

## States and edges

```
idle --load--> ready --play--> playing --pause--> paused --play--> playing
playing --ended--> ended --seek/play--> playing
any --stop--> idle
```

- **Tab hidden:** rAF stops but audio keeps playing. On `visibilitychange` back
  to visible, the next frame reads the audio clock and jumps to the right time:
  no drift, no catch-up loop. If the user prefers, we pause on hide.
- **Audio ends while hidden:** `onended` still fires, so the state is correct
  when the tab returns.
- **Decode fails / no audio:** stay in `silent` mode; the character keeps
  animating on the rAF clock, and the status line says so in plain words.
- **Two plays at once:** `play()` always stops the previous source first.
- **No audio at all:** `silent` mode keeps the 12 s loop from A1.2, so the page
  behaves exactly as it does today.

## What does not change

- `rig.js`, `scene.js`, `draw.js`, `ui.js`: untouched.
- `renderAt(t)` keeps its signature; A1.2's determinism holds because the frame
  is still a pure function of `t`.
- The 45 A1.1 tests keep passing; the new clock gets its own tests with a fake
  `getAudioTime`, so it can be tested in Node without a browser.

## Tests planned for A1.3

- Clock: play/pause/resume/stop/seek with a fake audio clock; `now()` never
  accumulates; a 60 s play with a fake clock drifting by 1 ms per call still
  reports the right time; `onEnded` fires once.
- Envelope: already covered in A1.1 (silence, bursts, gate, attack/release).
- Browser: a synthetic WAV with bursts → mouth > 0.6 inside a burst and < 0.1
  in silence, read from `window.__anime.state_at(t)`.

## Cost

All of it uses the browser's own Web Audio and the existing free code. No
libraries, no paid services, no network at run time.
