// timeline.js - the strip under the preview: video blocks, text bars and the
// playhead. Both rows share one time-to-x mapping, so text lines up with video.

const MIN_BLOCK_PX = 48;   // a video block is never narrower than this
const MIN_BAR_PX = 16;     // a text bar is never narrower than this
const MIN_PX_PER_SEC = 10;
const MAX_PX_PER_SEC = 40;
const EDGE_SCROLL = 48;    // px from the edge where dragging scrolls the strip

// One dark tint per source, so clips from the same file share a colour.
const TINTS = ['#2b2350', '#1f3a4d', '#3d2a1f', '#233d2a', '#3a2338'];

function shortText(text) {
  const first = String(text || '').split('\n')[0].trim();
  if (!first) return 'Text';
  return first.length > 12 ? first.slice(0, 12) + '\u2026' : first;
}

export function createTimeline({ blocks, texts, audio, captions, playhead, project, onSeek, onSelect, onSelectOverlay, onSelectMusic, onSelectCaptions }) {
  const scroller = blocks.closest('.tl-scroll');

  let widths = [];  // px width of each video block
  let lefts = [];   // px where each video block starts
  let starts = [];  // seconds where each video block starts
  let lastX = 0;
  let lastTime = 0;   // remembered so a rebuild keeps the playhead in place
  let dragging = false;
  let zoom = 1;       // 1x to 6x, set by the zoom slider
  let lastSelection = { segmentId: null, overlayId: null };

  // --- drawing ---------------------------------------------------------

  function render(selectedId, selectedOverlayId) {
    const segments = project.getSegments();
    const sources = project.getSources();
    const total = project.totalDuration();
    const boxWidth = scroller ? scroller.clientWidth || 320 : 320;

    // Short timelines stretch to fill the strip, long ones scroll.
    const base = total > 0
      ? Math.min(MAX_PX_PER_SEC, Math.max(MIN_PX_PER_SEC, boxWidth / total))
      : MAX_PX_PER_SEC;
    const pxPerSec = base * zoom;

    blocks.replaceChildren();
    widths = [];
    lefts = [];
    starts = [];

    let px = 0;
    let seconds = 0;

    segments.forEach((segment, index) => {
      const length = segment.outPoint - segment.inPoint;
      const width = Math.max(MIN_BLOCK_PX, length * pxPerSec);

      const block = document.createElement('button');
      block.type = 'button';
      block.className = 'tl-block';
      block.dataset.segmentId = segment.id;
      block.style.width = width + 'px';

      const sourceIndex = sources.findIndex((s) => s.id === segment.sourceId);
      block.style.background = TINTS[Math.max(sourceIndex, 0) % TINTS.length];
      if (segment.id === selectedId) block.classList.add('selected');

      const label = document.createElement('span');
      label.className = 'tl-label';
      label.textContent = (index + 1) + ' \u00b7 ' + length.toFixed(1) + 's';
      block.append(label);

      blocks.append(block);
      widths.push(width);
      lefts.push(px);
      starts.push(seconds);

      px += width + 4; // 4px gap, matches the CSS
      seconds += length;
    });

    if (!segments.length) {
      const empty = document.createElement('p');
      empty.className = 'tl-empty';
      empty.textContent = 'No clips yet';
      blocks.append(empty);
    }

    renderTexts(selectedOverlayId);
    renderMusic();
    renderCaptions();
    setPlayhead(lastTime);
  }

  // Text bars use the same mapping as the playhead, so they stay aligned with
  // the video blocks above even when a block is at its 48px minimum.
  function renderTexts(selectedOverlayId) {
    texts.replaceChildren();
    const overlays = project.getOverlays();

    for (const overlay of overlays) {
      const x1 = positionOf(overlay.start);
      const x2 = positionOf(overlay.end);

      const bar = document.createElement('button');
      bar.type = 'button';
      bar.className = 'tl-text';
      bar.dataset.overlayId = overlay.id;
      bar.style.left = x1 + 'px';
      bar.style.width = Math.max(MIN_BAR_PX, x2 - x1) + 'px';
      if (overlay.id === selectedOverlayId) bar.classList.add('selected');
      bar.textContent = shortText(overlay.text);

      texts.append(bar);
    }
  }

  // The music bar runs from startAt to the end of the timeline.
  function renderMusic() {
    if (!audio) return;
    audio.replaceChildren();

    const music = project.getAudio().music;
    const total = project.totalDuration();
    if (!music || !(total > 0)) return;

    const x1 = positionOf(music.startAt);
    const x2 = positionOf(total);

    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = 'tl-music';
    bar.dataset.music = '1';
    bar.style.left = x1 + 'px';
    bar.style.width = Math.max(28, x2 - x1) + 'px';
    bar.textContent = shortName(music.name);
    audio.append(bar);
  }

  // Small bars for the caption cues, on the same time-to-x mapping.
  function renderCaptions() {
    if (!captions) return;
    captions.replaceChildren();

    const cues = project.getCaptions().cues;
    const total = project.totalDuration();
    if (!cues.length || !(total > 0)) return;

    for (const cue of cues) {
      const x1 = positionOf(cue.start);
      const x2 = positionOf(Math.min(cue.end, total));
      const bar = document.createElement('button');
      bar.type = 'button';
      bar.className = 'tl-cue';
      bar.dataset.cue = '1';
      bar.style.left = x1 + 'px';
      bar.style.width = Math.max(6, x2 - x1) + 'px';
      bar.title = cue.text;
      captions.append(bar);
    }
  }

  function shortName(name) {
    const text = String(name || 'Music').trim();
    return text.length > 16 ? text.slice(0, 16) + '\u2026' : text;
  }

  // --- playhead --------------------------------------------------------

  // Timeline seconds -> px, using the real block widths.
  function positionOf(timelineTime) {
    const segments = project.getSegments();
    if (!segments.length) return 0;

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const length = segment.outPoint - segment.inPoint;
      const end = starts[i] + length;
      const isLast = i === segments.length - 1;

      if (timelineTime < end || isLast) {
        const ratio = length > 0
          ? Math.min(Math.max((timelineTime - starts[i]) / length, 0), 1)
          : 0;
        return lefts[i] + ratio * widths[i];
      }
    }
    return 0;
  }

  // px -> timeline seconds (the inverse of positionOf).
  function timeAtX(x) {
    const segments = project.getSegments();
    if (!segments.length) return 0;

    for (let i = 0; i < segments.length; i++) {
      const end = lefts[i] + widths[i];
      const isLast = i === segments.length - 1;
      if (x < end || isLast) {
        const segment = segments[i];
        const length = segment.outPoint - segment.inPoint;
        const ratio = Math.min(Math.max((x - lefts[i]) / widths[i], 0), 1);
        return starts[i] + ratio * length;
      }
    }
    return 0;
  }

  function setPlayhead(timelineTime) {
    lastTime = timelineTime;
    if (!widths.length) {
      playhead.hidden = true;
      return;
    }
    playhead.hidden = false;
    lastX = positionOf(timelineTime);
    playhead.style.transform = 'translateX(' + lastX + 'px)';
  }

  // Keep the playhead on screen while playing or dragging.
  function keepPlayheadVisible() {
    if (!scroller || !widths.length) return;
    const margin = 36;
    const left = scroller.scrollLeft;
    const right = left + scroller.clientWidth;

    if (lastX < left + margin) {
      scroller.scrollLeft = Math.max(0, lastX - margin);
    } else if (lastX > right - margin) {
      scroller.scrollLeft = lastX - scroller.clientWidth + margin;
    }
  }

  // --- pointer input ---------------------------------------------------

  function seekToPointer(event) {
    const rect = blocks.getBoundingClientRect();
    if (onSeek) onSeek(timeAtX(event.clientX - rect.left));
  }

  if (scroller) {
    scroller.addEventListener('pointerdown', (event) => {
      if (!widths.length) return;
      dragging = true;
      scroller.setPointerCapture(event.pointerId);

      // Tapping a caption bar opens the Captions panel.
      const cueBar = event.target.closest('.tl-cue');
      if (cueBar && onSelectCaptions) {
        onSelectCaptions();
        return;
      }

      // Tapping the music bar opens the Audio panel.
      const musicBar = event.target.closest('.tl-music');
      if (musicBar && onSelectMusic) {
        onSelectMusic();
        return;
      }

      // Tapping a text bar selects it and jumps to its start.
      const textBar = event.target.closest('.tl-text');
      if (textBar && onSelectOverlay) {
        const overlayId = textBar.dataset.overlayId;
        const overlay = project.getOverlays().find((o) => o.id === overlayId);
        onSelectOverlay(overlayId);
        if (overlay && onSeek) onSeek(overlay.start);
        return;
      }

      // Tapping a video block selects it and jumps to its start.
      const block = event.target.closest('.tl-block');
      if (block) {
        const segmentId = block.dataset.segmentId;
        if (onSelect) onSelect(segmentId);
        const index = project.getSegments().findIndex((s) => s.id === segmentId);
        if (index >= 0 && onSeek) onSeek(starts[index]);
        return;
      }

      seekToPointer(event);
    });

    scroller.addEventListener('pointermove', (event) => {
      if (!dragging) return;

      // Dragging near an edge scrolls the strip, so long timelines are usable.
      const view = scroller.getBoundingClientRect();
      if (event.clientX > view.right - EDGE_SCROLL) scroller.scrollLeft += 8;
      else if (event.clientX < view.left + EDGE_SCROLL) scroller.scrollLeft -= 8;

      seekToPointer(event);
    });

    const stop = () => { dragging = false; };
    scroller.addEventListener('pointerup', stop);
    scroller.addEventListener('pointercancel', stop);
  }

  // 1x shows the whole timeline; 6x makes each second six times wider.
  function setZoom(next) {
    const value = Math.min(6, Math.max(1, Number(next) || 1));
    if (value === zoom) return zoom;
    zoom = value;
    render(lastSelection.segmentId, lastSelection.overlayId);
    keepPlayheadVisible();
    return zoom;
  }

  function getZoom() {
    return zoom;
  }

  return { render, setPlayhead, keepPlayheadVisible, positionOf, timeAtX, setZoom, getZoom };
}
