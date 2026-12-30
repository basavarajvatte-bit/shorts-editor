// shot-graph.js - the shot graph and the Always-Renderable Shot (ARS) contract.
//
// Every shot can be produced two independent ways:
//   deterministic track - our own rig, background, camera, pose and viseme
//                         data; the renderer can draw it today.
//   generative track    - references to AI-made images, video or audio with
//                         the model and generation metadata that produced them.
//
// A shot is 'ready' when its deterministic track is complete, 'generative-only'
// when only the generative track is complete, and 'blocked' otherwise.
// Nothing here assumes a missing asset exists, and nothing pretends a still
// image can be turned into a rig: that is reported as a note, not hidden.
//
// Pure JavaScript: no DOM, no storage.

export const ARS_VERSION = 1;

export const TRACK_STATES = ['ready', 'partial', 'missing', 'not-used'];
export const SHOT_STATES = ['ready', 'generative-only', 'blocked'];
export const GENERATIVE_ASSET_KINDS = ['image', 'video', 'audio', 'voice', 'music'];

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const clone = (value) => JSON.parse(JSON.stringify(value));

// The deterministic track: everything our renderer needs, and nothing else.
export function deterministicTrack(overrides = {}) {
  const track = {
    kind: 'deterministic',
    background: { assetId: null, environment: '' },
    characters: [],
    camera: { move: 'static', zoom: 1, path: [] },
    dialogue: [],
    timing: { start: 0, duration: 0, fps: 24 },
  };
  const out = Object.assign(track, clone(overrides));
  out.background = Object.assign({ assetId: null, environment: '' }, out.background || {});
  out.camera = Object.assign({ move: 'static', zoom: 1, path: [] }, out.camera || {});
  out.timing = Object.assign({ start: 0, duration: 0, fps: 24 }, out.timing || {});
  out.characters = (out.characters || []).map((character) => Object.assign({
    characterId: '', identityHash: null, pose: 'standing_neutral', expression: 'neutral', assetId: null,
  }, character));
  return out;
}

// The generative track: asset references plus how each one was made.
export function generativeTrack(overrides = {}) {
  const track = { kind: 'generative', assets: [], notes: '' };
  const out = Object.assign(track, clone(overrides));
  out.assets = (out.assets || []).map((asset) => Object.assign({
    assetId: '', kind: 'image', model: '', seed: null, prompt: '', provenance: '',
  }, asset));
  return out;
}

// knownAssets may be an array of ids or an object { id: true }. Both work.
function assetSet(knownAssets) {
  if (!knownAssets) return null;
  if (Array.isArray(knownAssets)) return new Set(knownAssets);
  return new Set(Object.keys(knownAssets));
}

function hasAsset(known, id) {
  if (!id) return true;
  if (!known) return true; // no asset table given: existence cannot be judged
  return known.has(id);
}

