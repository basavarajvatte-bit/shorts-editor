// glRender.js - the WebGL2 grade and per-pixel effects.
//
// The tone part of the grade is done through the SAME three lookup tables the
// 2D path uses (buildLuts), so the two paths agree by construction. The shader
// then does saturation, vibrance, hue, split tone, fade, the per-pixel effects,
// vignette, grain and letterbox.
//
// Effects that move pixels around (blur, bloom, mirror, glitch, shake, vhs)
// stay in the 2D pass, because they are cheap with drawImage.

import { buildLuts, prepareGrade } from './grade2d.js';
import { hexToRgb } from './grades.js';

const VERTEX = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uVideo;
uniform sampler2D uLut;
uniform vec2 uSize;
uniform float uTime;

uniform float uSaturation;
uniform float uVibrance;
uniform float uHue;
uniform float uFade;
uniform vec3 uShadowColor;
uniform vec3 uHighlightColor;
uniform float uSplitStrength;
uniform float uSplitBalance;

uniform float uVignetteAmount;
uniform float uVignetteSize;
uniform float uVignetteSoft;
uniform float uGrain;
uniform float uGrainSize;

uniform float uPixelate;
uniform float uScanIntensity;
uniform float uScanCount;
uniform float uRgbSplit;
uniform vec2 uRgbDir;
uniform float uPosterize;
uniform float uInvert;
uniform float uDuotone;
uniform vec3 uDuoDark;
uniform vec3 uDuoLight;
uniform float uLetterboxRatio;
uniform float uSharpen;
uniform float uTone;
uniform float uFinishing;
uniform vec3 uHsl[8];
uniform float uSkinProtect;

out vec4 outColor;

vec3 gradeTone(vec3 c) {
  return vec3(
    texture(uLut, vec2(c.r, 0.5)).r,
    texture(uLut, vec2(c.g, 0.5)).g,
    texture(uLut, vec2(c.b, 0.5)).b
  );
}

vec3 hueRotate(vec3 color, float degrees) {
  float angle = radians(degrees);
  float s = sin(angle);
  float c = cos(angle);
  mat3 m = mat3(
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072
  );
  return clamp(color * m, 0.0, 1.0);
}

// The eight colour bands, the same formula as bandWeight() in grades.js.
float bandWeight(float hue, float centre) {
  float d = abs(mod(hue - centre + 540.0, 360.0) - 180.0);
  d = 180.0 - d;
  float reach = 45.0;
  if (d >= reach) return 0.0;
  float t = 1.0 - d / reach;
  return t * t * (3.0 - 2.0 * t);
}

float hueOf(vec3 c) {
  float maxC = max(max(c.r, c.g), c.b);
  float minC = min(min(c.r, c.g), c.b);
  float delta = maxC - minC;
  if (delta <= 0.0001) return 0.0;
  float h;
  if (maxC == c.r) h = 60.0 * mod((c.g - c.b) / delta, 6.0);
  else if (maxC == c.g) h = 60.0 * ((c.b - c.r) / delta + 2.0);
  else h = 60.0 * ((c.r - c.g) / delta + 4.0);
  if (h < 0.0) h += 360.0;
  return h;
}

float hash(vec2 cell, float row) {
  return fract(sin(dot(cell, vec2(127.1, 311.7)) + row * 0.618) * 43758.5453);
}

