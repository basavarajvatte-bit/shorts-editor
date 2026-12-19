// captionBuilder.js - turns recognised words into short caption cues.
// Pure functions only, so the rules can be tested in Node.

export const MAX_WORDS = 6;       // words in one cue
export const MAX_DURATION = 2.8;  // seconds one cue may last
export const MIN_DURATION = 0.3;  // shortest cue we keep

// Recognised chunks without word times: spread the words evenly over the chunk.
export function chunksToWords(chunks) {
  const words = [];

  for (const chunk of chunks || []) {
    const text = String(chunk && chunk.text ? chunk.text : '').trim();
    if (!text) continue;

    const stamp = chunk.timestamp || [];
    const start = Number(stamp[0]) || 0;
    const end = Number.isFinite(stamp[1]) ? Number(stamp[1]) : start;
    const span = Math.max(0, end - start);

    const parts = text.split(/\s+/).filter(Boolean);
    if (!parts.length) continue;

    const each = span / parts.length;
    for (let i = 0; i < parts.length; i++) {
      words.push({
        text: parts[i],
        start: start + each * i,
        end: start + each * (i + 1),
      });
    }
  }

  return words;
}

function endsSentence(word) {
  return /[.!?\u2026]$/.test(word);
}

// words: [{ text, start, end }] in timeline seconds.
// options: { maxWords, maxDuration, minDuration, timelineDuration }
export function buildCues(words, options = {}) {
  const maxWords = options.maxWords || MAX_WORDS;
  const maxDuration = options.maxDuration || MAX_DURATION;
  const minDuration = options.minDuration || MIN_DURATION;
  const limit = Number.isFinite(options.timelineDuration) ? options.timelineDuration : Infinity;

  // 1. Group words into runs of at most maxWords and maxDuration.
  const groups = [];
  let current = null;

  const flush = () => {
    if (current && current.words.length) groups.push(current);
    current = null;
  };

  for (const word of words || []) {
    if (!word || !word.text) continue;
    const start = Math.max(0, Number(word.start) || 0);
    if (start >= limit) break;
    const end = Math.max(start, Number(word.end) || start);

    if (!current) {
      current = { start, end, words: [word.text] };
    } else {
      const tooMany = current.words.length + 1 > maxWords;
      const tooLong = Math.max(current.end, end) - current.start > maxDuration;
      if (tooMany || tooLong) {
        flush();
        current = { start, end, words: [word.text] };
      } else {
        current.words.push(word.text);
        current.end = Math.max(current.end, end);
      }
    }

    if (endsSentence(word.text)) flush();
  }
  flush();

  // 2. Fix the timing: minimum length, no overlap, inside the timeline.
  const cues = [];
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    let start = group.start;
    let end = group.end;

    if (end - start < minDuration) end = start + minDuration;

    const next = groups[i + 1];
    if (next && end > next.start) end = next.start; // never overlap the next cue

    end = Math.min(end, limit);
    if (start >= limit) break;
    if (!(end > start)) continue;

    cues.push({
      start,
      end,
      text: group.words.join(' ').replace(/\s+/g, ' ').trim(),
    });
  }

  return cues;
}
