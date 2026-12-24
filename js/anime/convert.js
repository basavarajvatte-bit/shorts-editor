// convert.js - uploaded video -> anime render, with the original audio kept.
import { checkSourceFile, fitPlanToDuration, portraitStage } from './source-video.js';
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
  if (!file) { say('No video was chosen.', true); return; }
  releaseSource();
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
    say(error.message, true);
    convertButton.disabled = true;
    return;
  }
  const check = checkSourceFile({ size: file.size, duration: video.duration });
  if (!check.ok) {
    URL.revokeObjectURL(url);
    say(check.errors[0], true);
    convertButton.disabled = true;
    return;
  }
  source = { url, video, duration: video.duration, width: video.videoWidth, height: video.videoHeight, hasAudio: true };
  metaLine.textContent = file.name + ' - ' + (file.size / 1048576).toFixed(1) + ' MB - '
    + video.duration.toFixed(1) + ' s - ' + video.videoWidth + 'x' + video.videoHeight;
  say('Video ready. Tap CONVERT TO ANIME.');
  convertButton.disabled = false;
});

convertButton.addEventListener('click', async () => {
  if (busy || !source) return;
  busy = true;
  convertButton.disabled = true;
  downloadButton.disabled = true;
  if (outputUrl) { URL.revokeObjectURL(outputUrl); outputUrl = ''; }
  try {
    const checked = validateProduction(demoPlan());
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
    recorder.start();
    // A muted element gives the audio graph silence, so unmute it: the sound
    // goes to the recording destination, not to the phone speaker.
    source.video.muted = false;
    source.video.volume = 1;
    source.video.currentTime = 0;
    await source.video.play();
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
    say('Ready. ' + Math.round(blob.size / 1024) + ' KB, ' + source.duration.toFixed(1) + ' s.');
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
