// vision-provider.js - the seam where a real vision model would plug in.
//
// No model is bundled. A provider is an object with:
//   id, name, kind        - short strings, kind is 'model' or 'test'
//   isReady()             - true when the provider can actually run
//   readFrame(frame)      - async; takes { time, width, height, dataUrl } and
//                           returns { time, characters: [{ id, description,
//                           action, expression, confidence }] }
//
// A provider that is not ready must say so; it must never return a made-up
// reading, and a failure must never fall back to the built-in demo plan.

import { checkFrameReading, buildVisionPlan, validateVisionPlan } from './vision-plan.js';

export function createProvider(definition) {
  const provider = definition || {};
  if (!provider.id || !provider.name) throw new Error('A vision provider needs an id and a name.');
  if (typeof provider.readFrame !== 'function') throw new Error('A vision provider needs a readFrame(frame) function.');
  return {
    id: String(provider.id),
    name: String(provider.name),
    kind: provider.kind === 'model' ? 'model' : 'test',
    isReady: typeof provider.isReady === 'function' ? () => !!provider.isReady() : () => true,
    readFrame: (frame) => provider.readFrame(frame),
  };
}

// Reads every frame with the provider. A failure stops the run; there is no
// fallback and no partial plan.
export async function analyseFrames(provider, frames, options = {}) {
  const timeout = Number(options.timeoutMs) || 60000;
  if (!provider || typeof provider.readFrame !== 'function') {
    return { ok: false, errors: ['No vision provider is connected.'], provider: null };
  }
  if (provider.isReady && !provider.isReady()) {
    return { ok: false, errors: [provider.name + ' is not ready.'], provider: provider.id };
  }
  const readings = [];
  for (const frame of frames || []) {
    const started = Date.now();
    let reading;
    try {
      reading = await Promise.race([
        provider.readFrame(frame),
        new Promise((resolve, reject) => setTimeout(() => reject(new Error('The provider timed out.')), timeout)),
      ]);
    } catch (error) {
      return { ok: false, errors: [(error && error.message) || 'The provider failed.'], provider: provider.id, time: frame && frame.time };
    }
    const checked = checkFrameReading(reading);
    if (!checked.ok) {
      return { ok: false, errors: checked.errors, provider: provider.id, time: frame && frame.time, tookMs: Date.now() - started };
    }
    readings.push({ ...reading, time: frame.time });
  }
  const plan = buildVisionPlan(readings, options.source);
  const valid = validateVisionPlan(plan);
  if (!valid.ok) return { ok: false, errors: valid.errors, provider: provider.id };
  return { ok: true, errors: [], plan, provider: provider.id, frames: readings.length };
}

// A deterministic stand-in for unit tests. It is a TEST double: its output is
// not vision understanding and the app must never present it as one.
export function createTestProvider(readings) {
  const byTime = new Map((readings || []).map((reading) => [Number(reading.time), reading]));
  return createProvider({
    id: 'test-fixture',
    name: 'Test fixture (not a vision model)',
    kind: 'test',
    readFrame: async (frame) => {
      const reading = byTime.get(Number(frame.time));
      if (!reading) throw new Error('The test fixture has no reading for ' + frame.time + ' s.');
      return reading;
    },
  });
}
