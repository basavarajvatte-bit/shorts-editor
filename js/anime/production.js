// production.js - the production lifecycle: a validated production plan becomes
// a Production Manifest + a shot graph + an execution state, and every change
// goes through validation.
//
// Pure JavaScript: no DOM, no storage. The page saves what this module builds.
//
// One production is:
//   { version, projectId, title, manifest, spec, graph, assets, execution }
//
// execution is the running state:
//   { status: idle|running|done|failed|interrupted,
//     order: [shotId, ...], shots: { shotId: { status, startedAt, finishedAt, error } },
//     nextShotId, startedAt, updatedAt, encoder: { fps, width, height } }

import { manifestFromPlan, validateManifest, manifestShots } from './manifest.js';
import { validateShotGraph, graphStatus, createShotGraph, shotNode, deterministicTrack, shotStatus } from './shot-graph.js';
import { blankSpec, validateShotSpec, proposeSpec, acceptProposal } from './shot-spec.js';
import { createProfile, identityHash } from './art/identity.js';
import { poseForAction } from './production-bridge.js';
import { registryFromManifest, availableIds, allAssetIds } from './asset-registry.js';

export const PRODUCTION_VERSION = 1;
export const EXECUTION_STATUSES = ['idle', 'running', 'done', 'failed', 'interrupted'];
export const SHOT_RUN_STATUSES = ['pending', 'running', 'done', 'failed'];

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const clone = (value) => JSON.parse(JSON.stringify(value));

// A stable id for a plan: the same plan always gives the same project id, so
// reloading the page finds the same checkpoint and never makes a second record.
export function projectIdForPlan(plan) {
  const text = JSON.stringify(plan);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + code, 0x85ebca6b) >>> 0;
  }
  return 'P_' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function characterAssetId(characterId) {
  return 'char:' + characterId;
}

// The locked identity of a plan character: a caller-supplied hash wins,
// otherwise the app's own deterministic default design for that id.
export function identityFor(character, identities = {}) {
  if (identities && typeof identities[character.id] === 'string' && identities[character.id]) return identities[character.id];
  if (character.identityHash) return character.identityHash;
  try {
    return identityHash(createProfile({ id: character.id, name: character.name || character.id }));
  } catch (error) {
    return null;
  }
}

// The shot specification of a production plan (the same plan the renderer reads).
export function specFromPlan(plan, options = {}) {
  if (!plan || !Array.isArray(plan.scenes)) return { ok: false, spec: null, errors: ['The plan has no scenes.'] };
  const scenes = plan.scenes.map((scene) => ({
    id: scene.id,
    description: scene.background || '',
    shots: (scene.shots || []).map((shot) => ({
      id: shot.id,
      description: '',
      duration: shot.duration,
      shot: ['close', 'medium', 'wide', 'establishing'].includes(shot.shot) ? shot.shot : 'medium',
      transition: shot.transition === 'fade' ? 'fade' : 'cut',
      characters: (shot.characters || []).map((track) => ({
        characterId: track.characterId,
        action: track.action || 'idle',
        expression: track.expression || 'neutral',
        dialogue: track.dialogue || '',
        start: track.start,
        duration: track.duration,
      })),
      camera: { move: 'static', zoom: 1 },
      background: { environment: scene.background || '', lighting: 'day' },
      audio: [],
    })),
  }));
  const spec = blankSpec({ title: options.title || 'Untitled', scenes });
  const check = validateShotSpec(spec);
  if (!check.ok) return { ok: false, spec: null, errors: check.errors, warnings: check.warnings };
  return { ok: true, spec, errors: [], warnings: check.warnings };
}

// The shot graph of a production plan: every shot gets a deterministic track
// with a locked identity for each character. Shots are ordered, and shot N+1
// depends on shot N so the graph can never run them out of order.
export function graphFromPlan(plan, options = {}) {
  const identities = options.identities || {};
  const nodes = [];
  let previous = null;
  for (const scene of plan.scenes || []) {
    for (const shot of scene.shots || []) {
      const characters = (shot.characters || []).map((track) => ({
        characterId: track.characterId,
        identityHash: identityFor({ id: track.characterId, name: track.characterId }, identities),
        pose: poseForAction(track.action || 'idle') || 'standing_neutral',
        expression: track.expression || 'neutral',
        assetId: characterAssetId(track.characterId),
      }));
      const node = shotNode({
        id: shot.id,
        order: nodes.length,
        duration: shot.duration,
        dependsOn: previous ? [previous] : [],
        deterministic: deterministicTrack({
          background: { environment: scene.background || 'village', assetId: null },
          characters,
          camera: { move: 'static', zoom: 1 },
          dialogue: (shot.characters || []).filter((track) => track.dialogue).map((track) => ({
            characterId: track.characterId,
            start: track.start,
            duration: track.duration,
            text: track.dialogue,
          })),
          timing: { start: 0, duration: shot.duration, fps: options.fps || 24 },
        }),
      });
      nodes.push(node);
      previous = shot.id;
    }
  }
  const graph = createShotGraph(nodes);
  const check = validateShotGraph(graph, options.knownAssets);
  if (!check.ok) return { ok: false, graph: null, errors: check.errors };
  return { ok: true, graph, errors: [] };
}

