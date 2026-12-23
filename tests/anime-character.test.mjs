// tests/anime-character.test.mjs - the registry, the prompt parser, expressions.
// Run with: node tests/anime-character.test.mjs

import assert from 'node:assert/strict';
import { createRegistry, CHARACTER_FIELDS } from '../js/anime/character-registry.js';
import { parseCharacterPrompt, splitBlocks } from '../js/anime/character-prompt-parser.js';
import { EXPRESSIONS, expressionNumbers, applyExpression, isExpression } from '../js/anime/expression-system.js';
import { paramsFromCharacter, colourFrom, hairStyleFrom, designLimitations } from '../js/anime/character-design.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const PROMPT = `CHARACTER_ID: CHAR_001
NAME: Ravi
APPEARANCE: 22 year old man, oval face, sharp chin
EYES: large, dark brown
HAIR: short black, side part
BODY: slim, 5 foot 9
CLOTHING: blue shirt and grey trousers
ACCESSORIES: none
PERSONALITY: quiet, quick to anger
DEFAULT_EXPRESSION: neutral
DEFAULT_POSE: standing

---

CHARACTER_ID: CHAR_002
NAME: Sunita
EYES: round, green
HAIR: long black braid
CLOTHING: red saree
PERSONALITY: patient
DEFAULT_EXPRESSION: happy`;

// --- the registry ------------------------------------------------------

test('a character can be added and read back', () => {
  const registry = createRegistry();
  const out = registry.add({ name: 'Ravi', hairColour: 'black' });
  assert.equal(out.ok, true, out.errors.join(','));
  assert.equal(out.character.id, 'CHAR_001');
  assert.equal(registry.get('CHAR_001').name, 'Ravi');
});

test('ids are unique and keep counting', () => {
  const registry = createRegistry();
  registry.add({ name: 'A' });
  registry.add({ name: 'B' });
  registry.add({ name: 'C' });
  assert.deepEqual(registry.list().map((c) => c.id), ['CHAR_001', 'CHAR_002', 'CHAR_003']);
});

test('a duplicate id is refused with a clear message', () => {
  const registry = createRegistry();
  registry.add({ name: 'A', id: 'CHAR_001' });
  const second = registry.add({ name: 'B', id: 'CHAR_001' });
  assert.equal(second.ok, false);
  assert.ok(/already used/.test(second.errors[0]), second.errors[0]);
});

test('a character with no name is refused', () => {
  const registry = createRegistry();
  const out = registry.add({ hairColour: 'black' });
  assert.equal(out.ok, false);
  assert.ok(/needs a name/.test(out.errors[0]), out.errors[0]);
});

test('missing fields are marked as assumptions, not invented', () => {
  const registry = createRegistry();
  const out = registry.add({ name: 'Ravi' });
  assert.ok(out.character.assumptions.length >= 3, String(out.character.assumptions.length));
  assert.ok(out.character.assumptions.some((note) => /hairStyle/.test(note)), out.character.assumptions.join('|'));
});

test('editing a field clears its assumption', () => {
  const registry = createRegistry();
  registry.add({ name: 'Ravi' });
  registry.update('CHAR_001', { hairStyle: 'short black' });
  const after = registry.get('CHAR_001');
  assert.ok(!after.assumptions.some((note) => /hairStyle/.test(note)), after.assumptions.join('|'));
  assert.equal(after.hairStyle, 'short black');
});

test('editing an unknown character is refused', () => {
  const registry = createRegistry();
  assert.equal(registry.update('CHAR_999', { name: 'x' }).ok, false);
});

test('deleting a character removes it', () => {
  const registry = createRegistry();
  registry.add({ name: 'A' });
  assert.equal(registry.remove('CHAR_001'), true);
  assert.equal(registry.get('CHAR_001'), null);
  assert.equal(registry.size, 0);
});

test('the registry survives a save and restore', () => {
  const registry = createRegistry();
  registry.add({ name: 'Ravi', hairColour: 'black' });
  registry.add({ name: 'Sunita' });
  const json = JSON.parse(JSON.stringify(registry.toJSON()));

  const back = createRegistry();
  back.fromJSON(json);
  assert.equal(back.size, 2);
  assert.equal(back.get('CHAR_002').name, 'Sunita');
  assert.equal(back.get('CHAR_001').hairColour, 'black');
});

test('a broken save does not crash the restore', () => {
  const registry = createRegistry();
  registry.fromJSON(null);
  assert.equal(registry.size, 0);
  registry.fromJSON({ characters: [null, {}, { id: 'X' }] });
  assert.equal(registry.size, 0);
});

test('validation complains when there are no characters', () => {
  assert.equal(createRegistry().validate().ok, false);
});

// --- the prompt parser -------------------------------------------------

test('two characters separated by dashes are both read', () => {
  const out = parseCharacterPrompt(PROMPT);
  assert.equal(out.ok, true, out.errors.join(','));
  assert.equal(out.characters.length, 2);
  assert.equal(out.characters[0].name, 'Ravi');
  assert.equal(out.characters[1].name, 'Sunita');
});

test('a second CHARACTER_ID starts a new block without dashes', () => {
  const text = 'CHARACTER_ID: CHAR_001\nNAME: A\n\nCHARACTER_ID: CHAR_002\nNAME: B';
  const blocks = splitBlocks(text);
  assert.equal(blocks.length, 2);
});

test('the fields are mapped to the registry names', () => {
  const out = parseCharacterPrompt(PROMPT);
  const ravi = out.characters[0];
  assert.equal(ravi.id, 'CHAR_001');
  assert.ok(/oval face/.test(ravi.face), ravi.face);
  assert.ok(/dark brown/.test(ravi.eyeShape), ravi.eyeShape);
  assert.ok(/side part/.test(ravi.hairStyle), ravi.hairStyle);
  assert.ok(/blue shirt/.test(ravi.clothing), ravi.clothing);
});

test('a missing NAME is an error that names the block', () => {
  const out = parseCharacterPrompt('CHARACTER_ID: CHAR_001\nHAIR: black');
  assert.equal(out.ok, false);
  assert.ok(/no NAME/.test(out.errors[0]), out.errors[0]);
});

test('two blocks with the same id are refused', () => {
  const out = parseCharacterPrompt('CHARACTER_ID: CHAR_001\nNAME: A\n---\nCHARACTER_ID: CHAR_001\nNAME: B');
  assert.equal(out.ok, false);
  assert.ok(/repeats the id/.test(out.errors[0]), out.errors[0]);
});

test('a field the renderer does not know is kept, with a warning', () => {
  const out = parseCharacterPrompt('NAME: Ravi\nFAVOURITE_FOOD: poha');
  assert.equal(out.ok, true);
  assert.equal(out.characters[0].extras.FAVOURITE_FOOD, 'poha');
  assert.ok(out.warnings.some((warning) => /FAVOURITE_FOOD/.test(warning)), out.warnings.join('|'));
});

test('a wrapped line stays with its field', () => {
  const out = parseCharacterPrompt('NAME: Ravi\nCLOTHING: blue shirt\nand grey trousers');
  assert.ok(/grey trousers/.test(out.characters[0].clothing), out.characters[0].clothing);
});

test('empty text is refused politely', () => {
  const out = parseCharacterPrompt('   ');
  assert.equal(out.ok, false);
  assert.ok(/empty/.test(out.errors[0]), out.errors[0]);
});

test('a Hindi name is kept as written', () => {
  const out = parseCharacterPrompt('NAME: रवि\nHAIR: काला');
  assert.equal(out.ok, true);
  assert.equal(out.characters[0].name, 'रवि');
  assert.equal(out.characters[0].hairStyle, 'काला');
});

test('a Hinglish name is kept as written', () => {
  const out = parseCharacterPrompt('NAME: Chhotu\nCLOTHING: safed kurta');
  assert.equal(out.characters[0].name, 'Chhotu');
  assert.equal(out.characters[0].clothing, 'safed kurta');
});

test('parsed characters go into the registry with their ids', () => {
  const registry = createRegistry();
  const parsed = parseCharacterPrompt(PROMPT);
  for (const spec of parsed.characters) {
    const added = registry.add(spec);
    assert.equal(added.ok, true, added.errors.join(','));
  }
  assert.equal(registry.size, 2);
  assert.equal(registry.get('CHAR_002').name, 'Sunita');
});

// --- expressions -------------------------------------------------------

test('there are at least sixteen expressions', () => {
  assert.ok(EXPRESSIONS.length >= 16, String(EXPRESSIONS.length));
  // The sixteen the brief names, plus the two A2.2 had.
  for (const name of ['neutral', 'happy', 'sad', 'angry', 'surprised', 'afraid', 'crying',
    'laughing', 'smiling', 'confused', 'embarrassed', 'disgusted', 'determined', 'worried',
    'shy', 'shocked', 'thinking']) {
    assert.ok(isExpression(name), name);
  }
});

test('each expression moves eyes, brows and mouth', () => {
  for (const name of EXPRESSIONS) {
    const numbers = expressionNumbers(name);
    for (const key of ['browTilt', 'browLift', 'eyeOpen', 'mouthCurve', 'mouthOpen', 'blush', 'tears']) {
      assert.equal(typeof numbers[key], 'number', name + ' ' + key);
    }
  }
});

test('angry and happy really differ', () => {
  const angry = expressionNumbers('angry');
  const happy = expressionNumbers('happy');
  assert.ok(angry.browTilt < 0 && happy.browTilt >= 0, JSON.stringify({ angry, happy }));
  assert.ok(happy.mouthCurve > angry.mouthCurve);
});

test('an unknown expression falls back to neutral', () => {
  assert.deepEqual(expressionNumbers('moody'), expressionNumbers('neutral'));
});

test('an expression does not change the character, only the face', () => {
  const registry = createRegistry();
  registry.add({ name: 'Ravi', hairColour: 'black' });
  const before = registry.get('CHAR_001');
  const pose = applyExpression({ blink: 1, mouth: 0, tilt: 0 }, 'angry');
  const after = registry.get('CHAR_001');
  assert.deepEqual(before, after);
  assert.equal(pose.browTilt < 0, true);
});

test('talking still opens the mouth under a neutral expression', () => {
  const pose = applyExpression({ blink: 1, mouth: 0.8 }, 'neutral');
  assert.equal(pose.mouth, 0.8);
});

// --- the design mapper -------------------------------------------------

test('colours are read from words', () => {
  assert.equal(colourFrom('short black hair', '#fff'), '#2a2230');
  assert.equal(colourFrom('dark brown', '#fff'), '#6b4a34');
  assert.equal(colourFrom('#123456 hair', '#fff'), '#123456');
  assert.equal(colourFrom('nothing here', '#abc'), '#abc');
});

test('hair style comes from the words', () => {
  assert.equal(hairStyleFrom('short bob'), 'bob');
  assert.equal(hairStyleFrom('long braid'), 'long');
});

test('a character becomes renderer parameters', () => {
  const params = paramsFromCharacter({ hairStyle: 'short black', hairColour: 'black', eyeColour: 'green', clothing: 'red saree' });
  assert.equal(params.hairStyle, 'bob');
  assert.equal(params.hair, '#2a2230');
  assert.equal(params.eye, '#4f9a5c');
  assert.equal(params.outfit, '#c0392b');
});

test('what the renderer cannot show is reported, not dropped', () => {
  const limits = designLimitations({ footwear: 'sandals', age: '22', voice: 'deep' });
  assert.ok(limits.some((line) => /footwear/.test(line)), limits.join('|'));
  assert.ok(limits.some((line) => /voice/.test(line)), limits.join('|'));
});

test('the registry keeps every field the brief asks for', () => {
  for (const field of ['id', 'name', 'age', 'gender', 'face', 'eyeShape', 'eyeColour', 'browShape',
    'hairStyle', 'hairColour', 'skinTone', 'bodyProportions', 'heightCategory', 'clothing',
    'footwear', 'accessories', 'defaultPose', 'personality', 'voice', 'reference']) {
    assert.ok(CHARACTER_FIELDS.includes(field), field);
  }
});



// --- saved design versus missing design --------------------------------

test('a saved look is a real design', () => {
  const params = paramsFromCharacter({ id: 'A', look: { hairColour: '#123456', clothing: '#654321' } });
  assert.equal(params.missingDesign, false);
});

test('a design written in words is a real design', () => {
  const params = paramsFromCharacter({ hairColour: 'black', clothing: 'red saree' });
  assert.equal(params.missingDesign, false);
  assert.notEqual(params.hair, '#8d8d8d');
});

test('a character with no design at all is marked missing', () => {
  assert.equal(paramsFromCharacter({ id: 'B' }).missingDesign, true);
  assert.equal(paramsFromCharacter(null).missingDesign, true);
});

test('a missing design is drawn muted, not as a finished character', () => {
  const missing = paramsFromCharacter({ id: 'C' });
  assert.equal(missing.hair, '#8d8d8d');
  assert.equal(missing.outfit, '#a5a5a5');
});

test('the missing-design state is deterministic', () => {
  assert.equal(paramsFromCharacter({ id: 'D' }).missingDesign, paramsFromCharacter({ id: 'D' }).missingDesign);
});


test('a word-based hair colour is a real colour, not the default pink', () => {
  const params = paramsFromCharacter({ hairColour: 'black', clothing: 'blue kurta' });
  assert.equal(params.missingDesign, false);
  assert.notEqual(params.hair, '#f2a0c0');
  assert.notEqual(params.outfit, '#4a6fd4');
});

test('a saved look keeps its own hair colour', () => {
  const params = paramsFromCharacter({ look: { hairColour: '#123456' } });
  assert.equal(params.hair, '#123456');
});

console.log('\n' + count + ' tests passed');
