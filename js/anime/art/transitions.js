// transitions.js - deterministic, timeline-based scene transitions.
// Every transition is a pure function of progress k (0..1).

export const TRANSITIONS = ['none', 'fade', 'crossfade', 'wipe', 'zoom', 'pan', 'dayNight', 'weather'];

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

// The state of a transition at progress k.
export function transitionState(type, k) {
  const p = clamp01(k);
  const smooth = p * p * (3 - 2 * p);
  switch (type) {
    case 'fade':
      // out to black, then in again
      return { alphaA: 1 - Math.min(1, p * 2), alphaB: Math.max(0, p * 2 - 1), black: 1 - Math.abs(p * 2 - 1) };
    case 'crossfade':
      return { alphaA: 1 - smooth, alphaB: smooth };
    case 'wipe':
      return { clipA: 1, clipB: smooth };
    case 'zoom':
      return { alphaA: 1 - smooth, alphaB: smooth, scaleA: 1 + smooth * 0.6, scaleB: 1.2 - smooth * 0.2 };
    case 'pan':
      return { offsetA: -smooth, offsetB: 1 - smooth };
    case 'dayNight':
      return { lightingMix: smooth };
    case 'weather':
      return { weatherMix: smooth };
    default:
      return { alphaA: 1, alphaB: 0 };
  }
}

// Draws scene A and scene B through the transition. drawA(ctx) and drawB(ctx)
// paint their own scene on the whole canvas.
export function drawTransitionScene(ctx, options = {}) {
  const W = Number(options.width) || ctx.canvas.width;
  const H = Number(options.height) || ctx.canvas.height;
  const type = TRANSITIONS.includes(options.type) ? options.type : 'none';
  const k = clamp01(options.k);
  const drawA = options.drawA;
  const drawB = options.drawB;
  if (!drawA || !drawB) return;
  const state = transitionState(type, k);

  if (type === 'none' || k < 0.5 && type === 'none') { drawA(); return; }

  if (type === 'wipe') {
    drawA();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W * state.clipB, H);
    ctx.clip();
    drawB();
    ctx.restore();
    // a soft edge line at the wipe
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(W * state.clipB - 2, 0, 4, H);
    return;
  }

  if (type === 'pan') {
    ctx.save();
    ctx.translate(W * state.offsetA, 0);
    drawA();
    ctx.restore();
    ctx.save();
    ctx.translate(W * state.offsetB, 0);
    drawB();
    ctx.restore();
    return;
  }

  if (type === 'zoom') {
    ctx.save();
    ctx.globalAlpha = state.alphaA;
    ctx.translate(W / 2, H / 2);
    ctx.scale(state.scaleA, state.scaleA);
    ctx.translate(-W / 2, -H / 2);
    drawA();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = state.alphaB;
    ctx.translate(W / 2, H / 2);
    ctx.scale(state.scaleB, state.scaleB);
    ctx.translate(-W / 2, -H / 2);
    drawB();
    ctx.restore();
    return;
  }

  // fade and crossfade
  ctx.save();
  ctx.globalAlpha = state.alphaA;
  drawA();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = state.alphaB;
  drawB();
  ctx.restore();
  if (state.black > 0) {
    ctx.fillStyle = 'rgba(0,0,0,' + state.black.toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

// The mix between two lighting or weather names at progress k (for the
// dayNight and weather transitions).
export function mixSetting(from, to, k) {
  return clamp01(k) < 0.5 ? from : to;
}
