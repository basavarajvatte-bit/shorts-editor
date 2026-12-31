// manifest.js - the Production Manifest: one versioned record for a whole
// anime project. It is the single source of truth the future AI layer reads
// and writes through, never directly.
//
// Pure JavaScript: no DOM, no storage. The page decides where it is saved.
//
// What it holds:
//   project    - title, language, output size, fps, duration
//   characters - who is in the film, with a locked identity hash and a reference
//   scenes     - ordered scenes and their shots (the timing lives here)
//   assets     - every picture / sound the project points at, with its version
//   audio      - dialogue, music and sound effects placed on the timeline
//   render     - per-shot render status
//   quality    - per-shot quality status
//   dependencies - which shot needs which asset

import { validateProduction, FORMAT_VERSION } from './production-format.js';

export const MANIFEST_VERSION = 1;

export const RENDER_STATUS = ['draft', 'ready', 'rendering', 'done', 'failed'];
export const QUALITY_STATUS = ['not-checked', 'pass', 'warn', 'fail'];
export const ASSET_KINDS = ['character', 'background', 'prop', 'image', 'video', 'audio', 'voice', 'music', 'sfx', 'reference'];
export const AUDIO_KINDS = ['dialogue', 'music', 'sfx'];
export const ASPECTS = ['9:16', '1:1', '16:9'];

export const MANIFEST_LIMITS = {
  characters: 60,
  scenes: 120,
  shots: 400,
  assets: 2000,
  audio: 2000,
  bytes: 2 * 1024 * 1024,
};

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

// An empty manifest with every field present, so a caller never has to guess.
export function blankManifest(overrides = {}) {
  const base = {
    version: MANIFEST_VERSION,
    project: {
      id: '', title: '', language: 'hi',
      aspect: '16:9', width: 1280, height: 720, fps: 24, duration: 0,
      createdAt: '', updatedAt: '',
    },
    characters: [],
    scenes: [],
    assets: [],
    audio: [],
    render: { status: 'draft', shots: {} },
    quality: { status: 'not-checked', shots: {} },
    dependencies: [],
  };
  const out = JSON.parse(JSON.stringify(base));
  if (overrides.project) Object.assign(out.project, overrides.project);
  for (const key of ['characters', 'scenes', 'assets', 'audio', 'dependencies']) {
    if (Array.isArray(overrides[key])) out[key] = JSON.parse(JSON.stringify(overrides[key]));
  }
  if (overrides.render) Object.assign(out.render, overrides.render);
  if (overrides.quality) Object.assign(out.quality, overrides.quality);
  return out;
}

// The total length: the end of the last shot in the last scene.
export function manifestDuration(manifest) {
  let total = 0;
  for (const scene of (manifest && manifest.scenes) || []) {
    for (const shot of (scene && scene.shots) || []) {
      total += isNumber(shot && shot.duration) ? shot.duration : 0;
    }
  }
  return Math.round(total * 1000) / 1000;
}

// Every shot id in order, with its start and end time.
export function manifestShots(manifest) {
  const out = [];
  let clock = 0;
  for (const scene of (manifest && manifest.scenes) || []) {
    for (const shot of (scene && scene.shots) || []) {
      const duration = isNumber(shot.duration) ? shot.duration : 0;
      out.push({ sceneId: scene.id, shotId: shot.id, start: clock, end: clock + duration, duration });
      clock += duration;
    }
  }
  return out;
}

// The asset ids the manifest points at, so a check can prove they exist.
export function referencedAssets(manifest) {
  const wanted = new Set();
  for (const character of (manifest && manifest.characters) || []) {
    if (character && isText(character.reference)) wanted.add(character.reference);
  }
  for (const scene of (manifest && manifest.scenes) || []) {
    if (scene && isText(scene.background)) wanted.add(scene.background);
    for (const shot of (scene && scene.shots) || []) {
      for (const id of (shot && shot.assets) || []) wanted.add(id);
    }
  }
  for (const item of (manifest && manifest.audio) || []) {
    if (item && isText(item.assetId)) wanted.add(item.assetId);
  }
  for (const dep of (manifest && manifest.dependencies) || []) {
    if (dep && isText(dep.assetId)) wanted.add(dep.assetId);
  }
  return Array.from(wanted);
}

