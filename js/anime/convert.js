// convert.js - uploaded video -> anime render, with the original audio kept.
import { checkSourceFile, fitPlanToDuration, portraitStage, sampleTimes } from './source-video.js';
import { validateProduction } from './production-format.js';
import { demoPlan } from './production-bridge.js';
import { renderPlanFrame } from './main.js';

const FPS = 30;
const STAGE = portraitStage(1280); // 720 x 1280, 9:16

const fileInput = document.getElementById('file');
const convertButton = document.getElementById('convert');
const downloadButton = document.getElementById('download');
const statusLine = document.getElementById('status');
const metaLine = document.getElementById('meta');
const player = document.getElementById('player');
const planField = document.getElementById('plan');
const framesLine = document.getElementById('frames');
const canvas = document.createElement('canvas');
canvas.width = STAGE.width;
canvas.height = STAGE.height;
const ctx = canvas.getContext('2d');

let source = null;        // { url, video, duration, width, height, hasAudio }
let outputUrl = '';
let busy = false;

function say(text, isError) {
  statusLine.textContent = text;
  statusLine.className = isError ? 'error' : '';
}

function seekTo(video, time) {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = () => { if (!done) { done = true; video.removeEventListener('seeked', finish); resolve(); } };
    video.addEventListener('seeked', finish);
    setTimeout(() => { if (!done) { done = true; reject(new Error('The video did not jump to ' + time + ' s.')); } }, 5000);
    video.currentTime = time;
  });
}

// Real decoded frames from the uploaded video, at fixed timestamps.
async function extractFrames(video, duration, count) {
  const frames = [];
  for (const time of sampleTimes(duration, count)) {
    await seekTo(video, time);
    const shot = document.createElement('canvas');
    const shrink = Math.min(1, 160 / Math.max(video.videoWidth || 1, video.videoHeight || 1));
    shot.width = Math.max(1, Math.round(video.videoWidth * shrink));
    shot.height = Math.max(1, Math.round(video.videoHeight * shrink));
    shot.getContext('2d').drawImage(video, 0, 0, shot.width, shot.height);
    frames.push({ time, width: shot.width, height: shot.height, ok: true, thumb: shot.toDataURL('image/jpeg', 0.6) });
  }
  return frames;
}

function releaseSource() {
  if (!source) return;
  URL.revokeObjectURL(source.url);
  source.video.pause();
  source.video.removeAttribute('src');
  source.video.load();
  source = null;
}

fileInput.addEventListener('change', async () => {
  const file = fileInput.files && fileInput.files[0];
  // Clear the input so choosing the same file again still fires a change and
  // counts as a fresh selection.
  fileInput.value = '';
  if (!file) { say('No video was chosen.', true); return; }
  releaseSource();
  // A new source makes the previous result stale: clear the old preview and
  // turn the download off, or the old video would look like the new answer.
  if (outputUrl) { URL.revokeObjectURL(outputUrl); outputUrl = ''; }
  player.removeAttribute('src');
  player.load();
  downloadButton.disabled = true;
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error('This file could not be read as a video.'));
      setTimeout(() => reject(new Error('The video took too long to load.')), 12000);
    });
  } catch (error) {
    URL.revokeObjectURL(url);
    metaLine.textContent = '';
    framesLine.innerHTML = '';
    say(error.message, true);
    convertButton.disabled = true;
    return;
  }
  const check = checkSourceFile({ size: file.size, duration: video.duration });
  if (!check.ok) {
    URL.revokeObjectURL(url);
    metaLine.textContent = '';
    framesLine.innerHTML = '';
    say(check.errors[0], true);
    convertButton.disabled = true;
    return;
  }
  source = { url, video, duration: video.duration, width: video.videoWidth, height: video.videoHeight, hasAudio: true };
  metaLine.textContent = file.name + ' - ' + (file.size / 1048576).toFixed(1) + ' MB - '
    + video.duration.toFixed(1) + ' s - ' + video.videoWidth + 'x' + video.videoHeight;
  say('Reading the video...');
  try {
    const frames = await extractFrames(video, video.duration, 5);
    framesLine.innerHTML = '';
    for (const frame of frames) {
      const img = document.createElement('img');
      img.src = frame.thumb;
      img.alt = frame.time + 's';
      framesLine.appendChild(img);
    }
    say(frames.length + ' frames read. Tap CONVERT TO ANIME.');
  } catch (error) {
    say('Frames could not be read: ' + error.message, true);
    convertButton.disabled = true;
    return;
  }
  convertButton.disabled = false;
});

convertButton.addEventListener('click', async () => {
  if (busy || !source) return;
  busy = true;
  convertButton.disabled = true;
  downloadButton.disabled = true;
  if (outputUrl) { URL.revokeObjectURL(outputUrl); outputUrl = ''; }
  try {
    // A pasted plan is used as given; an empty box means the built-in demo.
    const typed = (planField.value || '').trim();
    let raw = demoPlan();
    if (typed) {
      try { raw = JSON.parse(typed); } catch (error) { throw new Error('The anime plan is not valid JSON: ' + error.message); }
    }
    const checked = validateProduction(raw);
    if (!checked.ok) throw new Error(checked.errors[0]);
    const plan = fitPlanToDuration(checked.plan, source.duration);

    // The original sound: the uploaded video plays into a media stream.
    const audio = new AudioContext();
    await audio.resume();
    const node = audio.createMediaElementSource(source.video);
    const destination = audio.createMediaStreamDestination();
    node.connect(destination);

    const stream = canvas.captureStream(FPS);
    for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus' });
    const chunks = [];
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    const stopped = new Promise((resolve) => { recorder.onstop = resolve; });

    say('Rendering the anime...');
    source.video.muted = false;
    source.video.volume = 1;
    source.video.currentTime = 0;
    await source.video.play();
    // Start the recorder only once the source is really playing, so the anime
    // picture and the original sound both begin at recording time zero. Starting
    // the recorder first is what put the audio 20-50 ms late.
    await new Promise((resolve) => {
      if (!source.video.paused) { resolve(); return; }
      source.video.addEventListener('playing', resolve, { once: true });
      setTimeout(resolve, 600);
    });
    recorder.start();
    const started = performance.now();
    await new Promise((resolve) => {
      const step = () => {
        const t = (performance.now() - started) / 1000;
        if (t >= source.duration) { resolve(); return; }
        renderPlanFrame(plan, t, ctx, { width: STAGE.width, height: STAGE.height });
        setTimeout(step, 1000 / FPS);
      };
      step();
    });
    source.video.pause();
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
    node.disconnect();
    await audio.close();

    const blob = new Blob(chunks, { type: 'video/webm' });
    outputUrl = URL.createObjectURL(blob);
    player.src = outputUrl;
    downloadButton.disabled = false;
    say('Ready. ' + Math.round(blob.size / 1024) + ' KB, ' + source.duration.toFixed(1) + ' s.'
      + (typed ? '' : ' (built-in demo anime plan - not a recreation of your video)'));
  } catch (error) {
    say(error.message || 'The conversion failed.', true);
  } finally {
    busy = false;
    convertButton.disabled = !source;
  }
});

downloadButton.addEventListener('click', () => {
  if (!outputUrl) return;
  const link = document.createElement('a');
  link.href = outputUrl;
  link.download = 'anime.webm';
  link.click();
});
