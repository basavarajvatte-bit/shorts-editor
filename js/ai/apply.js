// apply.js - turn a checked script into a new edit, in one undo step.
// Pure apart from the project object it is handed.

import { autoGradeFrom, matchGrade, describeAuto } from './gradeStats.js';

// "auto" and "matchTo" are turned into plain numbers here, once, using the
// analysis the app made of the footage. The result is a normal grade, so it is
// the same every time and the user can edit it.
function bakeGrade(item, project, summary, timeline) {
  const grade = item.grade ? { ...item.grade } : null;
  if (!grade) return grade;

  if (grade.auto) {
    const wanted = grade.auto;
    const sourceId = project.sourceIdForLabel ? project.sourceIdForLabel(item.source) : null;
    const analysis = sourceId && project.getGrading ? project.getGrading(sourceId) : null;
    if (analysis && analysis.stats) {
      const { grade: computed, summary: words } = autoGradeFrom(analysis.stats, wanted.strength === undefined ? 0.7 : wanted.strength);
      const keep = {};
      if (wanted.exposure !== false && computed.exposure) keep.exposure = computed.exposure;
      if (wanted.whiteBalance !== false) {
        if (computed.temperature) keep.temperature = computed.temperature;
        if (computed.tint) keep.tint = computed.tint;
      }
      if (wanted.contrast !== false && computed.contrast) keep.contrast = computed.contrast;
      if (wanted.saturation !== false && computed.saturation) keep.saturation = computed.saturation;

      for (const [key, value] of Object.entries(keep)) {
        grade[key] = (grade[key] || 0) + value;
      }
      if (summary) summary.push(words);
    }
    delete grade.auto;
  }

  if (grade.matchTo && grade.matchTo.clip) {
    // The clip to match may be another clip in the same script, or one that is
    // already on the timeline.
    const wantedId = grade.matchTo.clip;
    const inScript = (timeline || []).find((entry) => entry && entry.id === wantedId);
    const inProject = inScript ? null : (project.getSegments ? project.getSegments().find((segment) => segment.id === wantedId) : null);
    const targetSourceId = inScript
      ? (project.sourceIdForLabel ? project.sourceIdForLabel(inScript.source) : null)
      : (inProject ? inProject.sourceId : null);
    const fromId = project.sourceIdForLabel ? project.sourceIdForLabel(item.source) : null;
    const fromAnalysis = fromId && project.getGrading ? project.getGrading(fromId) : null;
    const toAnalysis = targetSourceId && project.getGrading ? project.getGrading(targetSourceId) : null;
    if (fromAnalysis && fromAnalysis.stats && toAnalysis && toAnalysis.stats) {
      const { grade: computed, summary: words } = matchGrade(fromAnalysis.stats, toAnalysis.stats, grade.matchTo.strength === undefined ? 1 : grade.matchTo.strength);
      for (const [key, value] of Object.entries(computed)) {
        grade[key] = (grade[key] || 0) + value;
      }
      if (summary) summary.push(words);
    }
    delete grade.matchTo;
  }

  // A LUT is stored by label; the picture needs the table itself.
  if (grade.lut && grade.lut.source && project.lutByLabel) {
    const table = project.lutByLabel(grade.lut.source);
    if (table) grade.lutData = table;
  }

  return grade;
}

// Script text layer -> the overlay shape the app already uses.
function layerToOverlay(layer) {
  const font = layer.font || {};
  const outline = layer.outline || null;
  return {
    id: layer.id,
    text: String(layer.text || ''),
    start: Number(layer.start) || 0,
    end: Number(layer.end) || 0,
    x: layer.x === undefined ? 0.5 : layer.x,
    y: layer.y === undefined ? 0.5 : layer.y,
    size: font.size === undefined ? 72 : font.size,
    color: layer.color || '#ffffff',
    family: font.family || 'sans-serif',
    bold: !!font.bold,
    italic: !!font.italic,
    // Stage 0 keeps the on/off behaviour of the existing overlay.
    outline: outline ? (outline.width === 0 ? false : true) : true,
    box: !!layer.box,
  };
}

