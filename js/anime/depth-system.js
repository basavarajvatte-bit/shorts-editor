// depth-system.js - three depth layers, their parallax, and the drawing of
// each layer kind. Pure maths plus Canvas2D drawing, no DOM beyond the canvas.

export const DEPTH = { BACKGROUND: 'background', MIDDLE: 'middle', FOREGROUND: 'foreground' };

// How strongly each depth follows the camera. Far things move little.
export const PARALLAX = { background: 0.25, middle: 0.6, foreground: 1 };

// Which depth a layer kind belongs to.
const KIND_DEPTH = {
  sky: 'background', clouds: 'background', sun: 'background', moon: 'background', stars: 'background',
  hills: 'background', peaks: 'background', city: 'background', far: 'background',
  houses: 'middle', building: 'middle', road: 'middle', path: 'middle', garden: 'middle',
  trees: 'middle', trunks: 'middle', platform: 'middle', rails: 'middle', water: 'middle',
  sand: 'middle', wall: 'middle', windows: 'middle', floor: 'middle', tatami: 'middle',
  furniture: 'middle', desks: 'middle', lockers: 'middle', bed: 'middle', tables: 'middle',
  lamps: 'middle', neon: 'middle', window: 'middle', foreground: 'foreground', frame: 'foreground',
};

export function depthOf(kind) {
  return KIND_DEPTH[kind] || 'middle';
}

// Splits a preset's layer list into the three depths, in drawing order.
export function planLayers(background, options = {}) {
  const hidden = new Set(options.hidden || []);
  const layers = [];
  for (const kind of background.layers) {
    if (hidden.has(kind)) continue;
    layers.push({
      kind,
      depth: depthOf(kind),
      opacity: 1,
      scale: 1,
      parallax: options.parallax === false ? 0 : PARALLAX[depthOf(kind)],
    });
  }
  return {
    background: layers.filter((layer) => layer.depth === 'background'),
    middle: layers.filter((layer) => layer.depth === 'middle'),
    foreground: layers.filter((layer) => layer.depth === 'foreground'),
    all: layers,
  };
}

// The offset a layer gets from the camera, so the scene has depth.
export function layerOffset(layer, camera, width, height) {
  const dx = ((camera && camera.x !== undefined ? camera.x : 0.5) - 0.5) * width;
  const dy = ((camera && camera.y !== undefined ? camera.y : 0.5) - 0.5) * height;
  const zoom = camera && camera.zoom ? camera.zoom : 1;
  const factor = (zoom - 1) * 40 * layer.parallax;
  return { x: -dx * layer.parallax, y: -dy * layer.parallax + factor };
}

// --- drawing ------------------------------------------------------------
// Each kind draws in a 0..1 space scaled to the canvas, so it fits any size.

function gradient(ctx, key, width, height, build) {
  const cache = gradient.cache || (gradient.cache = new Map());
  const id = key + ':' + Math.round(width) + 'x' + Math.round(height);
  let found = cache.get(id);
  if (!found) {
    found = build(ctx, width, height);
    cache.set(id, found);
    if (cache.size > 40) cache.delete(cache.keys().next().value);
  }
  return found;
}

