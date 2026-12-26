import test from 'node:test';
import assert from 'node:assert';
import { parseCharacterDescription, profileFromDescription } from '../js/anime/art/design-parser.js';
import { FACE_EXPRESSIONS, EXPRESSION_INTENSITY } from '../js/anime/art/face.js';
import { HAIR_STYLES } from '../js/anime/art/character.js';
import { defaultRegistry, providerStatus, requestArtwork, ARTWORK_TASKS } from '../js/anime/art/provider.js';

test('an English description gives the right design', () => {
  const r = parseCharacterDescription('A 25 year old Indian male anime character, black medium hair, brown eyes, blue jacket, realistic anime face.');
  assert.equal(r.age, 25);
  assert.equal(r.gender, 'male');
  assert.equal(r.spec.face.iris, '#8b5a2b');
  assert.equal(r.spec.hair.color, '#22222a');
  assert.equal(r.spec.hair.style, 'layered');
  assert.equal(r.spec.clothing.style, 'jacket');
  assert.equal(r.spec.clothing.shirt, '#3f6df0');
});

test('a Hinglish description is understood', () => {
  const r = parseCharacterDescription('Ek Japanese anime school girl banao, long black hair, blue eyes, white dress.');
  assert.equal(r.gender, 'female');
  assert.equal(r.age, 15);
  assert.equal(r.spec.hair.style, 'long');
  assert.equal(r.spec.face.iris, '#3f6df0');
  assert.equal(r.spec.clothing.style, 'dress');
  assert.equal(r.spec.clothing.shirt, '#eef1f6');
});

test('an elderly description gives an old character with a beard and glasses', () => {
  const r = parseCharacterDescription('Ek elderly Indian man banao, white beard, glasses, traditional kurta.');
  assert.equal(r.age, 68);
  assert.equal(r.spec.clothing.accessory, 'glasses');
  assert.equal(r.spec.clothing.style, 'kurta');
  assert.equal(r.spec.hair.color, '#e8e8ee');
});

test('a colour only counts next to the thing it describes', () => {
  const r = parseCharacterDescription('long black hair, blue eyes, white dress');
  assert.equal(r.spec.hair.color, '#22222a');
  assert.equal(r.spec.face.iris, '#3f6df0');
  assert.equal(r.spec.clothing.shirt, '#eef1f6');
});

test('a description with no details keeps the defaults and says so', () => {
  const r = parseCharacterDescription('ek anime character banao');
  assert.equal(r.spec.face.skin, undefined);
  assert.equal(r.spec.hair.style, undefined);
  assert.ok(r.notes.length > 0);
  assert.ok(r.missing.includes('skin'));
});

test('an empty description is still safe', () => {
  const r = parseCharacterDescription('');
  assert.equal(r.ok, true);
  assert.equal(r.age, null);
});

test('a profile built from a description keeps the identity lock shape', () => {
  const { profile, parsed } = profileFromDescription('Ek young female anime hero banao, red hair, green eyes, purple hoodie.', { id: 'hero-1' });
  assert.equal(profile.id, 'hero-1');
  assert.equal(profile.face.iris, '#2f8f6a');
  assert.equal(profile.hair.color, '#c0392b');
  assert.equal(profile.face.age, 22);
  assert.ok(profile.hash.length === 16);
  assert.equal(parsed.gender, 'female');
  assert.throws(() => profileFromDescription('test', {}), /id/i);
});

test('the expression list and intensity levels grew in Phase 3', () => {
  for (const name of ['neutral', 'happy', 'sad', 'angry', 'surprised', 'scared', 'crying', 'calm', 'laugh', 'determined', 'nervous', 'disappointed', 'shocked', 'closedsmile', 'strongangry']) {
    assert.ok(FACE_EXPRESSIONS.includes(name), name);
  }
  assert.deepEqual(EXPRESSION_INTENSITY, ['subtle', 'medium', 'strong']);
});

test('the hair list has the new styles', () => {
  for (const style of ['long', 'short', 'ponytail', 'twintails', 'spiky', 'wavy', 'curly', 'layered']) {
    assert.ok(HAIR_STYLES.includes(style), style);
  }
});

test('the provider adapter reports honestly and refuses to fake artwork', async () => {
  const registry = defaultRegistry();
  const status = providerStatus(registry);
  assert.equal(status.length, 3);
  const procedural = status.find((p) => p.id === 'procedural');
  assert.equal(procedural.available, true);
  assert.equal(procedural.canGenerateArtwork, false);
  assert.equal(status.find((p) => p.id === 'local-model').available, false);
  assert.deepEqual(ARTWORK_TASKS, ['character', 'reference-view', 'expression-sheet', 'turnaround']);
  await assert.rejects(requestArtwork(registry, 'procedural', 'character', {}), /does not generate/i);
  await assert.rejects(requestArtwork(registry, 'local-model', 'character', {}), /not available/i);
  await assert.rejects(requestArtwork(registry, 'procedural', 'nonsense', {}), /unknown artwork task/i);
});

test('a provider that can generate artwork is used', async () => {
  const registry = defaultRegistry();
  registry.add({ id: 'fake-model', name: 'Fake model', kind: 'local-model', available: true, needsKey: false, offline: true, note: 'test only', generate: async (req) => ({ ok: true, task: req.task }) });
  const out = await requestArtwork(registry, 'fake-model', 'expression-sheet', { prompt: 'x' });
  assert.equal(out.ok, true);
  assert.equal(out.task, 'expression-sheet');
});