// The full production from a plan. Nothing is written anywhere here.
export function productionFromPlan(plan, options = {}) {
  const title = options.title || 'Untitled';
  // The Character Library profiles, if the caller loaded them: a plan
  // character whose id is a saved profile takes that profile's locked identity.
  const profileList = Array.isArray(options.profiles)
    ? options.profiles
    : (options.profiles && typeof options.profiles === 'object' ? Object.values(options.profiles) : []);
  const profileOf = (id) => profileList.find((profile) => profile && profile.id === id) || null;
  // The reference images the profiles point at, as manifest assets.
  const referenceAssets = options.referenceAssets || {};
  const assets = [];
  for (const profile of profileList) {
    for (const assetId of (profile && profile.referenceImageIds) || []) {
      const info = referenceAssets[assetId] || {};
      assets.push({
        id: assetId,
        kind: 'reference',
        version: 1,
        status: info.status || 'available',
        evidence: { hash: info.hash || '', size: info.size || 0, mime: info.mime || '' },
        note: 'reference image of ' + profile.name,
      });
    }
  }
  // The locked identity of every plan character: the caller's hash if given,
  // then the library profile, otherwise the app's own default design for that id.
  const identities = {};
  for (const character of (plan && plan.characters) || []) {
    const profile = profileOf(character.id);
    if (profile && profile.identityHash) identities[character.id] = profile.identityHash;
    else {
      const hash = identityFor(character, options.identities || {});
      if (hash) identities[character.id] = hash;
    }
  }
  const built = manifestFromPlan(plan, {
    title,
    id: options.projectId || projectIdForPlan(plan),
    width: options.width || 1280,
    height: options.height || 720,
    fps: options.fps || 24,
    identities,
    profiles: profileList,
    assets,
  });
  if (!built.ok) return { ok: false, production: null, errors: built.errors };
  const manifest = built.manifest;
  const manifestCheck = validateManifest(manifest);
  if (!manifestCheck.ok) return { ok: false, production: null, errors: manifestCheck.errors };

  const assetRegistry = registryFromManifest(manifest);
  // A reference is checked against every asset the registry knows; whether an
  // asset is usable is judged separately by the shot graph (availableIds).
  const known = allAssetIds(assetRegistry);

  const graph = graphFromPlan(plan, { identities, knownAssets: known, fps: manifest.project.fps });
  if (!graph.ok) return { ok: false, production: null, errors: graph.errors };

  const spec = specFromPlan(plan, { title });
  const production = {
    version: PRODUCTION_VERSION,
    projectId: manifest.project.id,
    title,
    manifest,
    spec: spec.ok ? spec.spec : null,
    graph: graph.graph,
    assets: assetRegistry,
    execution: startExecution(graph.graph, manifest),
  };
  const blocked = blockedShots(production);
  if (blocked.length) {
    return { ok: false, production, errors: blocked.map((item) => 'Shot ' + item.id + ': ' + item.reasons.join('; ')) };
  }
  return { ok: true, production, errors: [] };
}

function emptyExecution(graph, manifest) {
  const shots = {};
  const order = [];
  for (const shot of (graph && graph.shots) || []) {
    order.push(shot.id);
    shots[shot.id] = { status: 'pending', startedAt: null, finishedAt: null, error: '' };
  }
  return {
    status: 'idle',
    order,
    shots,
    nextShotId: order.length ? order[0] : null,
    startedAt: null,
    updatedAt: null,
    encoder: { fps: (manifest && manifest.project.fps) || 24, width: (manifest && manifest.project.width) || 1280, height: (manifest && manifest.project.height) || 720 },
  };
}

// The shots a renderer cannot draw right now, with the reasons.
export function blockedShots(production) {
  const known = availableIds(production.assets);
  const out = [];
  for (const shot of (production.graph && production.graph.shots) || []) {
    const status = shotStatus(shot, known);
    if (status.state !== 'ready') out.push({ id: shot.id, state: status.state, reasons: status.reasons });
  }
  return out;
}

// A new execution state for a graph, every shot pending.
export function startExecution(graph, manifest) {
  return emptyExecution(graph, manifest);
}

