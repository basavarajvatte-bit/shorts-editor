// tests/anime-bridge.test.mjs - screenplay characters to registry designs.
// Run with: node tests/anime-bridge.test.mjs

import assert from 'node:assert/strict';
import { createRegistry } from '../js/anime/character-registry.js';
import { parseStory } from '../js/anime/story-parser.js';
import {
  normaliseName, roleKey, nameMatch, planMappings, applyMappings,
  validateSceneReferences, serialiseMappings, resolveCharacters, withoutMissing,
} from '../js/anime/character-bridge.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function registryWith(names) {
  const registry = createRegistry();
  for (const name of names) registry.add({ name });
  return registry;
}

// A screenplay with the characters we want, in the order we want.
function screenplayOf(cast, scenes) {
  return {
    version: 1,
    characters: cast.map((entry, index) => ({ id: 'c' + (index + 1), name: entry })),
    scenes: scenes.map((scene, index) => ({
      id: 's' + (index + 1),
      number: index + 1,
      characters: scene,
      dialogue: [],
      actions: [],
      expressions: [],
      sound: [],
    })),
  };
}

// --- names -------------------------------------------------------------

test('names are compared without case or punctuation', () => {
  assert.equal(normaliseName('  Ravi  '), 'ravi');
  assert.equal(normaliseName('Ravi!'), 'ravi');
  assert.equal(normaliseName('रवि'), 'रवि');
});

test('a counter at the end of a role word is ignored', () => {
  assert.equal(roleKey('Man 2'), 'man');
  assert.equal(roleKey('Ladka 3'), 'ladka');
});

test('an exact name is a sure match', () => {
  assert.equal(nameMatch('Ravi', 'Ravi').score, 1);
  assert.equal(nameMatch('ravi', 'RAVI').score, 1);
});

test('one letter different is a likely match, not a sure one', () => {
  const match = nameMatch('Ravi', 'Ravj');
  assert.ok(match.score > 0 && match.score < 1, JSON.stringify(match));
});

test('two different names do not match', () => {
  assert.equal(nameMatch('Ravi', 'Sunita').score, 0);
});

test('Devanagari names match themselves', () => {
  assert.equal(nameMatch('रवि', 'रवि').score, 1);
  assert.equal(nameMatch('रवि', 'सुनीता').score, 0);
});

test('a Hinglish name matches its registry spelling', () => {
  assert.equal(nameMatch('Chhotu', 'chhotu').score, 1);
});

// --- planning ----------------------------------------------------------

test('every screenplay character gets a mapping', () => {
  const registry = registryWith(['Ravi', 'Sunita']);
  const plan = planMappings(screenplayOf(['Ravi', 'Sunita'], [['c1', 'c2']]), registry);
  assert.equal(plan.mappings.length, 2);
  assert.equal(plan.mappings[0].registryId, 'CHAR_001');
  assert.equal(plan.mappings[1].registryId, 'CHAR_002');
  assert.equal(plan.mappings[0].needsConfirmation, false);
});

test('the same person is never given two designs', () => {
  const registry = registryWith(['Ravi']);
  const plan = planMappings(screenplayOf(['Ravi', 'Ravi'], [['c1'], ['c2']]), registry);
  assert.equal(plan.mappings[0].registryId, plan.mappings[1].registryId);
});

test('two characters with the same name are flagged', () => {
  const registry = registryWith(['Ravi']);
  const plan = planMappings(screenplayOf(['Ravi', 'Ravi'], [['c1']]), registry);
  assert.ok(plan.warnings.some((warning) => /both called/.test(warning)), plan.warnings.join('|'));
});

test('an uncertain name needs confirmation', () => {
  const registry = registryWith(['Ravi']);
  const plan = planMappings(screenplayOf(['Ravj'], [['c1']]), registry);
  assert.equal(plan.mappings[0].needsConfirmation, true);
  assert.ok(plan.mappings[0].registryId, 'it should still suggest one');
});

test('a character with no design is reported, not invented', () => {
  const registry = registryWith(['Ravi']);
  const plan = planMappings(screenplayOf(['Ravi', 'Sunita'], [['c1', 'c2']]), registry);
  assert.equal(plan.mappings[1].registryId, null);
  assert.ok(plan.warnings.some((warning) => /Sunita/.test(warning)), plan.warnings.join('|'));
});

test('an empty registry produces no matches and no crash', () => {
  const plan = planMappings(screenplayOf(['Ravi'], [['c1']]), createRegistry());
  assert.equal(plan.mappings[0].registryId, null);
});

// --- applying ----------------------------------------------------------

