// yuki-sample.js - an original silver-haired anime girl behind one button.
export const YUKI_SAMPLE = String.raw`function createAnime(api) {
  api.createScene('Yuki', { start: 0, end: 10 });
}

function renderAnime(ctx, time, api) {
  function shape(d, fill, line, width) {
    const p = new Path2D(d);
    if (fill) { ctx.fillStyle = fill; ctx.fill(p); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = width || 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(p); }
  }
  function oval(x, y, rx, ry, color) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  }

  // night sky, moon, twinkling stars
  ctx.fillStyle = '#1f2350'; ctx.fillRect(0, 0, 1280, 720);
  oval(990, 150, 90, 90, '#fdf1c7');
  for (let i = 0; i < 40; i++) {
    oval((i * 317) % 1280, (i * 181) % 600, 2.5 + Math.sin(time * 3 + i), 2.5 + Math.sin(time * 3 + i), '#ffffff');
  }

  const breath = Math.sin(time * 2) * 2;
  const wind = Math.sin(time * 1.6) * 7;
  const blink = (time % 3.5) > 3.32;

  ctx.save();
  ctx.translate(317, -34);
  ctx.scale(1.7, 1.7);

  // back hair sways in the wind
  shape('M92 170C90 70 150 52 195 55C265 55 305 110 292 200C285 290 ' + (340 + wind) + ' 340 ' + (345 + wind) + ' 445L265 400L250 445L215 330H160L130 445L105 390L' + (40 + wind) + ' 445C80 350 95 270 92 170Z', '#dfe3f5', '#3a2f55', 2.5);
  shape('M170 270h44v60l-22 20-22-20Z', '#ffe3d3');
  shape('M170 285q22 24 44 0v18q-22 16-44 0Z', '#f0bba8');
  shape('M70 445Q85 350 168 318L192 350L216 318Q300 350 315 445Z', '#2b2b3d', '#14121f', 2.5);
  shape('M168 318L140 345L192 395L192 350ZM216 318L244 345L192 395L192 350Z', '#c62848', '#14121f');

  ctx.translate(0, breath);
  shape('M118 175C118 105 266 105 266 175C266 225 245 260 215 285Q192 302 170 285C140 260 118 225 118 175Z', '#ffe3d3', '#3a2f55');

  if (blink) {
    shape('M130 204q26 14 48 0M206 204q26 14 48 0', null, '#231a38', 4);
  } else {
    shape('M130 196Q150 176 178 190Q178 222 158 228Q136 226 130 196ZM254 196Q234 176 206 190Q206 222 226 228Q248 226 254 196Z', '#ffffff');
    const look = Math.sin(time * 0.9) * 2;
    for (const x of [156, 228]) {
      oval(x + look, 205, 17, 22, '#2456c9');
      oval(x + look, 216, 13, 9, '#5fc8f5');
      oval(x + look, 204, 8, 12, '#0d1440');
      oval(x + look + 7, 194, 6, 6, '#ffffff');
      oval(x + look - 7, 216, 3, 3, '#ffffff');
    }
    shape('M124 196Q148 170 180 188L178 195Q150 180 130 199ZM260 196Q236 170 204 188L206 195Q234 180 254 199Z', '#231a38');
  }
  shape('M132 166q22-10 44 0M208 166q22-10 44 0', null, '#8d8fb5', 3);
  shape('M193 228l-4 14h6', null, '#c98d7e');
  shape('M179 260q13 9 27 0', null, '#a83a55', 3);
  shape('M135 238l-6 8M145 238l-6 8M155 238l-6 8M235 238l-6 8M245 238l-6 8M255 238l-6 8', null, '#f28b93');

  // front hair, shine and ribbon
  shape('M108 215C90 110 135 68 192 70C255 68 295 110 276 215L262 150L252 185Q245 140 225 118Q228 150 214 176Q212 135 190 108Q188 150 150 182Q160 145 158 125Q130 150 130 195L120 160Z', '#eef0fc', '#3a2f55', 2.5);
  shape('M140 100q52-28 108 0q-28-8-38 6q-20-14-34 0q-16-12-36-6Z', '#ffffff');
  shape('M190 72Q' + (185 + wind) + ' 40 ' + (215 + wind) + ' 36Q198 48 204 72Z', '#eef0fc', '#3a2f55');
  shape('M250 125l26-12-4 24ZM250 125l18 22-24 4Z', '#c62848');
  oval(250, 126, 7, 7, '#f4c542');
  ctx.restore();
}
`;

if (typeof document !== 'undefined') {
  const button = document.getElementById('yukiSample');
  if (button) {
    button.addEventListener('click', () => {
      document.getElementById('code').value = YUKI_SAMPLE;
      document.getElementById('stop').click();
      document.getElementById('run').click();
      document.getElementById('status').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}
