// audioMix.js - pure helpers for the music track and the original sound.
// No DOM here, so the tests (and the exporter) can use them directly.

function clamp(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

// Music volume at a timeline time: full volume, then a linear fade over the
// last `fadeOut` seconds of the timeline. 0 outside the timeline.
export function musicGainAt(time, total, volume, fadeOut) {
  const level = clamp(Number(volume) || 0, 0, 1);
  const length = Number(total) || 0;
  const t = Number(time);
  const fade = Math.max(0, Number(fadeOut) || 0);

  if (!(length > 0)) return 0;
  if (!Number.isFinite(t)) return 0;
  if (t < 0 || t > length) return 0;
  if (fade <= 0) return level;

  const fadeStart = length - fade;
  if (t <= fadeStart) return level;

  // From fadeStart down to the end of the timeline.
  const ratio = (length - t) / fade;
  return level * clamp(ratio, 0, 1);
}

// Where the music file should be at a timeline time.
// With loop the song restarts at fromSecond, not at 0.
export function musicPositionAt(time, startAt, fromSecond, duration, loop) {
  const songLength = Number(duration) || 0;
  const start = clamp(Number(fromSecond) || 0, 0, Math.max(songLength, 0));
  const from = Number(startAt) || 0;
  const t = Number(time);

  if (!(songLength > 0) || !Number.isFinite(t)) {
    return { active: false, filePosition: start };
  }
  if (t < from) return { active: false, filePosition: start };

  const span = songLength - start;
  if (!(span > 0)) return { active: false, filePosition: start };

  const elapsed = t - from;

  if (loop) {
    return { active: true, filePosition: start + (elapsed % span) };
  }

  const position = start + elapsed;
  if (position >= songLength) return { active: false, filePosition: songLength };
  return { active: true, filePosition: position };
}

// Volume of the clips themselves.
export function originalGain(volume, muted) {
  if (muted) return 0;
  return clamp(Number(volume) || 0, 0, 1);
}

// The sound of a transition: the clip going out fades down, the one coming in
// fades up. Both use an equal-power curve, so the level does not dip.
export function crossfadeGains(progress) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  return {
    out: Math.cos((p * Math.PI) / 2),
    in: Math.sin((p * Math.PI) / 2),
  };
}