test('scenes end up using registry ids', () => {
  const registry = registryWith(['Ravi', 'Sunita']);
  const screenplay = screenplayOf(['Ravi', 'Sunita'], [['c1', 'c2'], ['c2']]);
  const out = applyMappings(screenplay, registry);
  assert.equal(out.ok, true, out.errors.join(','));
  assert.deepEqual(out.screenplay.scenes[0].characters, ['CHAR_001', 'CHAR_002']);
  assert.deepEqual(out.screenplay.scenes[1].characters, ['CHAR_002']);
});

test('the original screenplay is not changed', () => {
  const registry = registryWith(['Ravi']);
  const screenplay = screenplayOf(['Ravi'], [['c1']]);
  applyMappings(screenplay, registry);
  assert.deepEqual(screenplay.scenes[0].characters, ['c1']);
});

test('a user decision overrides the suggestion', () => {
  const registry = registryWith(['Ravi', 'Sunita']);
  const screenplay = screenplayOf(['Ravi'], [['c1']]);
  const out = applyMappings(screenplay, registry, { c1: 'CHAR_002' });
  assert.deepEqual(out.screenplay.scenes[0].characters, ['CHAR_002']);
});

test('a decision that points at nothing is refused', () => {
  const registry = registryWith(['Ravi']);
  const out = applyMappings(screenplayOf(['Ravi'], [['c1']]), registry, { c1: 'CHAR_999' });
  assert.equal(out.ok, false);
  assert.ok(/does not exist/.test(out.errors[0]), out.errors[0]);
});

test('the screenplay character ids are kept for reference', () => {
  const registry = registryWith(['Ravi']);
  const out = applyMappings(screenplayOf(['Ravi'], [['c1']]), registry);
  assert.deepEqual(out.screenplay.scenes[0].screenplayCharacters, ['c1']);
});

test('the same person keeps one design across five scenes', () => {
  const registry = registryWith(['Ravi']);
  const scenes = [['c1'], ['c1'], ['c1'], ['c1'], ['c1']];
  const out = applyMappings(screenplayOf(['Ravi'], scenes), registry);
  for (const scene of out.screenplay.scenes) {
    assert.deepEqual(scene.characters, ['CHAR_001']);
  }
});

test('two people in one scene both appear', () => {
  const registry = registryWith(['Ravi', 'Sunita']);
  const out = applyMappings(screenplayOf(['Ravi', 'Sunita'], [['c1', 'c2']]), registry);
  assert.equal(out.screenplay.scenes[0].characters.length, 2);
});

// --- validation --------------------------------------------------------

test('a scene with no design is an error', () => {
  const registry = registryWith(['Ravi']);
  const out = applyMappings(screenplayOf(['Ravi'], [['c1']]), registry);
  out.screenplay.scenes[0].characters = ['CHAR_404'];
  const check = validateSceneReferences(out.screenplay, registry);
  assert.equal(check.ok, false);
  assert.ok(/no design/.test(check.errors[0]), check.errors[0]);
});

test('a scene with nobody in it is a warning, not an error', () => {
  const registry = registryWith(['Ravi']);
  const out = applyMappings(screenplayOf(['Ravi'], [['c1']]), registry);
  out.screenplay.scenes[0].characters = [];
  const check = validateSceneReferences(out.screenplay, registry);
  assert.equal(check.ok, true);
  assert.ok(check.warnings.length >= 1);
});

test('a real parsed story bridges to the registry', () => {
  const registry = registryWith(['Ravi', 'Friend']);
  const parsed = parseStory('Ravi stands in the village. Ravi says "You never listen." '
    + 'Later, inside the house, Ravi sits with Friend.');
  assert.equal(parsed.ok, true, parsed.errors.join(','));
  const out = applyMappings(parsed.screenplay, registry);
  assert.equal(out.ok, true, out.errors.join(','));
  assert.ok(out.screenplay.scenes.some((scene) => scene.characters.includes('CHAR_001')), JSON.stringify(out.screenplay.scenes.map((s) => s.characters)));
});

test('mappings survive being saved and read back', () => {
  const saved = serialiseMappings({ c1: 'CHAR_001', c2: null });
  const back = JSON.parse(JSON.stringify(saved));
  assert.equal(back.c1, 'CHAR_001');
  assert.equal(back.c2, null);
});

// --- missing characters (A2.7.6) ---------------------------------------

test('a saved character resolves and a new name is reported missing', () => {
  const registry = registryWith(['Gabbar Singh']);
  const screenplay = screenplayOf(['Gabbar Singh', 'Jai', 'Veeru'], [['c1', 'c2', 'c3']]);
  const out = resolveCharacters(screenplay, registry);
  assert.equal(out.ok, false);
  assert.deepEqual(out.available.map((entry) => entry.name), ['Gabbar Singh']);
  assert.deepEqual(out.missing.map((entry) => entry.name), ['Jai', 'Veeru']);
});

