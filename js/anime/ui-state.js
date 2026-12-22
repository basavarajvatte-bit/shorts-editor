// ui-state.js - the small pieces of behaviour behind the one-button screen:
// the generation stages and the guard against a second tap. Pure, so the
// screen logic can be tested without a browser.

export const STAGES = [
  { id: 'understand', label: 'Understanding story' },
  { id: 'characters', label: 'Identifying characters' },
  { id: 'scene', label: 'Preparing scene' },
  { id: 'actions', label: 'Creating character actions' },
  { id: 'camera', label: 'Directing camera' },
  { id: 'animation', label: 'Building animation' },
  { id: 'preview', label: 'Preparing preview' },
];

// A stage is only marked done when the work behind it has actually finished.
export function createProgress() {
  let current = -1;
  let done = [];
  let failed = null;

  return {
    start() {
      current = 0;
      done = [];
      failed = null;
      return STAGES[0].label;
    },
    // Move to the next stage. The one before it is now complete.
    next() {
      if (current >= 0 && current < STAGES.length) done.push(STAGES[current].id);
      current = Math.min(STAGES.length - 1, current + 1);
      return STAGES[current].label;
    },
    finish() {
      // The last stage may already be marked done; never count it twice.
      if (current >= 0 && current < STAGES.length && !done.includes(STAGES[current].id)) {
        done.push(STAGES[current].id);
      }
      current = STAGES.length;
    },
    fail(reason) {
      failed = String(reason || 'Something went wrong.');
      return failed;
    },
    get state() {
      return {
        current: current >= 0 && current < STAGES.length ? STAGES[current].id : null,
        done: done.slice(),
        failed,
        percent: Math.round((done.length / STAGES.length) * 100),
      };
    },
  };
}

// Only one generation at a time. A second tap while running does nothing.
export function createSubmitGuard() {
  let running = false;
  return {
    take() {
      if (running) return false;
      running = true;
      return true;
    },
    release() { running = false; },
    get running() { return running; },
  };
}

// What to tell the user about their input before doing any work.
export function checkStoryInput(text) {
  const value = String(text || '').trim();
  if (!value) return { ok: false, message: 'Write a scene description first.' };
  if (value.length < 8) return { ok: false, message: 'That is too short to make a scene. Add a few more words.' };
  return { ok: true, message: '' };
}