void main() {
  vec2 uv = vUv;

  // pixelate
  if (uPixelate > 1.0) {
    vec2 blocks = max(vec2(1.0), uSize / uPixelate);
    uv = (floor(uv * blocks) + 0.5) / blocks;
  }

  // rgb split
  vec3 color;
  if (uRgbSplit > 0.0) {
    vec2 offset = floor(uRgbDir * uRgbSplit * uSize) / uSize;
    color = vec3(
      texture(uVideo, uv - offset).r,
      texture(uVideo, uv).g,
      texture(uVideo, uv + offset).b
    );
  } else {
    color = texture(uVideo, uv).rgb;
  }

  // the tone part of the grade, only in the tone pass
  if (uTone > 0.5) {
    color = gradeTone(clamp(color, 0.0, 1.0));

  // saturation
  float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(grey), color, 1.0 + uSaturation);

  // vibrance
  if (uVibrance != 0.0) {
    float maxC = max(max(color.r, color.g), color.b);
    float minC = min(min(color.r, color.g), color.b);
    float strength = 1.0 - (maxC - minC);
    float g2 = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(g2), color, 1.0 + uVibrance * strength);
  }

  // hue
  if (uHue != 0.0) color = hueRotate(clamp(color, 0.0, 1.0), uHue);

  // the eight colour bands, after hue and before split tone
  if (uHsl[0] != vec3(0.0) || uHsl[1] != vec3(0.0) || uHsl[2] != vec3(0.0) || uHsl[3] != vec3(0.0)
    || uHsl[4] != vec3(0.0) || uHsl[5] != vec3(0.0) || uHsl[6] != vec3(0.0) || uHsl[7] != vec3(0.0)) {
    vec3 safe = clamp(color, 0.0, 1.0);
    float hue = hueOf(safe);
    float maxC = max(max(safe.r, safe.g), safe.b);
    float minC = min(min(safe.r, safe.g), safe.b);
    float saturation = maxC <= 0.0 ? 0.0 : (maxC - minC) / maxC;
    float luma = dot(safe, vec3(0.2126, 0.7152, 0.0722));

    float turn = 0.0;
    float sat = 0.0;
    float lum = 0.0;
    float total = 0.0;
    float centres[8] = float[8](0.0, 30.0, 60.0, 120.0, 180.0, 240.0, 280.0, 320.0);
    for (int i = 0; i < 8; i++) {
      vec3 change = uHsl[i];
      if (change == vec3(0.0)) continue;
      float w = bandWeight(hue, centres[i]);
      if (w <= 0.0) continue;
      turn += change.x * w;
      sat += change.y * w;
      lum += change.z * w;
      total += w;
    }

    if (total > 0.0) {
      bool isSkin = hue >= 0.0 && hue <= 50.0 && saturation > 0.15 && saturation < 0.75 && luma > 0.25 && luma < 0.92;
      float protect = isSkin ? 1.0 - uSkinProtect : 1.0;
      if (protect > 0.0) {
        float angle = radians((turn / total) * 30.0 * protect);
        float cs = cos(angle);
        float sn = sin(angle);
        mat3 m = mat3(
          0.213 + cs * 0.787 - sn * 0.213, 0.715 - cs * 0.715 - sn * 0.715, 0.072 - cs * 0.072 + sn * 0.928,
          0.213 - cs * 0.213 + sn * 0.143, 0.715 + cs * 0.285 + sn * 0.140, 0.072 - cs * 0.072 - sn * 0.283,
          0.213 - cs * 0.213 - sn * 0.787, 0.715 - cs * 0.715 + sn * 0.715, 0.072 + cs * 0.928 + sn * 0.072
        );
        color = clamp(color * m, 0.0, 1.0);

        float grey2 = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color = mix(vec3(grey2), color, 1.0 + (sat / total) * protect);
        color += (lum / total) * protect * 0.35;
      }
    }
  }

  // split tone
  if (uSplitStrength > 0.0) {
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float shadowW = clamp(1.0 - luma * 2.0 + uSplitBalance, 0.0, 1.0);
    float highlightW = clamp(luma * 2.0 - uSplitBalance, 0.0, 1.0);
    color += ((uShadowColor - 0.5) * shadowW + (uHighlightColor - 0.5) * highlightW) * uSplitStrength * 0.35;
  }

  // fade
  color = mix(color, vec3(0.22), uFade);
  }

  // posterize
  if (uPosterize >= 2.0) {
    color = floor(clamp(color, 0.0, 1.0) * (uPosterize - 1.0) + 0.5) / (uPosterize - 1.0);
  }

  // duotone
  if (uDuotone > 0.0) {
    float luma = dot(clamp(color, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
    vec3 duo = mix(uDuoDark, uDuoLight, luma);
    color = mix(color, duo, uDuotone);
  }

  // invert
  color = mix(color, 1.0 - color, uInvert);

  color = clamp(color, 0.0, 1.0);

  // sharpen: five taps, the same kernel as the 2D path
  if (uTone > 0.5 && uSharpen > 0.0) {
    vec2 step1 = 1.0 / uSize;
    vec3 centre = color;
    vec3 neighbours = texture(uVideo, uv + vec2(step1.x, 0.0)).rgb
      + texture(uVideo, uv - vec2(step1.x, 0.0)).rgb
      + texture(uVideo, uv + vec2(0.0, step1.y)).rgb
      + texture(uVideo, uv - vec2(0.0, step1.y)).rgb;
    vec3 blur = (centre * 4.0 + gradeTone(clamp(neighbours * 0.25, 0.0, 1.0)) * 4.0) / 8.0;
    color = centre + (centre - blur) * uSharpen * 2.0;
  }

  // scanlines
  if (uScanIntensity > 0.0) {
    float yFromTop = uSize.y - gl_FragCoord.y;
    float gap = max(1.0, uSize.y / uScanCount);
    float line = step(0.5, fract(yFromTop / gap));
    color *= 1.0 - uScanIntensity * 0.5 * line;
  }

  // --- finishing steps: vignette, grain, letterbox. Always last. ---
  if (uFinishing > 0.5) {

  // vignette: the formula in docs/RENDER-PARITY.md
  if (uVignetteAmount > 0.0) {
    vec2 p = (gl_FragCoord.xy / uSize - 0.5) * 2.0;
    float r = length(p);
    float r0 = uVignetteSize;
    float r1 = r0 + max(0.05, uVignetteSoft);
    float t = clamp((r - r0) / (r1 - r0), 0.0, 1.0);
    color *= 1.0 - uVignetteAmount * t;
  }

  // grain: signed, centred on zero, the same formula as the 2D path
  if (uGrain > 0.0) {
    vec2 cell = floor(gl_FragCoord.xy / max(1.0, uGrainSize * 2.0));
    float n = hash(cell, floor(uTime * 60.0));
    color += (n - 0.5) * uGrain * 0.5;
  }

  // letterbox
  if (uLetterboxRatio > 1.0) {
    float pictureHeight = uSize.x / uLetterboxRatio;
    float bar = (uSize.y - pictureHeight) * 0.5;
    if (gl_FragCoord.y < bar || gl_FragCoord.y > uSize.y - bar) color = vec3(0.0);
  }

  }

  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('Shader error: ' + log);
  }
  return shader;
}

