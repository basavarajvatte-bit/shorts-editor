// client.js - the real ComfyUI HTTP calls. `fetchImpl` is injected so the same
// code can be tested with mocks and used with the browser's fetch.

import { ENDPOINTS } from './config.js';

const TIMEOUT_MS = 15000;

async function call(fetchImpl, url, options = {}, timeoutMs = TIMEOUT_MS) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(url, { ...options, signal: controller ? controller.signal : undefined });
    if (!response.ok) return { ok: false, status: response.status, error: 'Server said ' + response.status };
    const type = response.headers && response.headers.get ? (response.headers.get('content-type') || '') : '';
    if (type && !/json|text/.test(type)) return { ok: false, error: 'Unexpected response type: ' + type };
    const body = await response.json();
    return { ok: true, body };
  } catch (error) {
    const reason = error && error.name === 'AbortError' ? 'The server did not answer in time.' : 'Could not reach the server.';
    return { ok: false, error: reason };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createClient(base, fetchImpl) {
  if (!base) throw new Error('createClient needs a base url');
  if (typeof fetchImpl !== 'function') throw new Error('createClient needs a fetch function');
  const url = (path) => base.replace(/\/+$/, '') + path;

  return {
    // What the server can do, so a missing model is caught before a job runs.
    async objectInfo() { return call(fetchImpl, url(ENDPOINTS.objectInfo)); },
    async queue() { return call(fetchImpl, url(ENDPOINTS.queue)); },
    async submit(graph, clientId) {
      if (!graph || typeof graph !== 'object') return { ok: false, error: 'Nothing to submit.' };
      return call(fetchImpl, url(ENDPOINTS.prompt), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: graph, client_id: clientId || 'anime-studio' }),
      });
    },
    async history(promptId) {
      if (!promptId) return { ok: false, error: 'A prompt id is needed.' };
      return call(fetchImpl, url(ENDPOINTS.history(promptId)));
    },
    async interrupt() { return call(fetchImpl, url(ENDPOINTS.interrupt), { method: 'POST' }); },
    viewUrl(filename, subfolder, type) {
      const query = '?filename=' + encodeURIComponent(filename)
        + '&subfolder=' + encodeURIComponent(subfolder || '')
        + '&type=' + encodeURIComponent(type || 'output');
      return url(ENDPOINTS.view) + query;
    },
  };
}

// The images a finished history entry points at, or an empty list.
export function imagesFromHistory(history, promptId) {
  const entry = history && history[promptId];
  const outputs = entry && entry.outputs ? entry.outputs : {};
  const images = [];
  for (const node of Object.values(outputs)) {
    for (const image of (node && node.images) || []) {
      if (image && image.filename) images.push({ filename: image.filename, subfolder: image.subfolder || '', type: image.type || 'output' });
    }
  }
  return images;
}

// Only real image types, and only a sane size, are accepted as an output.
export function isUsableImage({ type, size }) {
  const okType = /^image\/(png|jpeg|webp)$/.test(String(type || ''));
  const okSize = Number(size) > 0 && Number(size) <= 25 * 1024 * 1024;
  return okType && okSize;
}