// Returns { ok, errors } - never a half-valid manifest.
export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { ok: false, errors: ['The manifest is not an object.'] };
  }
  if (manifest.version !== MANIFEST_VERSION) {
    errors.push('Unsupported manifest version: ' + manifest.version + ' (this app reads version ' + MANIFEST_VERSION + ').');
  }

  const project = manifest.project;
  if (!project || typeof project !== 'object') {
    errors.push('The manifest has no project settings.');
  } else {
    if (!isText(project.title)) errors.push('The project has no title.');
    if (!ASPECTS.includes(project.aspect)) errors.push('Unknown aspect: ' + project.aspect + '.');
    if (!isNumber(project.width) || project.width < 16) errors.push('The output width must be a positive number.');
    if (!isNumber(project.height) || project.height < 16) errors.push('The output height must be a positive number.');
    if (!isNumber(project.fps) || project.fps <= 0 || project.fps > 120) errors.push('The frame rate must be between 1 and 120.');
    if (!isNumber(project.duration) || project.duration < 0) errors.push('The project duration cannot be negative.');
  }

  const characters = Array.isArray(manifest.characters) ? manifest.characters : [];
  if (characters.length > MANIFEST_LIMITS.characters) {
    errors.push('Too many characters: ' + characters.length + ' (the limit is ' + MANIFEST_LIMITS.characters + ').');
  }
  const characterIds = new Set();
  for (const character of characters) {
    if (!character || !isText(character.id)) { errors.push('A character has no id.'); continue; }
    if (characterIds.has(character.id)) errors.push('Duplicate character id: ' + character.id + '.');
    characterIds.add(character.id);
    if (!isText(character.name)) errors.push('Character ' + character.id + ' has no name.');
    if (character.identityHash !== undefined && character.identityHash !== null && !isText(character.identityHash)) {
      errors.push('Character ' + character.id + ' has a bad identity hash.');
    }
    if (character.identityVersion !== undefined && (!Number.isInteger(character.identityVersion) || character.identityVersion < 1)) {
      errors.push('Character ' + character.id + ' has a bad identity version.');
    }
  }

  const scenes = Array.isArray(manifest.scenes) ? manifest.scenes : [];
  if (!scenes.length) errors.push('The manifest has no scenes.');
  if (scenes.length > MANIFEST_LIMITS.scenes) {
    errors.push('Too many scenes: ' + scenes.length + ' (the limit is ' + MANIFEST_LIMITS.scenes + ').');
  }
  const sceneIds = new Set();
  const shotIds = new Set();
  let shotCount = 0;
  for (const scene of scenes) {
    if (!scene || !isText(scene.id)) { errors.push('A scene has no id.'); continue; }
    if (sceneIds.has(scene.id)) errors.push('Duplicate scene id: ' + scene.id + '.');
    sceneIds.add(scene.id);
    const shots = Array.isArray(scene.shots) ? scene.shots : [];
    if (!shots.length) errors.push('Scene ' + scene.id + ' has no shots.');
    for (const shot of shots) {
      shotCount += 1;
      if (!shot || !isText(shot.id)) { errors.push('Scene ' + scene.id + ' has a shot with no id.'); continue; }
      if (shotIds.has(shot.id)) errors.push('Duplicate shot id: ' + shot.id + '.');
      shotIds.add(shot.id);
      if (!isNumber(shot.duration) || shot.duration <= 0) errors.push('Shot ' + shot.id + ' needs a duration greater than zero.');
      for (const id of shot.characters || []) {
        if (!characterIds.has(id)) errors.push('Shot ' + shot.id + ' names character "' + id + '" which is not in the manifest.');
      }
      for (const id of shot.assets || []) {
        if (!isText(id)) errors.push('Shot ' + shot.id + ' has an empty asset reference.');
      }
    }
  }
  if (shotCount > MANIFEST_LIMITS.shots) {
    errors.push('Too many shots: ' + shotCount + ' (the limit is ' + MANIFEST_LIMITS.shots + ').');
  }

  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  if (assets.length > MANIFEST_LIMITS.assets) {
    errors.push('Too many assets: ' + assets.length + ' (the limit is ' + MANIFEST_LIMITS.assets + ').');
  }
  const assetIds = new Set();
  for (const asset of assets) {
    if (!asset || !isText(asset.id)) { errors.push('An asset has no id.'); continue; }
    if (assetIds.has(asset.id)) errors.push('Duplicate asset id: ' + asset.id + '.');
    assetIds.add(asset.id);
    if (!ASSET_KINDS.includes(asset.kind)) errors.push('Asset ' + asset.id + ' has an unknown kind: ' + asset.kind + '.');
    if (asset.version !== undefined && (!isNumber(asset.version) || asset.version < 1)) {
      errors.push('Asset ' + asset.id + ' has a bad version.');
    }
  }
  for (const id of referencedAssets(manifest)) {
    if (!assetIds.has(id)) errors.push('The manifest points at asset "' + id + '" which is not listed.');
  }

  for (const item of Array.isArray(manifest.audio) ? manifest.audio : []) {
    if (!item || typeof item !== 'object') { errors.push('An audio entry is not an object.'); continue; }
    if (!AUDIO_KINDS.includes(item.kind)) errors.push('Audio entry has an unknown kind: ' + item.kind + '.');
    if (!isNumber(item.start) || item.start < 0) errors.push('An audio entry has a bad start time.');
    if (!isNumber(item.duration) || item.duration <= 0) errors.push('An audio entry needs a duration greater than zero.');
    if (item.shotId !== undefined && !shotIds.has(item.shotId)) errors.push('Audio entry points at unknown shot "' + item.shotId + '".');
  }

  const render = manifest.render || {};
  if (!RENDER_STATUS.includes(render.status)) errors.push('Unknown render status: ' + render.status + '.');
  for (const shotId of Object.keys(render.shots || {})) {
    if (!shotIds.has(shotId)) errors.push('Render status names unknown shot "' + shotId + '".');
    const status = (render.shots || {})[shotId] && (render.shots || {})[shotId].status;
    if (!RENDER_STATUS.includes(status)) errors.push('Shot ' + shotId + ' has an unknown render status: ' + status + '.');
  }

  const quality = manifest.quality || {};
  if (!QUALITY_STATUS.includes(quality.status)) errors.push('Unknown quality status: ' + quality.status + '.');
  for (const shotId of Object.keys(quality.shots || {})) {
    if (!shotIds.has(shotId)) errors.push('Quality status names unknown shot "' + shotId + '".');
    const status = (quality.shots || {})[shotId] && (quality.shots || {})[shotId].status;
    if (!QUALITY_STATUS.includes(status)) errors.push('Shot ' + shotId + ' has an unknown quality status: ' + status + '.');
  }

  for (const dep of Array.isArray(manifest.dependencies) ? manifest.dependencies : []) {
    if (!dep || typeof dep !== 'object') { errors.push('A dependency entry is not an object.'); continue; }
    if (!shotIds.has(dep.shotId)) errors.push('A dependency names unknown shot "' + dep.shotId + '".');
    if (!isText(dep.assetId)) errors.push('A dependency has no asset id.');
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, errors: [] };
}

