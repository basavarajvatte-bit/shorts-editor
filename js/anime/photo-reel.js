// photo-reel.js - makes a vertical video from photos and one line of text each.
const $ = (id) => document.getElementById(id);
const W = 720, H = 1280, SEC = 4;
const slides = [];
const canvas = $('c'), ctx = canvas.getContext('2d');
const say = (text) => { $('status').textContent = text; };

function show() {
  $('list').replaceChildren(...slides.map((slide, i) => {
    const row = document.createElement('div');
    row.className = 'row';
    const img = slide.img.cloneNode();
    img.alt = 'Photo ' + (i + 1);
    const box = document.createElement('textarea');
    box.placeholder = 'Is photo ka dialogue';
    box.value = slide.text;
    box.oninput = () => { slide.text = box.value; };
    const del = document.createElement('button');
    del.textContent = '✕';
    del.onclick = () => { slides.splice(i, 1); show(); };
    row.append(img, box, del);
    return row;
  }));
  $('make').disabled = !slides.length;
}

async function add(src, text = '') {
  const img = new Image();
  img.src = src;
  await img.decode();
  slides.push({ img, text });
}

$('pick').onchange = async () => {
  for (const file of $('pick').files) {
    try { await add(URL.createObjectURL(file)); } catch (error) { say('Yeh photo nahi khuli: ' + file.name); }
  }
  $('pick').value = '';
  show();
};

$('demo').onclick = async () => {
  slides.length = 0;
  await add('images/aarav.jpg', 'Roz shaam Aarav use dekhta tha...');
  await add('images/meera.jpg', 'Aur Meera anjaan banne ka natak karti thi.');
  await add('images/aarav.jpg', '"Tumhare bina har shaam adhoori hai."');
  await add('images/meera.jpg', '"Toh ab koi shaam adhoori nahi rahegi."');
  show();
};

function wrap(text) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > W - 80) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, 6);
}

// Whole photo in the middle, a blurred and darker copy behind it, slow zoom.
function draw(time) {
  const i = Math.min(slides.length - 1, Math.floor(time / SEC));
  const { img, text } = slides[i];
  const t = Math.min(1, time / SEC - i);
  const zoom = 1 + 0.09 * (i % 2 ? 1 - t : t);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const cover = Math.max(W / img.width, H / img.height);
  // Shrinking to a tiny copy and stretching it back blurs on every browser.
  const small = draw.small || (draw.small = document.createElement('canvas'));
  small.width = 36; small.height = 64;
  small.getContext('2d').drawImage(img, (36 - img.width * cover / 20) / 2, (64 - img.height * cover / 20) / 2, img.width * cover / 20, img.height * cover / 20);
  ctx.drawImage(small, 0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(0, 0, W, H);
  const fit = Math.min(W / img.width, 900 / img.height);
  const w = img.width * fit, h = img.height * fit, x = (W - w) / 2, y = 100 + (900 - h) / 2;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x - w * (zoom - 1) / 2, y - h * (zoom - 1) / 2, w * zoom, h * zoom);
  ctx.restore();
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 8; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#140a1e'; ctx.fillStyle = '#fff';
  wrap(text).forEach((line, n) => { ctx.strokeText(line, W / 2, 1060 + n * 52); ctx.fillText(line, W / 2, 1060 + n * 52); });
  const fade = Math.max(0, 1 - Math.min(t, 1 - t) * SEC / 0.3);
  ctx.fillStyle = 'rgba(0,0,0,' + fade + ')';
  ctx.fillRect(0, 0, W, H);
}

function music(audio, out, length) {
  const chords = [[261.6, 329.6, 392, 523.3], [220, 261.6, 329.6, 440], [174.6, 220, 261.6, 349.2], [196, 246.9, 293.7, 392]];
  for (let n = 0; n * 0.25 < length; n++) {
    const at = audio.currentTime + n * 0.25;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = chords[Math.floor(n / 8) % 4][[0, 1, 2, 3, 2, 1, 2, 1][n % 8]];
    gain.gain.setValueAtTime(0.18, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 1);
    osc.connect(gain).connect(out);
    osc.start(at); osc.stop(at + 1);
  }
}

