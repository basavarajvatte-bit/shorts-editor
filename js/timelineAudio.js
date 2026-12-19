// timelineAudio.js - turns the clips on the timeline into one mono 16 kHz
// Float32Array whose times are already timeline times.
// buildTimelineSamples is pure so it can be tested in Node.

export const SAMPLE_RATE = 16000;

// segments: [{ sourceId, inPoint, outPoint }] in timeline order.
// sourceSamplesById: { [sourceId]: Float32Array } already at `sampleRate`.
export function buildTimelineSamples(segments, sourceSamplesById, sampleRate = SAMPLE_RATE) {
  const rate = Number(sampleRate) || SAMPLE_RATE;
  let totalSeconds = 0;
  for (const segment of segments) {
    totalSeconds += Math.max(0, segment.outPoint - segment.inPoint);
  }

  const out = new Float32Array(Math.max(0, Math.round(totalSeconds * rate)));
  let writeAt = 0;

  for (const segment of segments) {
    const length = Math.round(Math.max(0, segment.outPoint - segment.inPoint) * rate);
    const source = sourceSamplesById ? sourceSamplesById[segment.sourceId] : null;

    if (source) {
      const readFrom = Math.round(segment.inPoint * rate);
      for (let i = 0; i < length; i++) {
        const read = readFrom + i;
        if (read >= 0 && read < source.length) out[writeAt + i] = source[read];
      }
    }
    // A clip with no audio leaves silence in its place.

    writeAt += length;
  }

  return out;
}

// Decodes a file to mono 16 kHz samples. Returns null when there is no audio.
export async function decodeSourceToMono(arrayBuffer, sampleRate = SAMPLE_RATE) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) return null;

  // A short context is enough: decodeAudioData only needs a context to live in.
  const ctx = new Ctx(1, 1, sampleRate);
  const decoded = await ctx.decodeAudioData(arrayBuffer);

  if (!decoded || decoded.numberOfChannels < 1) return null;

  // Mix all channels down to mono.
  const length = decoded.length;
  const mixed = new Float32Array(length);
  for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
    const data = decoded.getChannelData(channel);
    for (let i = 0; i < length; i++) mixed[i] += data[i] / decoded.numberOfChannels;
  }

  // decodeAudioData already resamples to the context rate, so the length is
  // at the rate we asked for.
  return mixed;
}
