// tests/anime-scene-timeline.test.mjs - project time to scene time, and fades.
// Run with: node tests/anime-scene-timeline.test.mjs

import assert from 'node:assert/strict';
import {
  blankStoryboard, addScene, setDuration, setTransition, sceneStarts,
  totalDuration, sceneAt, fadeAt,
} from '../js/anime/storyboard-system.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function boardOf(durations, transitions = []) {
  let board = blankStoryboard({ title: 'Timeline' });
  durations.forEach((duration, index) => {
    board = addScene(board, { title: 'S' + (index + 1), duration, transition: transitions[index] || 'cut' });
  });
  return board;
}

test('three scenes of four seconds last twelve', () => {
  const board = boardOf([4, 4, 4]);
  assert.deepEqual(sceneStarts(board), [0, 4, 8]);
  assert.equal(totalDuration(board), 12);
});

test('uneven scenes still add up', () => {
  const board = boardOf([2, 5.5, 1]);
  assert.deepEqual(sceneStarts(board), [0, 2, 7.5]);
  assert.equal(totalDuration(board), 8.5);
});

test('a time inside the first scene maps to it', () => {
  const found = sceneAt(boardOf([4, 4, 4]), 1.5);
  assert.equal(found.index, 0);
  assert.equal(found.local, 1.5);
});

test('a time at a boundary belongs to the later scene', () => {
  const found = sceneAt(boardOf([4, 4, 4]), 4);
  assert.equal(found.index, 1);
  assert.equal(found.local, 0);
});

test('a time in the last scene maps correctly', () => {
  const found = sceneAt(boardOf([4, 4, 4]), 10);
  assert.equal(found.index, 2);
  assert.equal(found.local, 2);
});

test('the end of the story is clamped inside the last scene', () => {
  const found = sceneAt(boardOf([4, 4, 4]), 99);
  assert.equal(found.index, 2);
  assert.ok(found.local <= 4);
});

test('a negative time becomes the start', () => {
  const found = sceneAt(boardOf([4, 4]), -5);
  assert.equal(found.index, 0);
  assert.equal(found.local, 0);
});

test('the mapping is deterministic and reversible', () => {
  const board = boardOf([3, 5, 2]);
  const forward = [0, 1, 2.9, 3, 5, 7.9, 8, 9.5].map((t) => sceneAt(board, t));
  const backward = [9.5, 8, 7.9, 5, 3, 2.9, 1, 0].map((t) => sceneAt(board, t)).reverse();
  assert.deepEqual(forward, backward);
});

test('every second of the story maps to some scene', () => {
  const board = boardOf([3, 2, 4]);
  const total = totalDuration(board);
  for (let t = 0; t < total; t += 0.25) {
    const found = sceneAt(board, t);
    assert.ok(found && found.scene, String(t));
    assert.ok(found.local >= 0 && found.local <= found.scene.duration + 1e-9, String(t));
  }
});

test('changing a duration moves the later scenes', () => {
  let board = boardOf([4, 4, 4]);
  board = setDuration(board, board.scenes[0].id, 8).storyboard;
  assert.deepEqual(sceneStarts(board), [0, 8, 12]);
  assert.equal(sceneAt(board, 8).index, 1);
});

test('an empty storyboard has no scene at any time', () => {
  assert.equal(sceneAt(blankStoryboard({}), 3), null);
});

test('no fade on a cut', () => {
  const board = boardOf([4, 4], ['cut', 'cut']);
  assert.equal(fadeAt(board, 0), 0);
  assert.equal(fadeAt(board, 2), 0);
  assert.equal(fadeAt(board, 3.9), 0);
});

test('a fade is black at the edges and clear in the middle', () => {
  const board = boardOf([4], ['fade']);
  assert.equal(fadeAt(board, 0), 1);
  assert.equal(fadeAt(board, 2), 0);
  // The fade lasts half a second, so 3.95 s is 90% of the way to black.
  assert.equal(Math.round(fadeAt(board, 3.95) * 100) / 100, 0.9);
});

test('a fade in the middle of the story still works', () => {
  const board = boardOf([4, 4], ['cut', 'fade']);
  assert.equal(fadeAt(board, 4), 1);
  assert.equal(fadeAt(board, 6), 0);
});

test('a very short scene does not produce a negative fade', () => {
  const board = boardOf([0.6], ['fade']);
  for (let t = 0; t < 0.6; t += 0.05) {
    const value = fadeAt(board, t);
    assert.ok(value >= 0 && value <= 1, String(value));
  }
});

test('the fade is deterministic', () => {
  const board = boardOf([4], ['fade']);
  assert.equal(fadeAt(board, 3.8), fadeAt(board, 3.8));
});

console.log('\n' + count + ' tests passed');
