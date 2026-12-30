// tests/anime-shot-spec.test.mjs - the shared story and shot specification, and
// the rule that an AI proposal is validated before it is accepted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOT_SPEC_VERSION, CAMERA_MOVES, LIGHTING, blankSpec, blankShot, validateShotSpec, specDuration,
  specToPlan, proposeSpec, acceptProposal,
} from '../js/anime/shot-spec.js';
import { validateProduction } from '../js/anime/production-format.js';

const spec = () => ({
  version: SHOT_SPEC_VERSION,
  title: 'Chhota sapna',
  language: 'hi',
  scenes: [
    {
      id: 'S1',
      description: 'Amit ghar se nikla',
      shots: [
        {
          id: 'S1A', description: 'Amit bahar', duration: 3, shot: 'medium', transition: 'cut',
          characters: [{ characterId: 'CHAR_A', action: 'walk', expression: 'happy', start: 0, duration: 3, dialogue: 'Chalo.' }],
          camera: { move: 'static', zoom: 1 },
          background: { environment: 'village', lighting: 'day' },
          audio: [{ kind: 'dialogue', characterId: 'CHAR_A', start: 0, duration: 2 }],
        },
        {
          id: 'S1B', description: 'Riya door se', duration: 2, shot: 'wide', transition: 'fade',
          characters: [{ characterId: 'CHAR_B', action: 'idle', expression: 'surprised', start: 0, duration: 2 }],
          camera: { move: 'zoom_in', zoom: 1.2 },
          background: { environment: 'village', lighting: 'sunset' },
          audio: [],
        },
      ],
    },
  ],
});

test('a complete shot specification is valid', () => {
  const result = validateShotSpec(spec());
  assert.equal(result.ok, true, JSON.stringify(result.errors));
});

test('a camera move is saved as metadata and warned about, not an error', () => {
  const result = validateShotSpec(spec());
  assert.equal(result.ok, true);
  assert.ok(result.warnings.some((w) => /camera move/i.test(w)));
});

test('the duration is the sum of the shots', () => {
  assert.equal(specDuration(spec()), 5);
});

test('a wrong version is refused', () => {
  const s = spec();
  s.version = 2;
  const result = validateShotSpec(s);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /version/i);
});

test('an empty specification is refused', () => {
  assert.equal(validateShotSpec(null).ok, false);
  assert.equal(validateShotSpec(blankSpec()).ok, false);
});

test('duplicate scene and shot ids are refused', () => {
  const s = spec();
  s.scenes.push(JSON.parse(JSON.stringify(s.scenes[0])));
  const result = validateShotSpec(s);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /Duplicate scene id/.test(e)));
  assert.ok(result.errors.some((e) => /Duplicate shot id/.test(e)));
});

test('an unsupported action, expression, shot or transition is refused', () => {
  const s = spec();
  s.scenes[0].shots[0].characters[0].action = 'backflip';
  assert.equal(validateShotSpec(s).ok, false);
  const s2 = spec();
  s2.scenes[0].shots[0].characters[0].expression = 'furious';
  assert.equal(validateShotSpec(s2).ok, false);
  const s3 = spec();
  s3.scenes[0].shots[0].shot = 'extreme-close';
  assert.equal(validateShotSpec(s3).ok, false);
  const s4 = spec();
  s4.scenes[0].shots[0].transition = 'wipe';
  assert.equal(validateShotSpec(s4).ok, false);
});

test('bad timing and a missing character id are refused', () => {
  const s = spec();
  s.scenes[0].shots[0].characters[0].start = -1;
  assert.equal(validateShotSpec(s).ok, false);
  const s2 = spec();
  s2.scenes[0].shots[0].characters[0].duration = 0;
  assert.equal(validateShotSpec(s2).ok, false);
  const s3 = spec();
  s3.scenes[0].shots[0].characters[0].characterId = '';
  assert.equal(validateShotSpec(s3).ok, false);
  const s4 = spec();
  s4.scenes[0].shots[0].duration = 0;
  assert.equal(validateShotSpec(s4).ok, false);
});

