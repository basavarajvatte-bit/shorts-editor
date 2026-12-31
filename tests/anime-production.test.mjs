// tests/anime-production.test.mjs - the production lifecycle (Anime Studio 2.0
// Phase 2): plan -> manifest + shot graph + execution state, shot by shot,
// recovery and the production report.
import test from 'node:test';
import assert from 'node:assert/strict';
import { demoPlan } from '../js/anime/production-bridge.js';
import { validateProduction as validatePlan } from '../js/anime/production-format.js';
import {
  productionFromPlan, projectIdForPlan, identityFor, specFromPlan, graphFromPlan, executionOrder,
  startExecution, markShot, resumePoint, executionComplete, interruptProduction, recoverProduction,
  reconcileChunks, productionReport, shotTimes, validateProduction, applyProposal, proposeFromPlan,
  blockedShots, characterAssetId,
} from '../js/anime/production.js';
import { createShotGraph, shotNode, deterministicTrack } from '../js/anime/shot-graph.js';
import { validateManifest } from '../js/anime/manifest.js';
import { validateShotGraph } from '../js/anime/shot-graph.js';
import { validateShotSpec } from '../js/anime/shot-spec.js';
import { createProfile, identityHash } from '../js/anime/art/identity.js';

const good = () => productionFromPlan(demoPlan(), { title: 'Demo', fps: 24 });

test('a legacy JSON plan becomes a valid production', () => {
  const result = good();
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const p = result.production;
  assert.equal(validateManifest(p.manifest).ok, true);
  assert.equal(validateShotGraph(p.graph).ok, true);
  assert.equal(p.execution.order.length, 4);
  assert.deepEqual(p.execution.order, ['S1A', 'S2A', 'S2B', 'S3A']);
  assert.equal(validatePlan(demoPlan()).duration, p.manifest.project.duration);
});

test('every shot of the demo plan is ready for the deterministic renderer', () => {
  const p = good().production;
  const report = productionReport(p);
  assert.equal(report.shotCount, 4);
  assert.equal(report.readyShots, 4);
  assert.equal(report.blockedShots, 0);
  assert.equal(report.missingAssets, 0);
  assert.equal(report.manifestValid, true);
  assert.deepEqual(blockedShots(p), []);
});

test('each plan character gets a locked identity: the caller hash, else the default design', () => {
  const character = { id: 'char-amit', name: 'Amit' };
  const hash = identityFor(character);
  assert.equal(hash, identityHash(createProfile({ id: 'char-amit', name: 'Amit' })));
  assert.equal(identityFor(character, { 'char-amit': 'caller-hash' }), 'caller-hash');
  const p = productionFromPlan(demoPlan(), { title: 'Demo', identities: { CHAR_GABBAR: 'caller-hash' } }).production;
  assert.equal(p.manifest.characters.find((c) => c.id === 'CHAR_GABBAR').identityHash, 'caller-hash');
});

test('the project id is stable for the same plan and different for another plan', () => {
  assert.equal(projectIdForPlan(demoPlan()), projectIdForPlan(demoPlan()));
  const other = demoPlan();
  other.scenes[0].shots[0].duration = 2;
  assert.notEqual(projectIdForPlan(other), projectIdForPlan(demoPlan()));
  assert.match(projectIdForPlan(demoPlan()), /^P_[0-9a-f]{16}$/);
});

test('an invalid plan never becomes a production', () => {
  const bad = demoPlan();
  bad.scenes[0].shots[0].characters[0].action = 'moonwalk';
  const result = productionFromPlan(bad, { title: 'x' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
});

test('the shot specification built from a plan is valid and turns back into a valid plan', async () => {
  const { specToPlan } = await import('../js/anime/shot-spec.js');
  const spec = specFromPlan(demoPlan(), { title: 'Demo' });
  assert.equal(spec.ok, true, JSON.stringify(spec.errors));
  assert.equal(validateShotSpec(spec.spec).ok, true);
  const plan = specToPlan(spec.spec);
  assert.equal(plan.ok, true, JSON.stringify(plan.errors));
  assert.equal(validatePlan(plan.plan).ok, true);
});

test('the graph of a plan chains the shots so they can never run out of order', () => {
  const graph = graphFromPlan(demoPlan(), {}).graph;
  assert.deepEqual(graph.shots.map((s) => s.id), ['S1A', 'S2A', 'S2B', 'S3A']);
  assert.deepEqual(graph.shots[0].dependsOn, []);
  assert.deepEqual(graph.shots[1].dependsOn, ['S1A']);
  assert.deepEqual(graph.shots[3].dependsOn, ['S2B']);
  for (const shot of graph.shots) {
    assert.ok(shot.deterministic.characters.every((c) => c.identityHash), 'every character has an identity hash');
  }
});

test('execution order follows dependencies first, then the graph order', () => {
  const graph = createShotGraph([
    { id: 'A', order: 0, duration: 1, dependsOn: ['C'] },
    { id: 'B', order: 1, duration: 1 },
    { id: 'C', order: 2, duration: 1 },
  ]);
  const result = executionOrder(graph);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.order.indexOf('C') < result.order.indexOf('A'), true);
  assert.equal(result.order.indexOf('B'), 0);
  assert.equal(result.order.length, 3);
});

test('a dependency cycle is an error, not an endless loop', () => {
  const graph = createShotGraph([
    { id: 'A', duration: 1, dependsOn: ['B'] },
    { id: 'B', duration: 1, dependsOn: ['A'] },
  ]);
  const result = executionOrder(graph);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /cycle/i);
});

