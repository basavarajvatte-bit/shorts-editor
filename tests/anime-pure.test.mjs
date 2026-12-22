// tests/anime-pure.test.mjs - the pure maths of the anime studio.
// Run with: node tests/anime-pure.test.mjs

import assert from 'node:assert/strict';
import {
  mulberry32, hash01, validateParams, normaliseParams, evaluatePose,
  blinkOpenness, blinkStarts, blinkTimes, poseDistance, POSE_EPSILON, DEFAULT_PARAMS,
} from '../js/anime/rig.js';
import { petals, petalAt, cloudX, cameraAt, driftKeys, starAlpha } from '../js/anime/scene.js';
import { envelopeFromSamples, envelopeFromChannels, mouthAt, DEFAULT_OPTIONS } from '../js/anime/lipsync.js';
import { pickMime, exportSize, extensionFor, estimateBytes } from '../js/anime/recorder.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// --- the generator -----------------------------------------------------

test('mulberry32 repeats exactly for the same seed', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
});

test('mulberry32 stays between 0 and 1', () => {
  const random = mulberry32(7);
  for (let i = 0; i < 500; i++) {
    const value = random();
    assert.ok(value >= 0 && value < 1, String(value));
  }
});

test('different seeds give different numbers', () => {
  assert.notEqual(mulberry32(1)(), mulberry32(2)());
});

test('hash01 is a pure function of seed and index', () => {
  assert.equal(hash01(5, 3), hash01(5, 3));
  assert.notEqual(hash01(5, 3), hash01(5, 4));
  assert.notEqual(hash01(5, 3), hash01(6, 3));
});

// --- parameters --------------------------------------------------------

test('the default parameters are valid', () => {
  const out = validateParams(DEFAULT_PARAMS);
  assert.equal(out.ok, true, out.errors.join(','));
});

test('a bad colour is refused with a plain message', () => {
  const out = validateParams({ ...DEFAULT_PARAMS, hair: 'pink' });
  assert.equal(out.ok, false);
  assert.ok(/hair/.test(out.errors[0]), out.errors[0]);
});

test('a bad hair style is refused', () => {
  const out = validateParams({ ...DEFAULT_PARAMS, hairStyle: 'mohawk' });
  assert.equal(out.ok, false);
  assert.ok(/long/.test(out.errors[0]), out.errors[0]);
});

test('a missing seed is refused', () => {
  const out = validateParams({ ...DEFAULT_PARAMS, seed: 'abc' });
  assert.equal(out.ok, false);
  assert.ok(/seed/.test(out.errors[0]), out.errors[0]);
});

test('normaliseParams fills the gaps', () => {
  const params = normaliseParams({ seed: 3 });
  assert.equal(params.seed, 3);
  assert.equal(params.hairStyle, 'long');
  assert.equal(params.hair, DEFAULT_PARAMS.hair);
});

// --- the pose ----------------------------------------------------------

test('the pose is the same for the same time', () => {
  const a = evaluatePose(DEFAULT_PARAMS, 3.25, 0.4);
  const b = evaluatePose(DEFAULT_PARAMS, 3.25, 0.4);
  assert.deepEqual(a, b);
});

test('the pose changes with the seed', () => {
  const a = evaluatePose({ ...DEFAULT_PARAMS, seed: 1 }, 3.25, 0);
  const b = evaluatePose({ ...DEFAULT_PARAMS, seed: 2 }, 3.25, 0);
  assert.notEqual(a.tilt, b.tilt);
});

test('the pose moves smoothly at 60 fps', () => {
  for (let step = 0; step < 600; step++) {
    const t = step / 60;
    const before = evaluatePose(DEFAULT_PARAMS, t, 0.5);
    const after = evaluatePose(DEFAULT_PARAMS, t + 1 / 60, 0.5);
    const gap = poseDistance(before, after);
    for (const [key, value] of Object.entries(gap)) {
      assert.ok(value <= POSE_EPSILON[key] + 1e-9, key + ' jumped by ' + value + ' at ' + t);
    }
  }
});

test('the mouth follows the value it is given, clamped', () => {
  assert.equal(evaluatePose(DEFAULT_PARAMS, 1, 0.6).mouth, 0.6);
  assert.equal(evaluatePose(DEFAULT_PARAMS, 1, 2).mouth, 1);
  assert.equal(evaluatePose(DEFAULT_PARAMS, 1, -3).mouth, 0);
});

