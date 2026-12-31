// tests/anime-asset-registry.test.mjs - asset availability with evidence
// (Anime Studio 2.0 Phase 2, task 6).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_STATUSES, blankAsset, validateAsset, createAssetRegistry, addAsset, assetOf, assetStatus,
  availableIds, unavailableAssets, countByStatus, registryFromManifest,
} from '../js/anime/asset-registry.js';

test('a blank asset is missing, which is the honest default', () => {
  const asset = blankAsset({ id: 'a1' });
  assert.equal(asset.status, 'missing');
  assert.equal(validateAsset(asset).ok, true);
});

test('an available character needs its identity hash as evidence', () => {
  const good = { id: 'char:A', kind: 'character', status: 'available', version: 1, evidence: { identityHash: 'abc' } };
  assert.equal(validateAsset(good).ok, true);
  const noEvidence = { ...good, evidence: {} };
  assert.equal(validateAsset(noEvidence).ok, false);
  const wrongEvidence = { ...good, evidence: { width: 10 } };
  assert.equal(validateAsset(wrongEvidence).ok, false);
});

test('an available audio asset needs its duration as evidence', () => {
  assert.equal(validateAsset({ id: 'a', kind: 'audio', status: 'available', version: 1, evidence: { duration: 2 } }).ok, true);
  assert.equal(validateAsset({ id: 'a', kind: 'audio', status: 'available', version: 1, evidence: {} }).ok, false);
});

test('invalid and unsupported need a reason', () => {
  assert.equal(validateAsset({ id: 'a', kind: 'image', status: 'invalid', version: 1, evidence: { reason: 'zero bytes' } }).ok, true);
  assert.equal(validateAsset({ id: 'a', kind: 'image', status: 'invalid', version: 1, evidence: {} }).ok, false);
  assert.equal(validateAsset({ id: 'a', kind: 'video', status: 'unsupported', version: 1, evidence: { reason: 'no video layer' } }).ok, true);
});

test('reference-only is only for a reference picture, never for a rig', () => {
  assert.equal(validateAsset({ id: 'r', kind: 'reference', status: 'reference-only', version: 1 }).ok, true);
  assert.equal(validateAsset({ id: 'r', kind: 'character', status: 'reference-only', version: 1 }).ok, false);
  assert.equal(validateAsset({ id: 'r', kind: 'character', status: 'reference-only', version: 1, evidence: { referenceOnly: true } }).ok, true);
});

test('generation-required and missing need no extra evidence', () => {
  assert.equal(validateAsset({ id: 'g', kind: 'background', status: 'generation-required', version: 1 }).ok, true);
  assert.equal(validateAsset({ id: 'm', kind: 'prop', status: 'missing', version: 1 }).ok, true);
});

test('an unknown status or kind is refused', () => {
  assert.equal(validateAsset({ id: 'a', kind: 'prop', status: 'maybe', version: 1 }).ok, false);
  assert.equal(validateAsset({ id: 'a', kind: 'rocket', status: 'missing', version: 1 }).ok, false);
  assert.equal(ASSET_STATUSES.length, 6);
});

test('adding an asset returns a new registry and refuses a bad one', () => {
  const empty = createAssetRegistry();
  const added = addAsset(empty, { id: 'char:A', kind: 'character', status: 'available', version: 1, evidence: { identityHash: 'h' } });
  assert.equal(added.ok, true);
  assert.equal(empty.assets.length, 0);
  assert.equal(added.registry.assets.length, 1);
  const bad = addAsset(added.registry, { id: 'x', kind: 'character', status: 'available', version: 1, evidence: {} });
  assert.equal(bad.ok, false);
  assert.equal(bad.registry, added.registry);
});

test('an asset nobody listed is missing, not assumed', () => {
  const registry = createAssetRegistry([]);
  assert.equal(assetStatus(registry, 'never-seen'), 'missing');
  assert.equal(assetOf(registry, 'never-seen'), null);
});

test('availableIds is what the shot graph may use; the rest is reported', () => {
  const registry = createAssetRegistry([
    { id: 'char:A', kind: 'character', status: 'available', version: 1, evidence: { identityHash: 'h' } },
    { id: 'bg1', kind: 'background', status: 'generation-required', version: 1 },
    { id: 'ref1', kind: 'reference', status: 'reference-only', version: 1 },
  ]);
  assert.deepEqual(availableIds(registry), ['char:A']);
  assert.deepEqual(unavailableAssets(registry).map((a) => a.id), ['bg1', 'ref1']);
  assert.deepEqual(countByStatus(registry), {
    available: 1, missing: 0, invalid: 0, 'reference-only': 1, 'generation-required': 1, unsupported: 0,
  });
});

test('a manifest turns into a registry: characters with a hash are available, others missing', () => {
  const manifest = {
    characters: [
      { id: 'A', name: 'Amit', identityHash: 'hash-a' },
      { id: 'B', name: 'Riya', identityHash: null },
    ],
    assets: [
      { id: 'bg-1', kind: 'background', version: 2 },
      { id: 'bg-2', kind: 'background', version: 1, status: 'reference-only', evidence: { referenceOnly: true } },
    ],
  };
  const registry = registryFromManifest(manifest);
  assert.equal(assetStatus(registry, 'char:A'), 'available');
  assert.equal(assetStatus(registry, 'char:B'), 'missing');
  assert.equal(assetStatus(registry, 'bg-1'), 'missing');
  assert.equal(assetStatus(registry, 'bg-2'), 'reference-only');
  assert.deepEqual(availableIds(registry), ['char:A']);
});

test('a manifest asset that breaks the rules becomes invalid with the reason, never dropped', () => {
  const manifest = { characters: [], assets: [{ id: 'bg-1', kind: 'background', version: 1, status: 'available', evidence: {} }] };
  const registry = registryFromManifest(manifest);
  const asset = assetOf(registry, 'bg-1');
  assert.equal(asset.status, 'invalid');
  assert.match(asset.evidence.reason, /evidence/);
});