// The state of one track: { state, missing[], notes[] }.
export function trackStatus(track, knownAssets) {
  const known = assetSet(knownAssets);
  const missing = [];
  const notes = [];
  if (!track || typeof track !== 'object') return { state: 'not-used', missing, notes };

  if (track.kind === 'deterministic') {
    const background = track.background || {};
    if (!isText(background.environment) && !isText(background.assetId)) {
      missing.push('no background: give an environment preset or a background asset');
    }
    if (isText(background.assetId) && !hasAsset(known, background.assetId)) {
      missing.push('background asset "' + background.assetId + '" is not in the asset table');
    }
    const characters = Array.isArray(track.characters) ? track.characters : [];
    if (!characters.length) missing.push('no characters: the renderer needs at least one character track');
    for (const character of characters) {
      if (!isText(character.characterId)) { missing.push('a character track has no characterId'); continue; }
      if (!isText(character.identityHash)) missing.push('character ' + character.characterId + ' has no locked identity hash');
      if (isText(character.assetId) && !hasAsset(known, character.assetId)) {
        missing.push('character asset "' + character.assetId + '" is not in the asset table');
      }
      if (!isText(character.pose)) missing.push('character ' + character.characterId + ' has no pose');
    }
    for (const line of Array.isArray(track.dialogue) ? track.dialogue : []) {
      if (!isNumber(line.start) || line.start < 0) missing.push('a dialogue line has a bad start time');
      if (!isNumber(line.duration) || line.duration <= 0) missing.push('a dialogue line needs a duration greater than zero');
      if (Array.isArray(line.viseme) && line.viseme.length === 0) notes.push('a dialogue line has an empty viseme list');
    }
    if (missing.length === 0) return { state: 'ready', missing, notes };
    const empty = !characters.length && !isText(background.environment) && !isText(background.assetId);
    return { state: empty ? 'missing' : 'partial', missing, notes };
  }

  if (track.kind === 'generative') {
    const assets = Array.isArray(track.assets) ? track.assets : [];
    if (!assets.length) return { state: 'missing', missing: ['the generative track has no assets'], notes };
    for (const asset of assets) {
      const name = isText(asset.assetId) ? '"' + asset.assetId + '"' : '(no id)';
      if (!isText(asset.assetId)) missing.push('a generative asset has no assetId');
      else if (!hasAsset(known, asset.assetId)) missing.push('generative asset ' + name + ' is not in the asset table');
      if (!isText(asset.model)) missing.push('generative asset ' + name + ' has no model name');
      if (!isNumber(asset.seed)) missing.push('generative asset ' + name + ' has no seed');
      if (asset.kind !== undefined && !GENERATIVE_ASSET_KINDS.includes(asset.kind)) {
        missing.push('generative asset ' + name + ' has an unknown kind: ' + asset.kind);
      }
      if (asset.kind === 'image') {
        notes.push('generative asset ' + name + ' is a still image: reference only, it cannot be rigged by the deterministic renderer');
      }
      if (!isText(asset.provenance)) notes.push('generative asset ' + name + ' has no provenance note');
    }
    return { state: missing.length ? 'partial' : 'ready', missing, notes };
  }

  return { state: 'missing', missing: ['unknown track kind: ' + track.kind], notes };
}

// One node of the shot graph.
export function shotNode(overrides = {}) {
  const node = {
    id: '', order: 0, duration: 0,
    dependsOn: [],
    deterministic: null,
    generative: null,
  };
  const out = Object.assign(node, clone(overrides));
  if (out.deterministic) out.deterministic = deterministicTrack(out.deterministic);
  if (out.generative) out.generative = generativeTrack(out.generative);
  out.dependsOn = Array.isArray(out.dependsOn) ? out.dependsOn : [];
  return out;
}

// Every asset id a shot points at, from both tracks.
export function shotAssets(node) {
  const wanted = new Set();
  const det = node && node.deterministic;
  if (det) {
    if (det.background && isText(det.background.assetId)) wanted.add(det.background.assetId);
    for (const character of det.characters || []) {
      if (isText(character.assetId)) wanted.add(character.assetId);
    }
  }
  const gen = node && node.generative;
  if (gen) {
    for (const asset of gen.assets || []) {
      if (isText(asset.assetId)) wanted.add(asset.assetId);
    }
  }
  return Array.from(wanted);
}

// The production state of one shot: { state, renderTrack, reasons[] }.
// renderTrack is the track a renderer may use, or null when nothing can be drawn.
export function shotStatus(node, knownAssets) {
  if (!node || !isText(node.id)) return { state: 'blocked', renderTrack: null, reasons: ['the shot has no id'] };
  if (!isNumber(node.duration) || node.duration <= 0) {
    return { state: 'blocked', renderTrack: null, reasons: ['the shot needs a duration greater than zero'] };
  }
  const deterministic = trackStatus(node.deterministic, knownAssets);
  const generative = trackStatus(node.generative, knownAssets);
  if (deterministic.state === 'ready') {
    return { state: 'ready', renderTrack: 'deterministic', reasons: [], notes: deterministic.notes };
  }
  if (generative.state === 'ready') {
    return {
      state: 'generative-only',
      renderTrack: 'generative',
      reasons: deterministic.missing.concat(['the generative track is complete, but the deterministic renderer cannot draw it yet']),
      notes: generative.notes,
    };
  }
  return {
    state: 'blocked',
    renderTrack: null,
    reasons: deterministic.missing.concat(generative.missing),
    notes: deterministic.notes.concat(generative.notes),
  };
}

