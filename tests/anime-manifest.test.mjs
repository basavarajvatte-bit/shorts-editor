// tests/anime-manifest.test.mjs - the Production Manifest: schema, versioning,
// migration and safe serialisation. Phase 1 (Anime Studio 2.0).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MANIFEST_VERSION, blankManifest, validateManifest, migrateManifest, serializeManifest, parseManifest,
  manifestFromPlan, manifestDuration, manifestShots, referencedAssets, manifestSummary,
} from '../js/anime/manifest.js';
import { FORMAT_VERSION, validateProduction } from '../js/anime/production-format.js';

const plan = () => ({
  version: FORMAT_VERSION,
  characters: [{ id: 'CHAR_A', name: 'Amit' }, { id: 'CHAR_B', name: 'Riya' }],
  scenes: [
    { id: 'S1', shots: [
      { id: 'S1A', shot: 'medium', duration: 3, characters: [
        { characterId: 'CHAR_A', action: 'idle', expression: 'happy', start: 0, duration: 3 },
      ] },
      { id: 'S1B', shot: 'wide', duration: 2, characters: [
        { characterId: 'CHAR_B', action: 'walk', start: 0, duration: 2, dialogue: 'Chalo.' },
      ] },
    ] },
    { id: 'S2', shots: [
      { id: 'S2A', shot: 'close', duration: 2, transition: 'fade', characters: [
        { characterId: 'CHAR_A', action: 'turn', start: 0, duration: 2 },
      ] },
    ] },
  ],
});

const good = () => manifestFromPlan(plan(), { title: 'Test film', identities: { CHAR_A: 'hash-a' } }).manifest;

test('a manifest built from a valid plan is valid', () => {
  const result = manifestFromPlan(plan(), { title: 'Test film' });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const check = validateManifest(result.manifest);
  assert.equal(check.ok, true, JSON.stringify(check.errors));
});

test('the manifest carries the plan duration, scenes, shots and characters', () => {
  const m = good();
  assert.equal(m.version, MANIFEST_VERSION);
  assert.equal(m.project.duration, 7);
  assert.equal(manifestDuration(m), 7);
  assert.equal(m.scenes.length, 2);
  assert.equal(manifestShots(m).length, 3);
  assert.deepEqual(m.characters.map((c) => c.id), ['CHAR_A', 'CHAR_B']);
  assert.equal(m.characters[0].identityHash, 'hash-a');
  assert.equal(m.characters[1].identityHash, null);
});

test('shot start times are the running sum of the durations', () => {
  const shots = manifestShots(good());
  assert.deepEqual(shots.map((s) => s.start), [0, 3, 5]);
  assert.deepEqual(shots.map((s) => s.end), [3, 5, 7]);
});

test('an invalid plan gives a manifest error, not a half-built manifest', () => {
  const bad = plan();
  bad.scenes[0].shots[0].characters[0].action = 'backflip';
  const result = manifestFromPlan(bad, { title: 'x' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
});

test('a manifest without a title is refused', () => {
  const m = good();
  m.project.title = '';
  assert.equal(validateManifest(m).ok, false);
});

test('a wrong manifest version is refused', () => {
  const m = good();
  m.version = 99;
  const result = validateManifest(m);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /version/i);
});

test('duplicate shot ids are refused', () => {
  const m = good();
  m.scenes[0].shots[1].id = 'S1A';
  const result = validateManifest(m);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /Duplicate shot id/.test(e)));
});

test('a shot naming a character that is not in the manifest is refused', () => {
  const m = good();
  m.scenes[0].shots[0].characters.push('CHAR_GHOST');
  const result = validateManifest(m);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /CHAR_GHOST/.test(e)));
});

test('a missing asset reference is refused', () => {
  const m = good();
  m.scenes[0].shots[0].assets = ['asset-bg-1'];
  const result = validateManifest(m);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /asset-bg-1/.test(e)));
  // adding the asset makes it valid
  m.assets.push({ id: 'asset-bg-1', kind: 'background', version: 1 });
  assert.equal(validateManifest(m).ok, true);
  assert.deepEqual(referencedAssets(m), ['asset-bg-1']);
});

test('an unknown render or quality status is refused', () => {
  const m = good();
  m.render.status = 'finished';
  assert.equal(validateManifest(m).ok, false);
  const q = good();
  q.quality.status = 'great';
  assert.equal(validateManifest(q).ok, false);
});

