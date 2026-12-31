import test from 'node:test';
import assert from 'node:assert/strict';
import {
  routeShot, buildContinuityRecord, compareContinuity, evaluateShotQuality,
  transitionShotState, buildRenderQueue, recoverableShots,
} from '../js/anime/production-intelligence.js';

test('routes a fully supported shot to deterministic renderer', () => {
  const result = routeShot({ requirements: { dialogue: true } }, { deterministic: { available: true, lipSync: true } });
  assert.equal(result.route, 'deterministic');
});
test('routes to generative only when backend is explicitly runtime verified', () => {
  const shot = { requirements: { complexMotion: true } };
  assert.equal(routeShot(shot, { generative: { available: true, backendId: 'demo', runtimeVerified: false } }).route, 'blocked');
  assert.equal(routeShot(shot, { generative: { available: true, backendId: 'demo', runtimeVerified: true } }).route, 'generative');
});
test('does not invent a backend or silently use a placeholder', () => {
  assert.equal(routeShot({ requirements: { customCharacterArt: true } }, {}).route, 'blocked');
});
test('reports unsupported deterministic requirements', () => {
  const result = routeShot({ requirements: { complexMotion: true } }, { deterministic: { available: true } });
  assert.deepEqual(result.unsupported, ['complexMotion']);
});
test('creates continuity records from manifest identity hashes', () => {
  const manifest = { characters: [{ id: 'a', identityHash: 'h1', reference: 'ref1' }], scenes: [{ shots: [{ id: 's1', characters: ['a'] }] }] };
  const result = buildContinuityRecord(manifest, 's1');
  assert.equal(result.ok, true);
  assert.equal(result.record.characters[0].identityHash, 'h1');
});
test('rejects unknown shot when building continuity record', () => {
  assert.equal(buildContinuityRecord({ characters: [], scenes: [] }, 'missing').ok, false);
});
test('detects changed character identity hash', () => {
  const result = compareContinuity({ characters: [{ characterId: 'a', identityHash: 'old' }] }, { characters: [{ characterId: 'a', identityHash: 'new' }] });
  assert.equal(result.status, 'fail');
});
test('warns when identity evidence is absent', () => {
  assert.equal(compareContinuity({ characters: [{ characterId: 'a' }] }, { characters: [{ characterId: 'a' }] }).status, 'warn');
});
test('does not claim quality pass when evidence is missing', () => {
  assert.equal(evaluateShotQuality({ render: 'pass' }).status, 'not-run');
});
test('quality gate fails when any required check fails', () => {
  assert.equal(evaluateShotQuality({ render: 'pass', identity: 'fail', continuity: 'pass', audioSync: 'pass' }).status, 'fail');
});
test('quality gate passes only with all explicit passing evidence', () => {
  assert.equal(evaluateShotQuality({ render: 'pass', identity: 'pass', continuity: 'pass', audioSync: 'pass' }).status, 'pass');
});
test('quality gate warns on non-failing warning evidence', () => {
  assert.equal(evaluateShotQuality({ render: 'pass', identity: 'warn', continuity: 'pass', audioSync: 'pass' }).status, 'warn');
});
test('rejects invalid state transitions', () => {
  assert.equal(transitionShotState('draft', 'done').ok, false);
});
test('allows retry transition after failed render', () => {
  assert.equal(transitionShotState('failed', 'ready').ok, true);
});
test('builds an explainable mixed render queue', () => {
  const result = buildRenderQueue([{ id: 'a' }, { id: 'b', requirements: { complexMotion: true } }], { deterministic: { available: true } });
  assert.equal(result.queue.length, 1);
  assert.equal(result.blocked.length, 1);
});
test('lists interrupted and failed shots for recovery', () => {
  const result = recoverableShots({ shots: { a: { status: 'failed' }, b: { status: 'done' }, c: { status: 'rendering' } } });
  assert.deepEqual(result.map((x) => x.shotId), ['a', 'c']);
});