function drawKind(ctx, kind, palette, width, height, time) {
  const w = width;
  const h = height;

  switch (kind) {
    case 'sky': {
      ctx.fillStyle = gradient(ctx, 'sky' + palette.sky.join(), w, h, (target) => {
        const grad = target.createLinearGradient(0, 0, 0, h * 0.8);
        grad.addColorStop(0, palette.sky[0]);
        grad.addColorStop(1, palette.sky[1]);
        return grad;
      });
      ctx.fillRect(0, 0, w, h);
      return;
    }
    case 'sun':
    case 'moon': {
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.26, h * 0.06, 0, Math.PI * 2);
      ctx.fillStyle = kind === 'sun' ? palette.accent : '#f4f7ff';
      ctx.fill();
      return;
    }
    case 'stars': {
      for (let index = 0; index < 36; index++) {
        const x = ((index * 97) % 100) / 100 * w;
        const y = ((index * 53) % 60) / 100 * h;
        const alpha = 0.4 + 0.4 * Math.sin(time * 1.5 + index);
        ctx.fillStyle = 'rgba(255,255,255,' + alpha.toFixed(2) + ')';
        ctx.fillRect(x, y, 1.6, 1.6);
      }
      return;
    }
    case 'clouds': {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let index = 0; index < 3; index++) {
        const x = ((time * 8 + index * 140) % (w + 160)) - 80;
        const y = h * (0.12 + index * 0.06);
        ctx.beginPath();
        ctx.ellipse(x, y, w * 0.12, h * 0.025, 0, 0, Math.PI * 2);
        ctx.ellipse(x + w * 0.08, y + 4, w * 0.08, h * 0.02, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    case 'hills':
    case 'peaks': {
      const baseY = kind === 'peaks' ? h * 0.55 : h * 0.68;
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += w / 12) {
          const wave = Math.sin((x / w) * 6 + layer * 2) * h * (kind === 'peaks' ? 0.08 : 0.04);
          ctx.lineTo(x, baseY + layer * h * 0.06 + wave);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = layer === 0 ? palette.far : palette.mid;
        ctx.fill();
      }
      return;
    }
    case 'houses':
    case 'building': {
      for (let index = 0; index < 3; index++) {
        const x = w * (0.12 + index * 0.28);
        const bw = w * 0.2;
        const bh = h * 0.16;
        const y = h * 0.62 - bh;
        ctx.fillStyle = palette.near;
        ctx.fillRect(x, y, bw, bh);
        ctx.beginPath();
        ctx.moveTo(x - w * 0.03, y);
        ctx.lineTo(x + bw / 2, y - h * 0.06);
        ctx.lineTo(x + bw + w * 0.03, y);
        ctx.closePath();
        ctx.fillStyle = palette.mid;
        ctx.fill();
        ctx.fillStyle = palette.accent;
        ctx.fillRect(x + bw * 0.2, y + bh * 0.3, bw * 0.16, bh * 0.3);
        ctx.fillRect(x + bw * 0.6, y + bh * 0.3, bw * 0.16, bh * 0.3);
      }
      return;
    }
    case 'city': {
      for (let index = 0; index < 5; index++) {
        const bw = w * 0.16;
        const bh = h * (0.2 + ((index * 37) % 30) / 100);
        const x = index * w * 0.19;
        ctx.fillStyle = index % 2 ? palette.mid : palette.far;
        ctx.fillRect(x, h * 0.7 - bh, bw, bh);
        for (let row = 0; row < 3; row++) {
          ctx.fillStyle = 'rgba(255,220,150,0.5)';
          ctx.fillRect(x + bw * 0.2, h * 0.7 - bh + 8 + row * 14, bw * 0.2, 6);
        }
      }
      return;
    }
    case 'neon': {
      for (let index = 0; index < 6; index++) {
        ctx.fillStyle = index % 2 ? 'rgba(255,60,160,0.5)' : 'rgba(60,220,255,0.5)';
        ctx.fillRect(w * (0.1 + index * 0.14), h * (0.45 + (index % 3) * 0.05), 8, h * 0.12);
      }
      return;
    }
    case 'road':
    case 'path':
    case 'floor':
    case 'tatami': {
      ctx.fillStyle = palette.mid;
      ctx.beginPath();
      ctx.moveTo(w * 0.2, h);
      ctx.lineTo(w * 0.42, h * 0.68);
      ctx.lineTo(w * 0.58, h * 0.68);
      ctx.lineTo(w * 0.8, h);
      ctx.closePath();
      ctx.fill();
      if (kind === 'tatami') {
        ctx.strokeStyle = 'rgba(90,60,30,0.35)';
        ctx.lineWidth = 1;
        for (let index = 1; index < 4; index++) {
          ctx.beginPath();
          ctx.moveTo(w * (0.2 + index * 0.15), h);
          ctx.lineTo(w * (0.42 + index * 0.04), h * 0.68);
          ctx.stroke();
        }
      }
      return;
    }
    case 'water': {
      ctx.fillStyle = palette.mid;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      for (let index = 0; index < 4; index++) {
        ctx.beginPath();
        ctx.moveTo(0, h * (0.72 + index * 0.06));
        ctx.lineTo(w, h * (0.72 + index * 0.06) + Math.sin(time + index) * 2);
        ctx.stroke();
      }
      return;
    }
    case 'sand': {
      ctx.fillStyle = palette.near;
      ctx.fillRect(0, h * 0.82, w, h * 0.18);
      return;
    }
    case 'trees':
    case 'trunks':
    case 'garden': {
      for (let index = 0; index < 4; index++) {
        const x = w * (0.1 + index * 0.25);
        ctx.fillStyle = '#3a2a20';
        ctx.fillRect(x - 3, h * 0.5, 6, h * 0.22);
        ctx.beginPath();
        ctx.arc(x, h * 0.48, w * 0.09, 0, Math.PI * 2);
        ctx.fillStyle = kind === 'garden' ? palette.accent : palette.near;
        ctx.fill();
      }
      return;
    }
    case 'wall': {
      ctx.fillStyle = palette.far;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    case 'window':
    case 'windows': {
      ctx.fillStyle = palette.sky[1];
      ctx.fillRect(w * 0.62, h * 0.16, w * 0.3, h * 0.3);
      ctx.strokeStyle = palette.near;
      ctx.lineWidth = 4;
      ctx.strokeRect(w * 0.62, h * 0.16, w * 0.3, h * 0.3);
      ctx.beginPath();
      ctx.moveTo(w * 0.77, h * 0.16);
      ctx.lineTo(w * 0.77, h * 0.46);
      ctx.stroke();
      return;
    }
    case 'furniture':
    case 'desks':
    case 'tables':
    case 'bed':
    case 'lockers': {
      ctx.fillStyle = palette.near;
      ctx.fillRect(w * 0.08, h * 0.66, w * 0.3, h * 0.1);
      ctx.fillRect(w * 0.08, h * 0.76, w * 0.04, h * 0.12);
      ctx.fillRect(w * 0.34, h * 0.76, w * 0.04, h * 0.12);
      return;
    }
    case 'lamps': {
      ctx.fillStyle = palette.accent;
      for (let index = 0; index < 3; index++) {
        ctx.beginPath();
        ctx.arc(w * (0.2 + index * 0.3), h * 0.14, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    case 'platform':
    case 'rails': {
      ctx.fillStyle = palette.near;
      ctx.fillRect(0, h * 0.74, w, h * 0.06);
      ctx.strokeStyle = palette.far;
      ctx.lineWidth = 2;
      for (let index = 0; index < 2; index++) {
        ctx.beginPath();
        ctx.moveTo(0, h * (0.84 + index * 0.04));
        ctx.lineTo(w, h * (0.84 + index * 0.04));
        ctx.stroke();
      }
      return;
    }
    case 'frame':
    case 'foreground': {
      // A dark frame at the edges, so the picture feels like a photograph.
      ctx.fillStyle = 'rgba(20,16,26,0.5)';
      ctx.fillRect(0, 0, w * 0.03, h);
      ctx.fillRect(w * 0.97, 0, w * 0.03, h);
      return;
    }
    default:
      return;
  }
}

// Draws one depth group. Foreground layers are drawn after the characters.
export function drawLayerGroup(ctx, layers, palette, width, height, camera, time) {
  for (const layer of layers) {
    if (layer.opacity <= 0) continue;
    const offset = layerOffset(layer, camera, width, height);
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.translate(offset.x, offset.y);
    if (layer.scale !== 1) {
      ctx.translate(width / 2, height / 2);
      ctx.scale(layer.scale, layer.scale);
      ctx.translate(-width / 2, -height / 2);
    }
    drawKind(ctx, layer.kind, palette, width, height, time);
    ctx.restore();
  }
}

// For the tests and the page.
export function clearDepthCache() {
  if (gradient.cache) gradient.cache.clear();
}