function captionStyleToProject(style) {
  const font = style.font || {};
  const result = {};
  if (font.family !== undefined) result.family = font.family;
  if (font.size !== undefined) result.size = font.size;
  if (font.bold !== undefined) result.bold = font.bold;
  if (font.italic !== undefined) result.italic = font.italic;
  if (style.color !== undefined) result.color = style.color;
  if (style.outline !== undefined) result.outline = style.outline;
  if (style.box !== undefined) result.box = style.box;
  if (style.y !== undefined) result.y = style.y;
  return result;
}

function musicFromScript(music, project) {
  if (!music) return null;
  const file = project.audioFileByLabel(music.source);
  if (!file) return null;
  return {
    id: file.id,
    name: file.name,
    url: file.url,
    duration: file.duration,
    source: file.label,
    startAt: music.startAt === undefined ? 0 : music.startAt,
    fromSecond: music.from === undefined ? 0 : music.from,
    volume: music.volume === undefined ? 0.6 : music.volume,
    loop: music.loop === undefined ? true : music.loop,
    fadeOut: music.fadeOut === undefined ? 1 : music.fadeOut,
  };
}

// The whole edit, built from the script and the current project.
export function buildEdit(normalized, project, summary) {
  const labels = project.videoLabels();
  const sourceFor = (label) => {
    const found = labels.find((entry) => entry.label === String(label).toUpperCase());
    return found ? found.id : null;
  };

  const segments = [];
  for (const item of normalized.timeline || []) {
    const kind = item.type || 'clip';

    if (kind === 'color') {
      segments.push({
        id: item.id,
        type: 'color',
        color: item.color || '#000000',
        duration: item.duration === undefined ? 1 : item.duration,
        muted: true,
      });
      continue;
    }

    const sourceId = sourceFor(item.source);
    if (!sourceId) continue;

    segments.push({
      id: item.id,
      type: kind,
      sourceId,
      inPoint: item.in === undefined ? 0 : item.in,
      outPoint: item.out === undefined ? 0 : item.out,
      at: item.at === undefined ? 0 : item.at,
      duration: kind === 'freeze' ? (item.duration === undefined ? 1 : item.duration) : undefined,
      speed: item.speed === undefined ? 1 : item.speed,
      volume: item.volume === undefined ? 1 : item.volume,
      muted: !!item.muted,
      fit: item.fit || null,
      fadeIn: item.fadeIn || 0,
      fadeOut: item.fadeOut || 0,
      transform: item.transform ? { ...item.transform } : undefined,
      grade: bakeGrade(item, project, summary, normalized.timeline),
      effects: Array.isArray(item.effects) ? item.effects.map((e) => ({ ...e })) : [],
      mask: item.mask ? { ...item.mask } : null,
      transition: item.transition ? { ...item.transition } : null,
    });
  }

  const adjustments = (normalized.adjustments || []).map((entry) => ({ ...entry }));

  const canvas = normalized.canvas
    ? { aspect: normalized.canvas.aspect || '9:16', background: normalized.canvas.background || '#000000' }
    : undefined;

  const overlays = (normalized.layers || []).map(layerToOverlay);

  const captions = {};
  if (normalized.captions === null) {
    captions.cues = [];
    captions.signature = project.currentSignature();
  } else if (normalized.captions) {
    captions.cues = (normalized.captions.cues || []).map((cue) => ({
      id: cue.id,
      start: cue.start,
      end: cue.end,
      text: String(cue.text || '').trim(),
    }));
    captions.style = captionStyleToProject(normalized.captions.style || {});
    captions.signature = project.currentSignature();
  } else {
    // Missing captions in replace mode: they are expensive, so keep them.
    captions.cues = project.getCaptions().cues.map((cue) => ({ ...cue }));
    captions.signature = project.getCaptions().signature;
  }

  const audio = {};
  if (normalized.audio) {
    const original = normalized.audio.original || {};
    audio.originalVolume = original.volume === undefined ? 1 : original.volume;
    audio.originalMuted = !!original.muted;
    audio.music = normalized.audio.music ? musicFromScript(normalized.audio.music, project) : null;
  } else {
    audio.originalVolume = 1;
    audio.originalMuted = false;
    audio.music = null;
  }

  return { segments, overlays, captions, audio, canvas, adjustments };
}

