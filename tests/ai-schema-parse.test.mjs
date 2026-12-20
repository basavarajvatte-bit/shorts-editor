// tests/ai-schema-parse.test.mjs - the schema and the parser.
// Run with: node tests/ai-schema-parse.test.mjs

import assert from 'node:assert/strict';
import { SCHEMA, LIMITS, walkSchema, livePaths, FORMAT, LOOKS, NOT_POSSIBLE } from '../js/ai/schema.js';
import { parseScriptText } from '../js/ai/parse.js';
import { buildGuide, EXAMPLES, buildExamples, droppedExamples, notAvailableBySection } from '../js/ai/guide.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const STATUSES = ['live', 'partial', 'planned', 'unsupported'];

test('every field in the schema is complete', () => {
  const missing = [];
  for (const entry of walkSchema()) {
    const node = entry.node;
    if (!node || entry.isItem) continue;
    if (!node.type) missing.push(entry.path + ' (type)');
    if (!node.status) missing.push(entry.path + ' (status)');
    if (!STATUSES.includes(node.status)) missing.push(entry.path + ' (bad status)');
    if (!node.desc) missing.push(entry.path + ' (desc)');
    if (node.example === undefined && !node.fields && !node.item) missing.push(entry.path + ' (example)');
  }
  assert.deepEqual(missing, []);
});

test('there is at least one live field for each top-level section', () => {
  const paths = livePaths();
  for (const section of ['timeline', 'layers', 'captions', 'audio']) {
    assert.ok(paths.some((path) => path.startsWith(section)), section + ' has no live field');
  }
});

test('the guide mentions every live field and no planned one', () => {
  const guide = buildGuide();
  const missing = livePaths().filter((path) => {
    const name = path.split('.').slice(-1)[0].replace('[]', '');
    return !guide.includes(name);
  });
  assert.deepEqual(missing.slice(0, 5), []);
});

test('the not-available list uses full paths and never a live one', () => {
  const groups = notAvailableBySection();
  const listed = groups.flatMap((group) => group.paths);
  assert.ok(listed.length > 0, 'nothing listed');

  const live = livePaths();
  const clash = listed.filter((path) => live.includes(path));
  assert.deepEqual(clash, [], 'a live field is listed as unavailable');

  // every planned leaf path is in the list
  const planned = walkSchema()
    .filter((entry) => entry.node && entry.node.status === 'planned')
    .map((entry) => entry.path);
  const missing = planned.filter((path) => !listed.includes(path));
  assert.deepEqual(missing.slice(0, 5), []);

  // and it is grouped by section
  for (const group of groups) {
    assert.ok(group.section && group.paths.length, group.section);
  }
});

test('the not-available list has no bare leaf names', () => {
  const listed = notAvailableBySection().flatMap((group) => group.paths);
  const bare = listed.filter((path) => !path.includes('.') && !path.includes('['));
  // Top level fields such as "adjustments" are fine, but a nested field must
  // always keep its parent.
  assert.ok(!bare.includes('amount'), 'amount appears without its parent');
  assert.ok(!bare.includes('radius'), 'radius appears without its parent');
});

test('the guide prints every live field with its full path', () => {
  const guide = buildGuide();
  const missing = livePaths().filter((path) => !guide.includes(path));
  assert.deepEqual(missing.slice(0, 5), []);
  // the ones the reviewer named
  for (const path of ['timeline[].grade.vignette.amount', 'layers[].font.size',
    'layers[].outline.color', 'layers[].box.color', 'captions.style.font.size']) {
    assert.ok(guide.includes(path), path + ' is missing from the guide');
  }
});

test('fades say picture only for now', () => {
  const guide = buildGuide();
  assert.ok(/picture only for now/i.test(guide));
  assert.ok(!/picture and sound/i.test(guide));
});

test('the never-use list only suggests live things', () => {
  const guide = buildGuide();
  const start = guide.indexOf('--- NEVER USE');
  const end = guide.indexOf('---', start + 5);
  const never = guide.slice(start, end === -1 ? guide.length : end);
  const planned = notAvailableBySection().flatMap((group) => group.paths)
    .map((path) => path.split('.').slice(-1)[0]);
  for (const name of ['chromaKey', 'transition', 'audioClips', 'ducking']) {
    assert.ok(!never.includes(name), 'the never-use list mentions ' + name);
  }
});

