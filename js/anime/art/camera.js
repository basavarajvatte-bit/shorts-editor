// camera.js - the 2D cinematic camera: presets, automatic composition,
// smooth follow, dead zone, boundaries and shot-to-shot interpolation.
// Pure maths (no canvas), so every rule can be tested in Node.

export const CAMERA_PRESETS = [
  'wide', 'medium', 'closeup', 'extremeCloseup', 'overShoulder',
  'twoCharacter', 'lowAngle', 'highAngle', 'tracking', 'reveal',
];

export const SHOT_ZOOM = {
  wide: 1,
  medium: 1.35,
  closeup: 2.2,
  extremeCloseup: 3.4,
  overShoulder: 1.6,
  twoCharacter: 1.15,
  lowAngle: 1.3,
  highAngle: 1.3,
  tracking: 1.25,
  reveal: 1.1,
};

export function createCamera(state = {}) {
  return {
    x: Number(state.x) || 0,        // world x at the centre of the frame
    y: Number(state.y) || 0,
    zoom: Number(state.zoom) || 1,
    rotation: Number(state.rotation) || 0,
  };
}

export function clampCamera(camera, bounds = {}) {
  const out = { ...camera };
  if (Number.isFinite(bounds.minX)) out.x = Math.max(bounds.minX, out.x);
  if (Number.isFinite(bounds.maxX)) out.x = Math.min(bounds.maxX, out.x);
  if (Number.isFinite(bounds.minY)) out.y = Math.max(bounds.minY, out.y);
  if (Number.isFinite(bounds.maxY)) out.y = Math.min(bounds.maxY, out.y);
  if (Number.isFinite(bounds.minZoom)) out.zoom = Math.max(bounds.minZoom, out.zoom);
  if (Number.isFinite(bounds.maxZoom)) out.zoom = Math.min(bounds.maxZoom, out.zoom);
  return out;
}

export function lerpCamera(a, b, amount) {
  const k = Math.max(0, Math.min(1, Number(amount) || 0));
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    zoom: a.zoom + (b.zoom - a.zoom) * k,
    rotation: (a.rotation || 0) + ((b.rotation || 0) - (a.rotation || 0)) * k,
  };
}

// Where should the camera look so every character fits, with a margin?
// characters: [{ x, height }] in world pixels, y is the ground line.
export function frameCharacters(characters, options = {}) {
  const list = (Array.isArray(characters) ? characters : []).filter((c) => c && Number.isFinite(c.x));
  const W = Number(options.width) || 1280;
  const H = Number(options.height) || 720;
  const margin = options.margin === undefined ? 0.12 : options.margin;
  if (!list.length) return { x: 0, y: 0, zoom: 1, rotation: 0 };

  let minX = Infinity;
  let maxX = -Infinity;
  let tallest = 0;
  for (const c of list) {
    const half = (Number(c.width) || 0) / 2;
    minX = Math.min(minX, c.x - half);
    maxX = Math.max(maxX, c.x + half);
    tallest = Math.max(tallest, Number(c.height) || 0);
  }
  const spanX = Math.max(maxX - minX, 1);
  const usableW = W * (1 - margin * 2);
  const usableH = H * (1 - margin * 2);
  // zoom must fit both the width of the group and the tallest character
  const zoomX = usableW / spanX;
  const zoomY = tallest > 0 ? usableH / (tallest * 1.15) : zoomX;
  // do not leave the characters tiny in a wide empty frame: the tallest one
  // should fill at least ~half the frame height, but never wider than the group
  const fillZoom = tallest > 0 ? usableH / (tallest * 2.0) : zoomX;
  const zoom = Math.max(0.6, Math.min(3.5, Math.min(zoomX, Math.max(Math.min(zoomX, zoomY), Math.min(fillZoom, zoomX)))));
  const centreX = (minX + maxX) / 2;
  // keep the head inside: the camera centre sits a little above the feet
  const centreY = -(tallest * 0.55) * (zoom / 1) / zoom;
  return { x: centreX, y: centreY, zoom, rotation: 0 };
}

// Picks a shot type from what the characters are doing, then frames them.
export function composeShot(characters, action, options = {}) {
  const list = Array.isArray(characters) ? characters : [];
  const count = list.length;
  let preset = 'wide';
  if (count >= 2) preset = action === 'talk' || action === 'listen' || action === 'greet' ? 'twoCharacter' : 'medium';
  else if (count === 1) {
    if (action === 'talk' || action === 'cry' || action === 'sad') preset = 'closeup';
    else if (action === 'run' || action === 'walk') preset = 'tracking';
    else if (action === 'jump') preset = 'medium';
    else preset = 'medium';
  }
  const framed = frameCharacters(list, options);
  const zoom = Math.max(0.6, Math.min(3.5, framed.zoom * (SHOT_ZOOM[preset] || 1) / 1.2));
  return {
    preset,
    camera: { x: framed.x, y: framed.y, zoom, rotation: 0 },
  };
}

// A smooth follow camera with a dead zone: small character moves do not move
// the camera, big moves do. Deterministic: it only depends on the target path.
export function createFollowCamera(options = {}) {
  const deadZone = Number(options.deadZone) || 40;
  const bounds = options.bounds || {};
  let camera = createCamera(options.start || {});
  return {
    get camera() { return camera; },
    // target: { x, y } in world pixels; returns the camera after this step
    update(target, dt = 0.016) {
      const smooth = 1 - Math.pow(0.001, Math.min(0.1, Math.max(0, dt)));
      const dx = (target.x || 0) - camera.x;
      const dy = (target.y || 0) - camera.y;
      const next = { ...camera };
      if (Math.abs(dx) > deadZone) next.x = camera.x + dx * smooth;
      if (Math.abs(dy) > deadZone) next.y = camera.y + dy * smooth;
      camera = clampCamera(next, bounds);
      return camera;
    },
    snap(target) {
      camera = clampCamera(createCamera({ ...camera, x: target.x || 0, y: target.y || 0 }), bounds);
      return camera;
    },
  };
}

// A shot list: [{ at, preset, camera, blend }]. cameraAt(time) blends smoothly.
export function createCameraTimeline(shots) {
  const list = (Array.isArray(shots) ? shots.slice() : []).sort((a, b) => (a.at || 0) - (b.at || 0));
  return {
    shots: list,
    // Each shot holds its camera; the last `blend` seconds before the next
    // shot starts are a smooth move into that shot.
    cameraAt(time) {
      const t = Number(time) || 0;
      if (!list.length) return createCamera();
      for (let i = 0; i < list.length; i += 1) {
        const shot = list[i];
        const next = list[i + 1];
        const cam = createCamera(shot.camera || {});
        if (!next) return cam;
        if (t >= shot.at && t < next.at) {
          const blend = Math.max(0.0001, Number(next.blend) || 0.5);
          if (t >= next.at - blend) {
            const k = (t - (next.at - blend)) / blend;
            return lerpCamera(cam, createCamera(next.camera || {}), k);
          }
          return cam;
        }
      }
      return createCamera(list[list.length - 1].camera || {});
    },
  };
}
