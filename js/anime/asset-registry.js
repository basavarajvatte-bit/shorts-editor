// asset-registry.js - what assets a production has, and whether each one can
// really be used. Every status carries its evidence; nothing is guessed.
//
// Pure JavaScript: no DOM, no storage.
//
// Statuses:
//   available           - present and usable, with evidence (hash, size, preset, duration)
//   missing             - the production needs it, it is not here
//   invalid             - present but broken; the evidence says why
//   reference-only      - a picture to look at, not something the renderer can draw
//   generation-required - must be made first (a model job), it does not exist yet
//   unsupported         - exists, but this renderer cannot use it at all

export const ASSET_STATUSES = ['available', 'missing', 'invalid', 'reference-only', 'generation-required', 'unsupported'];
export const ASSET_KINDS = ['character', 'rig', 'background', 'prop', 'voice', 'audio', 'image', 'video', 'reference', 'other'];

export const REGISTRY_VERSION = 1;

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const clone = (value) => JSON.parse(JSON.stringify(value));

// A missing asset, which is the honest default when nothing is known yet.
export function blankAsset(overrides = {}) {
  const asset = { id: '', kind: 'other', status: 'missing', version: 1, evidence: {}, note: '' };
  return Object.assign(asset, clone(overrides));
}

// The evidence each status needs, in plain words.
function evidenceProblem(asset) {
  const evidence = asset.evidence && typeof asset.evidence === 'object' ? asset.evidence : {};
  if (asset.status === 'available') {
    if (!Object.keys(evidence).length) return 'an available asset needs evidence (a hash, a size, a preset or a duration)';
    if (asset.kind === 'character' && !isText(evidence.identityHash)) return 'an available character needs its identity hash as evidence';
    if ((asset.kind === 'audio' || asset.kind === 'voice') && !(isNumber(evidence.duration) && evidence.duration > 0)) {
      return 'an available ' + asset.kind + ' asset needs its duration as evidence';
    }
  }
  if (asset.status === 'invalid' || asset.status === 'unsupported') {
    if (!isText(evidence.reason)) return 'an ' + asset.status + ' asset needs a reason in its evidence';
  }
  if (asset.status === 'reference-only') {
    if (asset.kind !== 'reference' && evidence.referenceOnly !== true) {
      return 'only a reference asset (or one marked referenceOnly) can be reference-only';
    }
  }
  return '';
}

// Returns { ok, errors } for one asset record.
export function validateAsset(asset) {
  const errors = [];
  if (!asset || typeof asset !== 'object') return { ok: false, errors: ['The asset record is not an object.'] };
  if (!isText(asset.id)) errors.push('An asset needs an id.');
  if (!ASSET_KINDS.includes(asset.kind)) errors.push('Asset ' + asset.id + ' has an unknown kind: ' + asset.kind + '.');
  if (!ASSET_STATUSES.includes(asset.status)) errors.push('Asset ' + asset.id + ' has an unknown status: ' + asset.status + '.');
  if (!isNumber(asset.version) || asset.version < 1) errors.push('Asset ' + asset.id + ' needs a version of 1 or more.');
  const problem = evidenceProblem(asset);
  if (problem) errors.push('Asset ' + asset.id + ': ' + problem + '.');
  return { ok: errors.length === 0, errors };
}

export function createAssetRegistry(assets = []) {
  return { version: REGISTRY_VERSION, assets: (assets || []).map((asset) => blankAsset(asset)) };
}

// Adds or replaces an asset. Returns a new registry; the old one is not changed.
export function addAsset(registry, asset) {
  const record = blankAsset(asset);
  const check = validateAsset(record);
  if (!check.ok) return { ok: false, registry, errors: check.errors };
  const out = { version: REGISTRY_VERSION, assets: (registry && registry.assets ? registry.assets : []).slice() };
  const at = out.assets.findIndex((item) => item.id === record.id);
  if (at >= 0) out.assets[at] = record; else out.assets.push(record);
  return { ok: true, registry: out, errors: [] };
}

export function assetOf(registry, id) {
  return ((registry && registry.assets) || []).find((asset) => asset.id === id) || null;
}

// An asset nobody listed is 'missing', never assumed to exist.
export function assetStatus(registry, id) {
  const asset = assetOf(registry, id);
  return asset ? asset.status : 'missing';
}

// The ids the renderer may use (shot-graph.js takes this as knownAssets).
export function availableIds(registry) {
  return ((registry && registry.assets) || [])
    .filter((asset) => asset.status === 'available')
    .map((asset) => asset.id);
}

// Every id the registry knows, available or not (for reference checks).
export function allAssetIds(registry) {
  return ((registry && registry.assets) || []).map((asset) => asset.id);
}

// Every id that cannot be used right now, with the reason.
export function unavailableAssets(registry) {
  return ((registry && registry.assets) || [])
    .filter((asset) => asset.status !== 'available')
    .map((asset) => ({ id: asset.id, kind: asset.kind, status: asset.status, note: asset.note || '' }));
}

export function countByStatus(registry) {
  const counts = {};
  for (const status of ASSET_STATUSES) counts[status] = 0;
  for (const asset of (registry && registry.assets) || []) {
    counts[asset.status] = (counts[asset.status] || 0) + 1;
  }
  return counts;
}

// Builds the registry a manifest describes. A character is 'available' only
// when its identity hash is locked; a listed asset keeps the status it was
// saved with (never upgraded to available without evidence).
export function registryFromManifest(manifest, extra = []) {
  const assets = [];
  for (const character of (manifest && manifest.characters) || []) {
    const id = 'char:' + character.id;
    if (isText(character.identityHash)) {
      assets.push({ id, kind: 'character', status: 'available', version: 1, evidence: { identityHash: character.identityHash } });
    } else {
      assets.push({ id, kind: 'character', status: 'missing', version: 1, evidence: {}, note: 'no locked identity hash' });
    }
  }
  for (const asset of (manifest && manifest.assets) || []) {
    const status = ASSET_STATUSES.includes(asset.status) ? asset.status : 'missing';
    assets.push({
      id: asset.id,
      kind: ASSET_KINDS.includes(asset.kind) ? asset.kind : 'other',
      status,
      version: isNumber(asset.version) ? asset.version : 1,
      evidence: asset.evidence && typeof asset.evidence === 'object' ? asset.evidence : {},
      note: asset.note || '',
    });
  }
  for (const asset of extra || []) assets.push(blankAsset(asset));
  // A record that fails validation is kept as 'invalid' with the reason, never dropped.
  const checked = assets.map((asset) => {
    const check = validateAsset(asset);
    if (check.ok) return asset;
    return Object.assign({}, asset, { status: 'invalid', evidence: Object.assign({}, asset.evidence, { reason: check.errors[0] }) });
  });
  return createAssetRegistry(checked);
}