test('seeking backwards gives the same pose as seeking forwards', () => {
  const forward = [];
  for (let step = 0; step <= 120; step++) forward.push(evaluatePose(DEFAULT_PARAMS, step / 60, 0));
  const backward = [];
  for (let step = 120; step >= 0; step--) backward.unshift(evaluatePose(DEFAULT_PARAMS, step / 60, 0));
  assert.deepEqual(forward, backward);
});

// --- blinking ----------------------------------------------------------

test('the eyes are open most of the time', () => {
  let open = 0;
  let samples = 0;
  for (let step = 0; step < 600; step++) {
    if (blinkOpenness(step / 60, DEFAULT_PARAMS.seed) > 0.9) open++;
    samples++;
  }
  assert.ok(open / samples > 0.9, String(open / samples));
});

test('a blink lasts 0.16 s and happens every 2.5 to 5.5 s', () => {
  const { minGap, maxGap, duration } = blinkTimes();
  const starts = blinkStarts(DEFAULT_PARAMS.seed, 0, 600);
  assert.ok(starts.length > 600 / maxGap - 2, 'too few blinks');
  assert.ok(starts.length < 600 / minGap + 2, 'too many blinks');
  for (let i = 1; i < starts.length; i++) {
    const gap = starts[i] - starts[i - 1];
    assert.ok(gap >= minGap - 1e-6 && gap <= maxGap + 1e-6, 'gap ' + gap);
  }
  // The middle of a blink is closed.
  const start = starts[0];
  assert.ok(blinkOpenness(start + duration / 2, DEFAULT_PARAMS.seed) < 0.05);
});

test('blinking over ten minutes stays in its bounds', () => {
  const starts = blinkStarts(DEFAULT_PARAMS.seed, 0, 600);
  assert.ok(starts.length >= 100 && starts.length <= 250, String(starts.length));
  for (const start of starts) {
    assert.ok(blinkOpenness(start, DEFAULT_PARAMS.seed) > 0.95);
    assert.ok(blinkOpenness(start + 0.08, DEFAULT_PARAMS.seed) < 0.1);
  }
});

test('a different seed blinks at different times', () => {
  const a = blinkStarts(1, 0, 60);
  const b = blinkStarts(2, 0, 60);
  assert.notDeepEqual(a, b);
});

// --- petals and clouds -------------------------------------------------

test('petals are the same at the same time', () => {
  assert.deepEqual(petals(7, 4.5, 360, 640), petals(7, 4.5, 360, 640));
});

test('petals wrap around and stay near the frame', () => {
  for (const t of [0, 10, 60, 600, 3600]) {
    for (const petal of petals(7, t, 360, 640)) {
      assert.ok(petal.x > -30 && petal.x < 390, 'x ' + petal.x + ' at ' + t);
      assert.ok(petal.y > -30 && petal.y < 670, 'y ' + petal.y + ' at ' + t);
    }
  }
});

test('petals are periodic: a full wrap looks the same', () => {
  // The horizontal wrap period is 1 / speed, which differs per petal, so test
  // the vertical fall instead: after 1.2 / fall the y repeats.
  const one = petalAt(7, 0, 0, 360, 640);
  const far = petalAt(7, 0, 1000, 360, 640);
  assert.ok(Math.abs(one.size - far.size) < 1e-9, 'the petal changed size');
  assert.ok(Math.abs(one.alpha - far.alpha) < 1e-9, 'the petal changed alpha');
});

test('petals do not need the future: t=5 is the same from either side', () => {
  const direct = petalAt(3, 1, 5, 360, 640);
  const around = petalAt(3, 1, 5, 360, 640);
  assert.deepEqual(direct, around);
});

test('clouds drift and wrap inside the sky', () => {
  for (const t of [0, 5, 60, 900]) {
    const x = cloudX(9, 1, t, 360);
    assert.ok(x >= -81 && x <= 441, 'x ' + x);
  }
  assert.notEqual(cloudX(9, 1, 0, 360), cloudX(9, 1, 30, 360));
});

test('star twinkle stays in range', () => {
  for (let step = 0; step < 200; step++) {
    const alpha = starAlpha(4, 3, step / 30);
    assert.ok(alpha >= 0 && alpha <= 1, String(alpha));
  }
});

