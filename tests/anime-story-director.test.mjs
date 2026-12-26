import test from 'node:test';
import assert from 'node:assert';
import { understandStory, extractNames, findLocations, findAction, findEmotion, splitSentences } from '../js/anime/director/story-understanding.js';
import { segmentScenes } from '../js/anime/director/scene-segmenter.js';
import { createStoryPlan, validateStoryPlan, chooseCamera, chooseEnvironment, sceneAt } from '../js/anime/director/story-director.js';
import { POSE_NAMES } from '../js/anime/art/rig.js';
import { ENVIRONMENTS } from '../js/anime/art/environment.js';
import { CAMERA_PRESETS } from '../js/anime/art/camera.js';
import { CAST } from '../js/anime/art/character-store.js';

const STORY_A = 'Rahul ghar se nikla aur bazaar gaya.';
const STORY_B = 'Ravi ne Mohan ko dekha. Ravi bola, tum kahan ja rahe ho? Mohan bola, main school ja raha hoon.';
const STORY_C = 'Anita akeli baithi thi. Use apne dost ki yaad aayi aur woh rone lagi.';
const STORY_D = 'Arjun jungle mein chal raha tha. Achanak ek sher saamne aaya. Arjun dar kar bhaagne laga.';
const STORY_E = 'Rahul, Priya, Amit, Sita aur Kiran village mein milte hain. Rahul bola, namaste sabko. Priya hanskar boli, namaste Rahul. Amit bola, chalo school chalte hain.';
const STORY_F = 'A boy named Sam walks into the forest. Suddenly he sees a big bear. Sam is scared and runs away. Later his friend Mia waves at him and says, hello Sam!';

test('sentences are split on Hindi and English punctuation', () => {
  assert.equal(splitSentences('Ek do. Teen char! Panch?').length, 3);
  assert.equal(splitSentences('Rahul gaya.\nWoh aaya.').length, 2);
});

test('names are pulled out of a Hinglish story and stop words are ignored', () => {
  const names = extractNames(STORY_D);
  assert.ok(names.includes('Arjun'));
  assert.equal(names.includes('Achanak'), false);
});

test('a single-mention name still counts (Test A, C)', () => {
  assert.deepEqual(extractNames(STORY_A), ['Rahul']);
  assert.deepEqual(extractNames(STORY_C), ['Anita']);
});

test('five characters in one story (Test E)', () => {
  const names = extractNames(STORY_E);
  for (const n of ['Rahul', 'Priya', 'Amit', 'Sita', 'Kiran']) assert.ok(names.includes(n), n);
  assert.equal(names.length, 5);
});

test('actions, emotions and locations are recognised in Hinglish', () => {
  assert.equal(findAction('Arjun bhaag raha hai'), 'run');
  assert.equal(findAction('Woh jungle mein chal raha tha'), 'walk');
  assert.equal(findEmotion('Woh dar gaya'), 'scared');
  assert.equal(findLocations('Arjun jungle mein tha')[0].id, 'forest');
});

test('locations are found even with punctuation (English story)', () => {
  const locs = findLocations('Sam walks into the forest.');
  assert.ok(locs.some((l) => l.id === 'forest'));
});

test('Test A: home to market progression', () => {
  const plan = createStoryPlan(STORY_A);
  assert.equal(plan.ok, true);
  assert.equal(plan.characters.length, 1);
  assert.equal(plan.characters[0].name, 'Rahul');
  assert.equal(plan.scenes.length, 2);
  assert.equal(plan.scenes[0].environment, 'livingRoom');
  assert.equal(plan.scenes[1].environment, 'indianCity');
  assert.ok(plan.scenes[0].actions.includes('walk'));
  assert.equal(plan.validation.ok, true, plan.validation.errors.join(' '));
});

