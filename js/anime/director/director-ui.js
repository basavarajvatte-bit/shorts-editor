// director-ui.js - the Phase 7 page: write a story, get the plan, preview it
// and export it as an MP4. Rule-based parsing, no language model.
import { createStoryPlan } from './story-director.js';
import { shotsFromStoryPlan } from './story-to-shots.js';
import { openProjectDb } from '../project-store.js';
import { createProductionStore } from '../production-store.js';
import { projectIdForPlan } from '../production.js';
import { drawStoryFrame } from './story-render.js';
import { exportMp4, exportMp4WithAudio } from '../art/scene-export.js';
import { createCharacterStore, CAST } from '../art/character-store.js';
import { createVoiceRegistry, voiceProfilesFor, saveVoiceProfiles, loadVoiceProfiles, emotionTweak } from '../dialogue/voice-provider.js';
import { createAudioTimeline } from '../dialogue/audio-timeline.js';

const storyEl = document.getElementById('story');
const createBtn = document.getElementById('create');
const statusEl = document.getElementById('dirStatus');
const stagesEl = document.getElementById('stages');
const charsEl = document.getElementById('charSummary');
const scenesEl = document.getElementById('sceneList');
const dialogueEl = document.getElementById('dialogueSummary');
const canvas = document.getElementById('dirCanvas');
const ctx = canvas.getContext('2d');
const previewBtn = document.getElementById('preview');
const exportBtn = document.getElementById('export');
const outVideo = document.getElementById('dirOut');
const downloadLink = document.getElementById('dirDownload');

const store = createCharacterStore();
const savedFromStore = store.load();
const saved = savedFromStore.length ? savedFromStore : CAST;
const profiles = {};
for (const p of saved) profiles[p.name] = p;

let plan = null;
let time = 0;
let playing = false;
let raf = 0;
let last = 0;
let blobUrl = '';

const STAGES = ['Story analysis', 'Character extraction', 'Scene segmentation', 'Action mapping',
  'Camera selection', 'Environment selection', 'Timeline generation', 'Validation', 'Ready to preview'];

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

function renderStages(done) {
  stagesEl.innerHTML = '';
  STAGES.forEach((name, i) => {
    const li = document.createElement('li');
    li.textContent = (i < done ? '✓ ' : i === done ? '▸ ' : '· ') + name;
    if (i < done) li.className = 'done';
    if (i === done) li.className = 'current';
    stagesEl.appendChild(li);
  });
}

function drawFrame(t) {
  if (!plan) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawStoryFrame(ctx, plan, t, { width: canvas.width, height: canvas.height, profiles });
}

function loop(now) {
  if (!playing || !plan) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  if (time >= plan.duration) time = 0;
  drawFrame(time);
  raf = requestAnimationFrame(loop);
}

function summarise() {
  charsEl.innerHTML = '';
  for (const c of plan.characters) {
    const li = document.createElement('li');
    li.textContent = c.name + ' — ' + (c.source === 'saved' ? 'saved design' : 'default design (you can change it)');
    charsEl.appendChild(li);
  }
  scenesEl.innerHTML = '';
  for (const s of plan.scenes) {
    const li = document.createElement('li');
    li.textContent = s.id + ' · ' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + ' s · ' + s.environment + ' · '
      + s.camera + ' shot · ' + s.actions.join(', ') + ' · ' + s.expression
      + (s.characters.length ? ' · ' + s.characters.join(', ') : '');
    scenesEl.appendChild(li);
  }
  dialogueEl.innerHTML = '';
  for (const s of plan.scenes) {
    for (const line of s.dialogue) {
      const li = document.createElement('li');
      li.textContent = s.id + ' · ' + (line.speaker || '?') + ': ' + line.text;
      dialogueEl.appendChild(li);
    }
  }
  if (!dialogueEl.children.length) {
    const li = document.createElement('li');
    li.textContent = 'No dialogue in this story.';
    dialogueEl.appendChild(li);
  }
}

