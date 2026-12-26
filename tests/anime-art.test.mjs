import test from 'node:test';
import assert from 'node:assert';
import { formatOf, validateAssetMeta, createAssetStore, sortLayers, layersFor, ASSET_LIMITS, ASSET_KINDS } from '../js/anime/art/assets.js';
import { defaultRegistry, createProviderRegistry, PROVIDER_KINDS } from '../js/anime/art/provider.js';
import { FACE_EXPRESSIONS } from '../js/anime/art/face.js';
import { HAIR_STYLES, CHARACTER_VIEWS } from '../js/anime/art/character.js';
import { BACKGROUND_VARIANTS } from '../js/anime/art/background.js';

test('the format reader knows png, webp and svg', () => {
  assert.equal(formatOf('hero.png'), 'png');
  assert.equal(formatOf('bg.webp?v=2'), 'webp');
  assert.equal(formatOf('logo.svg'), 'svg');
  assert.equal(formatOf('image/webp'), 'webp');
  assert.equal(formatOf('hero.jpg'), '');
  assert.equal(formatOf(''), '');
});

test('a good asset passes and a bad one is refused', () => {
  assert.equal(validateAssetMeta({ id: 'hero', src: 'hero.png', width: 512, height: 512, bytes: 20000 }).ok, true);
  assert.equal(validateAssetMeta({ id: 'hero', src: 'hero.jpg' }).ok, false);
  assert.equal(validateAssetMeta({ id: 'hero', src: 'hero.png', kind: 'nonsense' }).ok, false);
  assert.equal(validateAssetMeta({ src: 'hero.png' }).ok, false);
  assert.equal(validateAssetMeta(null).ok, false);
});

test('an asset that is too big for a phone is refused', () => {
  const huge = validateAssetMeta({ id: 'big', src: 'big.png', width: 9000, height: 9000 });
  assert.equal(huge.ok, false);
  const heavy = validateAssetMeta({ id: 'heavy', src: 'heavy.png', bytes: ASSET_LIMITS.maxBytes + 1 });
  assert.equal(heavy.ok, false);
});

test('the store keeps metadata, layers and totals', () => {
  const store = createAssetStore();
  const result = store.register({
    id: 'hero-face', src: 'hero-face.png', kind: 'face', width: 256, height: 256, bytes: 1000,
    layers: ['eyes', 'brows', 'mouth'], character: 'hero', transparent: true,
  });
  assert.equal(result.ok, true);
  assert.equal(store.get('hero-face').format, 'png');
  assert.deepEqual(store.get('hero-face').layers, ['eyes', 'brows', 'mouth']);
  assert.equal(store.totalBytes, 1000);
  assert.equal(store.list('face').length, 1);
  assert.equal(store.list('background').length, 0);
  assert.equal(layersFor(store, 'hero').length, 1);
  store.remove('hero-face');
  assert.equal(store.size, 0);
  assert.equal(store.totalBytes, 0);
});

test('the store refuses invalid assets and keeps the old one', () => {
  const store = createAssetStore();
  store.register({ id: 'a', src: 'a.png', bytes: 10 });
  const bad = store.register({ id: 'a', src: 'a.jpg' });
  assert.equal(bad.ok, false);
  assert.equal(store.get('a').src, 'a.png');
});

test('layers are sorted by z, front last', () => {
  const sorted = sortLayers([{ id: 'c', z: 2 }, { id: 'a', z: 0 }, { id: 'b', z: 1 }, null]);
  assert.deepEqual(sorted.map((l) => l.id), ['a', 'b', 'c']);
});

test('every asset kind and every expression list is a real list', () => {
  assert.ok(ASSET_KINDS.includes('character'));
  assert.ok(FACE_EXPRESSIONS.includes('happy'));
  assert.ok(FACE_EXPRESSIONS.includes('crying'));
  assert.ok(HAIR_STYLES.includes('long'));
  assert.ok(CHARACTER_VIEWS.includes('three-quarter'));
  assert.ok(BACKGROUND_VARIANTS.includes('sunset'));
  assert.ok(BACKGROUND_VARIANTS.includes('rainy'));
});

test('only the procedural provider is available, and no model is claimed', () => {
  const registry = defaultRegistry();
  const available = registry.available();
  assert.equal(available.length, 1);
  assert.equal(available[0].id, 'procedural');
  assert.equal(registry.get('local-model').available, false);
  assert.equal(registry.get('remote-api').available, false);
  assert.equal(registry.get('local-model').needsKey, false);
  assert.equal(registry.get('remote-api').needsKey, true);
});

test('asking an unavailable provider throws a clear error', async () => {
  const registry = defaultRegistry();
  await assert.rejects(registry.generate('local-model', 'a girl'), /not available/i);
  await assert.rejects(registry.generate('nope', 'a girl'), /no image provider/i);
  await assert.rejects(registry.generate('procedural', 'a girl'), /cannot generate images/i);
});

test('a custom provider can be added and used', async () => {
  const registry = createProviderRegistry();
  registry.add({ id: 'test-model', name: 'Test model', kind: 'local-model', available: true, needsKey: false, offline: true, note: 'test', generate: async (p) => ({ ok: true, prompt: p }) });
  const result = await registry.generate('test-model', 'a cat');
  assert.equal(result.ok, true);
  assert.throws(() => registry.add({ id: 'x', kind: 'nonsense' }), /unknown provider kind/i);
  assert.ok(PROVIDER_KINDS.includes('remote-api'));
});