test('Test B: two characters, correct speaker order, talking and listening', () => {
  const plan = createStoryPlan(STORY_B);
  assert.deepEqual(plan.characters.map((c) => c.name).sort(), ['Mohan', 'Ravi']);
  const lines = plan.scenes.flatMap((s) => s.dialogue);
  assert.ok(lines.length >= 2);
  assert.equal(lines[0].speaker, 'Ravi');
  assert.equal(lines[1].speaker, 'Mohan');
  assert.ok(plan.scenes.some((s) => s.camera === 'twoCharacter' || s.camera === 'medium'));
  assert.ok(plan.scenes[0].actions.includes('talk'));
  assert.equal(plan.validation.ok, true, plan.validation.errors.join(' '));
});

test('Test C: sitting, crying, close-up', () => {
  const plan = createStoryPlan(STORY_C);
  assert.equal(plan.characters[0].name, 'Anita');
  const scene = plan.scenes[0];
  assert.ok(scene.actions.includes('sitChair'));
  assert.equal(scene.expression, 'crying');
  assert.equal(scene.camera, 'closeup');
  assert.equal(plan.validation.ok, true);
});

test('Test D: forest, walk, surprise, run, tracking camera', () => {
  const plan = createStoryPlan(STORY_D);
  assert.equal(plan.characters[0].name, 'Arjun');
  assert.equal(plan.scenes.length, 3);
  assert.equal(plan.scenes[0].environment, 'forest');
  assert.ok(plan.scenes[0].actions.includes('walk'));
  assert.equal(plan.scenes[1].expression, 'surprised');
  assert.equal(plan.scenes[1].camera, 'closeup');
  assert.ok(plan.scenes[2].actions.includes('run'));
  assert.equal(plan.scenes[2].camera, 'tracking');
  assert.equal(plan.validation.ok, true);
});

test('Test E: five characters, no duplicates, group framing', () => {
  const plan = createStoryPlan(STORY_E);
  assert.equal(plan.characters.length, 5);
  assert.equal(new Set(plan.characters.map((c) => c.id)).size, 5);
  assert.ok(plan.scenes.some((s) => s.camera === 'wide'));
  assert.equal(plan.validation.ok, true, plan.validation.errors.join(' '));
});

test('Test F: English story with dialogue and emotion', () => {
  const plan = createStoryPlan(STORY_F);
  assert.deepEqual(plan.characters.map((c) => c.name).sort(), ['Mia', 'Sam']);
  assert.ok(plan.scenes.some((s) => s.expression === 'scared'));
  assert.ok(plan.scenes.some((s) => s.actions.includes('wave')));
  assert.ok(plan.scenes.some((s) => s.dialogue.length > 0));
  assert.equal(plan.validation.ok, true);
});

test('every pose, environment and camera in the plans is a real one', () => {
  const poses = new Set(POSE_NAMES);
  const envs = new Set(ENVIRONMENTS.map((e) => e.id));
  for (const story of [STORY_A, STORY_B, STORY_C, STORY_D, STORY_E, STORY_F]) {
    const plan = createStoryPlan(story);
    for (const scene of plan.scenes) {
      assert.ok(envs.has(scene.environment), scene.environment);
      assert.ok(CAMERA_PRESETS.includes(scene.camera), scene.camera);
      for (const pose of scene.actions) assert.ok(poses.has(pose), pose);
    }
  }
});

test('the timeline is continuous and has no negative durations', () => {
  for (const story of [STORY_A, STORY_D, STORY_E, STORY_F]) {
    const plan = createStoryPlan(story);
    let cursor = 0;
    for (const scene of plan.scenes) {
      assert.ok(scene.duration > 0);
      assert.ok(Math.abs(scene.start - cursor) < 0.011, scene.id + ' starts at ' + scene.start + ' expected ' + cursor);
      cursor = scene.end;
    }
    assert.ok(Math.abs(cursor - plan.duration) < 0.05);
  }
});

test('a target duration scales the timeline', () => {
  const plan = createStoryPlan(STORY_D, { duration: 20 });
  assert.ok(Math.abs(plan.duration - 20) < 0.5, 'duration ' + plan.duration);
  assert.equal(plan.validation.ok, true);
});