createBtn.addEventListener('click', async () => {
  const text = storyEl.value.trim();
  if (!text) { say('Write a story first.', true); return; }
  renderStages(0);
  await new Promise((r) => setTimeout(r, 60));
  renderStages(1);
  await new Promise((r) => setTimeout(r, 60));
  const result = createStoryPlan(text, { savedCharacters: saved });
  if (!result.ok) { say(result.error, true); return; }
  plan = result;
  // every character gets its own design: a saved one by name, otherwise a
  // different saved design per character (never the same one for all)
  plan.characters.forEach((c, i) => {
    if (profiles[c.name]) return;
    profiles[c.name] = saved.length ? saved[i % saved.length] : { id: c.id, name: c.name, face: {}, hair: {}, body: {}, clothing: {}, style: {} };
  });
  renderStages(STAGES.length - 1);
  summarise();
  time = 0;
  drawFrame(0);
  say('Plan ready (rule-based parsing, no AI model): ' + plan.scenes.length + ' scenes, '
    + plan.duration.toFixed(1) + ' s, ' + plan.characters.length + ' characters.'
    + (plan.validation.ok ? '' : ' ' + plan.validation.errors[0]));
  // Story -> shot specification: proposed, validated, then kept. Nothing in the
  // plan above was changed by the proposal.
  const shots = shotsFromStoryPlan(plan, { title: plan.title });
  if (shots.ok) {
    statusEl.textContent += ' Shot spec validated: ' + shots.spec.scenes.length + ' shots.'
      + (shots.warnings.length ? ' ' + shots.warnings.length + ' note(s).' : '');
    try {
      const store = createProductionStore(await openProjectDb(window.indexedDB));
      if (store.available) await store.saveSpec(projectIdForPlan({ story: text }), shots.spec);
    } catch (error) { /* the page keeps working without saving */ }
  } else {
    statusEl.textContent += ' Shot spec refused: ' + shots.errors[0];
  }
});

previewBtn.addEventListener('click', () => {
  if (!plan) { say('Create the plan first.', true); return; }
  playing = !playing;
  previewBtn.textContent = playing ? 'PAUSE' : 'PREVIEW ANIME';
  if (playing) { last = performance.now(); raf = requestAnimationFrame(loop); }
  else cancelAnimationFrame(raf);
});

exportBtn.addEventListener('click', async () => {
  if (!plan) { say('Create the plan first.', true); return; }
  exportBtn.disabled = true;
  say('Encoding the MP4...');
  try {
    const duration = Math.min(12, plan.duration);
    // mix the generated voice lines onto one 48 kHz track at their start times
    const voiced = plan.scenes.flatMap((sc) => sc.dialogue).filter((l) => l.pcm && l.pcm.length);
    let blob;
    if (voiced.length) {
      const outRate = 48000;
      const total = Math.ceil(duration * outRate);
      const mix = new Float32Array(total);
      for (const line of voiced) {
        const ratio = (line.sampleRate || 22050) / outRate;
        const offset = Math.floor(line.start * outRate);
        for (let i = 0; i < line.pcm.length; i += 1) {
          const at = offset + Math.floor(i / ratio);
          if (at >= 0 && at < total) mix[at] += line.pcm[i] * 0.9;
        }
      }
      say('Encoding the MP4 with ' + voiced.length + ' voice line(s)...');
      blob = await exportMp4WithAudio({
        canvas, duration, fps: 24,
        drawFrame: (t) => drawFrame(t),
        audio: { pcm: mix, sampleRate: outRate },
        onProgress: (f) => say('Encoding the MP4 with voice... ' + Math.round(f * 100) + '%'),
      });
    } else {
      blob = await exportMp4({
        canvas,
        duration,
        fps: 24,
        drawFrame: (t) => drawFrame(t),
        onProgress: (f) => say('Encoding the MP4... ' + Math.round(f * 100) + '%'),
      });
    }
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = URL.createObjectURL(blob);
    outVideo.src = blobUrl;
    outVideo.hidden = false;
    downloadLink.href = blobUrl;
    downloadLink.download = 'story.mp4';
    downloadLink.hidden = false;
    say('MP4 ready: ' + Math.round(blob.size / 1024) + ' KB, ' + duration.toFixed(1) + ' s' + (voiced.length ? ' with voice audio.' : ' (no voice audio).'));
  } catch (error) {
    say('Export failed: ' + (error.message || error), true);
  }
  exportBtn.disabled = false;
});

storyEl.value = 'Arjun jungle mein chal raha tha. Achanak ek sher saamne aaya. Arjun dar kar bhaagne laga.';
renderStages(0);
say('Write a story and tap CREATE ANIME.');
window.directorUi = { getPlan: () => plan, drawFrame, setTime: (t) => { time = t; drawFrame(t); } };


// ---- Dialogue & Voice section ----
const voicePickEl = document.getElementById('voicePick');
const voiceCharEl = document.getElementById('voiceChar');
const voiceStatusEl = document.getElementById('voiceStatus');
const dlgVolEl = document.getElementById('dlgVol');
const musVolEl = document.getElementById('musVol');
const genVoiceBtn = document.getElementById('genVoice');
const voicePlayBtn = document.getElementById('voicePlay');
const voiceStopBtn = document.getElementById('voiceStop');

const voiceRegistry = createVoiceRegistry();
let voiceProfiles = loadVoiceProfiles();
const timeline = createAudioTimeline({
  registry: voiceRegistry,
  getProfiles: () => voiceProfiles,
  onStatus: (text) => { voiceStatusEl.textContent = text; },
});