test('render and quality status for a known shot is accepted', () => {
  const m = good();
  m.render.status = 'done';
  m.render.shots.S1A = { status: 'done' };
  m.quality.status = 'pass';
  m.quality.shots.S1A = { status: 'pass' };
  assert.equal(validateManifest(m).ok, true, JSON.stringify(validateManifest(m).errors));
});

test('a render status for an unknown shot is refused', () => {
  const m = good();
  m.render.shots.S9Z = { status: 'done' };
  assert.equal(validateManifest(m).ok, false);
});

test('an audio entry with an unknown kind or bad timing is refused', () => {
  const m = good();
  m.audio.push({ kind: 'dialogue', shotId: 'S1A', start: 0, duration: 1 });
  assert.equal(validateManifest(m).ok, true, JSON.stringify(validateManifest(m).errors));
  m.audio.push({ kind: 'noise', shotId: 'S1A', start: 0, duration: 1 });
  assert.equal(validateManifest(m).ok, false);
  const bad = good();
  bad.audio.push({ kind: 'music', shotId: 'S1A', start: -1, duration: 0 });
  assert.equal(validateManifest(bad).ok, false);
});

test('a version 0 manifest migrates to version 1 and stays valid', () => {
  const m = good();
  const old = JSON.parse(JSON.stringify(m));
  delete old.version;
  const migrated = migrateManifest(old);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.from, 0);
  assert.equal(migrated.manifest.version, MANIFEST_VERSION);
  assert.equal(validateManifest(migrated.manifest).ok, true);
  assert.equal(migrated.manifest.project.duration, 7);
});

test('a current manifest is not reported as migrated', () => {
  const migrated = migrateManifest(good());
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, false);
});

test('a future manifest version is refused, not guessed', () => {
  const m = good();
  m.version = 7;
  const migrated = migrateManifest(m);
  assert.equal(migrated.ok, false);
  assert.match(migrated.errors[0], /version/i);
});

test('serialise and parse round-trip the same manifest', () => {
  const m = good();
  const written = serializeManifest(m);
  assert.equal(written.ok, true, JSON.stringify(written.errors));
  const read = parseManifest(written.text);
  assert.equal(read.ok, true, JSON.stringify(read.errors));
  assert.deepEqual(read.manifest, m);
});

test('serialising an invalid manifest writes nothing', () => {
  const m = good();
  m.project.title = '';
  const written = serializeManifest(m);
  assert.equal(written.ok, false);
  assert.equal(written.text, '');
});

test('a manifest that cannot be turned into JSON is reported, not thrown', () => {
  const m = good();
  m.self = m; // a loop
  const written = serializeManifest(m);
  assert.equal(written.ok, false);
  assert.match(written.errors[0], /could not be written/i);
});

test('parsing bad or oversized text gives a plain error', () => {
  assert.equal(parseManifest('').ok, false);
  assert.equal(parseManifest('{not json').ok, false);
  assert.equal(parseManifest('x'.repeat(2 * 1024 * 1024 + 1)).ok, false);
  assert.equal(parseManifest('null').ok, false);
  assert.equal(parseManifest('[]').ok, false);
});

test('a parsed manifest with a wrong version is refused after migration', () => {
  const text = JSON.stringify(Object.assign(good(), { version: 9 }));
  assert.equal(parseManifest(text).ok, false);
});

test('the blank manifest has every top-level field', () => {
  const m = blankManifest();
  for (const key of ['version', 'project', 'characters', 'scenes', 'assets', 'audio', 'render', 'quality', 'dependencies']) {
    assert.ok(key in m, key);
  }
  assert.equal(m.version, MANIFEST_VERSION);
});

test('the summary line counts shots, seconds, characters and assets', () => {
  assert.match(manifestSummary(good()), /^3 shots · 7 s · 2 characters · 0 assets$/);
});

test('backward compatibility: an existing production plan still validates and its manifest keeps the same duration', () => {
  const p = plan();
  assert.equal(validateProduction(p).ok, true);
  const built = manifestFromPlan(p, { title: 'compat' });
  assert.equal(built.ok, true);
  assert.equal(built.manifest.project.duration, validateProduction(p).duration);
});
