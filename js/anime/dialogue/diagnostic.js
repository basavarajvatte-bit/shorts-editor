// diagnostic.js - builds the short copyable report the user can send back.
// Pure: no DOM, so it can be tested.

export function buildDiagnostic(state = {}) {
  const lines = [];
  lines.push('Anime Studio - Hindi voice diagnostic');
  lines.push('time: ' + (state.time || new Date().toISOString()));
  lines.push('page: ' + (state.page || 'voice-test.html'));
  lines.push('user agent: ' + (state.userAgent || 'unknown'));
  lines.push('viewport: ' + (state.viewport || 'unknown'));
  lines.push('online: ' + (state.online === undefined ? 'unknown' : String(state.online)));
  lines.push('voice engine: ' + (state.engineReady ? 'ready' : 'not loaded'));
  lines.push('last action: ' + (state.lastAction || 'none'));
  lines.push('last result: ' + (state.lastResult || 'none'));
  lines.push('sample rate: ' + (state.sampleRate ? state.sampleRate + ' Hz' : 'n/a'));
  lines.push('duration: ' + (state.duration !== undefined ? state.duration.toFixed(2) + ' s' : 'n/a'));
  lines.push('samples: ' + (state.samples !== undefined ? state.samples : 'n/a'));
  lines.push('peak: ' + (state.peak !== undefined ? Number(state.peak).toFixed(3) : 'n/a'));
  lines.push('error: ' + (state.error || 'none'));
  return lines.join('\n');
}

// One audio session at a time: a new play stops the old one.
export function createPlaybackGate() {
  let current = null;
  return {
    get active() { return !!current; },
    start(stopFn) {
      if (current) { try { current(); } catch (e) { /* ignore */ } }
      current = stopFn || null;
    },
    stop() {
      if (current) { try { current(); } catch (e) { /* ignore */ } }
      current = null;
    },
  };
}