// Brings an older manifest up to the current version without losing data.
// Returns { ok, manifest, migrated, from, errors }.
export function migrateManifest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, manifest: null, migrated: false, from: null, errors: ['The manifest is not an object.'] };
  }
  const from = raw.version;
  if (from === MANIFEST_VERSION) {
    return { ok: true, manifest: raw, migrated: false, from, errors: [] };
  }
  if (from === undefined || from === null || from === 0) {
    // Version 0: a bare record written before versioning. Fill every default.
    const out = blankManifest({
      project: raw.project || {},
      characters: raw.characters,
      scenes: raw.scenes,
      assets: raw.assets,
      audio: raw.audio,
      dependencies: raw.dependencies,
    });
    if (raw.project) {
      if (raw.project.title) out.project.title = raw.project.title;
    }
    if (raw.render) out.render = raw.render;
    if (raw.quality) out.quality = raw.quality;
    out.project.duration = manifestDuration(out);
    return { ok: true, manifest: out, migrated: true, from: 0, errors: [] };
  }
  return {
    ok: false, manifest: null, migrated: false, from,
    errors: ['Unsupported manifest version: ' + from + ' (this app reads version ' + MANIFEST_VERSION + ').'],
  };
}

// Safe serialisation: the manifest is checked first, then written as plain
// JSON. Functions, undefined and cycles can never reach the file.
export function serializeManifest(manifest) {
  const check = validateManifest(manifest);
  if (!check.ok) return { ok: false, text: '', errors: check.errors };
  let text;
  try {
    text = JSON.stringify(manifest);
  } catch (error) {
    return { ok: false, text: '', errors: ['The manifest could not be written: ' + error.message] };
  }
  if (text.length > MANIFEST_LIMITS.bytes) {
    return { ok: false, text: '', errors: ['The manifest is too large (' + text.length + ' bytes, the limit is ' + MANIFEST_LIMITS.bytes + ').'] };
  }
  return { ok: true, text, errors: [] };
}

