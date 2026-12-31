// tests/anime-character-expressions.test.mjs - the expression and pose
// vocabulary of a saved character and what the renderer really does with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_EXPRESSIONS, CHARACTER_POSES, CAPABILITY_LEVELS, EXPRESSION_CAPABILITY, POSE_CAPABILITY,
  expressionCapability, poseCapability, capabilityReport, attachCapabilities, planExpressionFor, planActionFor,
} from '../js/anime/character-expressions.js';
import { SUPPORTED_EXPRESSIONS, SUPPORTED_ACTIONS } from '../js/anime/production-format.js';
import { createCharacterProfile, INITIAL_PROFILES } from '../js/anime/character-profile.js';

test('the vocabulary is exactly the list from the brief', () => {
  assert.deepEqual(CHARACTER_EXPRESSIONS, ['neutral', 'happy', 'sad', 'angry', 'surprised', 'scared', 'crying']);
  assert.deepEqual(CHARACTER_POSES, ['standing', 'walking', 'running', 'jumping', 'sitting', 'turning', 'looking_left', 'looking_right', 'talking', 'waving']);
});

test('every expression and pose has a capability in the allowed levels', () => {
  for (const id of CHARACTER_EXPRESSIONS) assert.ok(CAPABILITY_LEVELS.includes(EXPRESSION_CAPABILITY[id].status), id);
  for (const id of CHARACTER_POSES) assert.ok(CAPABILITY_LEVELS.includes(POSE_CAPABILITY[id].status), id);
  assert.equal(expressionCapability('nope'), null);
  assert.equal(poseCapability('nope'), null);
});

test('nothing claims VISUALLY_VERIFIED: no human or vision-model check was run', () => {
  const report = capabilityReport();
  assert.equal(report.visualVerification.status, 'NOT_CHECKED');
  for (const item of report.expressions) assert.notEqual(item.status, 'VISUALLY_VERIFIED', item.id);
  for (const item of report.poses) assert.notEqual(item.status, 'VISUALLY_VERIFIED', item.id);
});

test('expressions that the pixel check showed changing the frame are VISUALLY_RENDERED', () => {
  for (const id of ['neutral', 'happy', 'sad', 'angry', 'surprised', 'scared', 'crying']) {
    assert.equal(EXPRESSION_CAPABILITY[id].status, 'VISUALLY_RENDERED', id);
  }
  assert.equal(EXPRESSION_CAPABILITY.happy.pixels, 1217);
  assert.equal(EXPRESSION_CAPABILITY.scared.planValue, 'worried');
});

test('a pose with no plan action is DATA_ONLY, never claimed as rendered', () => {
  assert.equal(POSE_CAPABILITY.jumping.status, 'DATA_ONLY');
  assert.equal(POSE_CAPABILITY.waving.status, 'DATA_ONLY');
  assert.equal(POSE_CAPABILITY.talking.status, 'DATA_ONLY');
  for (const id of ['standing', 'walking', 'running', 'sitting', 'turning', 'looking_left', 'looking_right']) {
    assert.equal(POSE_CAPABILITY[id].status, 'VISUALLY_RENDERED', id);
  }
});

test('every expression maps to an expression the production plan accepts', () => {
  for (const id of CHARACTER_EXPRESSIONS) {
    const plan = planExpressionFor(id);
    assert.ok(SUPPORTED_EXPRESSIONS.includes(plan), id + ' -> ' + plan);
  }
  assert.equal(planExpressionFor('nope'), null);
});

test('every pose either maps to a plan action or maps to nothing', () => {
  for (const id of CHARACTER_POSES) {
    const action = planActionFor(id);
    if (action !== null) assert.ok(SUPPORTED_ACTIONS.includes(action), id + ' -> ' + action);
  }
  assert.equal(planActionFor('waving'), null);
  assert.equal(planActionFor('jumping'), null);
  assert.equal(planActionFor('walking'), 'walk');
});

test('the capability report has one row per vocabulary item', () => {
  const report = capabilityReport();
  assert.equal(report.expressions.length, 7);
  assert.equal(report.poses.length, 10);
  assert.ok(report.expressions.every((row) => typeof row.note === 'string'));
  assert.match(report.checked, /pixel check/i);
});

test('attaching the vocabulary to a profile keeps its identity untouched', () => {
  const profile = createCharacterProfile(INITIAL_PROFILES[0], { now: 1 });
  const withCaps = attachCapabilities(profile);
  assert.equal(withCaps.identityHash, profile.identityHash);
  assert.equal(withCaps.expressions.length, 7);
  assert.equal(withCaps.poses.length, 10);
  assert.equal(withCaps.expressions.find((e) => e.id === 'scared').planValue, 'worried');
});
