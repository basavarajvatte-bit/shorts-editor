// tests/anime-production-bridge.test.mjs - plan to renderer state, frame by frame.
import assert from 'node:assert/strict';
import { frameAt, sampleFrames, demoPlan, poseForAction, planToScene, placeFor } from '../js/anime/production-bridge.js';
import { FORMAT_VERSION } from '../js/anime/production-format.js';

let count = 0;
function test(name, fn) { fn(); count++; console.log('ok ' + count + ' - ' + name); }

const plan = demoPlan();

test('the demo plan is a valid production plan', () => {
  const result = sampleFrames(plan, 1);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.duration, 11);
  assert.equal(result.frames.length, 11);
});

test('two independent characters appear in every frame', () => {
  const result = sampleFrames(plan, 1);
  for (const frame of result.frames) {
    assert.equal(frame.characters.length, 2);
    assert.deepEqual(frame.characters.map((c) => c.characterId), ['CHAR_GABBAR', 'CHAR_002']);
  }
});

test('scene 1 has both characters idle with their own expressions', () => {
  const frame = frameAt(plan, 1);
  assert.equal(frame.sceneId, 'S1');
  assert.equal(frame.background, 'village');
  assert.equal(frame.characters[0].expression, 'worried');
  assert.equal(frame.characters[1].expression, 'neutral');
  assert.equal(frame.characters[0].pose, 'standing_neutral');
});

test('scene 2 makes both characters walk', () => {
  const frame = frameAt(plan, 4);
  assert.equal(frame.sceneId, 'S2');
  assert.equal(frame.characters[0].pose, 'walking');
  assert.equal(frame.characters[1].pose, 'walking');
  assert.equal(frame.characters[0].moving, true);
});

test('the shot inside a scene changes on time', () => {
  assert.equal(frameAt(plan, 4).shotId, 'S2A');
  assert.equal(frameAt(plan, 7).shotId, 'S2B');
  assert.equal(frameAt(plan, 7).characters[0].pose, 'turning');
  assert.equal(frameAt(plan, 7).characters[1].pose, 'looking_left');
});

test('scene 3 has dialogue at the right times', () => {
  assert.equal(frameAt(plan, 9).characters[0].dialogue, 'Hum rukenge nahi.');
  // Veeru's line starts one second into the shot, so at 8.5 he is still silent.
  assert.equal(frameAt(plan, 8.5).characters[1].dialogue, '');
  assert.equal(frameAt(plan, 10).characters[1].dialogue, 'Main saath hoon.');
});

test('the last shot carries the fade transition', () => {
  assert.equal(frameAt(plan, 9).transition, 'fade');
});

test('walking progress advances across the shot', () => {
  const early = frameAt(plan, 3.2).characters[0].progress;
  const later = frameAt(plan, 5.5).characters[0].progress;
  assert.ok(later > early, early + ' -> ' + later);
});

test('a time past the end is an error, not a frozen frame', () => {
  const result = frameAt(plan, 99);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /past the end/);
});

test('a negative time is refused', () => {
  assert.equal(frameAt(plan, -1).ok, false);
});

test('an invalid plan never reaches the renderer', () => {
  const broken = demoPlan();
  broken.characters = [];
  const result = frameAt(broken, 1);
  assert.equal(result.ok, false);
});

test('an unsupported action is refused by the bridge', () => {
  const broken = demoPlan();
  broken.scenes[0].shots[0].characters[0].action = 'backflip';
  assert.equal(frameAt(broken, 1).ok, false);
});

test('an unknown character id is refused', () => {
  const broken = demoPlan();
  broken.scenes[0].shots[0].characters[0].characterId = 'CHAR_999';
  assert.equal(frameAt(broken, 1).ok, false);
});

test('every supported action maps to a real renderer pose', () => {
  for (const action of ['idle', 'walk', 'run', 'sit', 'stand_up', 'turn', 'look_left', 'look_right', 'look_up', 'look_down', 'talk', 'gesture']) {
    assert.ok(poseForAction(action), action);
  }
  assert.equal(poseForAction('dance'), null);
});

