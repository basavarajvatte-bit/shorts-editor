// tests/anime-production-format.test.mjs - the AI production plan must be valid
// before the renderer touches it.
import assert from 'node:assert/strict';
import {
  validateProduction, planDuration, unresolvedCharacters,
  FORMAT_VERSION, SUPPORTED_ACTIONS, SUPPORTED_SHOTS, SUPPORTED_EXPRESSIONS, LIMITS, checkInputSize,
} from '../js/anime/production-format.js';

let count = 0;
function test(name, fn) { fn(); count++; console.log('ok ' + count + ' - ' + name); }

const goodPlan = () => ({
  version: FORMAT_VERSION,
  characters: [
    { id: 'CHAR_GABBAR', name: 'Gabbar' },
    { id: 'CHAR_002', name: 'Jai' },
  ],
  scenes: [
    {
      id: 'S1', start: 0,
      shots: [
        { id: 'S1A', shot: 'medium', duration: 3, characters: [
          { characterId: 'CHAR_GABBAR', action: 'idle', expression: 'angry', start: 0, duration: 3 },
        ] },
        { id: 'S1B', shot: 'wide', duration: 2, characters: [
          { characterId: 'CHAR_002', action: 'walk', expression: 'worried', start: 0, duration: 2, dialogue: 'Main aa raha hoon.' },
        ] },
      ],
    },
    {
      id: 'S2', start: 5,
      shots: [
        { id: 'S2A', shot: 'close', duration: 2, transition: 'fade', characters: [
          { characterId: 'CHAR_GABBAR', action: 'turn', start: 0, duration: 2 },
        ] },
      ],
    },
  ],
});

test('a complete plan is valid', () => {
  const result = validateProduction(goodPlan());
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.duration, 7);
});

test('the duration is the sum of the shots', () => {
  assert.equal(planDuration(goodPlan()), 7);
});

test('a wrong version is refused', () => {
  const plan = goodPlan();
  plan.version = 99;
  const result = validateProduction(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /version/);
});

test('an empty plan is refused', () => {
  assert.equal(validateProduction(null).ok, false);
  assert.equal(validateProduction({}).ok, false);
});

test('a plan with no characters is refused', () => {
  const plan = goodPlan();
  plan.characters = [];
  assert.equal(validateProduction(plan).ok, false);
});

test('duplicate character ids are refused', () => {
  const plan = goodPlan();
  plan.characters.push({ id: 'CHAR_GABBAR', name: 'Again' });
  assert.equal(validateProduction(plan).ok, false);
});

test('an unknown character reference is refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].characters[0].characterId = 'CHAR_999';
  const result = validateProduction(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /unknown character/);
});

test('an unsupported action is refused, not swapped', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].characters[0].action = 'backflip';
  const result = validateProduction(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /not supported/);
});

test('an unsupported expression is refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].characters[0].expression = 'smug';
  assert.equal(validateProduction(plan).ok, false);
});

test('a zero or negative duration is refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].duration = 0;
  assert.equal(validateProduction(plan).ok, false);
});

test('a negative start time is refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].characters[0].start = -1;
  assert.equal(validateProduction(plan).ok, false);
});

test('a scene that does not continue the timeline is refused', () => {
  const plan = goodPlan();
  plan.scenes[1].start = 99;
  const result = validateProduction(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /previous scene ends/);
});

test('an unsupported camera shot is refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].shot = 'drone';
  assert.equal(validateProduction(plan).ok, false);
});

test('an unsupported transition is refused', () => {
  const plan = goodPlan();
  plan.scenes[1].shots[0].transition = 'wipe';
  assert.equal(validateProduction(plan).ok, false);
});

test('a shot with no character tracks is refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].characters = [];
  assert.equal(validateProduction(plan).ok, false);
});

test('dialogue must be text', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[1].characters[0].dialogue = { text: 'hi' };
  assert.equal(validateProduction(plan).ok, false);
});