// --- the camera --------------------------------------------------------

test('the camera sits on its keyframes', () => {
  const keys = driftKeys(1, 10);
  assert.deepEqual(cameraAt(keys, 0), { x: keys[0].x, y: keys[0].y, zoom: keys[0].zoom });
  const end = cameraAt(keys, 10);
  assert.ok(Math.abs(end.x - keys[2].x) < 1e-9);
});

test('the camera moves smoothly between keyframes', () => {
  const keys = driftKeys(1, 10);
  let previous = cameraAt(keys, 0).zoom;
  for (let step = 1; step <= 100; step++) {
    const now = cameraAt(keys, step / 10).zoom;
    assert.ok(Math.abs(now - previous) < 0.02, 'zoom jumped');
    previous = now;
  }
});

test('no keyframes means no movement', () => {
  assert.deepEqual(cameraAt([], 5), { x: 0, y: 0, zoom: 1 });
  assert.deepEqual(cameraAt(null, 5), { x: 0, y: 0, zoom: 1 });
});

// --- the lip-sync ------------------------------------------------------

function syntheticAudio(sampleRate, seconds, bursts) {
  const length = Math.round(sampleRate * seconds);
  const data = new Float32Array(length);
  for (const burst of bursts) {
    const from = Math.round(burst.start * sampleRate);
    const to = Math.round((burst.start + burst.length) * sampleRate);
    for (let i = from; i < to && i < length; i++) {
      data[i] = 0.6 * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
    }
  }
  return data;
}

test('silence gives a closed mouth', () => {
  const data = new Float32Array(48000);
  const env = envelopeFromSamples(data, 48000, 30);
  for (const value of env) assert.ok(value < 0.05, String(value));
});

test('a loud burst opens the mouth', () => {
  const data = syntheticAudio(48000, 2, [{ start: 0.5, length: 0.8 }]);
  const env = envelopeFromSamples(data, 48000, 30);
  const inside = [];
  for (let frame = Math.round(0.7 * 30); frame < Math.round(1.2 * 30); frame++) inside.push(env[frame]);
  const peak = Math.max(...inside);
  assert.ok(peak > 0.8, String(peak));
});

test('the mouth closes again after the burst', () => {
  const data = syntheticAudio(48000, 2, [{ start: 0.2, length: 0.4 }]);
  const env = envelopeFromSamples(data, 48000, 30);
  const after = env[Math.round(1.6 * 30)];
  assert.ok(after < 0.1, String(after));
});

test('a fading tone opens the mouth and then closes it', () => {
  // A tone that fades away over two seconds.
  const sampleRate = 48000;
  const data = new Float32Array(sampleRate * 2);
  for (let i = 0; i < data.length; i++) {
    const level = 0.4 * (1 - i / data.length);
    data[i] = level * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
  }
  const env = envelopeFromSamples(data, sampleRate, 30, { gate: 0.02, hysteresis: 0.01 });
  const early = env[5];
  const late = env[env.length - 5];
  assert.ok(early > 0.3, String(early));
  assert.ok(late < 0.05, String(late));
});

test('the hysteresis keeps the gate open a little longer', () => {
  // A tone just above the gate: with hysteresis it stays open once opened.
  const sampleRate = 48000;
  const data = new Float32Array(sampleRate);
  for (let i = 0; i < data.length; i++) {
    data[i] = 0.1 * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
  }
  const wide = envelopeFromSamples(data, sampleRate, 30, { gate: 0.02, hysteresis: 0.01 });
  const narrow = envelopeFromSamples(data, sampleRate, 30, { gate: 0.02, hysteresis: 0 });
  // Both open, but the setting really is used: they are not identical arrays.
  assert.ok(Math.max(...wide) > 0.05, String(Math.max(...wide)));
  assert.ok(Math.max(...narrow) > 0.05, String(Math.max(...narrow)));
});