test('an unknown camera move, lighting or audio kind is refused', () => {
  const s = spec();
  s.scenes[0].shots[0].camera = { move: 'spin' };
  assert.equal(validateShotSpec(s).ok, false);
  const s2 = spec();
  s2.scenes[0].shots[0].background.lighting = 'disco';
  assert.equal(validateShotSpec(s2).ok, false);
  const s3 = spec();
  s3.scenes[0].shots[0].audio = [{ kind: 'noise', start: 0, duration: 1 }];
  assert.equal(validateShotSpec(s3).ok, false);
  assert.ok(CAMERA_MOVES.includes('static'));
  assert.ok(LIGHTING.includes('night'));
});

test('a blank shot has every field', () => {
  const shot = blankShot();
  for (const key of ['id', 'description', 'duration', 'shot', 'transition', 'characters', 'camera', 'background', 'audio']) {
    assert.ok(key in shot, key);
  }
});

test('a valid spec turns into a production plan the existing validator accepts', () => {
  const result = specToPlan(spec());
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const checked = validateProduction(result.plan);
  assert.equal(checked.ok, true, JSON.stringify(checked.errors));
  assert.equal(checked.duration, 5);
  assert.deepEqual(result.plan.characters.map((c) => c.id), ['CHAR_A', 'CHAR_B']);
  assert.equal(result.plan.scenes[0].shots[0].characters[0].action, 'walk');
});

test('a shot with no character track cannot become a plan and says why', () => {
  const s = spec();
  s.scenes[0].shots[1].characters = [];
  const result = specToPlan(s);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /S1B/.test(e)));
});

test('an invalid spec cannot become a plan', () => {
  const s = spec();
  s.version = 99;
  assert.equal(specToPlan(s).ok, false);
});

test('a proposal does not change the current spec', () => {
  const current = spec();
  const before = JSON.stringify(current);
  const proposal = proposeSpec(current, { title: 'Naya naam' });
  assert.equal(proposal.kind, 'shot-spec-proposal');
  assert.equal(proposal.spec.title, 'Naya naam');
  assert.equal(JSON.stringify(current), before);
});

test('an accepted proposal gives a new validated spec', () => {
  const current = spec();
  const proposal = proposeSpec(current, { title: 'Naya naam' });
  const accepted = acceptProposal(current, proposal);
  assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
  assert.equal(accepted.spec.title, 'Naya naam');
  assert.notEqual(accepted.spec, current);
  assert.equal(current.title, 'Chhota sapna');
  assert.equal(accepted.unchanged, false);
});

test('a proposal with an invalid change is refused and the current spec is untouched', () => {
  const current = spec();
  const bad = JSON.parse(JSON.stringify(current));
  bad.scenes[0].shots[0].characters[0].action = 'moonwalk';
  const proposal = proposeSpec(current, bad);
  const before = JSON.stringify(current);
  const accepted = acceptProposal(current, proposal);
  assert.equal(accepted.ok, false);
  assert.ok(accepted.errors.some((e) => /moonwalk/.test(e)));
  assert.equal(JSON.stringify(current), before);
});

test('anything that is not a proposal is refused', () => {
  const current = spec();
  assert.equal(acceptProposal(current, current).ok, false);
  assert.equal(acceptProposal(current, null).ok, false);
  assert.equal(acceptProposal(current, { kind: 'shot-spec-proposal', version: 99, spec: current }).ok, false);
});

test('re-accepting the same spec reports it as unchanged', () => {
  const current = spec();
  const proposal = proposeSpec(current, {});
  const accepted = acceptProposal(current, proposal);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.unchanged, true);
});

test('backward compatibility: the existing AnimeScript sample contract is untouched by this module', async () => {
  const { SAMPLE_CODE, sampleNames, validateCode } = await import('../js/anime/anime-script.js');
  for (const name of sampleNames()) {
    assert.equal(validateCode(SAMPLE_CODE[name]).ok, true, name);
  }
});
