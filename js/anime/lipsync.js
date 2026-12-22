// lipsync.js - turn recorded sound into mouth openness. Pure: no DOM.
// The envelope is computed once and then read with mouthAt(env, t).

export const DEFAULT_OPTIONS = {
  windowMs: 32,     // how much sound one frame looks at
  gate: 0.02,       // below this it counts as silence
  hysteresis: 0.01, // it must fall this much below the gate to close again
  attackMs: 40,     // how fast the mouth opens
  releaseMs: 90,    // how fast it closes
  floor: 0.02,      // the smallest sound that moves the mouth
  ceiling: 0.28,    // the loudest sound that matters
};

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

// A soft knee, so quiet speech still moves the mouth a little.
function softKnee(value, floor, ceiling) {
  if (value <= floor) return 0;
  if (value >= ceiling) return 1;
  const x = (value - floor) / (ceiling - floor);
  return x * x * (3 - 2 * x);
}

// One value per frame, 0..1.
export function envelopeFromSamples(samples, sampleRate, fps, options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const rate = Number(sampleRate) || 48000;
  const frames = Math.max(1, Math.round(Number(fps) || 30));
  if (!samples || !samples.length) return new Float32Array(0);

  const samplesPerFrame = rate / frames;
  const windowSize = Math.max(1, Math.round((opts.windowMs / 1000) * rate));
  const totalFrames = Math.max(1, Math.floor(samples.length / samplesPerFrame));
  const out = new Float32Array(totalFrames);

  const attack = 1 - Math.exp(-1 / Math.max(1, (opts.attackMs / 1000) * frames));
  const release = 1 - Math.exp(-1 / Math.max(1, (opts.releaseMs / 1000) * frames));

  let smoothed = 0;
  let open = false;

  for (let frame = 0; frame < totalFrames; frame++) {
    const centre = Math.round(frame * samplesPerFrame);
    const from = Math.max(0, centre - Math.floor(windowSize / 2));
    const to = Math.min(samples.length, from + windowSize);

    let sum = 0;
    let count = 0;
    for (let index = from; index < to; index++) {
      const value = samples[index] || 0;
      sum += value * value;
      count++;
    }
    const rms = count ? Math.sqrt(sum / count) : 0;

    // The gate opens at "gate" and only closes below "gate - hysteresis".
    if (!open && rms > opts.gate) open = true;
    else if (open && rms < opts.gate - opts.hysteresis) open = false;

    const target = open ? softKnee(rms, opts.floor, opts.ceiling) : 0;
    const speed = target > smoothed ? attack : release;
    smoothed = smoothed + (target - smoothed) * speed;
    out[frame] = clamp01(smoothed);
  }

  return out;
}

// The mouth at a time in seconds, with linear interpolation and clamping.
export function mouthAt(envelope, t, fps = 30) {
  if (!envelope || !envelope.length) return 0;
  const frames = Math.max(1, Number(fps) || 30);
  const position = (Number(t) || 0) * frames;
  if (position <= 0) return clamp01(envelope[0]);
  if (position >= envelope.length - 1) return clamp01(envelope[envelope.length - 1]);

  const left = Math.floor(position);
  const right = Math.min(envelope.length - 1, left + 1);
  const mix = position - left;
  return clamp01(envelope[left] + (envelope[right] - envelope[left]) * mix);
}

// The envelope for a mono mix of a decoded buffer's channel data.
export function envelopeFromChannels(channels, sampleRate, fps, options = {}) {
  if (!channels || !channels.length) return new Float32Array(0);
  if (channels.length === 1) return envelopeFromSamples(channels[0], sampleRate, fps, options);

  const length = channels[0].length;
  const mixed = new Float32Array(length);
  for (let index = 0; index < length; index++) {
    let sum = 0;
    for (let channel = 0; channel < channels.length; channel++) sum += channels[channel][index] || 0;
    mixed[index] = sum / channels.length;
  }
  return envelopeFromSamples(mixed, sampleRate, fps, options);
}
