// analysis.js - look at a video and remember how it looks.
// Browser only (it seeks a hidden <video>), but every decision is made by the
// pure functions in gradeStats.js.

import { frameStats, mergeStats, diagnose } from './gradeStats.js';

const SAMPLE_WIDTH = 64;
const SAMPLE_HEIGHT = 112;
const MAX_FRAMES = 60;

function waitForSeek(video, time, timeout = 2500) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', onSeek);
      clearTimeout(timer);
      resolve(ok);
    };
    const onSeek = () => finish(true);
    const timer = setTimeout(() => finish(false), timeout);
    video.addEventListener('seeked', onSeek);
    try {
      video.currentTime = time;
    } catch (err) {
      finish(false);
    }
  });
}

// One frame of a video, as numbers.
export function statsOfVideoFrame(video) {
  if (!video || !video.videoWidth) return null;
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  const ctx = canvas.getContext('2d');
  try {
    ctx.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
  } catch (err) {
    return null;
  }
  const image = ctx.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
  return frameStats(image.data, SAMPLE_WIDTH, SAMPLE_HEIGHT, 2);
}

// Samples a source about once a second (at most 60 frames) and returns the
// numbers for the whole clip. "shouldStop" is checked between frames, so the
// caller can cancel. "onProgress" gets 0..1.
export async function analyseVideo(video, options = {}) {
  if (!video || !video.duration) return null;
  const duration = Number(video.duration) || 0;
  const shouldStop = options.shouldStop || (() => false);
  const onProgress = options.onProgress || (() => {});
  const wanted = Math.min(MAX_FRAMES, Math.max(2, Math.round(duration)));
  const step = duration / (wanted + 1);
  const wasPaused = video.paused;

  const frames = [];
  try {
    video.pause();
    for (let i = 1; i <= wanted; i++) {
      if (shouldStop()) break;
      const time = Math.min(duration - 0.05, step * i);
      const ok = await waitForSeek(video, Math.max(0, time));
      if (ok) {
        const stats = statsOfVideoFrame(video);
        if (stats) frames.push(stats);
      }
      onProgress(i / wanted);
      // Let the page breathe, so the preview never freezes.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    if (!wasPaused) video.play().catch(() => {});
  }

  if (!frames.length) return null;

  const merged = mergeStats(frames);
  return {
    frames: frames.length,
    seconds: Math.round(duration * 10) / 10,
    stats: merged,
    diagnosis: diagnose(merged),
    worst: worstDiagnosis(frames),
  };
}

// The frames that need the most help, so Claude can see the spread.
function worstDiagnosis(frames) {
  let darkest = null;
  let brightest = null;
  for (const frame of frames) {
    if (!darkest || frame.meanLuma < darkest.meanLuma) darkest = frame;
    if (!brightest || frame.meanLuma > brightest.meanLuma) brightest = frame;
  }
  return {
    darkestLuma: darkest ? darkest.meanLuma : null,
    brightestLuma: brightest ? brightest.meanLuma : null,
    issues: [...new Set(frames.flatMap((frame) => diagnose(frame)).filter((item) => item !== 'looks balanced'))].slice(0, 6),
  };
}

// A short, compact version for the project info text.
export function gradingSummary(analysis) {
  if (!analysis || !analysis.stats) return 'unknown';
  const stats = analysis.stats;
  return {
    frames: analysis.frames,
    meanLuma: stats.meanLuma,
    p2: stats.p2,
    p50: stats.p50,
    p98: stats.p98,
    contrast: stats.contrast,
    clippedBlack: stats.clippedBlack,
    clippedWhite: stats.clippedWhite,
    saturation: stats.meanSaturation,
    cast: stats.cast,
    skinShare: stats.skinShare,
    diagnosis: analysis.diagnosis,
    spread: analysis.worst,
  };
}
