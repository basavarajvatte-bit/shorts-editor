// evaluate.js - turn a timeline time into everything one frame needs.
// Pure: no DOM, no canvas. The preview and the export both call this, so they
// can never disagree.

import { resolveNumber } from './easing.js';

export const ASPECTS = {
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '16:9': { width: 1920, height: 1080 },
};

export function canvasSize(aspect) {
  return ASPECTS[aspect] || ASPECTS['9:16'];
}

function number(value, fallback) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// How much a fade takes away from the picture at this point in the item.
export function fadeFactor(offset, duration, fadeIn, fadeOut) {
  let factor = 1;
  const inLength = number(fadeIn, 0);
  const outLength = number(fadeOut, 0);
  if (inLength > 0 && offset < inLength) {
    factor = Math.min(factor, clamp(offset / inLength, 0, 1));
  }
  if (outLength > 0 && offset > duration - outLength) {
    factor = Math.min(factor, clamp((duration - offset) / outLength, 0, 1));
  }
  return clamp(factor, 0, 1);
}

function transformAt(transform, localTime, duration) {
  const source = transform || {};
  const crop = source.crop || {};
  return {
    scale: clamp(resolveNumber(source.scale, localTime, duration, 1), 0.2, 8),
    x: clamp(resolveNumber(source.x, localTime, duration, 0.5), 0, 1),
    y: clamp(resolveNumber(source.y, localTime, duration, 0.5), 0, 1),
    rotation: resolveNumber(source.rotation, localTime, duration, 0),
    opacity: clamp(resolveNumber(source.opacity, localTime, duration, 1), 0, 1),
    flipX: !!source.flipX,
    flipY: !!source.flipY,
    crop: {
      l: clamp(number(crop.l, 0), 0, 0.9),
      t: clamp(number(crop.t, 0), 0, 0.9),
      r: clamp(number(crop.r, 0), 0, 0.9),
      b: clamp(number(crop.b, 0), 0, 0.9),
    },
  };
}

// Which item is on screen at "time", and everything about it.
export function evaluateItem(segment, offsetInItem) {
  if (!segment) return null;
  const duration = Math.max(0, number(segment.durationOf, 0)) || 0;
  const local = clamp(number(offsetInItem, 0), 0, duration);
  const speed = number(segment.speed, 1) > 0 ? number(segment.speed, 1) : 1;
  const type = segment.type || 'clip';

  let sourceTime = null;
  if (type === 'freeze') sourceTime = number(segment.at, 0);
  else if (type === 'clip') sourceTime = number(segment.inPoint, 0) + local * speed;

  const fade = fadeFactor(local, duration, segment.fadeIn, segment.fadeOut);
  const transform = transformAt(segment.transform, local, duration);

  return {
    id: segment.id,
    type,
    sourceId: segment.sourceId || null,
    sourceTime,
    speed,
    localTime: local,
    duration,
    fit: segment.fit || null,
    color: segment.color || '#000000',
    volume: clamp(number(segment.volume, 1), 0, 2),
    muted: !!segment.muted,
    fade,
    transform: { ...transform, opacity: transform.opacity * fade },
    grade: segment.grade || null,
    effects: Array.isArray(segment.effects) ? segment.effects : [],
    mask: segment.mask || null,
  };
}

// The whole frame at one timeline time.
// "project" needs: getCanvas, getSegments, durationOf, segmentAt.
export function evaluateFrame(project, timelineTime) {
  const canvas = project.getCanvas ? project.getCanvas() : { aspect: '9:16', background: '#000000' };
  const size = canvasSize(canvas.aspect);
  const time = number(timelineTime, 0);

  const hit = project.segmentAt ? project.segmentAt(time) : null;
  let item = null;
  if (hit && hit.segment) {
    const duration = project.durationOf ? project.durationOf(hit.segment) : 0;
    item = evaluateItem({ ...hit.segment, durationOf: duration }, hit.offsetInSegment);
  }

  // A transition puts two clips on screen at once.
  let transition = null;
  const running = project.transitionAt ? project.transitionAt(time) : null;
  if (running) {
    const fromLength = project.durationOf(running.from.segment);
    const toLength = project.durationOf(running.to.segment);
    transition = {
      type: running.type,
      ease: running.ease,
      color: running.color,
      duration: running.duration,
      progress: running.progress,
      from: evaluateItem({ ...running.from.segment, durationOf: fromLength }, running.from.offsetInSegment),
      to: evaluateItem({ ...running.to.segment, durationOf: toLength }, running.to.offsetInSegment),
    };
    item = transition.to;
  }

  // Adjustment ranges that are live at this moment.
  const adjustments = [];
  for (const adjustment of project.getAdjustments ? project.getAdjustments() : []) {
    const start = Number(adjustment.start) || 0;
    const end = adjustment.end === 'end' ? Number.POSITIVE_INFINITY : (adjustment.end === undefined ? Number.POSITIVE_INFINITY : Number(adjustment.end));
    if (time < start || time >= end) continue;
    let fade = 1;
    const edge = Number(adjustment.fadeEdges) || 0;
    if (edge > 0) {
      fade = Math.min(1, (time - start) / edge, (end - time) / edge);
      fade = Math.max(0, Math.min(1, fade));
    }
    adjustments.push({ id: adjustment.id, grade: adjustment.grade || null, fade });
  }

  return {
    time,
    adjustments,
    canvas: {
      aspect: canvas.aspect || '9:16',
      width: size.width,
      height: size.height,
      background: canvas.background || '#000000',
    },
    item,
    transition,
    // The first frame of the timeline has no item before the first clip.
    empty: !item,
  };
}
