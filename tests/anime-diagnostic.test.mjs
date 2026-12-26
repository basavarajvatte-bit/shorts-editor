import test from 'node:test';
import assert from 'node:assert';
import { buildDiagnostic, createPlaybackGate } from '../js/anime/dialogue/diagnostic.js';

test('the diagnostic report has every field the user needs to send back', () => {
  const text = buildDiagnostic({
    time: '2026-12-26T00:00:00Z', page: 'voice-test.html', userAgent: 'TestAgent/1.0', viewport: '360x800',
    online: true, engineReady: true, lastAction: 'Hindi', lastResult: 'PASS — Hindi',
    sampleRate: 22050, duration: 3.84, samples: 84601, peak: 0.997, error: 'none',
  });
  for (const piece of ['voice-test.html', 'TestAgent/1.0', '360x800', 'online: true', 'voice engine: ready', 'sample rate: 22050 Hz', 'duration: 3.84 s', 'samples: 84601', 'peak: 0.997', 'error: none']) {
    assert.ok(text.includes(piece), 'missing: ' + piece);
  }
});

test('an empty diagnostic still produces a readable report', () => {
  const text = buildDiagnostic();
  assert.ok(text.includes('voice engine: not loaded'));
  assert.ok(text.includes('error: none'));
  assert.ok(text.includes('duration: n/a'));
});

test('the playback gate stops the previous sound before starting a new one', () => {
  const gate = createPlaybackGate();
  let stopped = 0;
  gate.start(() => { stopped += 1; });
  assert.equal(gate.active, true);
  gate.start(() => { stopped += 1; });
  assert.equal(stopped, 1, 'the first sound was not stopped');
  gate.stop();
  assert.equal(stopped, 2);
  assert.equal(gate.active, false);
  gate.stop();
  assert.equal(stopped, 2, 'stop twice should not throw or double count');
});

test('a stop callback that throws does not break the gate', () => {
  const gate = createPlaybackGate();
  gate.start(() => { throw new Error('boom'); });
  assert.doesNotThrow(() => gate.stop());
  assert.equal(gate.active, false);
});
