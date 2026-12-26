// convert.js - uploaded video -> anime render, with the original audio kept.
import { checkSourceFile, fitPlanToDuration, portraitStage, sampleTimes } from './source-video.js';
import { createAnimeFilter } from './anime-filter.js';
import { canCopyAudio, demuxAac, muxWithCopiedAudio, muxWebmWithCopiedOpus, sniffContainer } from './audio-copy.js';
import { demuxOpusFromWebm } from './webm-opus.js';
import { parseYouTubeLink, describeLink, oembedUrl, thumbnailUrl, AUTHORIZED_STEPS } from './youtube-link.js';
import { createProgress, stepList } from './progress.js';

const FPS = 30;
const STAGE = portraitStage(1280); // 720 x 1280, 9:16

const progress = createProgress();
const progPanel = document.getElementById('progPanel');
const progPct = document.getElementById('progPct');
const progFill = document.getElementById('progFill');
const progOp = document.getElementById('progOp');
const progSteps = document.getElementById('progSteps');

function renderProgress() {
  progPct.textContent = progress.percent + '%';
  progFill.style.width = progress.percent + '%';
  progOp.textContent = progress.label;
  progSteps.innerHTML = '';
  for (const step of stepList(progress.stage)) {
    const item = document.createElement('li');
    item.textContent = (step.done ? '✓ ' : step.current ? '▸ ' : '· ') + step.label;
    if (step.done) item.className = 'done';
    if (step.current) item.className = 'current';
    progSteps.appendChild(item);
  }
}

const fileInput = document.getElementById('file');
const convertButton = document.getElementById('convert');
const downloadButton = document.getElementById('download');
const statusLine = document.getElementById('status');
const metaLine = document.getElementById('meta');
const player = document.getElementById('player');
const framesLine = document.getElementById('frames');
const canvas = document.createElement('canvas');
canvas.width = STAGE.width;
canvas.height = STAGE.height;
const ctx = canvas.getContext('2d');

