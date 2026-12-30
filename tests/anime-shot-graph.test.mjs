// tests/anime-shot-graph.test.mjs - the shot graph and the Always-Renderable
// Shot (ARS) contract: two independent tracks per shot, explicit states.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARS_VERSION, deterministicTrack, generativeTrack, shotNode, shotStatus, canRender, trackStatus,
  createShotGraph, validateShotGraph, graphEdges, graphStatus, shotAssets,
} from '../js/anime/shot-graph.js';

const assets = ['asset-bg-1', 'asset-char-1', 'asset-gen-1'];

const det = (overrides = {}) => deterministicTrack(Object.assign({
  background: { environment: 'village' },
  characters: [{ characterId: 'CHAR_A', identityHash: 'hash-a', pose: 'standing_neutral', expression: 'happy' }],
}, overrides));

const gen = (overrides = {}) => generativeTrack(Object.assign({
  assets: [{ assetId: 'asset-gen-1', kind: 'image', model: 'sd-anime', seed: 42, prompt: 'village', provenance: 'comfyui' }],
}, overrides));

test('a full deterministic track is ready', () => {
  const status = trackStatus(det(), assets);
  assert.equal(status.state, 'ready', JSON.stringify(status.missing));
});

test('a deterministic track with no background or characters is missing', () => {
  const status = trackStatus(deterministicTrack(), assets);
  assert.equal(status.state, 'missing');
});

test('a character without a locked identity makes the track partial, not ready', () => {
  const track = det({ characters: [{ characterId: 'CHAR_A', pose: 'standing_neutral' }] });
  const status = trackStatus(track, assets);
  assert.equal(status.state, 'partial');
  assert.ok(status.missing.some((m) => /identity hash/.test(m)));
});

test('a background asset that is not in the asset table makes the track partial', () => {
  const status = trackStatus(det({ background: { environment: 'village', assetId: 'asset-nope' } }), assets);
  assert.equal(status.state, 'partial');
  assert.ok(status.missing.some((m) => /asset-nope/.test(m)));
});

test('a missing track is reported as not used, not as an error', () => {
  assert.equal(trackStatus(null, assets).state, 'not-used');
  assert.equal(trackStatus(undefined, assets).state, 'not-used');
});

test('a generative track with no assets is missing', () => {
  assert.equal(trackStatus(generativeTrack(), assets).state, 'missing');
});

test('a generative track needs an asset that exists, a model and a seed', () => {
  assert.equal(trackStatus(gen(), assets).state, 'ready');
  const unknown = gen({ assets: [{ assetId: 'asset-nope', kind: 'image', model: 'm', seed: 1 }] });
  assert.equal(trackStatus(unknown, assets).state, 'partial');
  const noModel = gen({ assets: [{ assetId: 'asset-gen-1', kind: 'image', seed: 1 }] });
  assert.equal(trackStatus(noModel, assets).state, 'partial');
  const noSeed = gen({ assets: [{ assetId: 'asset-gen-1', kind: 'image', model: 'm' }] });
  assert.equal(trackStatus(noSeed, assets).state, 'partial');
});

test('a still image in the generative track says it is reference only', () => {
  const status = trackStatus(gen(), assets);
  assert.ok(status.notes.some((n) => /reference only/.test(n)));
  assert.ok(status.notes.some((n) => /cannot be rigged/.test(n)));
});

test('a shot with a ready deterministic track is ready and renderable', () => {
  const node = shotNode({ id: 'S1A', order: 0, duration: 3, deterministic: det(), generative: gen() });
  const status = shotStatus(node, assets);
  assert.equal(status.state, 'ready');
  assert.equal(status.renderTrack, 'deterministic');
  const check = canRender(node, assets);
  assert.equal(check.ok, true);
  assert.equal(check.track, 'deterministic');
});

test('a shot with only a generative track is generative-only, not renderable today', () => {
  const node = shotNode({ id: 'S1A', order: 0, duration: 3, generative: gen() });
  const status = shotStatus(node, assets);
  assert.equal(status.state, 'generative-only');
  assert.equal(status.renderTrack, 'generative');
  assert.equal(canRender(node, assets).ok, false);
});

test('a shot with no usable track is blocked and says why', () => {
  const node = shotNode({ id: 'S1A', order: 0, duration: 3, deterministic: det({ characters: [] }) });
  const status = shotStatus(node, assets);
  assert.equal(status.state, 'blocked');
  assert.equal(status.renderTrack, null);
  assert.ok(status.reasons.length > 0);
});

