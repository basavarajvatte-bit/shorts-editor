// tests/anime-phase2-compat.test.mjs - backward compatibility of the Phase 2
// production layer with the real legacy fixtures in this repository:
// the old JSON production plan, the AnimeScript samples, old stored project
// records and an unversioned manifest.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProduction } from '../js/anime/production-format.js';
import { productionFromPlan, productionReport } from '../js/anime/production.js';
import { validateManifest, migrateManifest, parseManifest } from '../js/anime/manifest.js';
import { migrate as migrateProject, STORE_VERSION } from '../js/anime/project-store.js';
import { validateCode, unknownApiCalls, SAMPLE_CODE, sampleNames } from '../js/anime/anime-script.js';
import { demoPlan } from '../js/anime/production-bridge.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const legacyPlan = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/legacy-plan.json'), 'utf8'));

test('the legacy JSON plan fixture still validates with the existing validator', () => {
  const result = validateProduction(legacyPlan);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.duration, 4);
});

test('the legacy JSON plan fixture runs through the production layer', () => {
  const result = productionFromPlan(legacyPlan, { title: 'Legacy' });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const report = productionReport(result.production);
  assert.equal(report.shotCount, 2);
  assert.equal(report.readyShots, 2);
  assert.equal(report.blockedShots, 0);
  assert.equal(report.manifestValid, true);
  assert.deepEqual(result.production.execution.order, ['S1A', 'S2A']);
  // the old extra field is kept out of the manifest and does not break anything
  assert.equal(result.production.manifest.project.duration, 4);
});

test('the built-in demo plan (the oldest fixture in the app) runs through the production layer', () => {
  const plan = demoPlan();
  assert.equal(validateProduction(plan).ok, true);
  const result = productionFromPlan(plan, { title: 'Demo' });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(productionReport(result.production).shotCount, 4);
});

test('every AnimeScript sample still passes the code validator', () => {
  for (const name of sampleNames()) {
    const check = validateCode(SAMPLE_CODE[name]);
    assert.equal(check.ok, true, name + ': ' + check.errors.join(' '));
    assert.deepEqual(unknownApiCalls(SAMPLE_CODE[name]), [], name);
  }
});

test('a stored project record from an older version still migrates to the current one', () => {
  const old = { id: 'P_old', title: 'Old film', storyboard: { scenes: [{ id: 'SC_1' }, { id: 'SC_2' }] } };
  const migrated = migrateProject(old);
  assert.equal(migrated.version, STORE_VERSION);
  assert.equal(migrated.storyboard.scenes.length, 2);
  assert.deepEqual(migrated.mappings, {});
  assert.deepEqual(migrated.settings, { fps: 30, aspect: '9:16' });
  // a record that is already current is left as it is
  const current = { ...old, version: STORE_VERSION, mappings: { a: 'b' } };
  assert.deepEqual(migrateProject(current), current);
});

test('an unversioned manifest (version 0) still loads and becomes a valid manifest', () => {
  const manifest = productionFromPlan(legacyPlan, { title: 'Legacy' }).production.manifest;
  const old = JSON.parse(JSON.stringify(manifest));
  delete old.version;
  const migrated = migrateManifest(old);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, true);
  assert.equal(validateManifest(migrated.manifest).ok, true);
  const parsed = parseManifest(JSON.stringify(old));
  assert.equal(parsed.ok, true, JSON.stringify(parsed.errors));
  assert.equal(parsed.manifest.project.title, 'Legacy');
});

test('a legacy plan with a fade transition and travel still produces ready shots', () => {
  const result = productionFromPlan(legacyPlan, { title: 'Legacy' });
  const shot = result.production.graph.shots.find((s) => s.id === 'S2A');
  assert.equal(shot.deterministic.characters[0].pose, 'walking');
  assert.equal(shot.deterministic.characters[0].identityHash.length > 0, true);
});