test('a dependency on an unknown shot is an error', () => {
  const graph = createShotGraph([{ id: 'A', duration: 1, dependsOn: ['ZZ'] }]);
  assert.equal(executionOrder(graph).ok, false);
});

test('marking a shot returns a new production and leaves the old one alone', () => {
  const p = good().production;
  const before = JSON.stringify(p);
  const running = markShot(p, 'S1A', 'running', { at: 100 });
  assert.equal(running.ok, true);
  assert.equal(running.production.execution.shots.S1A.status, 'running');
  assert.equal(running.production.execution.status, 'running');
  assert.equal(JSON.stringify(p), before);
  const done = markShot(running.production, 'S1A', 'done', { at: 200 });
  assert.equal(done.production.execution.shots.S1A.status, 'done');
  assert.equal(done.production.execution.shots.S1A.finishedAt, 200);
  assert.equal(done.production.execution.nextShotId, 'S2A');
  assert.equal(resumePoint(done.production.execution), 'S2A');
});

test('an unknown shot or status is refused', () => {
  const p = good().production;
  assert.equal(markShot(p, 'NOPE', 'done').ok, false);
  assert.equal(markShot(p, 'S1A', 'finished').ok, false);
});

test('the production is done only when every shot is done', () => {
  let p = good().production;
  assert.equal(executionComplete(p.execution), false);
  for (const id of p.execution.order) p = markShot(p, id, 'done').production;
  assert.equal(executionComplete(p.execution), true);
  assert.equal(p.execution.status, 'done');
  assert.equal(resumePoint(p.execution), null);
  assert.equal(productionReport(p).completedShots, 4);
});

test('a failed shot is reported as failed and the next shot stays pending', () => {
  let p = good().production;
  p = markShot(p, 'S1A', 'done').production;
  p = markShot(p, 'S2A', 'failed', { error: 'boom' }).production;
  assert.equal(p.execution.status, 'failed');
  const report = productionReport(p);
  assert.equal(report.completedShots, 1);
  assert.equal(report.failedShots, 1);
  assert.equal(report.pendingShots, 2);
  assert.equal(report.checkpoint.nextShotId, 'S2A');
  assert.equal(report.shots.find((s) => s.id === 'S2A').error, 'boom');
});

test('interrupting a production keeps what was done', () => {
  let p = good().production;
  p = markShot(p, 'S1A', 'done').production;
  const stopped = interruptProduction(p, 'stopped by the user');
  assert.equal(stopped.execution.status, 'interrupted');
  assert.equal(stopped.execution.shots.S1A.status, 'done');
  assert.equal(resumePoint(stopped.execution), 'S2A');
});

test('recovering a saved production sets a mid-render shot back to pending', () => {
  let p = good().production;
  p = markShot(p, 'S1A', 'done').production;
  p = markShot(p, 'S2A', 'running').production;
  const saved = JSON.parse(JSON.stringify(p));
  const recovered = recoverProduction(saved);
  assert.equal(recovered.ok, true, JSON.stringify(recovered.errors));
  assert.equal(recovered.production.execution.shots.S1A.status, 'done');
  assert.equal(recovered.production.execution.shots.S2A.status, 'pending');
  assert.equal(recovered.production.execution.status, 'interrupted');
  assert.equal(recovered.repaired.length, 1);
  assert.equal(resumePoint(recovered.production.execution), 'S2A');
});

test('recovery refuses a damaged manifest and a damaged graph', () => {
  const p = good().production;
  const badManifest = JSON.parse(JSON.stringify(p));
  badManifest.manifest.project.title = '';
  const refused = recoverProduction(badManifest);
  assert.equal(refused.ok, false);
  assert.ok(refused.errors.some((e) => /title/i.test(e)));

  const badGraph = JSON.parse(JSON.stringify(p));
  badGraph.graph.shots[1].dependsOn = ['S3A'];
  badGraph.graph.shots[3].dependsOn = ['S2A'];
  assert.equal(recoverProduction(badGraph).ok, false);
});

