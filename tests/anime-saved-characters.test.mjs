import test from 'node:test';
import assert from 'node:assert/strict';
import { createSavedStore } from '../js/anime/saved-characters.js';

const fake = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('save, replace, load and delete', () => {
  const s = createSavedStore(fake());
  assert.equal(s.save(' Gandhi ', 'a').ok, true);
  s.save('Gandhi', 'b');
  assert.equal(s.list().length, 1);
  assert.equal(s.get('Gandhi').code, 'b');
  s.remove('Gandhi');
  assert.deepEqual(s.list(), []);
});

test('empty name, empty code and blocked storage are refused', () => {
  const s = createSavedStore(fake());
  assert.equal(s.save('', 'a').ok, false);
  assert.equal(s.save('x', '  ').ok, false);
  assert.equal(createSavedStore(null).save('x', 'a').ok, false);
});