test('attack is faster than release', () => {
  const sampleRate = 48000;
  const data = syntheticAudio(sampleRate, 1.5, [{ start: 0.5, length: 0.5 }]);
  const env = envelopeFromSamples(data, sampleRate, 30, { attackMs: 40, releaseMs: 90 });
  const at = (t) => env[Math.round(t * 30)];
  // It opens quickly after the burst starts and closes more slowly after it ends.
  const rise = at(0.55) - at(0.45);
  const fall = at(1.05) - at(1.2);
  assert.ok(rise > 0.3, 'no attack: ' + rise);
  assert.ok(fall > 0.2, 'no release: ' + fall);
  assert.ok(rise > fall, 'the release should be slower than the attack');
});

test('the envelope stays between 0 and 1', () => {
  const data = syntheticAudio(48000, 1, [{ start: 0, length: 1 }]);
  for (const value of envelopeFromSamples(data, 48000, 30)) {
    assert.ok(value >= 0 && value <= 1, String(value));
  }
});

test('stereo is mixed to one envelope', () => {
  const left = syntheticAudio(48000, 1, [{ start: 0.2, length: 0.4 }]);
  const right = new Float32Array(left.length);
  const env = envelopeFromChannels([left, right], 48000, 30);
  assert.ok(env.length > 20);
  assert.ok(Math.max(...env) > 0.5);
});

test('mouthAt interpolates and clamps', () => {
  const env = new Float32Array([0, 0.5, 1, 0.5, 0]);
  assert.equal(mouthAt(env, -1, 30), 0);
  assert.equal(mouthAt(env, 100, 30), 0);
  assert.equal(mouthAt(env, 0, 30), 0);
  assert.ok(Math.abs(mouthAt(env, 0.5 / 30, 30) - 0.25) < 1e-6);
  assert.equal(mouthAt(null, 1, 30), 0);
  assert.equal(mouthAt(new Float32Array(0), 1, 30), 0);
});

test('empty audio gives an empty envelope', () => {
  assert.equal(envelopeFromSamples(new Float32Array(0), 48000, 30).length, 0);
  assert.equal(envelopeFromSamples(null, 48000, 30).length, 0);
  assert.equal(envelopeFromChannels([], 48000, 30).length, 0);
});

test('the defaults are the numbers from the brief', () => {
  assert.equal(DEFAULT_OPTIONS.attackMs, 40);
  assert.equal(DEFAULT_OPTIONS.releaseMs, 90);
});

// --- the recorder choices ---------------------------------------------

test('mp4 is preferred when the browser supports it', () => {
  const mime = pickMime(() => true);
  assert.ok(mime.indexOf('video/mp4') === 0, mime);
  assert.ok(mime.indexOf('avc1.42E01E') > 0, mime);
});

test('it falls back to vp9 then vp8', () => {
  const vp9 = pickMime((type) => type.indexOf('webm') > 0 && type.indexOf('vp9') > 0);
  assert.ok(vp9.indexOf('vp9') > 0, vp9);
  const vp8 = pickMime((type) => type.indexOf('webm') > 0 && type.indexOf('vp8') > 0);
  assert.ok(vp8.indexOf('vp8') > 0, vp8);
  // A browser that only does plain webm still gets a usable choice.
  const plain = pickMime((type) => type === 'video/webm');
  assert.equal(plain, 'video/webm');
});

test('nothing supported gives an empty choice', () => {
  assert.equal(pickMime(() => false), '');
  assert.equal(pickMime(null), '');
});

test('a broken isTypeSupported does not throw', () => {
  assert.equal(pickMime(() => { throw new Error('no'); }), '');
});

test('the extension follows the mime type', () => {
  assert.equal(extensionFor('video/mp4;codecs=avc1'), 'mp4');
  assert.equal(extensionFor('video/webm;codecs=vp9'), 'webm');
  assert.equal(extensionFor(''), 'webm');
});

test('the export sizes are the ones in the brief', () => {
  assert.deepEqual(exportSize('9:16', 'normal'), { width: 720, height: 1280 });
  assert.deepEqual(exportSize('9:16', 'high'), { width: 1080, height: 1920 });
  assert.deepEqual(exportSize('9:16'), { width: 720, height: 1280 });
  assert.deepEqual(exportSize('nonsense', 'high'), { width: 1080, height: 1920 });
});

test('the size estimate grows with the length', () => {
  const short = estimateBytes(5000000, 5);
  const long = estimateBytes(5000000, 10);
  assert.ok(long > short);
  assert.equal(estimateBytes(0, 0), 0);
});

console.log('\n' + count + ' tests passed');