// Update mode: change only what the script mentions, by id.
export function mergeEdit(normalized, project) {
  const segments = project.getSegments().map((segment) => ({ ...segment }));
  const overlays = project.getOverlays().map((overlay) => ({ ...overlay }));
  const captions = {
    cues: project.getCaptions().cues.map((cue) => ({ ...cue })),
    style: { ...project.getCaptions().style },
    signature: project.getCaptions().signature,
  };
  const currentAudio = project.getAudio();
  const audio = {
    originalVolume: currentAudio.originalVolume,
    originalMuted: currentAudio.originalMuted,
    music: currentAudio.music ? { ...currentAudio.music } : null,
  };

  const labels = project.videoLabels();
  const sourceFor = (label) => {
    const found = labels.find((entry) => entry.label === String(label).toUpperCase());
    return found ? found.id : null;
  };

  const remove = new Set(normalized.remove || []);

  // Timeline: merge by id, add the ones without an id.
  for (const item of normalized.timeline || []) {
    const existing = item.id ? segments.find((segment) => segment.id === item.id) : null;
    const sourceId = item.source ? sourceFor(item.source) : (existing ? existing.sourceId : null);
    if (!sourceId) continue;

    if (existing) {
      existing.sourceId = sourceId;
      if (item.in !== undefined) existing.inPoint = item.in;
      if (item.out !== undefined) existing.outPoint = item.out;
      if (item.volume !== undefined) existing.volume = item.volume;
      if (item.muted !== undefined) existing.muted = item.muted;
      if (item.speed !== undefined) existing.speed = item.speed;
      if (item.fit !== undefined) existing.fit = item.fit;
      if (item.fadeIn !== undefined) existing.fadeIn = item.fadeIn;
      if (item.fadeOut !== undefined) existing.fadeOut = item.fadeOut;
      if (item.transform !== undefined) {
        existing.transform = { ...(existing.transform || {}), ...item.transform };
      }
      if (item.grade !== undefined) existing.grade = { ...(existing.grade || {}), ...bakeGrade(item, project, [], normalized.timeline) };
      if (item.effects !== undefined) existing.effects = item.effects.map((e) => ({ ...e }));
      if (item.mask !== undefined) existing.mask = { ...item.mask };
      if (item.transition !== undefined) existing.transition = item.transition ? { ...item.transition } : null;
    } else {
      segments.push({
        id: item.id,
        type: 'clip',
        sourceId,
        inPoint: item.in === undefined ? 0 : item.in,
        outPoint: item.out === undefined ? 0 : item.out,
        speed: item.speed === undefined ? 1 : item.speed,
        volume: item.volume === undefined ? 1 : item.volume,
        muted: !!item.muted,
        fit: item.fit || null,
        fadeIn: item.fadeIn || 0,
        fadeOut: item.fadeOut || 0,
        transform: item.transform ? { ...item.transform } : undefined,
      });
    }
  }

  // Order, if the script asked for one.
  if (Array.isArray(normalized.order) && normalized.order.length) {
    const ordered = [];
    for (const id of normalized.order) {
      const found = segments.find((segment) => segment.id === id);
      if (found && !ordered.includes(found)) ordered.push(found);
    }
    for (const segment of segments) if (!ordered.includes(segment)) ordered.push(segment);
    segments.length = 0;
    segments.push(...ordered);
  }

  // Layers.
  for (const layer of normalized.layers || []) {
    const existing = layer.id ? overlays.find((overlay) => overlay.id === layer.id) : null;
    if (existing) {
      const next = layerToOverlay({ ...existing, ...layer });
      // Fields the script did not mention keep their old value.
      Object.assign(existing, {
        text: layer.text === undefined ? existing.text : next.text,
        start: layer.start === undefined ? existing.start : next.start,
        end: layer.end === undefined ? existing.end : next.end,
        x: layer.x === undefined ? existing.x : next.x,
        y: layer.y === undefined ? existing.y : next.y,
        size: layer.font && layer.font.size === undefined ? existing.size : next.size,
        color: layer.color === undefined ? existing.color : next.color,
        family: layer.font && layer.font.family === undefined ? existing.family : next.family,
        bold: layer.font && layer.font.bold === undefined ? existing.bold : next.bold,
        italic: layer.font && layer.font.italic === undefined ? existing.italic : next.italic,
        outline: layer.outline === undefined ? existing.outline : next.outline,
        box: layer.box === undefined ? existing.box : next.box,
      });
    } else {
      overlays.push(layerToOverlay(layer));
    }
  }

  // Captions.
  if (normalized.captions === null) {
    captions.cues = [];
  } else if (normalized.captions) {
    for (const cue of normalized.captions.cues || []) {
      const existing = cue.id ? captions.cues.find((entry) => entry.id === cue.id) : null;
      if (existing) {
        if (cue.start !== undefined) existing.start = cue.start;
        if (cue.end !== undefined) existing.end = cue.end;
        if (cue.text !== undefined) existing.text = String(cue.text).trim();
      } else {
        captions.cues.push({
          id: cue.id,
          start: cue.start === undefined ? 0 : cue.start,
          end: cue.end === undefined ? 1 : cue.end,
          text: String(cue.text || '').trim(),
        });
      }
    }
    if (normalized.captions.style) {
      captions.style = { ...captions.style, ...captionStyleToProject(normalized.captions.style) };
    }
    captions.cues.sort((a, b) => a.start - b.start);
  }

  // Sound.
  if (normalized.audio) {
    if (normalized.audio.original) {
      if (normalized.audio.original.volume !== undefined) audio.originalVolume = normalized.audio.original.volume;
      if (normalized.audio.original.muted !== undefined) audio.originalMuted = normalized.audio.original.muted;
    }
    if (normalized.audio.music !== undefined) {
      audio.music = normalized.audio.music ? musicFromScript(normalized.audio.music, project) : null;
    }
  }

  // Remove last, so a script can edit and remove in one go.
  const keptSegments = segments.filter((segment) => !remove.has(segment.id));
  const keptOverlays = overlays.filter((overlay) => !remove.has(overlay.id));
  const keptCues = captions.cues.filter((cue) => !remove.has(cue.id));

  return {
    segments: keptSegments,
    overlays: keptOverlays,
    captions: { ...captions, cues: keptCues },
    audio,
    adjustments: normalized.adjustments
      ? normalized.adjustments.map((entry) => ({ ...entry }))
      : project.getAdjustments(),
    canvas: normalized.canvas
      ? { aspect: normalized.canvas.aspect || project.getCanvas().aspect, background: normalized.canvas.background || project.getCanvas().background }
      : undefined,
  };
}

// Applies a validated script to the project. One undo step, all or nothing.
export function applyScript(normalized, project) {
  if (!normalized) return { ok: false, error: 'Nothing to apply.' };
  const summary = [];
  let edit;
  try {
    edit = normalized.mode === 'update' ? mergeEdit(normalized, project) : buildEdit(normalized, project, summary);
  } catch (err) {
    return { ok: false, error: 'The script could not be applied.' };
  }

  if (!edit.segments.length && normalized.mode !== 'update') {
    return { ok: false, error: 'The script would leave no clips on the timeline.' };
  }

  const done = project.applyEdit(edit);
  if (!done) return { ok: false, error: 'The script could not be applied.' };
  return { ok: true, edit, summary: summary.join(' ') };
}
