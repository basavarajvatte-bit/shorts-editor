// progress.js - the percentage shown while the anime video is being made.
// Pure: the stages and weights live here, so they can be tested without a page.
// The number only ever moves forward, and it only reaches 100 at complete().

export const STAGES = [
  { id: 'validate', label: 'Validating YouTube link', from: 0, to: 5 },
  { id: 'info', label: 'Loading video information', from: 5, to: 10 },
  { id: 'source', label: 'Obtaining authorized video source', from: 10, to: 20 },
  { id: 'read', label: 'Reading and decoding video', from: 20, to: 25 },
  { id: 'filter', label: 'Applying anime filter to video frames', from: 25, to: 85 },
  { id: 'mux', label: 'Copying original audio and muxing output', from: 85, to: 95 },
  { id: 'verify', label: 'Verifying video, audio and synchronization', from: 95, to: 99 },
  { id: 'ready', label: 'Anime video ready', from: 100, to: 100 },
];

export function stageById(id) {
  return STAGES.find((stage) => stage.id === id) || null;
}

export function createProgress() {
  let percent = 0;
  let stageId = null;
  let waiting = false;

  const clamp01 = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);
  const round = (value) => Math.max(0, Math.min(100, Math.round(value)));

  return {
    get percent() { return percent; },
    get stage() { return stageId; },
    get waiting() { return waiting; },
    get label() {
      const stage = stageById(stageId);
      if (!stage) return '';
      return waiting ? 'Waiting for video file' : stage.label;
    },
    // Entering a stage lifts the number to the start of that stage.
    enter(id) {
      const stage = stageById(id);
      if (!stage) return percent;
      stageId = id;
      waiting = false;
      if (id === 'ready') { percent = 100; return percent; }
      percent = Math.max(percent, stage.from);
      return percent;
    },
    // How far through the current stage the real work is (0..1).
    within(fraction) {
      const stage = stageById(stageId);
      if (!stage || stageId === 'ready') return percent;
      const span = stage.to - stage.from;
      percent = Math.max(percent, round(stage.from + span * clamp01(fraction)));
      return percent;
    },
    // Blocked on the user (no file yet): hold the number where it is.
    waitForFile() {
      waiting = true;
      return percent;
    },
    complete() {
      stageId = 'ready';
      waiting = false;
      percent = 100;
      return percent;
    },
    reset() {
      percent = 0;
      stageId = null;
      waiting = false;
      return percent;
    },
  };
}

// Steps still to do, for the small list under the bar.
export function stepList(currentId) {
  const index = STAGES.findIndex((stage) => stage.id === currentId);
  return STAGES.map((stage, position) => ({
    id: stage.id,
    label: stage.label,
    done: index >= 0 && position < index,
    current: position === index,
  }));
}