// The order shots run in: dependencies first, otherwise the graph order.
// Returns { ok, order, errors } - a cycle is an error, never an endless loop.
export function executionOrder(graph) {
  const shots = (graph && graph.shots) || [];
  const byId = new Map(shots.map((shot) => [shot.id, shot]));
  const index = new Map(shots.map((shot, i) => [shot.id, i]));
  const indegree = new Map(shots.map((shot) => [shot.id, 0]));
  const next = new Map(shots.map((shot) => [shot.id, []]));
  for (const shot of shots) {
    for (const dep of shot.dependsOn || []) {
      if (!byId.has(dep)) return { ok: false, order: [], errors: ['Shot ' + shot.id + ' depends on unknown shot "' + dep + '".'] };
      indegree.set(shot.id, (indegree.get(shot.id) || 0) + 1);
      next.get(dep).push(shot.id);
    }
  }
  const ready = shots.filter((shot) => indegree.get(shot.id) === 0).map((shot) => shot.id)
    .sort((a, b) => index.get(a) - index.get(b));
  const order = [];
  while (ready.length) {
    const id = ready.shift();
    order.push(id);
    for (const following of next.get(id)) {
      indegree.set(following, indegree.get(following) - 1);
      if (indegree.get(following) === 0) {
        ready.push(following);
        ready.sort((a, b) => index.get(a) - index.get(b));
      }
    }
  }
  if (order.length !== shots.length) return { ok: false, order: [], errors: ['The shot graph has a dependency cycle.'] };
  return { ok: true, order, errors: [] };
}

// The first shot that is not done, in execution order. null when all are done.
export function resumePoint(execution) {
  if (!execution) return null;
  for (const id of execution.order || []) {
    const shot = execution.shots && execution.shots[id];
    if (!shot || shot.status !== 'done') return id;
  }
  return null;
}

export function executionComplete(execution) {
  return !!execution && resumePoint(execution) === null && (execution.order || []).length > 0;
}

// Marks one shot and returns a NEW production. The old object is not changed.
export function markShot(production, shotId, status, extra = {}) {
  if (!SHOT_RUN_STATUSES.includes(status)) return { ok: false, production, errors: ['Unknown shot status: ' + status + '.'] };
  const out = clone(production);
  const execution = out.execution;
  if (!execution.shots[shotId]) return { ok: false, production, errors: ['Unknown shot: ' + shotId + '.'] };
  const now = extra.at || Date.now();
  const shot = execution.shots[shotId];
  shot.status = status;
  if (status === 'running') { shot.startedAt = now; shot.error = ''; }
  if (status === 'done' || status === 'failed') shot.finishedAt = now;
  if (extra.error) shot.error = String(extra.error);
  if (status === 'failed') execution.status = 'failed';
  else if (status === 'running') execution.status = 'running';
  else if (executionComplete(execution)) execution.status = 'done';
  else if (status === 'done') execution.status = 'running';
  execution.nextShotId = resumePoint(execution);
  execution.updatedAt = now;
  return { ok: true, production: out, errors: [] };
}

// A shot marked done but with no saved chunks cannot be trusted after a reload
// (the write was interrupted): it is set back to pending so it renders again.
export function reconcileChunks(production, chunksByShot) {
  const out = clone(production);
  const repaired = [];
  for (const id of out.execution.order || []) {
    const shot = out.execution.shots[id];
    if (shot && shot.status === 'done') {
      const chunks = chunksByShot && chunksByShot[id];
      if (!Array.isArray(chunks) || !chunks.length) {
        shot.status = 'pending';
        repaired.push(id + ': marked done but its saved chunks are missing, set back to pending');
      }
    }
  }
  out.execution.nextShotId = resumePoint(out.execution);
  if (repaired.length && out.execution.status === 'done') out.execution.status = 'interrupted';
  return { production: out, repaired };
}

// The whole production is interrupted (the user pressed STOP, or the page closed).
export function interruptProduction(production, reason = '') {
  const out = clone(production);
  out.execution.status = 'interrupted';
  out.execution.updatedAt = Date.now();
  if (reason) out.execution.reason = String(reason);
  return out;
}