test('nothing is created for a missing name', () => {
  const registry = registryWith(['Gabbar Singh']);
  const before = registry.size;
  resolveCharacters(screenplayOf(['Jai'], [['c1']]), registry);
  assert.equal(registry.size, before);
});

test('a missing name keeps its exact spelling', () => {
  const registry = registryWith([]);
  const out = resolveCharacters(screenplayOf(['Gabbar Singh', 'Jai'], [['c1']]), registry);
  assert.deepEqual(out.missing.map((entry) => entry.name), ['Gabbar Singh', 'Jai']);
});

test('an existing id is reused and never changed', () => {
  const registry = registryWith(['Gabbar Singh']);
  const out = resolveCharacters(screenplayOf(['gabbar singh'], [['c1']]), registry);
  assert.equal(out.matches.c1, 'CHAR_001');
  assert.equal(registry.get('CHAR_001').name, 'Gabbar Singh');
});

test('a spelling variant is matched, not duplicated', () => {
  const registry = registryWith(['Ravi']);
  const out = resolveCharacters(screenplayOf(['Ravj'], [['c1']]), registry);
  assert.equal(out.matches.c1, 'CHAR_001');
  assert.equal(out.available[0].uncertain, true);
});

test('two missing characters are both reported', () => {
  const registry = registryWith([]);
  const out = resolveCharacters(screenplayOf(['Jai', 'Veeru'], [['c1', 'c2']]), registry);
  assert.equal(out.missing.length, 2);
  assert.equal(out.ok, false);
});

test('continuing without the missing characters removes them from the scenes', () => {
  const registry = registryWith(['Gabbar Singh']);
  const screenplay = screenplayOf(['Gabbar Singh', 'Jai'], [['c1', 'c2'], ['c2']]);
  const out = resolveCharacters(screenplay, registry);
  const trimmed = withoutMissing(screenplay, out.missing);
  assert.deepEqual(trimmed.scenes[0].characters, ['c1']);
  assert.deepEqual(trimmed.scenes[1].characters, []);
  assert.deepEqual(trimmed.missingNames, ['jai']);
});

test('dialogue from a missing character is removed with them', () => {
  const registry = registryWith([]);
  const screenplay = screenplayOf(['Jai'], [['c1']]);
  screenplay.scenes[0].dialogue = [{ character: 'c1', text: 'hello' }];
  const out = resolveCharacters(screenplay, registry);
  const trimmed = withoutMissing(screenplay, out.missing);
  assert.equal(trimmed.scenes[0].dialogue.length, 0);
});

test('a story where everyone is saved needs no missing list', () => {
  const registry = registryWith(['Gabbar Singh', 'Jai']);
  const out = resolveCharacters(screenplayOf(['Gabbar Singh', 'Jai'], [['c1', 'c2']]), registry);
  assert.equal(out.ok, true);
  assert.deepEqual(out.missing, []);
});

test('a newly saved character resolves on the next run', () => {
  const registry = registryWith(['Gabbar Singh']);
  const first = resolveCharacters(screenplayOf(['Jai'], [['c1']]), registry);
  assert.equal(first.missing.length, 1);
  registry.add({ name: 'Jai' });
  const second = resolveCharacters(screenplayOf(['Jai'], [['c1']]), registry);
  assert.equal(second.missing.length, 0);
  assert.ok(second.matches.c1.startsWith('CHAR_'));
});


test('a saved alias matches a Devanagari name', () => {
  const registry = createRegistry();
  registry.add({ id: 'CHAR_GABBAR', name: 'Gabbar Singh', aliases: ['गब्बर सिंह'] });
  const screenplay = screenplayOf(['गब्बर सिंह', 'जय'], [['c1', 'c2']]);
  const out = resolveCharacters(screenplay, registry);
  assert.deepEqual(out.available.map((entry) => entry.name), ['गब्बर सिंह']);
  assert.equal(out.matches.c1, 'CHAR_GABBAR');
  assert.deepEqual(out.missing.map((entry) => entry.name), ['जय']);
});

test('a Devanagari name is not matched to a similar-sounding saved name without an alias', () => {
  const registry = createRegistry();
  registry.add({ id: 'CHAR_GABBAR', name: 'Gabbar Singh' });
  const out = resolveCharacters(screenplayOf(['गब्बर सिंह'], [['c1']]), registry);
  assert.equal(out.available.length, 0);
  assert.deepEqual(out.missing.map((entry) => entry.name), ['गब्बर सिंह']);
});

test('a missing Devanagari character is never invented', () => {
  const registry = createRegistry();
  registry.add({ id: 'CHAR_GABBAR', name: 'Gabbar Singh', aliases: ['गब्बर'] });
  const before = registry.size;
  resolveCharacters(screenplayOf(['गब्बर', 'वीरू'], [['c1', 'c2']]), registry);
  assert.equal(registry.size, before);
});

console.log('\n' + count + ' tests passed');