test('every advertised action is accepted by the validator', () => {
  for (const action of SUPPORTED_ACTIONS) {
    const plan = goodPlan();
    plan.scenes[0].shots[0].characters[0].action = action;
    assert.equal(validateProduction(plan).ok, true, action);
  }
});

test('every advertised shot and expression is accepted', () => {
  for (const shot of SUPPORTED_SHOTS) {
    const plan = goodPlan();
    plan.scenes[0].shots[0].shot = shot;
    assert.equal(validateProduction(plan).ok, true, shot);
  }
  for (const expression of SUPPORTED_EXPRESSIONS) {
    const plan = goodPlan();
    plan.scenes[0].shots[0].characters[0].expression = expression;
    assert.equal(validateProduction(plan).ok, true, expression);
  }
});

test('characters a plan needs but does not define are reported', () => {
  const plan = goodPlan();
  plan.characters = [{ id: 'CHAR_GABBAR', name: 'Gabbar' }];
  assert.deepEqual(unresolvedCharacters(plan, plan.characters), ['CHAR_002']);
});

test('validation is deterministic', () => {
  assert.deepEqual(validateProduction(goodPlan()), validateProduction(goodPlan()));
});

test('Hindi dialogue is kept as text', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[1].characters[0].dialogue = 'मैं आ रहा हूँ।';
  const result = validateProduction(plan);
  assert.equal(result.ok, true);
  assert.equal(result.plan.scenes[0].shots[1].characters[0].dialogue, 'मैं आ रहा हूँ।');
});


// --- safety and limits --------------------------------------------------

test('malformed shapes are refused, not thrown on', () => {
  assert.equal(validateProduction('{"version":1}').ok, false);
  assert.equal(validateProduction([]).ok, false);
  assert.equal(validateProduction(42).ok, false);
});

test('a scene with no shots is refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots = [];
  assert.equal(validateProduction(plan).ok, false);
});

test('a track without a character id is refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].characters[0].characterId = undefined;
  assert.equal(validateProduction(plan).ok, false);
});

test('NaN and Infinity in timing are refused', () => {
  for (const bad of [NaN, Infinity, -Infinity]) {
    const plan = goodPlan();
    plan.scenes[0].shots[0].duration = bad;
    assert.equal(validateProduction(plan).ok, false, String(bad));
  }
});

test('too many characters are refused with a readable message', () => {
  const plan = goodPlan();
  plan.characters = Array.from({ length: LIMITS.characters + 1 }, (unused, index) => ({ id: 'C' + index, name: 'C' + index }));
  const result = validateProduction(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /Too many characters/);
});

test('too many scenes are refused', () => {
  const plan = goodPlan();
  plan.scenes = Array.from({ length: LIMITS.scenes + 1 }, (unused, index) => ({ id: 'S' + index, shots: [] }));
  const result = validateProduction(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /Too many scenes/);
});

test('too many tracks in one shot are refused', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[0].characters = Array.from({ length: LIMITS.tracksPerShot + 1 }, () => ({ characterId: 'CHAR_GABBAR', start: 0, duration: 1 }));
  const result = validateProduction(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /too many character tracks/i);
});

test('an extreme coordinate is still just a number, and travel must differ', () => {
  const plan = goodPlan();
  plan.scenes[0].shots[1].characters[0].from = 0;
  plan.scenes[0].shots[1].characters[0].to = 0;
  assert.equal(validateProduction(plan).ok, false);
});


// --- input size ---------------------------------------------------------

test('empty input is refused before parsing', () => {
  assert.equal(checkInputSize('').ok, false);
  assert.equal(checkInputSize(null).ok, false);
});

test('input at the limit is accepted, one over is refused', () => {
  assert.equal(checkInputSize('a'.repeat(LIMITS.planBytes)).ok, true);
  const over = checkInputSize('a'.repeat(LIMITS.planBytes + 1));
  assert.equal(over.ok, false);
  assert.match(over.errors[0], /too large/);
});

console.log('\n' + count + ' tests passed');
