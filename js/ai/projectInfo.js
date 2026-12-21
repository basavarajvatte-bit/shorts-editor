// projectInfo.js - the text the user copies to Claude so it can see the edit.
// Pure: it only reads the project model.

import { SCHEMA_VERSION, LIMITS, livePaths } from './schema.js';
import { gradingSummary } from './analysis.js';

const MAX_BYTES = 60 * 1024;

function round(value, places = 2) {
  const number = Number(value) || 0;
  const factor = Math.pow(10, places);
  return Math.round(number * factor) / factor;
}

// The current edit, written in the same shape as a script.
export function currentEdit(project) {
  const segments = project.getSegments();
  const labels = project.videoLabels();
  const timeline = [];
  let time = 0;

  for (const segment of segments) {
    const label = labels.find((entry) => entry.id === segment.sourceId);
    const length = segment.outPoint - segment.inPoint;
    timeline.push({
      id: segment.id,
      type: 'clip',
      source: label ? label.label : '?',
      in: round(segment.inPoint),
      out: round(segment.outPoint),
      volume: segment.volume === undefined ? 1 : round(segment.volume),
      muted: !!segment.muted,
      start: round(time),
      end: round(time + length),
    });
    time += length;
  }

  const layers = project.getOverlays().map((overlay) => ({
    id: overlay.id,
    type: 'text',
    text: overlay.text,
    start: round(overlay.start),
    end: round(overlay.end),
    x: round(overlay.x, 3),
    y: round(overlay.y, 3),
    font: {
      family: overlay.family,
      size: overlay.size,
      bold: !!overlay.bold,
      italic: !!overlay.italic,
    },
    color: overlay.color,
    outline: overlay.outline ? { color: '#000000' } : undefined,
    box: overlay.box ? {} : undefined,
  }));

  const captions = project.getCaptions();
  const audio = project.getAudio();

  return {
    timeline,
    layers,
    captions: captions.cues.length
      ? {
        cues: captions.cues.map((cue) => ({
          id: cue.id,
          start: round(cue.start),
          end: round(cue.end),
          text: cue.text,
        })),
        style: {
          font: {
            family: captions.style.family,
            size: captions.style.size,
            bold: !!captions.style.bold,
            italic: !!captions.style.italic,
          },
          color: captions.style.color,
          outline: !!captions.style.outline,
          box: !!captions.style.box,
          y: round(captions.style.y, 3),
        },
      }
      : 'none',
    audio: {
      original: {
        volume: round(audio.originalVolume, 2),
        muted: !!audio.originalMuted,
      },
      music: audio.music
        ? {
          source: audio.music.source || '',
          startAt: round(audio.music.startAt),
          from: round(audio.music.fromSecond),
          volume: round(audio.music.volume, 2),
          loop: !!audio.music.loop,
          fadeOut: round(audio.music.fadeOut, 1),
        }
        : null,
    },
    totalDuration: round(project.totalDuration()),
  };
}

export function buildProjectInfo(project, meta = {}) {
  const videos = project.videoLabels();
  const audios = project.audioLabels();
  const scripts = project.getScripts();
  const captions = project.getCaptions();
  const edit = currentEdit(project);

  const info = {
    format: 'shorts-editor-project-info',
    version: 1,
    app: meta.build || 'Phase 8 · stage 0',
    schemaVersion: SCHEMA_VERSION,
    canvas: { aspect: '9:16', width: 1080, height: 1920 },
    liveFeatures: livePaths(),
    limits: {
      timelineItems: LIMITS.timelineItems,
      layers: LIMITS.layers,
      cues: LIMITS.cues,
      outputSeconds: LIMITS.outputSeconds,
    },
    sources: [
      ...videos.map((video) => ({
        label: video.label,
        kind: 'video',
        filename: video.name,
        duration: round(video.duration),
        width: video.width || null,
        height: video.height || null,
        fps: video.fps === null || video.fps === undefined ? 'unknown' : round(video.fps, 2),
        hasAudio: video.hasAudio === null || video.hasAudio === undefined ? 'unknown' : !!video.hasAudio,
        sizeMB: video.sizeMB === null || video.sizeMB === undefined ? 'unknown' : round(video.sizeMB, 1),
        grading: gradingSummary(project.getGrading ? project.getGrading(video.id) : null),
      })),
      ...audios.map((audio) => ({
        label: audio.label,
        kind: 'audio',
        filename: audio.name,
        duration: round(audio.duration),
      })),
    ],
    edit,
    captions: captions.cues.length
      ? {
        cues: captions.cues.map((cue) => ({ id: cue.id, start: round(cue.start), end: round(cue.end), text: cue.text })),
      }
      : 'none',
    transcript: captions.cues.length
      ? captions.cues.map((cue) => round(cue.start) + 's ' + cue.text).join(' / ')
      : '',
    scriptLog: scripts.log.slice(0, 5).map((entry) => ({ name: entry.name, mode: entry.mode, ok: entry.ok })),
    lastScript: scripts.log.length ? scripts.log[0].name : null,
    notes: 'Frames are in the contact sheet image, if the user sent one.',
  };

  let text = JSON.stringify(info);

  // Too big? Shorten the long lists and say what was cut.
  if (text.length > MAX_BYTES) {
    const cut = [];
    if (info.liveFeatures.length > 40) {
      info.liveFeatures = info.liveFeatures.slice(0, 40);
      cut.push('feature list');
    }
    if (info.edit.layers.length > 30) {
      info.edit.layers = info.edit.layers.slice(0, 30);
      cut.push('layers beyond 30');
    }
    if (info.captions && info.captions.cues && info.captions.cues.length > 150) {
      info.captions.cues = info.captions.cues.slice(0, 150);
      cut.push('captions beyond 150');
    }
    if (info.transcript.length > 8000) {
      info.transcript = info.transcript.slice(0, 8000);
      cut.push('transcript');
    }
    info.truncated = true;
    info.cut = cut;
    text = JSON.stringify(info);
  }

  return { text, bytes: text.length, info };
}

// The line the panel shows under the button.
export function infoSizeText(bytes) {
  if (bytes < 1024) return bytes + ' bytes';
  return Math.round(bytes / 1024) + ' KB';
}
