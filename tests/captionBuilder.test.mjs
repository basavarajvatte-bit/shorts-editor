// tests/captionBuilder.test.mjs - tests for js/captionBuilder.js.
// Run with: node tests/captionBuilder.test.mjs

import assert from 'node:assert/strict';
import { buildCues, chunksToWords, MAX_WORDS, MAX_DURATION } from '../js/captionBuilder.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function round(n) {
  return Math.round(n * 100) / 100;
}

// Words one after another, each `per` seconds long.
function words(text, start = 0, per = 0.4) {
  return text.split(' ').map((word, index) => ({
    text: word,
    start: start + index * per,
    end: start + (index + 1) * per,
  }));
}

test('a short sentence becomes one cue', () => {
  const cues = buildCues(words('hello there friend'));
  assert.equal(cues.length, 1);
  assert.equal(cues[0].text, 'hello there friend');
  assert.equal(round(cues[0].start), 0);
  assert.equal(round(cues[0].end), 1.2);
});

test('a cue never holds more than six words', () => {
  const cues = buildCues(words('one two three four five six seven eight'));
  assert.ok(cues.length >= 2, 'split into ' + cues.length);
  for (const cue of cues) {
    assert.ok(cue.text.split(' ').length <= MAX_WORDS, cue.text);
  }
  assert.equal(cues[0].text, 'one two three four five six');
  assert.equal(cues[1].text, 'seven eight');
});

test('a cue never lasts longer than the maximum', () => {
  const slow = words('one two three four five six', 0, 0.8); // 4.8 s in total
  const cues = buildCues(slow);
  for (const cue of cues) {
    assert.ok(cue.end - cue.start <= MAX_DURATION + 0.001, JSON.stringify(cue));
  }
  assert.ok(cues.length > 1);
});

test('a full stop starts a new cue', () => {
  const cues = buildCues(words('Hello there. How are you'));
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, 'Hello there.');
  assert.equal(cues[1].text, 'How are you');
});

test('question marks and ellipsis also break', () => {
  const cues = buildCues(words('Really? Yes\u2026 fine'));
  assert.equal(cues.length, 3);
});

test('cues never overlap', () => {
  const input = [
    { text: 'one', start: 0, end: 0.1 },
    { text: 'two', start: 0.1, end: 0.2 },
    { text: 'three', start: 5, end: 5.2 },
  ];
  const cues = buildCues(input);
  for (let i = 1; i < cues.length; i++) {
    assert.ok(cues[i].start >= cues[i - 1].end, 'cue ' + i + ' overlaps');
  }
});

test('a very short cue is stretched to the minimum', () => {
  const cues = buildCues([{ text: 'hi', start: 2, end: 2.05 }]);
  assert.equal(cues.length, 1);
  assert.ok(cues[0].end - cues[0].start >= 0.3 - 0.001, JSON.stringify(cues[0]));
});

test('cues are clamped to the timeline length', () => {
  const cues = buildCues(words('one two three four', 0, 0.5), { timelineDuration: 1.2 });
  assert.ok(cues.length >= 1);
  for (const cue of cues) {
    assert.ok(cue.start < 1.2, JSON.stringify(cue));
    assert.ok(cue.end <= 1.2 + 0.001, JSON.stringify(cue));
  }
});

test('words after the end of the timeline are dropped', () => {
  const cues = buildCues(words('one two three four five six', 10, 0.4), { timelineDuration: 5 });
  assert.equal(cues.length, 0);
});

test('chunk-only timestamps are split evenly over the chunk', () => {
  const wordsFromChunks = chunksToWords([
    { text: ' and so my fellow', timestamp: [0, 2] },
  ]);
  assert.equal(wordsFromChunks.length, 4);
  assert.equal(round(wordsFromChunks[0].start), 0);
  assert.equal(round(wordsFromChunks[0].end), 0.5);
  assert.equal(round(wordsFromChunks[3].start), 1.5);
  assert.equal(round(wordsFromChunks[3].end), 2);
});

test('chunks with no text are skipped', () => {
  const wordsFromChunks = chunksToWords([{ text: '   ', timestamp: [0, 1] }, { text: 'hi', timestamp: [1, 2] }]);
  assert.equal(wordsFromChunks.length, 1);
  assert.equal(wordsFromChunks[0].text, 'hi');
});

test('a whole chunk becomes cues through the same rules', () => {
  const wordsFromChunks = chunksToWords([
    { text: 'and so my fellow americans ask not what your country can do for you', timestamp: [0, 11] },
  ]);
  const cues = buildCues(wordsFromChunks, { timelineDuration: 11 });
  assert.ok(cues.length >= 2, 'got ' + cues.length);
  for (const cue of cues) {
    assert.ok(cue.text.split(' ').length <= MAX_WORDS, cue.text);
    assert.ok(cue.end <= 11 + 0.001);
  }
  assert.equal(cues[0].text.split(' ')[0], 'and');
});

test('empty input gives no cues', () => {
  assert.deepEqual(buildCues([]), []);
  assert.deepEqual(buildCues(null), []);
  assert.deepEqual(buildCues([{ text: '', start: 0, end: 1 }]), []);
});

test('text is trimmed and extra spaces are removed', () => {
  const cues = buildCues([{ text: '  hello   there ', start: 0, end: 1 }]);
  assert.equal(cues[0].text, 'hello there');
});

console.log('\n' + count + ' tests passed');
