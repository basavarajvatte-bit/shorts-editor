// tests/anime-character-continuity.test.mjs - the character identity check
// across the manifest and the shots (Phase 3, task 7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkContinuity, continuitySummary } from '../js/anime/character-continuity.js';
import { createCharacterProfile, INITIAL_PROFILES, updateCharacterProfile } from '../js/anime/character-profile.js';
import { createAssetRegistry } from '../js/anime/asset-registry.js';
import { productionFromPlan } from '../js/anime/production.js';
import { lastPromisePlan } from '../js/anime/last-promise.js';

const aarav = () => createCharacterProfile(INITIAL_PROFILES[0], { now: 1 });
const meera = () => createCharacterProfile(INITIAL_PROFILES[1], { now: 1 });

// A small production from the demo plan with the two profiles in the library.
function build(profiles = [aarav(), meera()]) {
  const result = productionFromPlan(lastPromisePlan(), { title: 'The Last Promise', profiles });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return result.production;
}

test('a production whose characters match the library passes the check', () => {
  const production = build();
  const result = checkContinuity({ manifest: production.manifest, graph: production.graph, profiles: [aarav(), meera()], assets: production.assets });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.metadata.consistent, true);
  assert.equal(result.metadata.characters, 2);
});

test('visual identity is reported separately and is NOT_CHECKED', () => {
  const production = build();
  const result = checkContinuity({ manifest: production.manifest, graph: production.graph, profiles: [aarav(), meera()], assets: production.assets });
  assert.equal(result.visual.status, 'NOT_CHECKED');
  assert.match(result.visual.reason, /vision|face/i);
  assert.match(continuitySummary(result), /visual identity: NOT_CHECKED/);
});

test('a character whose identity hash changed is reported', () => {
  const production = build();
  const changed = updateCharacterProfile(aarav(), { appearance: { hair: 'silver hair' } }, { now: 2 }).profile;
  const result = checkContinuity({ manifest: production.manifest, graph: production.graph, profiles: [changed, meera()], assets: production.assets });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /identity hash does not match/.test(e)));
});

test('a character whose identity version changed is reported', () => {
  const production = build();
  const bumped = { ...aarav(), identityVersion: 2 };
  const result = checkContinuity({ manifest: production.manifest, graph: production.graph, profiles: [bumped, meera()], assets: production.assets });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /identity version changed/.test(e)));
});

test('a library character with no profile is reported as missing character data', () => {
  const production = build();
  const result = checkContinuity({ manifest: production.manifest, graph: production.graph, profiles: [meera()], assets: production.assets });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /aarav/.test(e) && /missing/.test(e)));
});

test('an unknown character id marked as a library character is reported', () => {
  const manifest = { characters: [{ id: 'ghost', name: 'Ghost', identityHash: 'abc123', library: true }] };
  const result = checkContinuity({ manifest, graph: { shots: [] }, profiles: [aarav()] });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /Unknown character id/.test(e)));
});

test('a plan-only character (not in the library) is a note, not an error', () => {
  const manifest = { characters: [{ id: 'CHAR_GABBAR', name: 'Jai', identityHash: 'x' }] };
  const result = checkContinuity({ manifest, graph: { shots: [] }, profiles: [] });
  assert.equal(result.ok, true, 'a plan-only character still runs');
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /not in the Character Library/);
});

test('duplicate character ids in the manifest are reported', () => {
  const manifest = { characters: [{ id: 'aarav', name: 'Aarav' }, { id: 'aarav', name: 'Aarav again' }] };
  const result = checkContinuity({ manifest, graph: { shots: [] }, profiles: [aarav()] });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /Duplicate character id/.test(e)));
});

test('a missing or invalid reference asset is reported', () => {
  const profile = aarav();
  const withRef = { ...profile, referenceImageIds: ['ref:aarav:1'], assetStatus: 'available' };
  const production = build([withRef, meera()]);
  // the asset is in the manifest but the registry says missing
  const missingRegistry = createAssetRegistry([{ id: 'ref:aarav:1', kind: 'reference', status: 'missing', version: 1 }]);
  const missing = checkContinuity({ manifest: production.manifest, graph: production.graph, profiles: [withRef, meera()], assets: missingRegistry });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((e) => /reference asset "ref:aarav:1" is missing/.test(e)));
  const invalidRegistry = createAssetRegistry([{ id: 'ref:aarav:1', kind: 'reference', status: 'invalid', version: 1, evidence: { reason: 'bytes changed' } }]);
  const invalid = checkContinuity({ manifest: production.manifest, graph: production.graph, profiles: [withRef, meera()], assets: invalidRegistry });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.some((e) => /is invalid/.test(e)));
});

test('a profile that says available but has no image id is reported', () => {
  const broken = { ...aarav(), assetStatus: 'available', referenceImageIds: [] };
  const production = build([broken, meera()]);
  const result = checkContinuity({ manifest: production.manifest, graph: production.graph, profiles: [broken, meera()], assets: production.assets });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /no reference image id/.test(e)));
});

test('a shot that names a character not in the manifest is reported', () => {
  const production = build();
  const graph = JSON.parse(JSON.stringify(production.graph));
  graph.shots[0].deterministic.characters[0].characterId = 'stranger';
  const result = checkContinuity({ manifest: production.manifest, graph, profiles: [aarav(), meera()], assets: production.assets });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /stranger/.test(e)));
});

test('a shot drawn with another identity hash is reported', () => {
  const production = build();
  const graph = JSON.parse(JSON.stringify(production.graph));
  graph.shots[0].deterministic.characters[0].identityHash = 'someone-else';
  const result = checkContinuity({ manifest: production.manifest, graph, profiles: [aarav(), meera()], assets: production.assets });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /different identity hash/.test(e)));
});

test('every shot of the demo uses the same two character ids', () => {
  const production = build();
  const ids = new Set();
  for (const shot of production.graph.shots) {
    for (const track of shot.deterministic.characters) ids.add(track.characterId);
  }
  assert.deepEqual(Array.from(ids).sort(), ['aarav', 'meera']);
  assert.equal(production.graph.shots.length, 4);
});
