// ui-state.js - the connection state the settings panel shows. Pure, so the
// panel can be tested without a browser.

export const STATES = ['disconnected', 'connecting', 'connected', 'error'];

export function createUiState() {
  let state = { status: 'disconnected', message: 'Not connected. Anime Studio works without ComfyUI.', base: '' };
  const listeners = [];

  const emit = () => { for (const listener of listeners) listener({ ...state }); };

  return {
    get() { return { ...state }; },
    subscribe(listener) { listeners.push(listener); listener({ ...state }); return () => { const i = listeners.indexOf(listener); if (i >= 0) listeners.splice(i, 1); }; },
    connecting(base) { state = { status: 'connecting', message: 'Trying ' + base + ' ...', base }; emit(); },
    connected(base, models = []) {
      state = { status: 'connected', message: 'Connected to ' + base + (models.length ? ' (' + models.length + ' checkpoints)' : ''), base, models };
      emit();
    },
    failed(message, base) { state = { status: 'error', message: String(message || 'Could not connect.'), base: base || state.base }; emit(); },
    reset() { state = { status: 'disconnected', message: 'Not connected. Anime Studio works without ComfyUI.', base: state.base }; emit(); },
  };
}

// Generation status shown to the user. A queued job is never shown as finished.
export function generationLabel(job) {
  if (!job) return 'No generation yet.';
  if (job.state === 'queued') return 'Waiting in the ComfyUI queue.';
  if (job.state === 'running') return 'Generating: ' + Math.round((job.progress || 0) * 100) + '%';
  if (job.state === 'completed') return 'Finished. ' + (job.images ? job.images.length : 0) + ' image(s).';
  if (job.state === 'failed') return 'Failed: ' + (job.error || 'unknown reason');
  if (job.state === 'cancelled') return 'Cancelled.';
  return 'Ready.';
}