test('a shot without an id or a duration is blocked', () => {
  assert.equal(shotStatus(shotNode({ duration: 3, deterministic: det() }), assets).state, 'blocked');
  assert.equal(shotStatus(shotNode({ id: 'S1A', duration: 0, deterministic: det() }), assets).state, 'blocked');
});

test('shotAssets collects references from both tracks', () => {
  const node = shotNode({
    id: 'S1A', duration: 3,
    deterministic: det({ background: { environment: 'village', assetId: 'asset-bg-1' } }),
    generative: gen(),
  });
  assert.deepEqual(shotAssets(node).sort(), ['asset-bg-1', 'asset-gen-1']);
});

const graph = () => createShotGraph([
  { id: 'S1A', order: 0, duration: 3, deterministic: det() },
  { id: 'S1B', order: 1, duration: 2, deterministic: det(), dependsOn: ['S1A'] },
  { id: 'S2A', order: 2, duration: 4, generative: gen() },
]);

test('a graph with a valid order and dependencies is valid', () => {
  const result = validateShotGraph(graph(), assets);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(graph().version, ARS_VERSION);
});

test('duplicate shot ids and zero durations are refused', () => {
  const dup = createShotGraph([
    { id: 'S1A', duration: 3, deterministic: det() },
    { id: 'S1A', duration: 2, deterministic: det() },
  ]);
  assert.equal(validateShotGraph(dup, assets).ok, false);
  const zero = createShotGraph([{ id: 'S1A', duration: 0, deterministic: det() }]);
  assert.equal(validateShotGraph(zero, assets).ok, false);
});

test('a dependency on an unknown shot is refused', () => {
  const g = createShotGraph([{ id: 'S1A', duration: 3, deterministic: det(), dependsOn: ['S9Z'] }]);
  const result = validateShotGraph(g, assets);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /S9Z/.test(e)));
});

test('a dependency cycle is refused and shown', () => {
  const g = createShotGraph([
    { id: 'S1A', duration: 3, deterministic: det(), dependsOn: ['S1B'] },
    { id: 'S1B', duration: 3, deterministic: det(), dependsOn: ['S1A'] },
  ]);
  const result = validateShotGraph(g, assets);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /cycle/i.test(e)));
});

test('a shot depending on itself is refused', () => {
  const g = createShotGraph([{ id: 'S1A', duration: 3, deterministic: det(), dependsOn: ['S1A'] }]);
  assert.equal(validateShotGraph(g, assets).ok, false);
});

test('an asset reference that is not in the asset table is refused', () => {
  const g = createShotGraph([
    { id: 'S1A', duration: 3, deterministic: det({ background: { environment: 'village', assetId: 'asset-nope' } }) },
  ]);
  const result = validateShotGraph(g, assets);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /asset-nope/.test(e)));
  // without an asset table the reference cannot be judged, so it passes
  assert.equal(validateShotGraph(g).ok, true);
});

test('an empty or malformed graph is refused', () => {
  assert.equal(validateShotGraph(null, assets).ok, false);
  assert.equal(validateShotGraph({ version: 1, shots: [] }, assets).ok, false);
  assert.equal(validateShotGraph({ version: 99, shots: [{ id: 'S1A', duration: 1 }] }, assets).ok, false);
});

test('graph edges are the playing order plus the dependencies', () => {
  const edges = graphEdges(graph());
  assert.deepEqual(edges.filter((e) => e.kind === 'next').map((e) => e.from + '>' + e.to), ['S1A>S1B', 'S1B>S2A']);
  assert.deepEqual(edges.filter((e) => e.kind === 'depends-on').map((e) => e.from + '>' + e.to), ['S1B>S1A']);
});

test('graph status counts ready, generative-only and blocked shots', () => {
  const g = createShotGraph([
    { id: 'S1A', duration: 3, deterministic: det() },
    { id: 'S1B', duration: 2, generative: gen() },
    { id: 'S1C', duration: 1 },
  ]);
  const status = graphStatus(g, assets);
  assert.deepEqual(status.counts, { ready: 1, 'generative-only': 1, blocked: 1 });
  assert.equal(status.shots.S1A.state, 'ready');
  assert.equal(status.shots.S1B.state, 'generative-only');
  assert.equal(status.shots.S1C.state, 'blocked');
});
