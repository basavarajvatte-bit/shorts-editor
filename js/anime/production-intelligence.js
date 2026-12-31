// production-intelligence.js — deterministic planning primitives for Anime Studio 2.0.
// No model calls, network, filesystem, DOM or renderer side effects.
// AI proposals remain data; callers must validate before applying them.

export const INTELLIGENCE_VERSION = 1;
export const ROUTES = Object.freeze(['deterministic', 'generative', 'blocked']);
export const EVIDENCE = Object.freeze(['pass', 'warn', 'fail', 'not-run', 'blocked']);

const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => Array.isArray(v) ? v : [];
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

// Explainable routing. Capability declarations must come from the real runtime;
// a model name or a prompt alone never means a backend is available.
export function routeShot(shot = {}, capabilities = {}) {
  const reasons = [];
  const requirements = obj(shot.requirements) ? shot.requirements : {};
  const deterministic = obj(capabilities.deterministic) ? capabilities.deterministic : {};
  const generative = obj(capabilities.generative) ? capabilities.generative : {};
  const unsupported = [];
  for (const key of ['customCharacterArt', 'complexMotion', 'cameraPath', 'backgroundGeneration']) {
    if (requirements[key] === true && deterministic[key] !== true) unsupported.push(key);
  }
  const needsDialogue = requirements.dialogue === true;
  if (needsDialogue && deterministic.lipSync !== true) unsupported.push('lipSync');
  const deterministicReady = deterministic.available === true && unsupported.length === 0;
  const generativeReady = generative.available === true &&
    text(generative.backendId) && generative.runtimeVerified === true;
  if (deterministicReady) {
    reasons.push('All declared shot requirements are covered by the available deterministic renderer.');
    return { route: 'deterministic', reasons, unsupported: [], fallback: generativeReady ? 'generative' : 'none' };
  }
  if (unsupported.length) reasons.push('Deterministic renderer lacks: ' + unsupported.join(', ') + '.');
  else reasons.push('Deterministic renderer is not declared available.');
  if (generativeReady) {
    reasons.push('A named generative backend is declared runtime-verified.');
    return { route: 'generative', reasons, unsupported, fallback: deterministic.available === true ? 'deterministic' : 'none' };
  }
  reasons.push('No verified backend can satisfy this shot; it is blocked rather than rendered with a placeholder.');
  return { route: 'blocked', reasons, unsupported, fallback: 'none' };
}

// Identity is tracked using explicit project identity hashes and asset versions.
// This does not claim visual similarity or perform face recognition.
export function buildContinuityRecord(manifest, shotId) {
  if (!obj(manifest) || !text(shotId)) return { ok: false, errors: ['A manifest and shot id are required.'] };
  const characters = new Map(list(manifest.characters).map((c) => [c && c.id, c]));
  let target = null;
  let sceneIndex = -1;
  let shotIndex = -1;
  for (let si = 0; si < list(manifest.scenes).length; si++) {
    const shots = list(manifest.scenes[si] && manifest.scenes[si].shots);
    for (let hi = 0; hi < shots.length; hi++) if (shots[hi] && shots[hi].id === shotId) {
      target = shots[hi]; sceneIndex = si; shotIndex = hi; break;
    }
    if (target) break;
  }
  if (!target) return { ok: false, errors: ['Unknown shot: ' + shotId] };
  const ids = list(target.characters).map((c) => typeof c === 'string' ? c : c && c.characterId).filter(text);
  const entries = ids.map((id) => {
    const character = characters.get(id);
    return {
      characterId: id,
      identityHash: character && text(character.identityHash) ? character.identityHash : null,
      referenceAssetId: character && text(character.reference) ? character.reference : null,
      status: character && text(character.identityHash) ? 'locked' : 'unlocked',
    };
  });
  return { ok: true, record: { shotId, sceneIndex, shotIndex, characters: entries } };
}

export function compareContinuity(previous, next) {
  const errors = [];
  const warnings = [];
  if (!obj(previous) || !obj(next)) return { status: 'not-run', errors: ['Two continuity records are required.'], warnings };
  const before = new Map(list(previous.characters).map((c) => [c.characterId, c]));
  for (const current of list(next.characters)) {
    const old = before.get(current.characterId);
    if (!old) continue;
    if (!old.identityHash || !current.identityHash) {
      warnings.push(current.characterId + ': identity hash is missing; visual continuity is unverified.');
    } else if (old.identityHash !== current.identityHash) {
      errors.push(current.characterId + ': identity hash changed between shots.');
    }
    if (old.referenceAssetId && current.referenceAssetId && old.referenceAssetId !== current.referenceAssetId) {
      warnings.push(current.characterId + ': reference asset changed; review the character design.');
    }
  }
  return { status: errors.length ? 'fail' : warnings.length ? 'warn' : 'pass', errors, warnings };
}

// Quality gate requires explicit evidence. Missing measurements are never PASS.
export function evaluateShotQuality(evidence = {}) {
  const checks = ['render', 'identity', 'continuity', 'audioSync'];
  const results = {};
  const failures = [];
  const warnings = [];
  const missing = [];
  for (const key of checks) {
    const value = evidence[key];
    if (!EVIDENCE.includes(value)) {
      results[key] = 'not-run';
      missing.push(key);
    } else {
      results[key] = value;
      if (value === 'fail') failures.push(key);
      if (value === 'warn' || value === 'blocked') warnings.push(key);
      if (value === 'not-run') missing.push(key);
    }
  }
  const status = failures.length ? 'fail' : missing.length ? 'not-run' : warnings.length ? 'warn' : 'pass';
  return { status, checks: results, failures, warnings, missing };
}

// Safe, deterministic state transitions for a resumable render queue.
const TRANSITIONS = Object.freeze({
  draft: ['ready', 'blocked'],
  ready: ['rendering', 'blocked'],
  rendering: ['done', 'failed', 'blocked'],
  failed: ['ready', 'blocked'],
  blocked: ['ready'],
  done: ['ready'],
});

export function transitionShotState(current, next, detail = '') {
  if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, current) || !TRANSITIONS[current].includes(next)) {
    return { ok: false, error: 'Invalid shot state transition: ' + current + ' -> ' + next };
  }
  return { ok: true, state: { status: next, detail: String(detail || ''), updatedAt: null } };
}

export function buildRenderQueue(nodes, capabilities = {}) {
  const queue = [];
  const blocked = [];
  for (const node of list(nodes)) {
    if (!obj(node) || !text(node.id)) { blocked.push({ id: null, reason: 'Shot node has no id.' }); continue; }
    const route = routeShot(node, capabilities);
    if (route.route === 'blocked') blocked.push({ id: node.id, reason: route.reasons.join(' ') });
    else queue.push({ shotId: node.id, route: route.route, fallback: route.fallback, reasons: route.reasons });
  }
  return { version: INTELLIGENCE_VERSION, queue, blocked, total: list(nodes).length, ready: queue.length };
}

export function recoverableShots(renderState = {}) {
  const shots = obj(renderState.shots) ? renderState.shots : {};
  return Object.entries(shots).filter(([, value]) => value && ['failed', 'blocked', 'rendering'].includes(value.status))
    .map(([shotId, value]) => ({ shotId, previousStatus: value.status, retryable: value.status !== 'blocked' || value.retryable === true }));
}
