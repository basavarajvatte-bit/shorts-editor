// tests/anime-last-promise.test.mjs - the Aarav-Meera demonstration plan and
// its link to the Character Library (Phase 3, task 8).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAST_PROMISE_PLAN, lastPromisePlan, LAST_PROMISE_TITLE } from '../js/anime/last-promise.js';
import { validateProduction, SUPPORTED_EXPRESSIONS } from '../js/anime/production-format.js';
import { productionFromPlan, productionReport } from '../js/anime/production.js';
import { createCharacterProfile, INITIAL_PROFILES } from '../js/anime/character-profile.js';
import { checkContinuity } from '../js/anime/character-continuity.js';
import { specFromPlan } from '../js/anime/production.js';
import { validateShotSpec } from '../js/anime/shot-spec.js';

const profiles = () => INITIAL_PROFILES.map((spec, i) => createCharacterProfile(spec, { now: 1 + i }));

test('the demo plan is a valid production plan', () => {
  const result = validateProduction(LAST_PROMISE_PLAN);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.duration, 12);
  assert.equal(LAST_PROMISE_PLAN.title, LAST_PROMISE_TITLE);
});

test('the plan has at least two shots and both characters are used in several of them', () => {
  const shots = LAST_PROMISE_PLAN.scenes.flatMap((scene) => scene.shots);
  assert.ok(shots.length >= 2);
  const aaravShots = shots.filter((shot) => shot.characters.some((c) => c.characterId === 'aarav'));
  const meeraShots = shots.filter((shot) => shot.characters.some((c) => c.characterId === 'meera'));
  assert.ok(aaravShots.length >= 2);
  assert.ok(meeraShots.length >= 2);
});

test('the characters are the library ids and the expressions change between shots', () => {
  assert.deepEqual(LAST_PROMISE_PLAN.characters.map((c) => c.id), ['aarav', 'meera']);
  assert.deepEqual(LAST_PROMISE_PLAN.characters.map((c) => c.name), ['Aarav', 'Meera']);
  const expressions = new Set();
  for (const scene of LAST_PROMISE_PLAN.scenes) {
    for (const shot of scene.shots) {
      for (const track of shot.characters) {
        assert.ok(SUPPORTED_EXPRESSIONS.includes(track.expression), track.expression);
        expressions.add(track.expression);
      }
    }
  }
  assert.ok(expressions.size >= 3, 'the story uses several expressions: ' + Array.from(expressions).join(', '));
  assert.ok(expressions.has('sad') && expressions.has('happy'));
});

test('the plan turns into a valid shot specification', () => {
  const spec = specFromPlan(LAST_PROMISE_PLAN, { title: LAST_PROMISE_TITLE });
  assert.equal(spec.ok, true, JSON.stringify(spec.errors));
  assert.equal(validateShotSpec(spec.spec).ok, true);
});

test('with the library profiles, the manifest locks the profile identity for both characters', () => {
  const list = profiles();
  const built = productionFromPlan(LAST_PROMISE_PLAN, { title: LAST_PROMISE_TITLE, profiles: list });
  assert.equal(built.ok, true, JSON.stringify(built.errors));
  const manifest = built.production.manifest;
  const aarav = manifest.characters.find((c) => c.id === 'aarav');
  const meera = manifest.characters.find((c) => c.id === 'meera');
  assert.equal(aarav.identityHash, list[0].identityHash);
  assert.equal(meera.identityHash, list[1].identityHash);
  assert.equal(aarav.identityVersion, 1);
  assert.equal(aarav.library, true);
  assert.equal(meera.library, true);
  // every shot of the graph is drawn with the same hashes
  for (const shot of built.production.graph.shots) {
    for (const track of shot.deterministic.characters) {
      const profile = list.find((p) => p.id === track.characterId);
      assert.equal(track.identityHash, profile.identityHash);
    }
  }
  assert.equal(productionReport(built.production).readyShots, 4);
});

test('a reference image on the profile becomes a manifest asset and passes the continuity check', () => {
  const list = profiles();
  list[0] = { ...list[0], referenceImageIds: ['ref:aarav:1'], assetStatus: 'available' };
  const referenceAssets = { 'ref:aarav:1': { hash: 'abc', size: 1234, mime: 'image/png', status: 'available' } };
  const built = productionFromPlan(LAST_PROMISE_PLAN, { title: LAST_PROMISE_TITLE, profiles: list, referenceAssets });
  assert.equal(built.ok, true, JSON.stringify(built.errors));
  const manifest = built.production.manifest;
  assert.equal(manifest.characters.find((c) => c.id === 'aarav').reference, 'ref:aarav:1');
  assert.ok(manifest.assets.some((asset) => asset.id === 'ref:aarav:1' && asset.kind === 'reference'));
  const continuity = checkContinuity({ manifest, graph: built.production.graph, profiles: list, assets: built.production.assets });
  assert.equal(continuity.ok, true, JSON.stringify(continuity.errors));
  assert.equal(continuity.visual.status, 'NOT_CHECKED');
});

test('a plan-only run (no library) still works: the characters get the default identity', () => {
  const built = productionFromPlan(lastPromisePlan(), { title: LAST_PROMISE_TITLE });
  assert.equal(built.ok, true, JSON.stringify(built.errors));
  assert.ok(built.production.manifest.characters.every((c) => c.identityHash && c.library === undefined));
});

test('a changed profile identity is caught by the continuity check', () => {
  const list = profiles();
  const built = productionFromPlan(LAST_PROMISE_PLAN, { title: LAST_PROMISE_TITLE, profiles: list });
  const changed = list.map((p) => (p.id === 'meera' ? { ...p, identityHash: 'changed', identityVersion: 2 } : p));
  const continuity = checkContinuity({ manifest: built.production.manifest, graph: built.production.graph, profiles: changed, assets: built.production.assets });
  assert.equal(continuity.ok, false);
  assert.ok(continuity.errors.some((e) => /meera/.test(e)));
});

test('the plan is a fresh copy each time', () => {
  const a = lastPromisePlan();
  a.scenes[0].shots[0].duration = 99;
  assert.equal(lastPromisePlan().scenes[0].shots[0].duration, 3);
});
