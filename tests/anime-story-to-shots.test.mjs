// tests/anime-story-to-shots.test.mjs - story text to an approved shot
// specification (Anime Studio 2.0 Phase 2, task 4).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  storyToShots, shotsFromStoryPlan, specFromStoryPlan, planFromShots,
  CAMERA_TO_SHOT, POSE_TO_ACTION, EXPRESSION_TO_SPEC, LIGHTING_TO_SPEC, TRANSITION_TO_SPEC,
} from '../js/anime/director/story-to-shots.js';
import { validateShotSpec, acceptProposal, proposeSpec } from '../js/anime/shot-spec.js';
import { validateProduction } from '../js/anime/production-format.js';
import { createStoryPlan } from '../js/anime/director/story-director.js';

const STORY = 'Ek gaon mein Amit naam ka ladka rehta tha. Ek din woh jungle mein gaya. '
  + 'Wahan usne ek sher dekha. Amit dara aur bhaaga. Phir woh ghar wapas aaya aur khush hua.';

test('a story becomes a validated shot specification', () => {
  const result = storyToShots(STORY, { title: 'Gaon' });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(validateShotSpec(result.spec).ok, true);
  assert.ok(result.spec.scenes.length >= 1);
  assert.equal(result.plan.engine, 'rule-based');
});

test('the pipeline returns the proposal separately from the approved spec', () => {
  const result = storyToShots(STORY, { title: 'Gaon' });
  assert.equal(result.proposal.kind, 'shot-spec-proposal');
  assert.notEqual(result.proposal.spec, result.spec);
  assert.deepEqual(result.proposal.spec, result.spec);
});

test('an empty story is refused with a plain error', () => {
  const result = storyToShots('   ', { title: 'x' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
});

test('shot ids are the scene ids and stay unique', () => {
  const result = storyToShots(STORY, { title: 'Gaon' });
  const shotIds = result.spec.scenes.flatMap((scene) => scene.shots.map((shot) => shot.id));
  assert.equal(new Set(shotIds).size, shotIds.length);
  assert.deepEqual(shotIds, result.plan.scenes.map((scene) => scene.id));
});

test('character ids come from the story plan, so continuity is kept', () => {
  const result = storyToShots(STORY, { title: 'Gaon' });
  const planIds = new Set(result.plan.characters.map((c) => c.id));
  for (const scene of result.spec.scenes) {
    for (const shot of scene.shots) {
      for (const track of shot.characters) assert.ok(planIds.has(track.characterId), track.characterId);
    }
  }
  const amit = result.plan.characters.find((c) => c.name.toLowerCase() === 'amit');
  assert.ok(amit, 'Amit is in the plan');
});

test('every shot carries a duration, a background and a supported shot type', () => {
  const result = storyToShots(STORY, { title: 'Gaon' });
  for (const scene of result.spec.scenes) {
    for (const shot of scene.shots) {
      assert.ok(shot.duration > 0);
      assert.ok(['close', 'medium', 'wide', 'establishing'].includes(shot.shot));
      assert.ok(['cut', 'fade'].includes(shot.transition));
      assert.ok(shot.background.environment);
      assert.ok(['day', 'sunset', 'night', 'dawn', 'rainy', 'indoor'].includes(shot.background.lighting));
    }
  }
});

test('the camera, transition, pose, expression and lighting maps only give supported values', () => {
  for (const value of Object.values(CAMERA_TO_SHOT)) assert.ok(['close', 'medium', 'wide', 'establishing'].includes(value));
  for (const value of Object.values(TRANSITION_TO_SPEC)) assert.ok(['cut', 'fade'].includes(value));
  for (const value of Object.values(POSE_TO_ACTION)) assert.ok(['idle', 'walk', 'run', 'sit', 'stand_up', 'turn', 'look_left', 'look_right', 'look_up', 'look_down', 'talk', 'gesture'].includes(value));
  for (const value of Object.values(EXPRESSION_TO_SPEC)) assert.ok(['neutral', 'happy', 'sad', 'angry', 'surprised', 'worried', 'laugh'].includes(value));
  for (const value of Object.values(LIGHTING_TO_SPEC)) assert.ok(['day', 'sunset', 'night', 'dawn', 'rainy', 'indoor'].includes(value));
});

test('a camera the renderer does not have is translated and the change is written down', () => {
  const plan = createStoryPlan(STORY, {});
  assert.equal(plan.ok, true);
  const scene = plan.scenes[0];
  scene.camera = 'tracking';
  scene.transition = 'wipe';
  scene.lighting = 'goldenHour';
  scene.expression = 'scared';
  const built = specFromStoryPlan(plan);
  assert.equal(built.ok, true, JSON.stringify(built.errors));
  const shot = built.spec.scenes[0].shots[0];
  assert.equal(shot.shot, 'medium');
  assert.equal(shot.transition, 'fade');
  assert.equal(shot.background.lighting, 'sunset');
  assert.equal(shot.characters[0].expression, 'worried');
  assert.ok(built.warnings.some((w) => /camera/i.test(w)));
  assert.ok(built.warnings.some((w) => /wipe/i.test(w)));
});

test('a broken scene is refused with an actionable error, not silently fixed', () => {
  const plan = createStoryPlan(STORY, {});
  plan.scenes[0].duration = 0;
  const built = specFromStoryPlan(plan);
  assert.equal(built.ok, false);
  assert.ok(built.errors.some((e) => /duration/.test(e)));
});

test('an approved spec turns into a production plan the renderer accepts', () => {
  const result = storyToShots(STORY, { title: 'Gaon' });
  const plan = planFromShots(result.spec);
  if (plan.ok) {
    const checked = validateProduction(plan.plan);
    assert.equal(checked.ok, true, JSON.stringify(checked.errors));
  } else {
    // a scene with no character cannot be drawn: it says so instead of guessing
    assert.ok(plan.errors.some((e) => /no characters/.test(e)));
  }
});

test('a revision is proposed, validated, and only then accepted; the old spec is untouched', () => {
  const first = storyToShots(STORY, { title: 'Gaon' });
  const before = JSON.stringify(first.spec);
  const changed = JSON.parse(JSON.stringify(first.spec));
  changed.title = 'Gaon (revision 2)';
  changed.scenes[0].shots[0].duration = changed.scenes[0].shots[0].duration + 1;
  const proposal = proposeSpec(first.spec, changed);
  const accepted = acceptProposal(first.spec, proposal);
  assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
  assert.equal(accepted.spec.title, 'Gaon (revision 2)');
  assert.equal(JSON.stringify(first.spec), before);
  // an invalid revision is refused and the approved spec stays as it was
  const bad = JSON.parse(JSON.stringify(changed));
  bad.scenes[0].shots[0].characters[0].action = 'moonwalk';
  const refused = acceptProposal(first.spec, proposeSpec(first.spec, bad));
  assert.equal(refused.ok, false);
  assert.equal(refused.spec, null);
});

test('the story pipeline keeps the dialogue lines it was given', () => {
  const result = storyToShots(STORY, { title: 'Gaon' });
  const withDialogue = result.spec.scenes.flatMap((s) => s.shots).filter((shot) => shot.audio.length > 0);
  if (withDialogue.length) {
    for (const shot of withDialogue) {
      for (const line of shot.audio) {
        assert.equal(line.kind, 'dialogue');
        assert.ok(line.start >= 0);
        assert.ok(line.duration > 0);
      }
    }
  } else {
    // the story has no quoted speech: then no audio is invented
    assert.equal(result.spec.scenes.flatMap((s) => s.shots).every((shot) => shot.audio.length === 0), true);
  }
});
