// overlayRenderer.js - draws text overlays on any 2D canvas context.
// No DOM and no page state here, so Phase 4 export can reuse drawOverlays
// exactly as the preview uses it.

const WRAP_FRACTION = 0.9;  // text wraps at 90% of the canvas width
const LINE_HEIGHT = 1.2;    // times the font size
const BOX_PADDING = 0.3;    // times the font size
const OUTLINE_WIDTH = 1 / 8; // times the font size

export function fontString(overlay) {
  const style = (overlay.italic ? 'italic ' : '') + (overlay.bold ? 'bold ' : '');
  return style + Math.round(overlay.size) + 'px ' + overlay.family;
}

// Splits the text into lines: real line breaks first, then automatic wrapping.
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  const paragraphs = String(text === undefined || text === null ? '' : text).split('\n');

  for (const paragraph of paragraphs) {
    if (!paragraph) {
      lines.push('');
      continue;
    }

    const words = paragraph.split(' ');
    let line = '';

    for (const word of words) {
      const candidate = line ? line + ' ' + word : word;

      if (ctx.measureText(candidate).width <= maxWidth || !line) {
        // A single word longer than the canvas is broken by characters.
        if (!line && ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const character of word) {
            if (chunk && ctx.measureText(chunk + character).width > maxWidth) {
              lines.push(chunk);
              chunk = character;
            } else {
              chunk += character;
            }
          }
          line = chunk;
        } else {
          line = candidate;
        }
      } else {
        lines.push(line);
        line = word;
      }
    }

    lines.push(line);
  }

  return lines.length ? lines : [''];
}

// Font, lines and block size for one overlay at a given canvas size.
function layout(ctx, overlay, width) {
  ctx.font = fontString(overlay);
  const lines = wrapText(ctx, overlay.text, width * WRAP_FRACTION);

  let blockWidth = 0;
  for (const line of lines) {
    const lineWidth = ctx.measureText(line).width;
    if (lineWidth > blockWidth) blockWidth = lineWidth;
  }

  const lineHeight = overlay.size * LINE_HEIGHT;
  return {
    lines,
    lineHeight,
    blockWidth,
    blockHeight: lines.length * lineHeight,
  };
}

// The rectangle the text occupies, in canvas pixels. Used for the selection
// box and for keeping dragged text inside the canvas.
export function overlayBox(ctx, overlay, width, height) {
  const { blockWidth, blockHeight } = layout(ctx, overlay, width);
  const pad = overlay.size * BOX_PADDING;
  const boxWidth = blockWidth + pad * 2;
  const boxHeight = blockHeight + pad * 2;

  return {
    left: overlay.x * width - boxWidth / 2,
    top: overlay.y * height - boxHeight / 2,
    width: boxWidth,
    height: boxHeight,
  };
}

function roundedRect(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// Draws one overlay. Exported so the preview can draw a single selected one.
export function drawOverlay(ctx, overlay, width, height) {
  if (!overlay) return;
  const text = String(overlay.text === undefined || overlay.text === null ? '' : overlay.text);
  if (!text.trim()) return;

  const { lines, lineHeight, blockWidth, blockHeight } = layout(ctx, overlay, width);
  const centreX = overlay.x * width;
  const centreY = overlay.y * height;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Semi-transparent box behind the text.
  if (overlay.box) {
    const pad = overlay.size * BOX_PADDING;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    roundedRect(
      ctx,
      centreX - blockWidth / 2 - pad,
      centreY - blockHeight / 2 - pad,
      blockWidth + pad * 2,
      blockHeight + pad * 2,
      overlay.size * 0.25
    );
    ctx.fill();
  }

  const firstY = centreY - ((lines.length - 1) * lineHeight) / 2;
  const yOf = (index) => firstY + index * lineHeight;

  // Black outline first, so the fill sits on top of it.
  if (overlay.outline) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(1, overlay.size * OUTLINE_WIDTH);
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.font = fontString(overlay);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]) ctx.strokeText(lines[i], centreX, yOf(i));
    }
  }

  ctx.fillStyle = overlay.color || '#ffffff';
  ctx.font = fontString(overlay);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]) ctx.fillText(lines[i], centreX, yOf(i));
  }

  ctx.restore();
}

// Draws every overlay that is on screen at this timeline time.
// start <= time < end, so overlays never show outside their range.
export function drawOverlays(ctx, overlays, time, width, height) {
  if (!overlays || !overlays.length) return;
  for (const overlay of overlays) {
    if (!(overlay.start <= time && time < overlay.end)) continue;
    drawOverlay(ctx, overlay, width, height);
  }
}

// Dashed box around the selected text. Preview only: drawOverlays never
// draws this, so it can never end up in an export.
export function drawSelection(ctx, overlay, width, height) {
  if (!overlay) return;
  const box = overlayBox(ctx, overlay, width, height);

  ctx.save();
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.strokeRect(box.left, box.top, box.width, box.height);
  ctx.setLineDash([]);
  ctx.restore();
}
