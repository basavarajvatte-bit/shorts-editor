// anime-filter.js - turns a video frame into a flat, outlined cartoon frame.
// It is an image filter, not AI: posterised colours, stronger saturation and a
// dark Sobel outline. Runs on WebGL when available, otherwise on the CPU.

const VERTEX = 'attribute vec2 aPos; varying vec2 vUv; void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';

const FRAGMENT = `
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uLevels;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec3 c = texture2D(uTex, vUv).rgb;
  float tl = luma(texture2D(uTex, vUv + vec2(-uTexel.x, -uTexel.y)).rgb);
  float tm = luma(texture2D(uTex, vUv + vec2(0.0, -uTexel.y)).rgb);
  float tr = luma(texture2D(uTex, vUv + vec2(uTexel.x, -uTexel.y)).rgb);
  float ml = luma(texture2D(uTex, vUv + vec2(-uTexel.x, 0.0)).rgb);
  float mr = luma(texture2D(uTex, vUv + vec2(uTexel.x, 0.0)).rgb);
  float bl = luma(texture2D(uTex, vUv + vec2(-uTexel.x, uTexel.y)).rgb);
  float bm = luma(texture2D(uTex, vUv + vec2(0.0, uTexel.y)).rgb);
  float br = luma(texture2D(uTex, vUv + vec2(uTexel.x, uTexel.y)).rgb);
  float gx = (tl + 2.0 * ml + bl) - (tr + 2.0 * mr + br);
  float gy = (tl + 2.0 * tm + tr) - (bl + 2.0 * bm + br);
  float edge = sqrt(gx * gx + gy * gy);
  float l = luma(c);
  vec3 col = clamp(mix(vec3(l), c, 1.7), 0.0, 1.0);
  col = floor(col * uLevels + 0.5) / uLevels;
  float line = smoothstep(0.35, 0.9, edge);
  col = mix(col, vec3(0.05, 0.04, 0.07), line);
  gl_FragColor = vec4(col, 1.0);
}`;

export function createAnimeFilter(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
  if (!gl) return null;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Program: ' + gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.viewport(0, 0, width, height);
  gl.uniform1f(gl.getUniformLocation(program, 'uLevels'), 5.0);
  gl.uniform2f(gl.getUniformLocation(program, 'uTexel'), 1 / width, 1 / height);
  gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0);

  return {
    canvas,
    // Draws one already-loaded video frame through the filter. `fit` is the
    // part of the canvas the picture should fill; the rest stays black, so a
    // landscape video is not stretched into the portrait frame.
    draw(source, fit) {
      const rect = fit || { x: 0, y: 0, width: width, height: height };
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(rect.x, height - rect.y - rect.height, rect.width, rect.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
