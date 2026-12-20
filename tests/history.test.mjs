// tests/history.test.mjs - tests for the undo/redo stack in js/history.js.
// Run with: node tests/history.test.mjs

import assert from 'node:assert/strict';
import { createHistory, DEFAULT_LIMIT } from '../js/history.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

test('a fresh stack can do nothing', () => {
  const history = createHistory();
  assert.equal(history.canUndo(), false);
  assert.equal(history.canRedo(), false);
  assert.equal(history.undo('now'), null);
  assert.equal(history.redo('now'), null);
});

test('push then undo hands back the old state', () => {
  const history = createHistory();
  history.push('A');
  assert.equal(history.canUndo(), true);
  assert.equal(history.undo('B'), 'A');
  assert.equal(history.canUndo(), false);
  assert.equal(history.canRedo(), true);
});

test('undo then redo returns to the newer state', () => {
  const history = createHistory();
  history.push('A');
  const before = history.undo('B');   // back to A, B kept for redo
  assert.equal(before, 'A');
  assert.equal(history.redo('A'), 'B');
  assert.equal(history.canRedo(), false);
});

test('several steps work in both directions', () => {
  const history = createHistory();
  history.push('A');
  history.push('B');
  history.push('C');

  assert.equal(history.undo('D'), 'C');
  assert.equal(history.undo('C'), 'B');
  assert.equal(history.redo('B'), 'C');
  assert.equal(history.redo('C'), 'D');
});

test('a new change clears the redo list', () => {
  const history = createHistory();
  history.push('A');
  history.undo('B');
  assert.equal(history.canRedo(), true);

  history.push('C');                  // new edit
  assert.equal(history.canRedo(), false);
  assert.equal(history.redo('C'), null);
});

test('the limit drops the oldest steps', () => {
  const history = createHistory(3);
  history.push('1');
  history.push('2');
  history.push('3');
  history.push('4');                  // "1" falls off
  assert.equal(history.undoCount(), 3);

  assert.equal(history.undo('5'), '4');
  assert.equal(history.undo('4'), '3');
  assert.equal(history.undo('3'), '2');
  assert.equal(history.undo('2'), null); // "1" is gone
});

test('the redo list is capped too', () => {
  const history = createHistory(2);
  history.push('A');
  history.push('B');
  history.undo('C');
  history.undo('B');
  assert.equal(history.redoCount(), 2);

  history.push('X');
  history.push('Y');                  // redo list cleared anyway
  assert.equal(history.redoCount(), 0);
});

test('the default limit is 50', () => {
  assert.equal(DEFAULT_LIMIT, 50);
  const history = createHistory();
  for (let i = 0; i < 80; i++) history.push('step' + i);
  assert.equal(history.undoCount(), 50);
});

test('clear empties both lists', () => {
  const history = createHistory();
  history.push('A');
  history.undo('B');
  history.clear();
  assert.equal(history.canUndo(), false);
  assert.equal(history.canRedo(), false);
});

test('a silly limit still leaves a working stack', () => {
  const history = createHistory(0);
  history.push('A');
  assert.equal(history.canUndo(), true);
  assert.equal(history.undo('B'), 'A');
});

console.log('\n' + count + ' tests passed');