test('the same story always gives the same plan', () => {
  const a = createStoryPlan(STORY_D);
  const b = createStoryPlan(STORY_D);
  assert.deepEqual(a.scenes, b.scenes);
  assert.deepEqual(a.timeline, b.timeline);
});

test('saved characters are reused by name and keep their identity', () => {
  const plan = createStoryPlan(STORY_D, { savedCharacters: CAST });
  const arjun = plan.characters.find((c) => c.name === 'Arjun');
  assert.equal(arjun.source, 'saved');
  assert.equal(arjun.id, 'arjun');
  // a story with an unknown name proposes a default and says so
  const other = createStoryPlan('Zoya jungle mein chali.');
  const zoya = other.characters.find((c) => c.name === 'Zoya');
  assert.equal(zoya.source, 'proposed-default');
  assert.ok(other.warnings.some((w) => w.includes('Zoya')));
});

test('an empty story is refused', () => {
  const plan = createStoryPlan('   ');
  assert.equal(plan.ok, false);
  assert.match(plan.error, /story/i);
});

test('validation catches an unknown environment, action and camera', () => {
  const plan = createStoryPlan(STORY_D);
  const broken = JSON.parse(JSON.stringify(plan));
  broken.scenes[0].environment = 'atlantis';
  broken.scenes[0].actions.push('fly');
  broken.scenes[0].camera = 'dutch-angle';
  const check = validateStoryPlan(broken);
  assert.equal(check.ok, false);
  assert.ok(check.errors.some((e) => e.includes('environment')));
  assert.ok(check.errors.some((e) => e.includes('action')));
  assert.ok(check.errors.some((e) => e.includes('camera')));
});

test('validation catches a broken timeline', () => {
  const plan = createStoryPlan(STORY_D);
  const broken = JSON.parse(JSON.stringify(plan));
  broken.scenes[1].start = 99;
  assert.equal(validateStoryPlan(broken).ok, false);
});

test('sceneAt finds the right scene for a time', () => {
  const plan = createStoryPlan(STORY_D);
  assert.equal(sceneAt(plan, 0.1).id, plan.scenes[0].id);
  assert.equal(sceneAt(plan, plan.scenes[1].start + 0.1).id, plan.scenes[1].id);
  assert.equal(sceneAt(plan, 999).id, plan.scenes[plan.scenes.length - 1].id);
  assert.equal(sceneAt(null, 0), null);
});

test('the camera choice follows the story meaning', () => {
  assert.equal(chooseCamera({ characters: ['A', 'B', 'C'], action: 'walk', emotion: null, dialogue: [] }), 'wide');
  assert.equal(chooseCamera({ characters: ['A'], action: 'run', emotion: null, dialogue: [] }), 'tracking');
  assert.equal(chooseCamera({ characters: ['A'], action: null, emotion: 'sad', dialogue: [] }), 'closeup');
  assert.equal(chooseCamera({ characters: ['A', 'B'], action: null, emotion: null, dialogue: [{ text: 'hi' }] }), 'twoCharacter');
});

test('the environment choice uses the location and falls back to a default', () => {
  assert.equal(chooseEnvironment({ location: 'forest' }).environment, 'forest');
  assert.equal(chooseEnvironment({ location: null }).environment, 'countryside');
  assert.equal(chooseEnvironment({ location: 'forest', weather: 'rain' }).weather, 'rain');
});

test('scenes with no place keep the previous place and characters', () => {
  const plan = createStoryPlan(STORY_D);
  // scene 2 has no place named in the text, but stays in the forest
  assert.equal(plan.scenes[1].environment, 'forest');
  assert.deepEqual(plan.scenes[1].characters, ['Arjun']);
});

test('the plan is marked as rule-based, never as AI', () => {
  const plan = createStoryPlan(STORY_D);
  assert.equal(plan.engine, 'rule-based');
});