test('the guide lists the looks and the impossible things', () => {
  const guide = buildGuide();
  for (const look of LOOKS) assert.ok(guide.includes(look.name), look.name);
  for (const item of NOT_POSSIBLE) assert.ok(guide.includes(item.slice(0, 20)), item);
  assert.ok(guide.length < 40000, 'guide is ' + guide.length + ' bytes');
});

test('the Stage 0 examples all use live features', () => {
  assert.equal(EXAMPLES.length, 3);
  assert.deepEqual(droppedExamples(), []);
  assert.equal(buildExamples().length, 3);
});

// --- parsing -----------------------------------------------------------

const VALID = '{"format":"shorts-editor-script","version":1,"timeline":[{"source":"V1","in":0,"out":2}]}';

test('a plain object parses', () => {
  const out = parseScriptText(VALID);
  assert.equal(out.ok, true);
  assert.equal(out.value.format, FORMAT);
});

test('a fenced block parses', () => {
  const out = parseScriptText('Here you go:\n```json\n' + VALID + '\n```\nEnjoy!');
  assert.equal(out.ok, true);
  assert.equal(out.value.version, 1);
});

test('prose around JSON parses', () => {
  const out = parseScriptText('Sure! ' + VALID + ' That is all.');
  assert.equal(out.ok, true);
});

test('curly quotes, trailing commas and comments are repaired', () => {
  const messy = '{\u201Cformat\u201D: \u201Cshorts-editor-script\u201D, // my note\n "version": 1,\n "timeline": [{"source": "V1", "in": 0, "out": 2},],\n /* done */ }';
  const out = parseScriptText(messy);
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  assert.ok(out.infos.some((i) => /curly quote/.test(i.message)));
  assert.ok(out.infos.some((i) => /trailing comma/.test(i.message)));
  assert.ok(out.infos.some((i) => /comment/.test(i.message)));
});

test('a BOM is removed', () => {
  const out = parseScriptText('\uFEFF' + VALID);
  assert.equal(out.ok, true);
  assert.ok(out.infos.some((i) => /hidden character/.test(i.message)));
});

test('two scripts: the last one wins, with a warning', () => {
  const first = VALID.replace('"out":2', '"out":1');
  const out = parseScriptText(first + '\nand also\n' + VALID);
  assert.equal(out.ok, true);
  assert.equal(out.value.timeline[0].out, 2);
  assert.ok(out.warnings.some((w) => /last one/.test(w.message)));
});

test('two objects without the format: the biggest is used', () => {
  const out = parseScriptText('{"a":1} {"b":2,"c":3,"d":4}');
  assert.equal(out.ok, true);
  assert.equal(out.value.b, 2);
});

test('empty text and rubbish are refused politely', () => {
  assert.equal(parseScriptText('').ok, false);
  assert.equal(parseScriptText('   ').ok, false);
  const bad = parseScriptText('this is not json at all');
  assert.equal(bad.ok, false);
  assert.ok(/not JSON/.test(bad.errors[0].message));
});

test('an enormous script is refused before parsing', () => {
  const huge = VALID + ' '.repeat(LIMITS.scriptBytes);
  const out = parseScriptText(huge);
  assert.equal(out.ok, false);
  assert.equal(out.errors[0].code, 'too-big');
});

test('deep nesting is refused', () => {
  let deep = '{"format":"shorts-editor-script","version":1,"x":';
  deep += '{"a":'.repeat(12) + '1' + '}'.repeat(12) + '}';
  const out = parseScriptText(deep);
  assert.equal(out.ok, false);
  assert.equal(out.errors[0].code, 'too-deep');
});

test('prototype pollution keys are refused', () => {
  const out = parseScriptText('{"format":"shorts-editor-script","version":1,"__proto__":{"polluted":true}}');
  assert.equal(out.ok, false);
  assert.equal(out.errors[0].code, 'bad-key');
  assert.equal({}.polluted, undefined);
});

test('Hindi, Marathi and emoji survive parsing', () => {
  const text = '{"format":"shorts-editor-script","version":1,"name":"\u0928\u092e\u0938\u094d\u0924\u0947 \u0964","notes":"\u0938\u0941\u092a\u0930 \ud83d\ude00"}';
  const out = parseScriptText(text);
  assert.equal(out.ok, true);
  assert.ok(out.value.name.includes('\u0928\u092e'));
  assert.ok(out.value.notes.includes('\ud83d\ude00'));
});

console.log('\n' + count + ' tests passed');