function voiceSay(text, isError) {
  voiceStatusEl.textContent = text;
  voiceStatusEl.style.color = isError ? '#ff9a9a' : '#b9b9c4';
}

for (const p of voiceRegistry.list()) {
  const option = document.createElement('option');
  option.value = p.id;
  option.textContent = p.name + (p.isAvailable() ? ' (available)' : ' (not available)');
  voicePickEl.appendChild(option);
}

function refreshVoiceChars() {
  voiceCharEl.innerHTML = '';
  if (!plan) return;
  for (const c of plan.characters) {
    const option = document.createElement('option');
    option.value = c.name;
    const profile = voiceProfiles.find((p) => p.character === c.name);
    option.textContent = c.name + (profile ? ' · ' + profile.style : '');
    voiceCharEl.appendChild(option);
  }
}

genVoiceBtn.addEventListener('click', async () => {
  if (!plan) { voiceSay('Create the plan first.', true); return; }
  // ---- real offline voice: espeak-ng (Hindi + English), meSpeak as fallback ----
  const espeak = voiceRegistry.get('espeak-ng');
  const mespeak = voiceRegistry.get('mespeak');
  voiceSay('Loading the offline voice engine...');
  let provider = espeak;
  let started = await espeak.init((msg) => voiceSay(msg));
  if (!started.ok) {
    provider = mespeak;
    started = await mespeak.init((msg) => voiceSay(msg));
  }
  if (!started.ok) { voiceSay('Voice unavailable: ' + started.reason, true); return; }
  const entries = plan.scenes.flatMap((sc) => sc.dialogue.map((l) => ({ line: l, expression: sc.expression })));
  let done = 0;
  let failed = 0;
  for (const entry of entries) {
    const line = entry.line;
    voiceSay('Generating voice... ' + done + ' of ' + entries.length);
    const base = voiceProfiles.find((p) => p.character === line.speaker) || { pitch: 1, rate: 1 };
    // the scene's expression drives the (approximate) emotion voice settings
    const profile = { ...base, expression: entry.expression === 'crying' ? 'sad' : entry.expression };
    let result = await provider.generateSpeech(line, profile);
    if (!result.ok && provider !== mespeak) result = await mespeak.generateSpeech(line, profile);
    if (result.ok) {
      line.pcm = result.pcm;
      line.envelope = result.envelope;
      line.sampleRate = result.sampleRate;
      line.audioDuration = result.duration;
    } else {
      failed += 1;
      line.voiceError = result.reason;
    }
    done += 1;
  }
  if (done && !failed) voiceSay('Voice ready: ' + done + ' line(s) generated offline (' + provider.name + ').');
  else voiceSay('Voice: ' + (done - failed) + ' line(s) ready, ' + failed + ' failed' + (entries.length ? ' — ' + ((entries.find((e) => e.line.voiceError) || { line: {} }).line.voiceError || '') : '') + '.', failed > 0);
  return;
});

genVoiceBtn.addEventListener('click', () => {
  if (!plan) { voiceSay('Create the plan first.', true); return; }
  // one voice profile per character, kept across scenes
  const existing = new Map(voiceProfiles.map((p) => [p.character, p]));
  voiceProfiles = plan.characters.map((c, i) => existing.get(c.name) || voiceProfilesFor([c.name])[0] || voiceProfilesFor([c.name], i));
  voiceProfiles = plan.characters.map((c, i) => existing.get(c.name) || { ...voiceProfilesFor(plan.characters.map((x) => x.name))[i] });
  saveVoiceProfiles(voiceProfiles);
  refreshVoiceChars();
  const provider = voiceRegistry.pick();
  if (!provider) {
    voiceSay('Voice unavailable on this device — no speech voices installed. Dialogue text is still in the plan.', true);
    return;
  }
  const voices = provider.getAvailableVoices();
  voiceSay('Voice ready: ' + provider.name + ' — ' + voices.length + ' device voices. Speech cannot be captured into the MP4.');
});

voicePickEl.addEventListener('change', () => {
  const provider = voiceRegistry.get(voicePickEl.value);
  voiceSay(provider ? provider.name + ': ' + (provider.isAvailable() ? 'available' : 'not available — ' + provider.note) : '');
});

voicePlayBtn.addEventListener('click', async () => {
  if (!plan) { voiceSay('Create the plan first.', true); return; }
  const result = await timeline.start(plan, time);
  if (!result.ok) { voiceSay('Voice unavailable on this device (' + result.reason + ').', true); return; }
  playing = true;
  previewBtn.textContent = 'PAUSE';
  last = performance.now();
  raf = requestAnimationFrame(loop);
});

voiceStopBtn.addEventListener('click', () => {
  timeline.stop();
  playing = false;
  previewBtn.textContent = 'PREVIEW ANIME';
  cancelAnimationFrame(raf);
  voiceSay('Stopped.');
});