// One renderer, made once and reused.
export function createGlRenderer() {
  let canvas = null;
  let gl = null;
  let program = null;
  let uniforms = {};
  let texture = null;
  let lutTexture = null;
  let vao = null;
  let failed = false;
  let lastError = '';

  function setup() {
    if (gl || failed) return !!gl;
    try {
      canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 2;
      gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
      if (!gl) {
        failed = true;
        lastError = 'This browser has no WebGL2.';
        return false;
      }

      const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
      const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
      program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error('Link error: ' + gl.getProgramInfoLog(program));
      }
      gl.useProgram(program);

      const names = [
        'uVideo', 'uLut', 'uSize', 'uTime', 'uSaturation', 'uVibrance', 'uHue', 'uFade',
        'uShadowColor', 'uHighlightColor', 'uSplitStrength', 'uSplitBalance',
        'uVignetteAmount', 'uVignetteSize', 'uVignetteSoft', 'uGrain', 'uGrainSize',
        'uPixelate', 'uScanIntensity', 'uScanCount', 'uRgbSplit', 'uRgbDir',
        'uPosterize', 'uInvert', 'uDuotone', 'uDuoDark', 'uDuoLight', 'uLetterboxRatio', 'uSharpen',
        'uTone', 'uFinishing', 'uHsl[0]', 'uSkinProtect',
      ];
      for (const name of names) uniforms[name] = gl.getUniformLocation(program, name);

      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(uniforms.uVideo, 0);

      lutTexture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, lutTexture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(uniforms.uLut, 1);

      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        gl = null;
        failed = false;
        lastError = 'The graphics context was lost; using the basic path.';
      });

      return true;
    } catch (err) {
      failed = true;
      lastError = err && err.message ? err.message : 'WebGL2 setup failed.';
      gl = null;
      return false;
    }
  }

  // Which effects this path can do itself.
  function takesEffect(type) {
    return ['pixelate', 'rgbSplit', 'scanlines', 'posterize', 'duotone', 'invert'].includes(type);
  }

  function uploadLut(grade) {
    const [r, g, b] = buildLuts(grade);
    const data = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      data[i * 4] = r[i];
      data[i * 4 + 1] = g[i];
      data[i * 4 + 2] = b[i];
      data[i * 4 + 3] = 255;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lutTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }

  // Draws the source canvas with the grade and the per-pixel effects.
  // Returns the canvas holding the result, or null when it cannot.
  function render(source, options) {
    if (!setup() || !gl) return null;
    const { grade, effects, time, width, height } = options;
    const tone = options.tone !== false;
    const finishing = options.finishing !== false;
    const g = prepareGrade(grade || {});

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    gl.useProgram(program);
    gl.bindVertexArray(vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    uploadLut(grade || {});

    const set1f = (name, value) => gl.uniform1f(uniforms[name], value);
    const set3f = (name, r, gg, b) => gl.uniform3f(uniforms[name], r, gg, b);

    gl.uniform2f(uniforms.uSize, width, height);
    set1f('uTime', Number(time) || 0);
    set1f('uSaturation', g.saturation || 0);
    set1f('uVibrance', g.vibrance || 0);
    set1f('uHue', g.hue || 0);
    set1f('uFade', g.fade || 0);

    const shadow = hexToRgb((g.splitTone && g.splitTone.shadows) || '#000000');
    const highlight = hexToRgb((g.splitTone && g.splitTone.highlights) || '#ffffff');
    set3f('uShadowColor', shadow.r, shadow.g, shadow.b);
    set3f('uHighlightColor', highlight.r, highlight.g, highlight.b);
    set1f('uSplitStrength', (g.splitTone && g.splitTone.strength) || 0);
    set1f('uSplitBalance', (g.splitTone && Number(g.splitTone.balance)) || 0);

    set1f('uVignetteAmount', (g.vignette && g.vignette.amount) || 0);
    set1f('uVignetteSize', g.vignette ? g.vignette.size : 0.5);
    set1f('uVignetteSoft', g.vignette ? g.vignette.softness : 0.5);
    set1f('uGrain', (g.grain && g.grain.amount) || 0);
    set1f('uGrainSize', (g.grain && g.grain.size) || 1);
    set1f('uLetterboxRatio', (g.letterbox && g.letterbox.ratio) || 0);
    set1f('uSharpen', g.sharpen || 0);
    set1f('uTone', tone ? 1 : 0);
    set1f('uFinishing', finishing ? 1 : 0);

    // The eight colour bands: three numbers each.
    const bandNames = ['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple', 'magenta'];
    const hslLocation = gl.getUniformLocation(program, 'uHsl');
    if (hslLocation) {
      const values = new Float32Array(24);
      bandNames.forEach((name, index) => {
        const band = (g.hsl && g.hsl[name]) || {};
        values[index * 3] = Number(band.hue) || 0;
        values[index * 3 + 1] = Number(band.sat) || 0;
        values[index * 3 + 2] = Number(band.lum) || 0;
      });
      gl.uniform3fv(hslLocation, values);
    }
    set1f('uSkinProtect', g.skinProtect || 0);

    // The per-pixel effects, in the order the script gives.
    let pixelate = 0;
    let rgbSplit = 0;
    let rgbAngle = 0;
    let scanIntensity = 0;
    let scanCount = 200;
    let posterize = 0;
    let invert = 0;
    let duotone = 0;
    let duoDark = { r: 0, g: 0, b: 0 };
    let duoLight = { r: 1, g: 1, b: 1 };

    for (const effect of effects || []) {
      if (!effect || !effect.type || effect.enabled === false) continue;
      if (effect.type === 'pixelate') pixelate = Math.max(2, Number(effect.size) || 8);
      if (effect.type === 'rgbSplit') {
        rgbSplit = Math.min(0.05, Number(effect.amount) || 0);
        rgbAngle = Number(effect.angle) || 0;
      }
      if (effect.type === 'scanlines') {
        scanIntensity = Math.min(1, Number(effect.intensity) || 0);
        scanCount = Math.max(50, Math.min(1000, Number(effect.count) || 200));
      }
      if (effect.type === 'posterize') posterize = Math.max(2, Math.min(16, Math.round(Number(effect.levels) || 4)));
      if (effect.type === 'invert') invert = Math.min(1, Number(effect.strength) === undefined ? 1 : Number(effect.strength));
      if (effect.type === 'duotone') {
        duotone = Number(effect.strength) === undefined ? 1 : Math.min(1, Math.max(0, Number(effect.strength)));
        duoDark = hexToRgb(effect.dark || '#000000');
        duoLight = hexToRgb(effect.light || '#ffffff');
      }
    }

    set1f('uPixelate', pixelate);
    set1f('uRgbSplit', rgbSplit);
    gl.uniform2f(uniforms.uRgbDir, Math.cos((rgbAngle * Math.PI) / 180), Math.sin((rgbAngle * Math.PI) / 180));
    set1f('uScanIntensity', scanIntensity);
    set1f('uScanCount', scanCount);
    set1f('uPosterize', posterize);
    set1f('uInvert', invert);
    set1f('uDuotone', duotone);
    set3f('uDuoDark', duoDark.r, duoDark.g, duoDark.b);
    set3f('uDuoLight', duoLight.r, duoLight.g, duoLight.b);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return canvas;
  }

  return {
    get available() {
      return setup() && !!gl;
    },
    get path() {
      return gl ? 'webgl2' : 'basic';
    },
    get lastError() {
      return lastError;
    },
    render,
    takesEffect,
  };
}