// True only when the shot can be drawn by the renderer we have today.
export function canRender(node, knownAssets) {
  const status = shotStatus(node, knownAssets);
  return { ok: status.state === 'ready', track: status.state === 'ready' ? 'deterministic' : null, reasons: status.reasons };
}

export function createShotGraph(shots = []) {
  return { version: ARS_VERSION, shots: shots.map((shot) => shotNode(shot)) };
}

function findCycle(ids, dependsOn) {
  const state = new Map(); // 0 = new, 1 = visiting, 2 = done
  const stack = [];
  const visit = (id) => {
    if (state.get(id) === 1) return stack.slice(stack.indexOf(id)).concat([id]);
    if (state.get(id) === 2) return null;
    state.set(id, 1);
    stack.push(id);
    for (const next of dependsOn.get(id) || []) {
      if (!dependsOn.has(next)) continue;
      const found = visit(next);
      if (found) return found;
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const id of ids) {
    const found = visit(id);
    if (found) return found;
  }
  return null;
}

// Returns { ok, errors, warnings }.
export function validateShotGraph(graph, knownAssets) {
  const errors = [];
  const warnings = [];
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)) {
    return { ok: false, errors: ['The shot graph is not an object.'], warnings };
  }
  if (graph.version !== ARS_VERSION) {
    errors.push('Unsupported shot graph version: ' + graph.version + ' (this app reads version ' + ARS_VERSION + ').');
  }
  const shots = Array.isArray(graph.shots) ? graph.shots : [];
  if (!shots.length) errors.push('The shot graph has no shots.');
  const ids = new Set();
  const known = assetSet(knownAssets);
  for (const shot of shots) {
    if (!shot || !isText(shot.id)) { errors.push('A shot has no id.'); continue; }
    if (ids.has(shot.id)) errors.push('Duplicate shot id: ' + shot.id + '.');
    ids.add(shot.id);
    if (!isNumber(shot.duration) || shot.duration <= 0) errors.push('Shot ' + shot.id + ' needs a duration greater than zero.');
    for (const dep of shot.dependsOn || []) {
      if (dep === shot.id) errors.push('Shot ' + shot.id + ' depends on itself.');
    }
    for (const assetId of shotAssets(shot)) {
      if (!hasAsset(known, assetId)) errors.push('Shot ' + shot.id + ' points at asset "' + assetId + '" which is not in the asset table.');
    }
  }
  const dependsOn = new Map();
  for (const shot of shots) {
    if (!shot || !isText(shot.id)) continue;
    dependsOn.set(shot.id, (shot.dependsOn || []).filter((dep) => dep !== shot.id));
    for (const dep of dependsOn.get(shot.id)) {
      if (!ids.has(dep)) errors.push('Shot ' + shot.id + ' depends on unknown shot "' + dep + '".');
    }
  }
  const cycle = findCycle(Array.from(ids), dependsOn);
  if (cycle) errors.push('The shot graph has a dependency cycle: ' + cycle.join(' → ') + '.');
  if (errors.length) return { ok: false, errors, warnings };
  return { ok: true, errors, warnings };
}

// The edges of the graph: the playing order, then the dependencies.
export function graphEdges(graph) {
  const shots = (graph && graph.shots) || [];
  const edges = [];
  for (let i = 1; i < shots.length; i += 1) {
    edges.push({ from: shots[i - 1].id, to: shots[i].id, kind: 'next' });
  }
  for (const shot of shots) {
    for (const dep of shot.dependsOn || []) {
      edges.push({ from: shot.id, to: dep, kind: 'depends-on' });
    }
  }
  return edges;
}

// The state of every shot in the graph, with counts.
export function graphStatus(graph, knownAssets) {
  const shots = {};
  const counts = { ready: 0, 'generative-only': 0, blocked: 0 };
  for (const shot of (graph && graph.shots) || []) {
    const status = shotStatus(shot, knownAssets);
    shots[shot.id] = status;
    counts[status.state] += 1;
  }
  return { shots, counts };
}