let source = null;        // { url, video, duration, width, height, hasAudio }
let outputUrl = '';
let outputName = 'anime.webm';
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
  if (source.audio) { source.node.disconnect(); source.audio.close().catch(() => {}); source.audio = null; source.node = null; }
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
  source = { url, video, file, duration: video.duration, width: video.videoWidth, height: video.videoHeight, hasAudio: true };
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
  progress.enter('read');
  renderProgress();
  convertButton.disabled = true;
  downloadButton.disabled = true;
  if (outputUrl) { URL.revokeObjectURL(outputUrl); outputUrl = ''; }
  try {
    // The uploaded video's own frames are the input: a WebGL anime filter turns
    // each one into a flat, outlined cartoon frame.
    const filter = createAnimeFilter(360, 640);
    if (!filter) throw new Error('This browser cannot draw the anime filter (WebGL is missing).');
    progress.enter('filter');
    renderProgress();
    const onFrame = (fraction) => { progress.within(fraction); renderProgress(); };

    // Best case: keep the source's own AAC audio packets and only re-encode the
    // picture (MP4 output). If that is not possible, the normal WebM path runs.
    const container = source.file ? await sniffContainer(source.file) : '';

    // WebM with Opus: copy the Opus packets into a new WebM.
    if (source.file && await canCopyAudio() && container === 'webm') {
      try {
        say('Reading the original audio...');
        const opus = demuxOpusFromWebm(new Uint8Array(await source.file.arrayBuffer()));
        if (!opus.packets.length) throw new Error('This WebM has no Opus audio to copy.');
        const FW0 = filter.canvas.width;
        const FH0 = filter.canvas.height;
        const scale0 = Math.min(FW0 / (source.width || FW0), FH0 / (source.height || FH0));
        const fit0 = {
          x: Math.round((FW0 - (source.width || FW0) * scale0) / 2),
          y: Math.round((FH0 - (source.height || FH0) * scale0) / 2),
          width: Math.round((source.width || FW0) * scale0),
          height: Math.round((source.height || FH0) * scale0),
        };
        say('Encoding the anime video...');
        const webm = await muxWebmWithCopiedOpus({
          opus,
          canvas,
          duration: source.duration,
          fps: FPS,
          onProgress: onFrame,
          drawFrame: async (time) => {
            await seekTo(source.video, time);
            filter.draw(source.video, fit0);
            ctx.drawImage(filter.canvas, 0, 0, STAGE.width, STAGE.height);
          },
        });
        progress.enter('mux'); progress.within(1); renderProgress();
        progress.enter('verify'); progress.within(1);
        filter.dispose();
        outputName = 'anime.webm';
        outputUrl = URL.createObjectURL(webm);
        player.src = outputUrl;
        downloadButton.disabled = false;
        progress.complete(); renderProgress();
        say('Ready. ' + Math.round(webm.size / 1024) + ' KB, ' + source.duration.toFixed(1) + ' s. ' + STAGE.width + 'x' + STAGE.height + ', ' + FPS + ' fps. (WebM, original audio copied)');
        return;
      } catch (error) {
        say('The audio could not be copied (' + (error.message || error) + '). Using the normal export...');
      }
    }

    if (source.file && await canCopyAudio() && container === 'mp4') {
      try {
        say('Reading the original audio...');
        const audioInfo = await demuxAac(await source.file.arrayBuffer());
        const FW = filter.canvas.width;
        const FH = filter.canvas.height;
        const fitScale = Math.min(FW / (source.width || FW), FH / (source.height || FH));
        const fit = {
          x: Math.round((FW - (source.width || FW) * fitScale) / 2),
          y: Math.round((FH - (source.height || FH) * fitScale) / 2),
          width: Math.round((source.width || FW) * fitScale),
          height: Math.round((source.height || FH) * fitScale),
        };
        say('Encoding the anime video...');
        const mp4 = await muxWithCopiedAudio({
          audio: audioInfo,
          canvas,
          duration: source.duration,
          fps: FPS,
          onProgress: onFrame,
          drawFrame: async (time) => {
            await seekTo(source.video, time);
            filter.draw(source.video, fit);
            ctx.drawImage(filter.canvas, 0, 0, STAGE.width, STAGE.height);
          },
        });
        progress.enter('mux'); progress.within(1); renderProgress();
        progress.enter('verify'); progress.within(1);
        filter.dispose();
        outputName = 'anime.mp4';
        outputUrl = URL.createObjectURL(mp4);
        player.src = outputUrl;
        downloadButton.disabled = false;
        progress.complete(); renderProgress();
        say('Ready. ' + Math.round(mp4.size / 1024) + ' KB, ' + source.duration.toFixed(1) + ' s. ' + STAGE.width + 'x' + STAGE.height + ', ' + FPS + ' fps. (MP4, original audio copied)');
        return;
      } catch (error) {
        say('The audio could not be copied (' + (error.message || error) + '). Using the normal export...');
      }
    }

    // The original sound: the uploaded video plays into a media stream.
    // A media element can only be wrapped once, so the node is made once per
    // source and reused, otherwise a second conversion of the same file fails.
    if (!source.audio) {
      source.audio = new AudioContext();
      source.node = source.audio.createMediaElementSource(source.video);
    }
    await source.audio.resume();
    const destination = source.audio.createMediaStreamDestination();
    source.node.connect(destination);

    // Ask for frames only when we draw one. captureStream(30) let the browser
    // write a frame on every canvas change, which produced thousands of frames
    // for a 3 second clip.
    const stream = canvas.captureStream(0);
    const videoTrack = stream.getVideoTracks()[0];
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
    // Keep the source aspect ratio: a landscape video gets black bars instead
    // of being stretched to 9:16.
    const FW = filter.canvas.width;
    const FH = filter.canvas.height;
    const scale = Math.min(FW / (source.width || FW), FH / (source.height || FH));
    const fitRect = {
      x: Math.round((FW - (source.width || FW) * scale) / 2),
      y: Math.round((FH - (source.height || FH) * scale) / 2),
      width: Math.round((source.width || FW) * scale),
      height: Math.round((source.height || FH) * scale),
    };
    recorder.start();
    const started = performance.now();
    await new Promise((resolve) => {
      const step = () => {
        const t = (performance.now() - started) / 1000;
        if (t >= source.duration) { resolve(); return; }
        progress.enter('filter'); progress.within(t / source.duration); renderProgress();
        filter.draw(source.video, fitRect);
        ctx.drawImage(filter.canvas, 0, 0, STAGE.width, STAGE.height);
        if (videoTrack && typeof videoTrack.requestFrame === 'function') videoTrack.requestFrame();
        setTimeout(step, 1000 / FPS);
      };
      step();
    });
    filter.dispose();
    source.video.pause();
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
    source.node.disconnect(destination);

    const blob = new Blob(chunks, { type: 'video/webm' });
    outputUrl = URL.createObjectURL(blob);
    player.src = outputUrl;
    downloadButton.disabled = false;
    progress.enter('mux'); progress.within(1);
    progress.enter('verify'); progress.within(1);
    progress.complete(); renderProgress();
    say('Ready. ' + Math.round(blob.size / 1024) + ' KB, ' + source.duration.toFixed(1) + ' s.'
      + ' (cartoon filter, audio re-encoded)');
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
  link.download = outputName;
  link.click();
});


