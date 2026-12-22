// clock.js - the one place that knows what time it is. Pure: the audio clock
// is passed in, so this runs in Node with a fake one.
//
// The rule from docs/ANIME-AUDIO-CLOCK.md: requestAnimationFrame draws, the
// audio clock says what time to draw. With no audio, the frame clock decides.

export const MODES = { IDLE: 'idle', SILENT: 'silent', AUDIO: 'audio' };

export function createClock(options = {}) {
  const loop = Number(options.loop) > 0 ? Number(options.loop) : 12;
  const getAudioTime = typeof options.getAudioTime === 'function' ? options.getAudioTime : null;
  const latency = Number(options.latency) || 0;

  let mode = MODES.IDLE;
  let playing = false;
  let position = 0;
  let startedAt = 0;      // the audio time when play() was pressed
  let duration = 0;       // how long the loaded sound is
  let ended = false;
  let onEnded = typeof options.onEnded === 'function' ? options.onEnded : null;

  function hasAudio() {
    return duration > 0 && !!getAudioTime;
  }

  // The time to draw at, right now.
  function now() {
    if (mode === MODES.AUDIO && playing && getAudioTime) {
      const read = (Number(getAudioTime()) || 0) - startedAt - latency;
      return Math.max(0, Math.min(duration, read));
    }
    return position;
  }

  function play() {
    if (playing) return now();
    ended = false;
    if (hasAudio()) {
      mode = MODES.AUDIO;
      // A fixed anchor: every later read is a subtraction, never a sum, so the
      // error cannot build up.
      startedAt = (Number(getAudioTime()) || 0) - position;
      playing = true;
    } else {
      mode = MODES.SILENT;
      playing = true;
    }
    return now();
  }

  function pause() {
    if (!playing) return position;
    position = now();
    playing = false;
    if (mode === MODES.AUDIO) mode = MODES.IDLE;
    return position;
  }

  function stop() {
    playing = false;
    position = 0;
    ended = false;
    mode = MODES.IDLE;
    return 0;
  }

  function seek(t) {
    const wanted = Math.max(0, Number(t) || 0);
    const limit = hasAudio() ? duration : loop;
    position = Math.min(wanted, limit);
    ended = false;
    if (playing && mode === MODES.AUDIO) {
      // Move the anchor, so the sound and the picture stay together.
      startedAt = (Number(getAudioTime()) || 0) - position;
    }
    return position;
  }

  // Called once per drawn frame with the real elapsed time.
  function tick(deltaMs) {
    if (!playing) return position;

    if (mode === MODES.AUDIO) {
      position = now();
      if (position >= duration - 1e-6) {
        position = duration;
        playing = false;
        mode = MODES.IDLE;
        if (!ended) {
          ended = true;
          if (onEnded) onEnded(position);
        }
      }
      return position;
    }

    // No audio: the frame clock moves the picture, wrapped at the loop length.
    const delta = Math.max(0, Math.min(0.25, (Number(deltaMs) || 0) / 1000));
    position = (position + delta) % loop;
    return position;
  }

  function setAudio(info) {
    const next = info || {};
    duration = Math.max(0, Number(next.duration) || 0);
    position = Math.min(position, duration > 0 ? duration : loop);
    ended = false;
    return duration;
  }

  function clearAudio() {
    duration = 0;
    mode = MODES.IDLE;
    playing = false;
    position = 0;
    ended = false;
  }

  return {
    play,
    pause,
    stop,
    seek,
    tick,
    now,
    setAudio,
    clearAudio,
    get mode() { return mode; },
    get playing() { return playing; },
    get position() { return position; },
    get duration() { return duration; },
    get loop() { return loop; },
    set onEnded(fn) { onEnded = typeof fn === 'function' ? fn : null; },
    // How far through the sound we are, 0..1, for the progress line.
    progress() {
      if (!hasAudio()) return 0;
      // Read the clock, do not trust the last tick: the bar must move smoothly
      // even between frames.
      return Math.max(0, Math.min(1, now() / duration));
    },
  };
}
