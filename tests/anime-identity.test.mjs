import test from 'node:test';
import assert from 'node:assert';
import {
  createProfile, lockIdentity, applyOverrides, validateIdentity, duplicateProfile,
  serializeProfile, parseProfile, identityHash, PROFILE_VERSION, EYE_SHAPES,
} from '../js/anime/art/identity.js';
import { createCharacterStore, CAST } from '../js/anime/art/character-store.js';

test('a profile needs an id and fills every field', () => {
  assert.throws(() => createProfile({}), /id/i);
  const profile = createProfile({ id: 'meera' });
  assert.equal(profile.id, 'meera');
  assert.equal(profile.version, PROFILE_VERSION);
  for (const group of ['face', 'hair', 'body', 'clothing', 'style']) assert.ok(profile[group], group);
  assert.ok(profile.hash && profile.hash.length === 16);
});

test('the same design always gives the same hash', () => {
  const a = createProfile({ id: 'x', face: { skin: '#ffe0c8' } });
  const b = createProfile({ id: 'y', face: { skin: '#ffe0c8' } });
  assert.equal(a.hash, b.hash);
  const c = createProfile({ id: 'x', face: { skin: '#c98b5a' } });
  assert.notEqual(a.hash, c.hash);
});

test('the lock freezes the identity', () => {
  const locked = lockIdentity(createProfile({ id: 'meera' }));
  assert.equal(Object.isFrozen(locked), true);
  assert.equal(Object.isFrozen(locked.face), true);
  assert.throws(() => { 'use strict'; locked.face.skin = '#000'; }, TypeError);
});

test('an expression override never changes the identity', () => {
  const profile = createProfile({ id: 'meera', face: { skin: '#ffe0c8' } });
  const { profile: sceneProfile, overrides } = applyOverrides(profile, { expression: 'happy', view: 'side', lighting: 'sunset' });
  assert.equal(overrides.expression, 'happy');
  assert.equal(sceneProfile.face.skin, profile.face.skin);
  assert.equal(sceneProfile.hair.color, profile.hair.color);
  const check = validateIdentity(profile, sceneProfile);
  assert.equal(check.ok, true, JSON.stringify(check.diffs));
});

test('a changed eye shape or hair colour is caught', () => {
  const profile = createProfile({ id: 'meera', face: { eyeShape: 'round' }, hair: { color: '#3a2a22' } });
  const changed = JSON.parse(JSON.stringify(profile));
  changed.face.eyeShape = 'sharp';
  changed.hair.color = '#ff0000';
  const check = validateIdentity(profile, changed);
  assert.equal(check.ok, false);
  const fields = check.diffs.map((d) => d.field);
  assert.ok(fields.includes('face.eyeShape'));
  assert.ok(fields.includes('hair.color'));
});

test('a different character id is caught', () => {
  const a = createProfile({ id: 'meera' });
  const b = createProfile({ id: 'arjun' });
  const check = validateIdentity(a, b);
  assert.equal(check.ok, false);
  assert.equal(check.diffs[0].field, 'id');
});

test('duplicating gives a new id but the same design', () => {
  const base = createProfile({ id: 'meera', face: { skin: '#ffe0c8' } });
  const copy = duplicateProfile(base, 'meera-2');
  assert.equal(copy.id, 'meera-2');
  assert.equal(copy.face.skin, base.face.skin);
  // the design fingerprint stays the same (same design), only the id changes
  assert.equal(copy.hash, base.hash);
  assert.equal(validateIdentity(base, copy).ok, false);
});

test('a saved profile comes back exactly', () => {
  const profile = createProfile({ id: 'kiran', hair: { style: 'ponytail' } });
  const parsed = parseProfile(serializeProfile(profile));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.profile, profile);
});

test('damaged, empty and old-version text is refused clearly', () => {
  assert.equal(parseProfile('not json').ok, false);
  assert.equal(parseProfile('{}').ok, false);
  assert.equal(parseProfile(JSON.stringify({ v: 0, profile: { id: 'x' } })).ok, false);
  const edited = JSON.parse(serializeProfile(createProfile({ id: 'x' })));
  edited.profile.face.skin = '#000000';
  assert.equal(parseProfile(JSON.stringify(edited)).ok, false);
});

test('the cast has five different characters', () => {
  assert.equal(CAST.length, 5);
  assert.equal(new Set(CAST.map((c) => c.id)).size, 5);
  assert.equal(new Set(CAST.map((c) => c.hash)).size, 5);
  assert.equal(new Set(CAST.map((c) => c.hair.style)).size >= 3, true);
  assert.equal(new Set(CAST.map((c) => c.clothing.shirt)).size, 5);
});

function fakeStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
    _data: data,
  };
}

test('the store saves, loads, duplicates and deletes', () => {
  const area = fakeStorage();
  const store = createCharacterStore(area);
  store.load();
  const profile = createProfile({ id: 'meera', hair: { style: 'long' } });
  assert.equal(store.save(profile).ok, true);
  assert.equal(store.get('meera').hair.style, 'long');
  const dup = store.duplicate('meera', 'meera-2');
  assert.equal(dup.ok, true);
  assert.equal(dup.profile.id, 'meera-2');
  assert.equal(store.duplicate('meera', 'meera-2').ok, false);
  assert.equal(store.remove('meera'), true);
  // a fresh store on the same storage gets the saved characters back
  const again = createCharacterStore(area);
  const list = again.load();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'meera-2');
});

test('a full storage is reported, not thrown', () => {
  const area = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  const store = createCharacterStore(area);
  store.load();
  const result = store.save(createProfile({ id: 'meera' }));
  assert.equal(result.ok, false);
  assert.match(result.error, /storage is full/i);
});

test('a damaged saved record is skipped, the rest still load', () => {
  const area = fakeStorage();
  area.setItem('anime-studio.characters.v1', JSON.stringify({
    good: serializeProfile(createProfile({ id: 'good' })),
    bad: 'not-json-at-all',
  }));
  const store = createCharacterStore(area);
  const list = store.load();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'good');
});

test('eye shapes are a real list and the default profile uses one', () => {
  assert.ok(EYE_SHAPES.includes('round'));
  assert.ok(EYE_SHAPES.includes('sharp'));
  assert.ok(EYE_SHAPES.includes(createProfile({ id: 'x' }).face.eyeShape));
});