$('make').onclick = async () => {
  if (!window.MediaRecorder || !canvas.captureStream) { say('Yeh browser video record nahi kar sakta.'); return; }
  const lock = (on) => { for (const el of document.querySelectorAll('button, textarea, #pick')) el.disabled = on; };
  lock(true);
  let audio = null;
  try {
    const length = slides.length * SEC;
    canvas.hidden = false; $('out').hidden = true; $('save').hidden = true;
    draw(0);
    const stream = canvas.captureStream(30);
    if ($('music').checked) {
      audio = new AudioContext();
      await audio.resume();
      const out = audio.createMediaStreamDestination();
      music(audio, out, length);
      stream.addTrack(out.stream.getAudioTracks()[0]);
    }
    const type = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const recorder = new MediaRecorder(stream, { ...(type && { mimeType: type }), videoBitsPerSecond: 5e6 });
    const parts = [];
    recorder.ondataavailable = (event) => parts.push(event.data);
    const done = new Promise((resolve) => { recorder.onstop = resolve; });
    recorder.start(1000);
    const start = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const time = (performance.now() - start) / 1000;
        if (time >= length) { resolve(); return; }
        draw(time);
        say('Video ban raha hai: ' + Math.round(time / length * 100) + '% (screen band mat karo)');
        requestAnimationFrame(tick);
      };
      tick();
    });
    recorder.stop();
    await done;
    const blob = new Blob(parts, { type: recorder.mimeType });
    const url = URL.createObjectURL(blob);
    $('out').src = url; $('out').hidden = false; canvas.hidden = true;
    $('save').href = url;
    $('save').download = 'meri-reel.' + (blob.type.includes('mp4') ? 'mp4' : 'webm');
    $('save').hidden = false;
    say('Video tayyar hai.');
  } catch (error) {
    say('Video nahi bana: ' + error.message);
  } finally {
    if (audio) audio.close();
    lock(false);
  }
};

// Saved characters: a name and a shrunken photo, kept on this device.
const BUILT_IN = [{ name: 'Chhatrapati Shivaji Maharaj', src: 'images/shivaji-maharaj.jpg' }];
const CKEY = 'anime-studio.photo-characters.v1';
const readChars = () => { try { return JSON.parse(localStorage.getItem(CKEY)) || []; } catch (error) { return []; } };
const writeChars = (list) => {
  try { localStorage.setItem(CKEY, JSON.stringify(list)); return true; } catch (error) { say('Save nahi hua: storage full ya band hai.'); return false; }
};

function showChars() {
  $('chars').replaceChildren(...[...BUILT_IN, ...readChars()].map((c) => {
    const row = document.createElement('div');
    row.className = 'row';
    const img = new Image();
    img.src = c.src; img.alt = c.name;
    const use = document.createElement('button');
    use.textContent = c.name + ' — story mein jodo';
    use.style.cssText = 'flex:1;width:auto';
    use.onclick = async () => { await add(c.src, c.name + ': '); show(); };
    const del = document.createElement('button');
    del.textContent = '✕';
    del.onclick = () => {
      if (!confirm('"' + c.name + '" delete karein?')) return;
      writeChars(readChars().filter((x) => x.name !== c.name));
      showChars();
    };
    row.append(img, use);
    if (!BUILT_IN.includes(c)) row.append(del);
    return row;
  }));
}

$('cpick').onchange = async () => {
  const file = $('cpick').files[0];
  const name = $('cname').value.trim();
  $('cpick').value = '';
  if (!file) return;
  if (!name) { say('Pehle character ka naam likho.'); return; }
  try {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    const k = Math.min(1, 900 / Math.max(img.width, img.height));
    const small = document.createElement('canvas');
    small.width = Math.round(img.width * k); small.height = Math.round(img.height * k);
    small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
    const src = small.toDataURL('image/jpeg', 0.85);
    if (writeChars([...readChars().filter((x) => x.name !== name), { name, src }])) {
      showChars();
      say('Saved: ' + name);
    }
  } catch (error) { say('Yeh photo nahi khuli.'); }
};

showChars();
