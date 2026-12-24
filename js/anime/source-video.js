// source-video.js - pure helpers for an uploaded source video.
// No DOM, no canvas: everything here is a closed-form function of its inputs.

// A short-video app should not try to hold an hour-long file on a phone.
export const SOURCE_LIMITS = {
  maxSeconds: 180,
  maxBytes: 200 * 1024 * 1024,
  minSeconds: 0.5,
  maxFrames: 60,
};

export function checkSourceFile(info) {
  const errors = [];
  const size = Number(info && info.size) || 0;
  const duration = Number(info && info.duration) || 0;
  if (!size) errors.push('This file is empty.');
  if (size > SOURCE_LIMITS.maxBytes) {
    errors.push('This video is too large (' + Math.round(size / 1048576) + ' MB, the limit is ' + Math.round(SOURCE_LIMITS.maxBytes / 1048576) + ' MB).');
  }
  if (!(duration > 0)) errors.push('The video length could not be read.');
  else if (duration < SOURCE_LIMITS.minSeconds) errors.push('This video is too short.');
  else if (duration > SOURCE_LIMITS.maxSeconds) {
    errors.push('This video is too long (' + Math.round(duration) + ' s, the limit is ' + SOURCE_LIMITS.maxSeconds + ' s).');
  }
  return { ok: errors.length === 0, errors };
}

// Spread the requested number of frame times evenly across the video.
export function sampleTimes(duration, count) {
  const total = Math.max(1, Math.min(Number(count) || 1, SOURCE_LIMITS.maxFrames));
  const span = Math.max(0, Number(duration) || 0);
  if (!span) return [];
  const times = [];
  for (let i = 0; i < total; i++) times.push(Math.round(((i + 0.5) / total) * span * 1000) / 1000);
  return times;
}

// The anime plan must cover the source video: cut anything past its end and
// stretch the last scene so the output never ends before the audio does.
export function fitPlanToDuration(plan, duration) {
  const span = Number(duration) || 0;
  if (!plan || !Array.isArray(plan.scenes) || !span) return plan;
  const scenes = [];
  let cursor = 0;
  for (const scene of plan.scenes) {
    if (cursor >= span) break;
    const shots = [];
    for (const shot of scene.shots || []) {
      const length = Math.min(Number(shot.duration) || 0, span - cursor);
      if (length <= 0.01) continue;
      shots.push({ ...shot, duration: Math.round(length * 1000) / 1000 });
      cursor += length;
    }
    if (shots.length) scenes.push({ ...scene, start: Math.round((cursor - shots.reduce((a, s) => a + s.duration, 0)) * 1000) / 1000, shots });
  }
  if (scenes.length && cursor < span - 0.05) {
    const last = scenes[scenes.length - 1];
    const lastShot = last.shots[last.shots.length - 1];
    lastShot.duration = Math.round((lastShot.duration + (span - cursor)) * 1000) / 1000;
  }
  return { ...plan, scenes };
}

// Portrait output: keep the 16:9 stage's proportions, just taller.
export function portraitStage(height) {
  const tall = Math.max(240, Number(height) || 1280);
  return { width: Math.round((tall * 9) / 16), height: tall };
}
