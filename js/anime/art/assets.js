// assets.js - the artwork asset store: metadata, formats, layers, limits.
// Pure JavaScript (no DOM), so the rules can be tested in Node.

export const ASSET_FORMATS = ['png', 'webp', 'svg'];

export const ASSET_LIMITS = {
  maxWidth: 4096,
  maxHeight: 4096,
  maxPixels: 4096 * 4096,
  maxBytes: 12 * 1024 * 1024,   // one file
  maxTotalBytes: 64 * 1024 * 1024, // the whole store, keeps phones happy
};

export const ASSET_KINDS = ['character', 'face', 'hair', 'body', 'clothing', 'background', 'prop', 'layer'];

// Reads the format from a url or mime type.
export function formatOf(value) {
  const text = String(value || '').toLowerCase().split('?')[0];
  if (text.endsWith('.png') || text.includes('image/png')) return 'png';
  if (text.endsWith('.webp') || text.includes('image/webp')) return 'webp';
  if (text.endsWith('.svg') || text.includes('image/svg+xml')) return 'svg';
  return '';
}

// Checks one asset's metadata before it is stored.
export function validateAssetMeta(meta) {
  const errors = [];
  if (!meta || typeof meta !== 'object') return { ok: false, errors: ['Asset metadata is missing.'] };
  if (!meta.id || typeof meta.id !== 'string') errors.push('An asset needs an id.');
  if (!meta.src || typeof meta.src !== 'string') errors.push('An asset needs a src.');
  if (meta.kind && !ASSET_KINDS.includes(meta.kind)) errors.push('Unknown asset kind: ' + meta.kind);
  const format = formatOf(meta.src || meta.type || '');
  if (!format) errors.push('Unsupported asset format (use png, webp or svg).');
  else if (!ASSET_FORMATS.includes(format)) errors.push('Unsupported asset format: ' + format);
  const w = Number(meta.width) || 0;
  const h = Number(meta.height) || 0;
  if (w > ASSET_LIMITS.maxWidth || h > ASSET_LIMITS.maxHeight) errors.push('This asset is larger than ' + ASSET_LIMITS.maxWidth + ' x ' + ASSET_LIMITS.maxHeight + '.');
  if (w * h > ASSET_LIMITS.maxPixels) errors.push('This asset has too many pixels.');
  const bytes = Number(meta.bytes) || 0;
  if (bytes > ASSET_LIMITS.maxBytes) errors.push('This asset file is too big to load on a phone.');
  return { ok: errors.length === 0, errors, format };
}

export function createAssetStore() {
  const items = new Map();
  const images = new Map();
  let totalBytes = 0;

  return {
    register(meta) {
      const checked = validateAssetMeta(meta);
      if (!checked.ok) return { ok: false, errors: checked.errors };
      const previous = items.get(meta.id);
      if (previous) totalBytes -= Number(previous.bytes) || 0;
      const entry = {
        id: meta.id,
        kind: meta.kind || 'prop',
        src: meta.src,
        format: checked.format,
        width: Number(meta.width) || 0,
        height: Number(meta.height) || 0,
        bytes: Number(meta.bytes) || 0,
        transparent: meta.transparent !== false,
        layers: Array.isArray(meta.layers) ? meta.layers.slice() : [],
        character: meta.character || '',
        background: meta.background || '',
        tags: Array.isArray(meta.tags) ? meta.tags.slice() : [],
      };
      if (totalBytes + entry.bytes > ASSET_LIMITS.maxTotalBytes) {
        return { ok: false, errors: ['The asset store would be too big. Remove something first.'] };
      }
      totalBytes += entry.bytes;
      items.set(entry.id, entry);
      return { ok: true, asset: entry };
    },
    get(id) { return items.get(id) || null; },
    has(id) { return items.has(id); },
    list(kind) {
      const all = Array.from(items.values());
      return kind ? all.filter((a) => a.kind === kind) : all;
    },
    remove(id) {
      const entry = items.get(id);
      if (!entry) return false;
      totalBytes -= entry.bytes;
      items.delete(id);
      images.delete(id);
      return true;
    },
    setImage(id, image) { images.set(id, image); },
    getImage(id) { return images.get(id) || null; },
    get totalBytes() { return totalBytes; },
    get size() { return items.size; },
    clear() { items.clear(); images.clear(); totalBytes = 0; },
  };
}

// Layers are ordered front to back: lower index draws later (on top).
export function sortLayers(layers) {
  return (Array.isArray(layers) ? layers.slice() : [])
    .filter((layer) => layer && layer.id)
    .sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0));
}

export function layersFor(store, characterId) {
  return store.list().filter((asset) => asset.character === characterId);
}