test('the same time always gives the same frame', () => {
  assert.deepEqual(frameAt(plan, 4.5), frameAt(plan, 4.5));
});

test('the plan is versioned', () => {
  assert.equal(plan.version, FORMAT_VERSION);
});

test('a track that has not started yet stays idle', () => {
  // The shot starts at 8s; Veeru's track starts 1s in, so at 8.5s he is idle.
  const frame = frameAt(plan, 8.5);
  assert.equal(frame.characters[1].action, 'idle');
  assert.equal(frame.characters[0].action, 'talk');
});


// --- travel across the scene -------------------------------------------

test('a walk with from and to actually moves the character', () => {
  const plan = demoPlan();
  const a = frameAt(plan, 3.1).characters[0];
  const b = frameAt(plan, 4.5).characters[0];
  const c = frameAt(plan, 5.9).characters[0];
  assert.ok(b.travel > a.travel, a.travel + ' -> ' + b.travel);
  assert.ok(c.travel > b.travel, b.travel + ' -> ' + c.travel);
});

test('two characters travel independently, in opposite directions', () => {
  const plan = demoPlan();
  const early = frameAt(plan, 3.1).characters;
  const late = frameAt(plan, 5.9).characters;
  assert.ok(late[0].travel > early[0].travel, 'first moves right');
  assert.ok(late[1].travel < early[1].travel, 'second moves left');
});

test('travel reaches the renderer keyframe position', () => {
  const plan = demoPlan();
  const a = planToScene(plan, 3.1, { width: 1280, height: 720 });
  const b = planToScene(plan, 5.9, { width: 1280, height: 720 });
  assert.ok(b.scene.keyframes[0].x > a.scene.keyframes[0].x, 'keyframe x must change');
});

test('a plan with no travel keeps the composition position', () => {
  const plan = demoPlan();
  const frame = frameAt(plan, 1);
  assert.equal(frame.characters[0].travel, null);
});

test('travel needs two different positions', () => {
  const plan = demoPlan();
  plan.scenes[1].shots[0].characters[0].to = plan.scenes[1].shots[0].characters[0].from;
  assert.equal(frameAt(plan, 4).ok, false);
});

test('travel is deterministic for the same time', () => {
  const plan = demoPlan();
  assert.equal(frameAt(plan, 4.5).characters[0].travel, frameAt(plan, 4.5).characters[0].travel);
});


// --- where a character is drawn ----------------------------------------

const base = { x: 300, y: 540, scale: 0.72 };

test('a state position wins over the composition default', () => {
  const place = placeFor({ x: 560, y: 500, scale: 0.9 }, base);
  assert.deepEqual(place, { x: 560, y: 500, scale: 0.9 });
});

test('missing state values fall back to the composition', () => {
  assert.deepEqual(placeFor({}, base), base);
  assert.deepEqual(placeFor(null, base), base);
});

test('non-finite state values fall back, they do not draw at NaN', () => {
  assert.deepEqual(placeFor({ x: NaN, y: undefined, scale: Infinity }, base), base);
});

test('two characters keep their own positions', () => {
  const one = placeFor({ x: 281 }, base);
  const two = placeFor({ x: 1044 }, base);
  assert.equal(one.x, 281);
  assert.equal(two.x, 1044);
});

test('opposite travel directions are both honoured', () => {
  const early = [placeFor({ x: 281 }, base).x, placeFor({ x: 1044 }, base).x];
  const late = [placeFor({ x: 560 }, base).x, placeFor({ x: 729 }, base).x];
  assert.ok(late[0] > early[0], 'first moves right');
  assert.ok(late[1] < early[1], 'second moves left');
});

test('the plan travel reaches the drawn position', () => {
  const plan = demoPlan();
  const a = planToScene(plan, 3.1, { width: 1280, height: 720 });
  const c = planToScene(plan, 5.9, { width: 1280, height: 720 });
  const drawnA = placeFor({ x: a.scene.keyframes[0].x }, base).x;
  const drawnC = placeFor({ x: c.scene.keyframes[0].x }, base).x;
  assert.ok(drawnC > drawnA, drawnA + ' -> ' + drawnC);
});

console.log('\n' + count + ' tests passed');
