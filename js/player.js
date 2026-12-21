// player.js - plays the timeline. There is one hidden <video> per source, and
// only the active one plays. Frames and text overlays are drawn on the canvas.

import { drawOverlay, drawOverlays, drawSelection } from './overlayRenderer.js';
import { musicGainAt, musicPositionAt, originalGain, crossfadeGains } from './audioMix.js';
import { evaluateFrame } from './ai/evaluate.js';
import { renderFrame } from './ai/render.js';

const FIT = 'fit';
const FILL = 'fill';
const END_TOLERANCE = 0.05; // seconds before outPoint to jump to the next segment

export function createPlayer(canvas, project, handlers = {}) {
  const ctx = canvas.getContext('2d');
  const videos = new Map(); // sourceId -> <video>

  let mode = FIT;
  let playing = false;
  let activeVideo = null;
  let activeSourceId = null;
  let activeSegmentId = null;
  let hasFrame = false;      // true once a real video frame is on the canvas
  let selectedOverlayId = null;
  let exportSink = null;     // clean canvas that the exporter records
  let sinkRaf = null;
  let lastSinkAt = 0;

  // Web Audio graph: every clip plays through its own original-sound gain and
  // the music through its own gain, all into the speaker and the recorder.
  let audio = null;
  let musicEl = null;
  let musicGain = null;

  // Offscreen copy of the last video frame, so the text can be redrawn on top
  // without waiting for the video again.
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = canvas.width;
  frameCanvas.height = canvas.height;
  let frameCtx = frameCanvas.getContext('2d');
  let loopId = 0;
  let frameHandle = null;
  let rafHandle = null;
  // Preview-only: show the picture without the grade, or half and half.
  // The export never looks at this.
  let compare = null; // null | 'original' | { split: 0..1 }
  // Rolling frame times, for the performance monitor.
  const frameTimes = [];
  let lastDrawAt = 0;
  // Colour cards and still frames have no moving video, so they need a clock.
  let virtual = null;

  // --- drawing ---------------------------------------------------------

  // The evaluated frame for a timeline time, and the video to draw with it.
  function frameAt(time) {
    const frame = evaluateFrame(project, time);
    let video = null;
    if (frame.item && frame.item.type !== 'color') {
      video = videos.get(frame.item.sourceId) || null;
    }
    const outgoingId = frame.transition ? frame.transition.from.sourceId : null;
    return {
      frame,
      video,
      videoFor: (sourceId) => (outgoingId && sourceId === outgoingId
        ? transitionVideo(sourceId)
        : (videos.get(sourceId) || null)),
    };
  }

  // The picture only, graded or plain, into any 2D context.
  function paintPicture(target, width, height, time, original) {
    const { frame, video, videoFor } = frameAt(time);
    if (!original) {
      renderFrame(target, frame, width, height, video, videoFor);
      return;
    }
    // The original: no grade, no effects, no mask, no adjustments.
    const plain = { ...frame, adjustments: [] };
    if (plain.item) {
      plain.item = { ...plain.item, grade: null, effects: [], mask: null };
    }
    if (plain.transition) {
      plain.transition = {
        ...plain.transition,
        from: { ...plain.transition.from, grade: null, effects: [], mask: null },
        to: { ...plain.transition.to, grade: null, effects: [], mask: null },
      };
    }
    renderFrame(target, plain, width, height, video, videoFor);
  }

  function setCompare(mode) {
    compare = mode || null;
    drawSoon();
  }

  function getCompare() {
    return compare;
  }

  // Puts the current frame on the offscreen canvas, through the one renderer.
  function drawVideoFrame(target, time) {
    const at = time === undefined ? currentTime() : time;
    const { frame, video, videoFor } = frameAt(at);

    // A script can set the fit per item; otherwise the Fit button decides.
    if (frame.item && !frame.item.fit) frame.item.fit = mode === FIT ? 'fit' : 'fill';

    renderFrame(target, frame, canvas.width, canvas.height, video, videoFor);
  }

  // Text is laid out for a 1080 wide canvas and scaled to the real one, so it
  // looks the same in every shape.
  function drawText(target, width, height, time) {
    const scale = width / 1080;
    target.save();
    target.scale(scale, scale);
    const logicalHeight = height / scale;
    const caption = captionOverlay(time);
    if (caption) drawOverlay(target, caption, 1080, logicalHeight);
    drawOverlays(target, project.getOverlays(), time, 1080, logicalHeight);
    target.restore();
  }

  // A transition between two clips of the SAME file needs a second element,
  // because one element can only be at one moment. It is made on demand and
  // released as soon as the transition is over.
  let shadowVideo = null;

  function ensureShadow() {
    if (shadowVideo) return shadowVideo;
    const source = activeVideo;
    if (!source || !source.src) return null;
    shadowVideo = document.createElement('video');
    shadowVideo.muted = true;
    shadowVideo.playsInline = true;
    shadowVideo.preload = 'auto';
    shadowVideo.src = source.src;
    shadowVideo.style.display = 'none';
    document.body.append(shadowVideo);
    return shadowVideo;
  }

  function releaseShadow() {
    if (!shadowVideo) return;
    try {
      shadowVideo.pause();
      shadowVideo.removeAttribute('src');
      shadowVideo.load();
      shadowVideo.remove();
    } catch (err) { /* it is going away anyway */ }
    shadowVideo = null;
  }

  // The element to draw the outgoing clip from.
  function transitionVideo(sourceId) {
    if (!sourceId) return null;
    if (sourceId !== activeSourceId) return videos.get(sourceId) || null;
    return ensureShadow();
  }

  // During a transition the outgoing clip is still on screen, so its video has
  // to be at the right place too. Only one extra element, never more.
  function syncTransitionVideo(time) {
    const running = project.transitionAt ? project.transitionAt(time) : null;

    // The sound crossfades over the same time.
    if (running) {
      const active = project.getSegments().find((segment) => segment.id === activeSegmentId) || null;
      applySegmentGain(active, {
        progress: running.progress,
        fromSourceId: running.from.segment.sourceId,
        fromVolume: running.from.segment.volume,
        fromMuted: running.from.segment.muted,
      });
    }

    if (!running) {
      releaseShadow();
      return;
    }
    const fromId = running.from.segment.sourceId;
    const video = transitionVideo(fromId);
    if (!video || !fromSegmentPlayable(running.from.segment)) return;
    const segment = running.from.segment;
    const speed = speedOfSegment(segment);
    const wanted = Math.min(Math.max(segment.inPoint + running.from.offsetInSegment * speed, segment.inPoint), segment.outPoint);
    if (Math.abs(video.currentTime - wanted) > 0.15) {
      try {
        video.currentTime = wanted;
      } catch (err) { /* it catches up on its own */ }
    }
    if (playing && video.paused) {
      setPlaybackRate(video, speed);
      video.play().catch(() => {});
    }
    if (!playing && !video.paused) video.pause();
  }

  function fromSegmentPlayable(segment) {
    return !!segment && segment.type !== 'color';
  }

  function draw() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (lastDrawAt) {
      frameTimes.push(now - lastDrawAt);
      if (frameTimes.length > 60) frameTimes.shift();
    }
    lastDrawAt = now;
    // The evaluated frame is drawn every time, so a colour card or a still
    // frame needs no video at all.
    const compareTime = currentTime();
    if (compare === 'original') {
      paintPicture(frameCtx, canvas.width, canvas.height, compareTime, true);
    } else {
      drawVideoFrame(frameCtx, compareTime);
    }
    hasFrame = true;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (hasFrame) ctx.drawImage(frameCanvas, 0, 0);

    // Split: the graded picture on the right, the original on the left.
    if (compare && compare.split !== undefined) {
      const splitX = Math.max(0, Math.min(1, compare.split)) * canvas.width;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, canvas.height);
      ctx.clip();
      paintPicture(ctx, canvas.width, canvas.height, compareTime, true);
      ctx.restore();
    }

    // Captions first, then the text overlays on top of them.
    const time = currentTime();
    drawText(ctx, canvas.width, canvas.height, time);

    // The dashed box is drawn here only, never inside drawOverlays.
    if (selectedOverlayId) {
      const selected = project.getOverlays().find((o) => o.id === selectedOverlayId);
      if (selected && selected.start <= time && time < selected.end) {
        drawSelection(ctx, selected, canvas.width, canvas.height);
      }
    }

    // Music position and fade are kept in step with the timeline every frame.
    syncMusic(time);
    syncTransitionVideo(time);

    // While exporting, every frame also goes to the clean canvas.
    if (exportSink) drawCleanFrame(exportSink);
  }

  // The caption on screen right now, shaped like a text overlay so the same
  // drawing code can be used.
  function captionOverlay(time) {
    const cue = project.cueAt(time);
    if (!cue) return null;
    const style = project.getCaptions().style;
    return {
      text: cue.text,
      x: 0.5,
      y: style.y,
      size: style.size,
      color: style.color,
      family: style.family,
      bold: style.bold,
      italic: style.italic,
      outline: style.outline,
      box: style.box,
    };
  }

  // The frame that goes into the exported file: video + text, no UI at all.
  function drawCleanFrame(sink) {
    const sctx = sink.getContext('2d');
    const w = sink.width;
    const h = sink.height;

    const time = currentTime();
    const { frame, video, videoFor } = frameAt(time);
    renderFrame(sctx, frame, w, h, video, videoFor);

    drawText(sctx, w, h, time);
  }

  // Record at a steady rate even when the video frame has not changed.
  function startSinkLoop() {
    if (sinkRaf !== null) return;
    lastSinkAt = 0;
    const step = (now) => {
      if (!exportSink) {
        sinkRaf = null;
        return;
      }
      if (now - lastSinkAt >= 33) {
        lastSinkAt = now;
        drawCleanFrame(exportSink);
      }
      sinkRaf = requestAnimationFrame(step);
    };
    sinkRaf = requestAnimationFrame(step);
  }

  function stopSinkLoop() {
    if (sinkRaf !== null) cancelAnimationFrame(sinkRaf);
    sinkRaf = null;
  }

  function setExportSink(sink) {
    exportSink = sink || null;
    if (exportSink) {
      drawCleanFrame(exportSink);
      startSinkLoop();
    } else {
      stopSinkLoop();
    }
  }

  // --- audio -----------------------------------------------------------

  function ensureAudio() {
    if (audio) return audio;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;

    const ctx = new AudioCtor();
    const speaker = ctx.createGain();
    speaker.gain.value = 1;
    speaker.connect(ctx.destination);

    const recorderDest = ctx.createMediaStreamDestination();

    audio = { ctx, speaker, recorderDest, attached: new Set(), originals: new Map() };
    return audio;
  }

  // Called once per clip: element -> original gain -> speaker + recorder.
  function attachAudio(sourceId, video) {
    const graph = ensureAudio();
    if (!graph) return;
    if (graph.attached.has(sourceId)) return;
    try {
      const node = graph.ctx.createMediaElementSource(video);
      const gain = graph.ctx.createGain();
      const settings = project.getAudio();
      gain.gain.value = originalGain(settings.originalVolume, settings.originalMuted);
      node.connect(gain);
      gain.connect(graph.speaker);
      gain.connect(graph.recorderDest);
      graph.attached.add(sourceId);
      graph.originals.set(sourceId, gain);
    } catch (err) {
      // Already attached to another context: nothing to do.
    }
  }

  // Volume and mute of the clips themselves, applied straight away.
  // Each clip can carry its own level (scripts set it); the global setting
  // multiplies it.
  function applySegmentGain(segment, transition) {
    if (!audio) return;
    const settings = project.getAudio();
    const base = originalGain(settings.originalVolume, settings.originalMuted);
    const fade = transition ? crossfadeGains(transition.progress) : null;

    for (const [sourceId, gain] of audio.originals.entries()) {
      if (segment && segment.sourceId === sourceId) {
        const own = segment.muted ? 0 : (segment.volume === undefined ? 1 : segment.volume);
        gain.gain.value = base * own * (fade ? fade.in : 1);
      } else if (transition && transition.fromSourceId === sourceId) {
        const own = transition.fromMuted ? 0 : (transition.fromVolume === undefined ? 1 : transition.fromVolume);
        gain.gain.value = base * own * fade.out;
      } else {
        gain.gain.value = base;
      }
    }
  }

  function setOriginalAudio(volume, muted) {
    if (!audio) return;
    const value = originalGain(volume, muted);
    for (const gain of audio.originals.values()) gain.gain.value = value;
    const segments = project.getSegments();
    applySegmentGain(segments.find((segment) => segment.id === activeSegmentId) || null);
  }

  // The hidden music element, connected once into its own gain node.
  function ensureMusicElement() {
    if (musicEl) return musicEl;
    const graph = ensureAudio();
    if (!graph) return null;

    musicEl = document.createElement('audio');
    musicEl.preload = 'auto';
    musicEl.className = 'hidden-video';
    document.body.append(musicEl);

    try {
      const node = graph.ctx.createMediaElementSource(musicEl);
      musicGain = graph.ctx.createGain();
      musicGain.gain.value = 0;
      node.connect(musicGain);
      musicGain.connect(graph.speaker);
      musicGain.connect(graph.recorderDest);
    } catch (err) {
      musicGain = null;
    }
    return musicEl;
  }

  function setMusicSource(url) {
    if (!url) {
      if (musicEl) {
        musicEl.pause();
        musicEl.removeAttribute('src');
        musicEl.load();
        musicEl.dataset.url = '';
      }
      if (musicGain) musicGain.gain.value = 0;
      return;
    }

    const element = ensureMusicElement();
    if (!element) return;
    if (element.dataset.url === url) return;

    element.dataset.url = url;
    element.src = url;
    element.load();
  }

  // Keep the music at the right place and the right volume for this moment.
  function syncMusic(time) {
    if (!musicGain || !musicEl) return;

    const settings = project.getAudio().music;
    if (!settings) {
      musicGain.gain.value = 0;
      if (!musicEl.paused) musicEl.pause();
      return;
    }

    const total = project.totalDuration();
    const gain = musicGainAt(time, total, settings.volume, settings.fadeOut);
    musicGain.gain.value = gain;

    const position = musicPositionAt(
      time,
      settings.startAt,
      settings.fromSecond,
      settings.duration,
      settings.loop
    );

    // Silent while paused, and while outside the music's own range.
    const shouldPlay = playing && position.active && gain > 0.0005;

    if (!shouldPlay) {
      if (!musicEl.paused) musicEl.pause();
      if (position.active && Math.abs(musicEl.currentTime - position.filePosition) > 0.3) {
        musicEl.currentTime = position.filePosition;
      }
      return;
    }

    if (musicEl.paused) {
      if (Math.abs(musicEl.currentTime - position.filePosition) > 0.3) {
        musicEl.currentTime = position.filePosition;
      }
      const started = musicEl.play();
      if (started && typeof started.catch === 'function') started.catch(() => {});
    } else if (Math.abs(musicEl.currentTime - position.filePosition) > 0.35) {
      // Drifted (or the song looped): jump back in line.
      musicEl.currentTime = position.filePosition;
    }
  }

  // Called by the app after the audio settings change.
  function applyAudioSettings() {
    const settings = project.getAudio();
    setOriginalAudio(settings.originalVolume, settings.originalMuted);
    syncMusic(currentTime());
  }

  function currentSegment() {
    const segments = project.getSegments();
    return segments.find((segment) => segment.id === activeSegmentId) || null;
  }

  function resumeAudio() {
    const graph = ensureAudio();
    if (graph && graph.ctx.state === 'suspended') {
      graph.ctx.resume().catch(() => {});
    }
    return graph;
  }

  function setSpeakerMuted(muted) {
    if (!audio) return;
    audio.speaker.gain.value = muted ? 0 : 1;
  }

  function getRecorderAudioStream() {
    if (!audio) return null;
    const stream = audio.recorderDest.stream;
    return stream.getAudioTracks().length ? stream : null;
  }

  function setSelectedOverlay(overlayId) {
    selectedOverlayId = overlayId;
    draw();
  }

  // Draw again once the browser has the frame ready (after a load or a seek).
  // The preview canvas can change shape, so the offscreen canvas follows it.
  function resize() {
    if (frameCanvas.width !== canvas.width || frameCanvas.height !== canvas.height) {
      frameCanvas.width = canvas.width;
      frameCanvas.height = canvas.height;
      frameCtx = frameCanvas.getContext('2d');
      hasFrame = false;
    }
    drawSoon();
  }

  function drawSoon() {
    requestAnimationFrame(draw);
    const video = activeVideo;
    if (video && typeof video.requestVideoFrameCallback === 'function') {
      video.requestVideoFrameCallback(() => {
        if (!playing) draw();
      });
    }
  }

  function setMode(next) {
    mode = next === FILL ? FILL : FIT;
    draw();
  }

  // --- timeline position -----------------------------------------------

  function segmentIndexOf(segmentId) {
    return project.getSegments().findIndex((s) => s.id === segmentId);
  }

  // Current playhead position on the whole timeline, in seconds.
  // Speed changes must not change the pitch of a voice. Chrome uses
  // preservesPitch; older Safari/Chrome use webkitPreservesPitch.
  function setPlaybackRate(video, rate) {
    if (!video) return;
    try {
      if ('preservesPitch' in video) video.preservesPitch = true;
      if ('webkitPreservesPitch' in video) video.webkitPreservesPitch = true;
      if ('mozPreservesPitch' in video) video.mozPreservesPitch = true;
      video.playbackRate = rate;
    } catch (err) {
      // a browser that refuses the rate keeps playing at 1x
    }
  }

  function speedOfSegment(segment) {
    const speed = Number(segment && segment.speed);
    return Number.isFinite(speed) && speed > 0 ? speed : 1;
  }

  function isTimed(segment) {
    return !!segment && (segment.type === 'freeze' || segment.type === 'color');
  }

  function currentTime() {
    const segments = project.getSegments();
    const index = segmentIndexOf(activeSegmentId);
    if (index < 0) return 0;
    const segment = segments[index];

    if (isTimed(segment)) {
      const start = project.timelineTimeOf(segment.id, 0) || 0;
      const length = project.durationOf(segment);
      if (!virtual) return start;
      const elapsed = (performance.now() - virtual.startMs) / 1000;
      return Math.min(start + elapsed, start + length);
    }

    let sourceTime = segment.inPoint;
    if (activeVideo) {
      sourceTime = Math.min(Math.max(activeVideo.currentTime, segment.inPoint), segment.outPoint);
    }
    const t = project.timelineTimeOf(segment.id, sourceTime);
    return t === null ? 0 : t;
  }

  function isPlaying() {
    return playing;
  }

  // --- switching segments ----------------------------------------------

  // Make segment `index` the active one and put its video at inPoint + offset.
  function activate(index, offset, autoplay) {
    const segments = project.getSegments();
    const segment = segments[index];
    if (!segment) return false;

    if (isTimed(segment)) {
      if (activeVideo && !activeVideo.paused) activeVideo.pause();
      activeVideo = null;
      activeSourceId = segment.sourceId || null;
      activeSegmentId = segment.id;
      virtual = autoplay ? { startMs: performance.now() } : null;
      if (segment.type === 'freeze' && segment.sourceId) {
        // Show the still frame the card was made from.
        const stillVideo = videos.get(segment.sourceId);
        if (stillVideo) {
          activeVideo = stillVideo;
          setPlaybackRate(stillVideo, 1);
          try {
            stillVideo.currentTime = Number(segment.at) || 0;
          } catch (err) { /* the frame stays where it was */ }
        }
      }
      if (autoplay) startLoop();
      else {
        cancelLoop();
        drawSoon();
      }
      return true;
    }

    const video = videos.get(segment.sourceId);
    if (!video) return false;

    // Only one video element plays at a time.
    if (activeVideo && activeVideo !== video && !activeVideo.paused) {
      activeVideo.pause();
    }

    activeVideo = video;
    activeSourceId = segment.sourceId;
    activeSegmentId = segment.id;
    applySegmentGain(segment);

    virtual = null;
    setPlaybackRate(video, speedOfSegment(segment));
    const target = Math.min(Math.max(segment.inPoint + offset * speedOfSegment(segment), segment.inPoint), segment.outPoint);
    seekVideo(video, target, autoplay);

    if (autoplay) startLoop();
    else {
      cancelLoop();
      drawSoon();
    }
    return true;
  }

  function seekVideo(video, time, thenPlay) {
    const apply = () => {
      if (Math.abs(video.currentTime - time) > 0.02) video.currentTime = time;
      if (thenPlay) {
        const started = video.play();
        if (started && typeof started.catch === 'function') {
          started.catch((err) => {
            // Pausing straight after playing aborts the request: not an error.
            if (err && err.name === 'AbortError') return;
            playing = false;
            cancelLoop();
            if (handlers.onError) handlers.onError(err);
          });
        }
      }
    };
    if (video.readyState >= 1) apply();
    else video.addEventListener('loadedmetadata', apply, { once: true });
  }

  // Move to the next segment, or stop at the end of the timeline.
  function advance() {
    const segments = project.getSegments();
    const index = segmentIndexOf(activeSegmentId);
    if (index < 0) {
      stopAtEnd();
      return;
    }
    const current = segments[index];
    const next = index + 1;
    if (next >= segments.length) {
      stopAtEnd();
      return;
    }

    // A split leaves two pieces of one clip back to back: just keep playing,
    // the video is already at the right place.
    const following = segments[next];
    const contiguous = following.sourceId === current.sourceId
      && Math.abs(following.inPoint - current.outPoint) < 0.08;

    if (contiguous) {
      activeSegmentId = following.id;
      applySegmentGain(following);
      return;
    }

    activate(next, 0, true);
  }

  function stopAtEnd() {
    virtual = null;
    playing = false;
    cancelLoop();
    if (activeVideo && !activeVideo.paused) activeVideo.pause();
    draw();
    if (handlers.onState) handlers.onState(false);
    if (handlers.onFrame) handlers.onFrame(project.totalDuration(), false);
  }

  // At the end of a segment: same source just seeks on, a new source swaps video.
  function checkBoundary() {
    const segments = project.getSegments();
    const index = segmentIndexOf(activeSegmentId);
    if (index < 0) {
      stopAtEnd();
      return;
    }
    const segment = segments[index];

    if (isTimed(segment)) {
      const start = project.timelineTimeOf(segment.id, 0) || 0;
      if (currentTime() >= start + project.durationOf(segment) - 0.02) advance();
      return;
    }

    const video = activeVideo;
    if (!video) return;
    if (video.ended || video.currentTime >= segment.outPoint - END_TOLERANCE) {
      advance();
    }
  }

  // --- the frame loop --------------------------------------------------

  function startLoop() {
    cancelLoop();
    const id = loopId;

    const step = () => {
      if (id !== loopId || !playing) return;
      checkBoundary();
      if (id !== loopId) return; // the boundary switched to another video
      draw();
      if (handlers.onFrame) handlers.onFrame(currentTime(), true);

      const video = activeVideo;
      if (!video || isTimed(project.getSegments()[segmentIndexOf(activeSegmentId)])) {
        rafHandle = requestAnimationFrame(step);
        return;
      }
      if (typeof video.requestVideoFrameCallback === 'function') {
        frameHandle = video.requestVideoFrameCallback(step);
      } else {
        rafHandle = requestAnimationFrame(step);
      }
    };

    step();
  }

  function cancelLoop() {
    loopId++;
    if (frameHandle !== null && activeVideo && typeof activeVideo.cancelVideoFrameCallback === 'function') {
      activeVideo.cancelVideoFrameCallback(frameHandle);
    }
    frameHandle = null;
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    rafHandle = null;
  }

  // --- transport -------------------------------------------------------

  function play() {
    const segments = project.getSegments();
    if (!segments.length) return;
    resumeAudio();

    const total = project.totalDuration();
    let t = currentTime();
    if (t >= total - 0.01) t = 0; // pressing Play at the very end restarts

    const at = project.segmentAt(t);
    if (!at) return;

    playing = true;
    activate(at.index, at.offsetInSegment, true);
    if (handlers.onState) handlers.onState(true);
  }

  function pause() {
    playing = false;
    cancelLoop();
    if (activeVideo && !activeVideo.paused) activeVideo.pause();
    draw();
    if (handlers.onState) handlers.onState(false);
    if (handlers.onFrame) handlers.onFrame(currentTime(), false);
  }

  function toggle() {
    if (playing) pause();
    else play();
  }

  function seek(timelineTime) {
    const segments = project.getSegments();
    if (!segments.length) return;

    const total = project.totalDuration();
    const clamped = Math.min(Math.max(timelineTime, 0), total);
    const at = project.segmentAt(clamped);
    if (!at) return;

    const wasPlaying = playing;
    if (!wasPlaying) {
      playing = false;
      cancelLoop();
    }
    activate(at.index, at.offsetInSegment, wasPlaying);
    if (!wasPlaying) {
      drawSoon();
      if (handlers.onFrame) handlers.onFrame(clamped, false);
    }
  }

  // --- sources ---------------------------------------------------------

  // Opens a file and reads its duration and size. The <video> is created here,
  // never in project.js.
  function prepareSource(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.playsInline = true;
      video.preload = 'metadata';
      video.className = 'hidden-video';
      video.src = url;

      let settled = false;

      function cleanup() {
        settled = true;
        video.removeEventListener('loadedmetadata', onMeta);
        video.removeEventListener('error', onError);
        clearTimeout(timer);
      }

      function fail() {
        if (settled) return;
        cleanup();
        video.removeAttribute('src');
        video.load();
        video.remove();
        URL.revokeObjectURL(url);
        reject(new Error('Could not open this video'));
      }

      async function onMeta() {
        if (settled) return;
        const duration = await readDuration(video);
        if (settled) return;
        if (!(duration > 0)) {
          fail();
          return;
        }
        cleanup();
        resolve({
          url,
          video,
          duration,
          width: video.videoWidth,
          height: video.videoHeight,
        });
      }

      function onError() {
        fail();
      }

      // A file that never loads should not hang the app.
      const timer = setTimeout(fail, 15000);

      video.addEventListener('loadedmetadata', onMeta);
      video.addEventListener('error', onError);
      document.body.append(video);
    });
  }

  // Some files report Infinity until we seek past the end once.
  function readDuration(video) {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      return Promise.resolve(video.duration);
    }
    return new Promise((resolve) => {
      const done = () => {
        video.removeEventListener('seeked', done);
        clearTimeout(timer);
        const d = Number.isFinite(video.duration) ? video.duration : 0;
        video.currentTime = 0;
        resolve(d);
      };
      const timer = setTimeout(() => {
        video.removeEventListener('seeked', done);
        resolve(0);
      }, 3000);
      video.addEventListener('seeked', done);
      video.currentTime = 1e6;
    });
  }

  // Start using a source that the project already holds.
  function register(source, video) {
    videos.set(source.id, video);
    attachAudio(source.id, video);

    video.addEventListener('error', () => {
      if (handlers.onSourceError) handlers.onSourceError(source.id);
    });

    video.addEventListener('ended', () => {
      if (playing) advance();
    });

    video.addEventListener('seeked', () => {
      if (video === activeVideo && !playing) drawSoon();
    });

    video.addEventListener('loadeddata', () => {
      if (video === activeVideo && !playing) drawSoon();
    });
  }

  // Throw away a prepared source that the project refused.
  function discard(prepared) {
    if (!prepared) return;
    if (prepared.video) {
      prepared.video.removeAttribute('src');
      prepared.video.load();
      prepared.video.remove();
    }
    URL.revokeObjectURL(prepared.url);
  }

  // Stop everything and drop all video elements (used by Clear all).
  function clear() {
    playing = false;
    cancelLoop();
    for (const video of videos.values()) {
      if (!video.paused) video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
    }
    videos.clear();
    activeVideo = null;
    activeSourceId = null;
    activeSegmentId = null;
    hasFrame = false;
    draw();
    if (handlers.onState) handlers.onState(false);
  }

  draw();

  return {
    // The hidden <video> for a source, used by the contact sheet.
    getVideoFor: (sourceId) => videos.get(sourceId) || null,
    prepareSource,
    register,
    discard,
    clear,
    play,
    pause,
    toggle,
    seek,
    currentTime,
    isPlaying,
    getMode: () => mode,
    setMode,
    setSelectedOverlay,
    setExportSink,
    resumeAudio,
    setSpeakerMuted,
    getRecorderAudioStream,
    setOriginalAudio,
    setMusicSource,
    applyAudioSettings,
    draw,
    resize,
    setCompare,
    getCompare,
    drawCleanFrame,
    paintPicture,
    // Average frames per second over the last 60 frames.
    stats() {
      if (!frameTimes.length) return { fps: 0, frameMs: 0, samples: 0 };
      const total = frameTimes.reduce((sum, value) => sum + value, 0);
      const frameMs = total / frameTimes.length;
      return { fps: frameMs > 0 ? Math.round(1000 / frameMs) : 0, frameMs: Math.round(frameMs * 10) / 10, samples: frameTimes.length };
    },
    resetStats() {
      frameTimes.length = 0;
      lastDrawAt = 0;
    },
    refresh: draw,
  };
}