test('a shot marked done without its saved chunks is set back to pending', () => {
  let p = good().production;
  p = markShot(p, 'S1A', 'done').production;
  p = markShot(p, 'S2A', 'done').production;
  const chunks = { S1A: [{ type: 'key' }] };
  const result = reconcileChunks(p, chunks);
  assert.equal(result.production.execution.shots.S1A.status, 'done');
  assert.equal(result.production.execution.shots.S2A.status, 'pending');
  assert.equal(result.repaired.length, 1);
  assert.equal(resumePoint(result.production.execution), 'S2A');
});

test('a shot whose graph state is not ready cannot stay marked done after recovery', () => {
  const p = good().production;
  const done = markShot(p, 'S1A', 'done').production;
  const saved = JSON.parse(JSON.stringify(done));
  // break the identity of one character: the shot can no longer be drawn
  saved.graph.shots[0].deterministic.characters[0].identityHash = '';
  saved.assets.assets = saved.assets.assets.map((a) => (a.id === characterAssetId(saved.graph.shots[0].deterministic.characters[0].characterId) ? { ...a, status: 'missing', evidence: {} } : a));
  const recovered = recoverProduction(saved);
  assert.equal(recovered.ok, true, JSON.stringify(recovered.errors));
  assert.equal(recovered.production.execution.shots.S1A.status, 'pending');
  assert.ok(recovered.repaired.some((line) => /marked done/.test(line)));
});

test('a shot that is blocked in the graph is reported before any render starts', () => {
  const p = good().production;
  const blocked = JSON.parse(JSON.stringify(p));
  blocked.graph.shots[0].deterministic.characters[0].identityHash = '';
  const list = blockedShots(blocked);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'S1A');
  assert.ok(list[0].reasons.length > 0);
});

test('the production report counts everything from the records', () => {
  let p = good().production;
  p = markShot(p, 'S1A', 'done').production;
  const report = productionReport(p);
  assert.equal(report.projectId, p.projectId);
  assert.equal(report.manifestValid, true);
  assert.equal(report.shotCount, 4);
  assert.equal(report.completedShots, 1);
  assert.equal(report.pendingShots, 3);
  assert.equal(report.executionStatus, 'running');
  assert.equal(report.checkpoint.nextShotId, 'S2A');
  assert.equal(report.generativeOnlyShots, 0);
  assert.equal(report.missingAssets, 0);
  assert.equal(report.shots.length, 4);
});

test('an AI proposal is validated before it can touch the production', () => {
  const p = good().production;
  const before = JSON.stringify(p);
  const proposal = proposeFromPlan(p, demoPlan(), { title: 'Naya' });
  assert.equal(proposal.ok, true);
  const accepted = applyProposal(p, proposal.proposal);
  assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
  assert.equal(JSON.stringify(p), before);
  assert.equal(accepted.production.spec.title, 'Naya');
  // a proposal with a wrong action is refused and changes nothing
  const badSpec = JSON.parse(JSON.stringify(proposal.proposal.spec));
  badSpec.scenes[0].shots[0].characters[0].action = 'moonwalk';
  const refused = applyProposal(p, { ...proposal.proposal, spec: badSpec });
  assert.equal(refused.ok, false);
  assert.equal(refused.production, null);
});

test('shot times come from the manifest in playing order', () => {
  const p = good().production;
  const times = shotTimes(p.manifest);
  assert.deepEqual(times.S1A, { start: 0, end: 3, duration: 3 });
  assert.deepEqual(times.S3A, { start: 8, end: 11, duration: 3 });
});

test('the production validator accepts a good production and refuses a broken one', () => {
  const p = good().production;
  assert.equal(validateProduction(p).ok, true);
  const broken = JSON.parse(JSON.stringify(p));
  broken.manifest.project.width = 0;
  assert.equal(validateProduction(broken).ok, false);
});

test('a production with no characters cannot start: the graph says blocked', () => {
  const graph = createShotGraph([shotNode({ id: 'X', order: 0, duration: 1, deterministic: deterministicTrack({ background: { environment: 'village' }, characters: [] }) })]);
  const assets = { version: 1, assets: [] };
  const production = {
    version: 1, projectId: 'P_x', title: 'x',
    manifest: { version: 1, project: { title: 'x', aspect: '16:9', width: 1280, height: 720, fps: 24, duration: 1 }, characters: [], scenes: [], assets: [], audio: [], render: { status: 'draft', shots: {} }, quality: { status: 'not-checked', shots: {} }, dependencies: [] },
    graph, assets, execution: startExecution(graph, { project: { fps: 24, width: 1280, height: 720 } }),
  };
  const list = blockedShots(production);
  assert.equal(list.length, 1);
  assert.equal(list[0].state, 'blocked');
});
