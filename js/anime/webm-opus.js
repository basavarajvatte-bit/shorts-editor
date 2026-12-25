// webm-opus.js - a small EBML reader that lifts the Opus packets out of a WebM
// file without decoding them, so they can be copied into the new video.

const ID_SEGMENT = 0x18538067;
const ID_INFO = 0x1549a966;
const ID_TIMECODE_SCALE = 0x2ad7b1;
const ID_TRACKS = 0x1654ae6b;
const ID_TRACK_ENTRY = 0xae;
const ID_TRACK_NUMBER = 0xd7;
const ID_TRACK_TYPE = 0x83;
const ID_CODEC_ID = 0x86;
const ID_AUDIO = 0xe1;
const ID_SAMPLING_FREQUENCY = 0xb5;
const ID_CHANNELS = 0x9f;
const ID_CODEC_PRIVATE = 0x63a2;
const ID_CLUSTER = 0x1f43b675;
const ID_TIMECODE = 0xe7;
const ID_SIMPLE_BLOCK = 0xa3;
const ID_BLOCK_GROUP = 0xa0;
const ID_BLOCK = 0xa1;

function vintLength(first) {
  let mask = 0x80;
  let length = 1;
  while (length <= 8 && !(first & mask)) { mask >>= 1; length += 1; }
  return { length, mask };
}

export function demuxOpusFromWebm(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let pos = 0;

  const readId = () => {
    const { length } = vintLength(u8[pos]);
    let id = 0;
    for (let i = 0; i < length; i += 1) id = id * 256 + u8[pos + i];
    pos += length;
    return id;
  };
  const readSize = () => {
    const { length, mask } = vintLength(u8[pos]);
    let value = u8[pos] & (mask - 1);
    let allOnes = value === mask - 1;
    for (let i = 1; i < length; i += 1) {
      value = value * 256 + u8[pos + i];
      if (u8[pos + i] !== 0xff) allOnes = false;
    }
    pos += length;
    return allOnes ? -1 : value;   // -1 means "unknown, runs to the end"
  };
  const readUint = (start, end) => { let v = 0; for (let i = start; i < end; i += 1) v = v * 256 + u8[i]; return v; };
  const readFloat = (start, end) => (end - start === 4 ? view.getFloat32(start) : view.getFloat64(start));
  const readString = (start, end) => new TextDecoder().decode(u8.subarray(start, end));

  let timecodeScale = 1000000;   // nanoseconds per tick
  let audioTrack = null;
  let sampleRate = 48000;
  let channels = 1;
  let codecPrivate = null;
  const packets = [];
  let durationMs = 0;

  const walk = (start, end) => {
    let at = start;
    while (at < end) {
      pos = at;
      const id = readId();
      const size = readSize();
      const dataStart = pos;
      const dataEnd = size < 0 ? end : Math.min(end, pos + size);
      if (id === ID_SEGMENT) {
        walk(dataStart, dataEnd);
      } else if (id === ID_INFO) {
        let p = dataStart;
        while (p < dataEnd) {
          pos = p; const childId = readId(); const childSize = readSize();
          const cEnd = Math.min(dataEnd, pos + (childSize < 0 ? dataEnd - pos : childSize));
          if (childId === ID_TIMECODE_SCALE) timecodeScale = readUint(pos, cEnd) || timecodeScale;
          p = cEnd;
        }
      } else if (id === ID_TRACKS) {
        let p = dataStart;
        while (p < dataEnd) {
          pos = p; const childId = readId(); const childSize = readSize();
          const cEnd = Math.min(dataEnd, pos + (childSize < 0 ? dataEnd - pos : childSize));
          if (childId === ID_TRACK_ENTRY) {
            let q = pos;
            let number = 0; let codec = ''; let type = 0;
            while (q < cEnd) {
              pos = q; const eId = readId(); const eSize = readSize();
              const eEnd = Math.min(cEnd, pos + (eSize < 0 ? cEnd - pos : eSize));
              if (eId === ID_TRACK_NUMBER) number = readUint(pos, eEnd);
              else if (eId === ID_TRACK_TYPE) type = readUint(pos, eEnd);
              else if (eId === ID_CODEC_ID) codec = readString(pos, eEnd);
              else if (eId === ID_CODEC_PRIVATE) codecPrivate = u8.slice(pos, eEnd);
              else if (eId === ID_AUDIO) {
                let r = pos;
                while (r < eEnd) {
                  pos = r; const aId = readId(); const aSize = readSize();
                  const aEnd = Math.min(eEnd, pos + (aSize < 0 ? eEnd - pos : aSize));
                  if (aId === ID_SAMPLING_FREQUENCY) sampleRate = Math.round(readFloat(pos, aEnd));
                  else if (aId === ID_CHANNELS) channels = readUint(pos, aEnd) || 1;
                  r = aEnd;
                }
              }
              q = eEnd;
            }
            if (type === 2 && codec === 'A_OPUS') audioTrack = number;
          }
          p = cEnd;
        }
      } else if (id === ID_CLUSTER) {
        let clusterTime = 0;
        let p = dataStart;
        while (p < dataEnd) {
          pos = p; const cId = readId(); const cSize = readSize();
          const cEnd = Math.min(dataEnd, pos + (cSize < 0 ? dataEnd - pos : cSize));
          if (cId === ID_TIMECODE) clusterTime = readUint(pos, cEnd);
          else if (cId === ID_SIMPLE_BLOCK || cId === ID_BLOCK) {
            const block = readBlock(pos, cEnd, clusterTime);
            if (block) packets.push(block);
          } else if (cId === ID_BLOCK_GROUP) {
            let r = pos;
            while (r < cEnd) {
              pos = r; const gId = readId(); const gSize = readSize();
              const gEnd = Math.min(cEnd, pos + (gSize < 0 ? cEnd - pos : gSize));
              if (gId === ID_BLOCK) {
                const block = readBlock(pos, gEnd, clusterTime);
                if (block) packets.push(block);
              }
              r = gEnd;
            }
          }
          p = cEnd;
        }
      }
      at = dataEnd;
    }
  };

  function readBlock(start, end, clusterTime) {
    let p = start;
    const { length } = vintLength(u8[p]);
    let track = u8[p] & (0x100 >> length) ? 0 : 0;
    // track number vint
    let mask = 0x80; let len = 1;
    while (len <= 8 && !(u8[p] & mask)) { mask >>= 1; len += 1; }
    track = u8[p] & (mask - 1);
    for (let i = 1; i < len; i += 1) track = track * 256 + u8[p + i];
    p += len;
    if (track !== audioTrack) return null;
    const relative = view.getInt16(p);
    p += 2;
    p += 1; // flags
    const ms = ((clusterTime + relative) * timecodeScale) / 1e6;
    const data = u8.slice(p, end);
    if (ms + 1000 > durationMs) durationMs = ms + 1000;
    return { data, timestampMs: ms };
  }

  walk(0, u8.length);
  return { sampleRate, channels, codecPrivate, packets, durationMs };
}
