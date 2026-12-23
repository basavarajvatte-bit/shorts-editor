// config.js - a user-supplied ComfyUI address, treated as untrusted input.

export const DEFAULT_PORT = 8188;

// Turns whatever the user typed into a usable base URL, or an error.
export function normaliseServerUrl(raw) {
  const text = String(raw || '').trim();
  if (!text) return { ok: false, error: 'Enter the ComfyUI server address.' };
  // Any scheme the user typed is respected, so "ftp://x" is refused instead of
  // being silently turned into "http://ftp".
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text);
  if (scheme && !/^https?$/i.test(scheme[1])) {
    return { ok: false, error: 'Only http and https addresses are allowed.' };
  }
  let url;
  try {
    url = new URL(scheme ? text : 'http://' + text);
  } catch (error) {
    return { ok: false, error: 'That does not look like a server address.' };
  }
  if (!/^https?:$/.test(url.protocol)) {
    return { ok: false, error: 'Only http and https addresses are allowed.' };
  }
  if (!url.hostname) return { ok: false, error: 'The address needs a host name.' };
  const path = url.pathname.replace(/\/+$/, '');
  return { ok: true, base: url.origin + path, secure: url.protocol === 'https:' };
}

// A plain-http address from a public page is blocked by the browser, so say so.
export function connectionWarning(info, pageIsHttps) {
  if (!info || !info.ok) return '';
  if (pageIsHttps && !info.secure) {
    return 'This page is https, so the browser will block an http server. Use an https address or open the app over http.';
  }
  return '';
}

export const ENDPOINTS = {
  prompt: '/prompt',
  queue: '/queue',
  history: (id) => '/history/' + encodeURIComponent(id),
  view: '/view',
  objectInfo: '/object_info',
  interrupt: '/interrupt',
  ws: '/ws',
};