// Checks a stored production before it is used again: a manifest or a graph
// that does not validate is refused, and a shot is never left marked done when
// the graph says it cannot be drawn.
export function recoverProduction(saved) {
  if (!saved || typeof saved !== 'object') return { ok: false, production: null, repaired: [], errors: ['Nothing was saved for this production.'] };
  const manifestCheck = validateManifest(saved.manifest);
  if (!manifestCheck.ok) return { ok: false, production: null, repaired: [], errors: manifestCheck.errors };
  const assets = saved.assets || registryFromManifest(saved.manifest);
  const known = availableIds(assets);
  const graphCheck = validateShotGraph(saved.graph, allAssetIds(assets));
  if (!graphCheck.ok) return { ok: false, production: null, repaired: [], errors: graphCheck.errors };

  const production = {
    version: PRODUCTION_VERSION,
    projectId: saved.projectId || saved.manifest.project.id,
    title: saved.title || saved.manifest.project.title,
    manifest: saved.manifest,
    spec: saved.spec || null,
    graph: saved.graph,
    assets,
    execution: saved.execution || startExecution(saved.graph, saved.manifest),
  };
  const repaired = [];
  const execution = production.execution;
  execution.order = (saved.graph.shots || []).map((shot) => shot.id);
  for (const id of execution.order) {
    if (!execution.shots[id]) execution.shots[id] = { status: 'pending', startedAt: null, finishedAt: null, error: '' };
    if (execution.shots[id].status === 'running') {
      execution.shots[id].status = 'pending';
      repaired.push(id + ': was mid-render when the page closed, set back to pending');
    }
    if (execution.shots[id].status === 'done') {
      const node = saved.graph.shots.find((shot) => shot.id === id);
      const status = shotStatus(node, known);
      if (status.state !== 'ready') {
        execution.shots[id].status = 'pending';
        repaired.push(id + ': was marked done but its graph state is ' + status.state + ', set back to pending');
      }
    }
  }
  if (execution.status === 'running') execution.status = 'interrupted';
  execution.nextShotId = resumePoint(execution);
  return { ok: true, production, repaired, errors: [] };
}

// The production-state report (observability). Everything here is counted from
// the records, not from memory.
export function productionReport(production) {
  const manifestCheck = production && production.manifest ? validateManifest(production.manifest) : { ok: false, errors: ['no manifest'] };
  const known = availableIds(production && production.assets);
  const status = graphStatus(production && production.graph, known);
  const execution = (production && production.execution) || { order: [], shots: {}, status: 'idle' };
  const shots = [];
  let completed = 0;
  let failed = 0;
  let pending = 0;
  for (const id of execution.order || []) {
    const run = (execution.shots || {})[id] || { status: 'pending' };
    if (run.status === 'done') completed += 1;
    else if (run.status === 'failed') failed += 1;
    else pending += 1;
    shots.push({
      id,
      graphState: status.shots[id] ? status.shots[id].state : 'blocked',
      renderState: run.status,
      error: run.error || '',
    });
  }
  const assets = (production && production.assets && production.assets.assets) || [];
  return {
    projectId: production ? production.projectId : '',
    title: production ? production.title : '',
    manifestValid: manifestCheck.ok,
    manifestErrors: manifestCheck.errors,
    shotCount: shots.length,
    readyShots: status.counts.ready,
    blockedShots: status.counts.blocked,
    generativeOnlyShots: status.counts['generative-only'],
    missingAssets: assets.filter((asset) => asset.status !== 'available').length,
    completedShots: completed,
    failedShots: failed,
    pendingShots: pending,
    checkpoint: { nextShotId: resumePoint(execution), updatedAt: execution.updatedAt || null },
    executionStatus: execution.status,
    shots,
  };
}

// A shot's start and end on the timeline, from the manifest.
export function shotTimes(manifest) {
  const map = {};
  for (const shot of manifestShots(manifest)) map[shot.shotId] = { start: shot.start, end: shot.end, duration: shot.duration };
  return map;
}

// A small check used before accepting a change: the manifest must still be valid.
export function validateProduction(production) {
  const errors = [];
  const manifestCheck = validateManifest(production && production.manifest);
  if (!manifestCheck.ok) errors.push(...manifestCheck.errors);
  const graphCheck = validateShotGraph(production && production.graph, allAssetIds(production && production.assets));
  if (!graphCheck.ok) errors.push(...graphCheck.errors);
  return { ok: errors.length === 0, errors };
}

// The proposal seam: an AI proposal is validated and returned as a new
// production. It never changes the production it was given.
export function applyProposal(production, proposal) {
  if (!production || !production.manifest) return { ok: false, production: null, errors: ['There is no production to change.'] };
  const accepted = acceptProposal(production.spec || blankSpec(), proposal);
  if (!accepted.ok) return { ok: false, production: null, errors: accepted.errors };
  if (!accepted.spec) return { ok: false, production: null, errors: ['The proposal gave no specification.'] };
  const out = clone(production);
  out.spec = accepted.spec;
  out.execution.updatedAt = Date.now();
  return { ok: true, production: out, errors: [], unchanged: !!accepted.unchanged };
}

// A proposal built from a plan, ready to be accepted (or refused).
export function proposeFromPlan(production, plan, options = {}) {
  const built = specFromPlan(plan, options);
  if (!built.ok) return { ok: false, proposal: null, errors: built.errors };
  return { ok: true, proposal: proposeSpec(production && production.spec, built.spec), errors: [] };
}