// Reads a manifest back: size check, parse, migrate, validate.
export function parseManifest(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, manifest: null, errors: ['The manifest text is empty.'] };
  if (text.length > MANIFEST_LIMITS.bytes) {
    return { ok: false, manifest: null, errors: ['The manifest is too large (' + text.length + ' characters, the limit is ' + MANIFEST_LIMITS.bytes + ').'] };
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { ok: false, manifest: null, errors: ['The manifest is not valid JSON: ' + error.message] };
  }
  const migrated = migrateManifest(raw);
  if (!migrated.ok) return { ok: false, manifest: null, errors: migrated.errors };
  const check = validateManifest(migrated.manifest);
  if (!check.ok) return { ok: false, manifest: null, errors: check.errors };
  return { ok: true, manifest: migrated.manifest, errors: [] };
}

// Builds a manifest from a production plan (production-format.js) that the
// renderer already accepts. Nothing is invented: a field the plan does not
// have stays empty.
export function manifestFromPlan(plan, options = {}) {
  const checked = validateProduction(plan);
  if (!checked.ok) return { ok: false, manifest: null, errors: checked.errors };
  const identities = options.identities || {};
  const manifest = blankManifest({
    project: {
      id: options.id || '',
      title: options.title || 'Untitled',
      language: options.language || 'hi',
      aspect: options.aspect || '16:9',
      width: options.width || 1280,
      height: options.height || 720,
      fps: options.fps || 24,
      duration: checked.duration,
      createdAt: options.createdAt || '',
      updatedAt: options.updatedAt || '',
    },
  });
  // Character Library profiles (Phase 3): a plan character whose id is a saved
  // profile takes that profile's locked identity, identity version and its
  // reference image. A plan character that is not in the library is left as
  // the plan described it.
  const profiles = options.profiles || {};
  const profileOf = (id) => (Array.isArray(profiles) ? profiles.find((p) => p && p.id === id) : profiles[id]) || null;
  manifest.assets = JSON.parse(JSON.stringify(options.assets || []));
  manifest.characters = (plan.characters || []).map((character) => {
    const profile = profileOf(character.id);
    const reference = profile && Array.isArray(profile.referenceImageIds) && profile.referenceImageIds.length
      ? profile.referenceImageIds[0]
      : (character.reference || null);
    const out = {
      id: character.id,
      name: character.name,
      identityHash: identities[character.id] || (profile && profile.identityHash) || character.identityHash || null,
      reference,
    };
    const version = character.identityVersion !== undefined
      ? character.identityVersion
      : (profile ? profile.identityVersion : undefined);
    if (version !== undefined) out.identityVersion = version;
    if (profile) out.library = true;
    return out;
  });
  manifest.scenes = (plan.scenes || []).map((scene, sceneIndex) => ({
    id: scene.id,
    order: sceneIndex,
    // background = an asset id (a picture); preset = the built-in environment
    // name the renderer draws itself (village, road, ...). A preset is not an
    // asset, so it is kept out of the asset references.
    background: scene.backgroundAsset || null,
    preset: scene.background || '',
    shots: (scene.shots || []).map((shot, shotIndex) => ({
      id: shot.id,
      order: shotIndex,
      duration: shot.duration,
      shot: shot.shot || 'medium',
      transition: shot.transition || 'cut',
      characters: (shot.characters || []).map((track) => track.characterId),
      tracks: (shot.characters || []).map((track) => ({
        characterId: track.characterId,
        action: track.action || 'idle',
        expression: track.expression || 'neutral',
        dialogue: track.dialogue || '',
        start: track.start,
        duration: track.duration,
        from: track.from === undefined ? null : track.from,
        to: track.to === undefined ? null : track.to,
      })),
    })),
  }));
  manifest.render.status = 'draft';
  return { ok: true, manifest, errors: [] };
}

// A small plain-text summary for a status line.
export function manifestSummary(manifest) {
  const shots = manifestShots(manifest).length;
  return shots + ' shots · ' + manifestDuration(manifest) + ' s · ' +
    (manifest.characters || []).length + ' characters · ' +
    (manifest.assets || []).length + ' assets';
}