// ---- YouTube link: identify the video, then use the authorised file route ----
const ytLink = document.getElementById('ytLink');
const ytContinue = document.getElementById('ytContinue');
const ytResult = document.getElementById('ytResult');
const ytMeta = document.getElementById('ytMeta');
const ytThumb = document.getElementById('ytThumb');
const ytTitle = document.getElementById('ytTitle');
const ytSteps = document.getElementById('ytSteps');
const ytPick = document.getElementById('ytPick');

function showSteps() {
  ytSteps.innerHTML = '';
  for (const step of AUTHORIZED_STEPS) {
    const item = document.createElement('li');
    item.textContent = step;
    ytSteps.appendChild(item);
  }
  ytSteps.hidden = false;
  ytPick.hidden = false;
}

ytContinue.addEventListener('click', async () => {
  const parsed = parseYouTubeLink(ytLink.value);
  const described = describeLink(parsed);
  ytResult.classList.toggle('error', !described.ok);
  ytResult.textContent = described.text;
  ytMeta.hidden = true;
  ytTitle.textContent = '';
  if (!described.ok) {
    ytSteps.hidden = true;
    ytPick.hidden = true;
    progPanel.hidden = true;
    return;
  }
  progress.reset();
  progPanel.hidden = false;
  progress.enter('validate');
  renderProgress();

  progress.enter('info');
  renderProgress();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(oembedUrl(parsed.videoId), { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) throw new Error('oEmbed said ' + response.status);
    const info = await response.json();
    ytTitle.textContent = (info.title || '') + (info.author_name ? ' - ' + info.author_name : '');
    ytThumb.src = thumbnailUrl(parsed.videoId);
    ytThumb.alt = info.title || 'Video thumbnail';
    ytMeta.hidden = false;
    progress.within(1);
  } catch (error) {
    ytTitle.textContent = 'Video details could not be loaded. You can still select your downloaded video.';
    ytMeta.hidden = false;
    ytThumb.removeAttribute('src');
    progress.within(1);
  }
  renderProgress();

  progress.enter('source');
  renderProgress();
  if (source) {
    // An authorised file is already selected: start the conversion now.
    progress.within(1);
    renderProgress();
    showSteps();
    convertButton.click();
    return;
  }
  progress.within(0.5);
  progress.waitForFile();
  renderProgress();
  showSteps();
});

ytPick.addEventListener('click', () => fileInput.click());
