// fileCheck.js - plain-English checks on the files people pick.
// Pure functions, so the messages can be tested in Node.

export const MAX_CLIP_BYTES = 1024 * 1024 * 1024;  // 1 GB
export const MAX_MUSIC_BYTES = 1024 * 1024 * 1024; // 1 GB

const VIDEO_EXTENSIONS = /\.(mp4|m4v|webm|mov|3gp|3g2|mkv|avi|ts)$/i;
const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba)$/i;

// "1 GB" or "300 MB", so a message can say the real limit.
export function formatLimit(bytes) {
  const size = Number(bytes) || 0;
  if (size >= 1024 * 1024 * 1024) {
    const gb = size / (1024 * 1024 * 1024);
    return (Math.round(gb * 10) / 10) + ' GB';
  }
  const mb = size / (1024 * 1024);
  return Math.round(mb) + ' MB';
}

// Returns a friendly sentence when the file cannot be used, or null when it is fine.
export function checkClipFile(file, limit = MAX_CLIP_BYTES) {
  if (!file) return 'No video was chosen.';
  const type = String(file.type || '');
  const name = String(file.name || '');

  if (type && !type.startsWith('video/')) {
    return 'That is not a video file. Choose a video from your phone.';
  }
  if (!type && !VIDEO_EXTENSIONS.test(name)) {
    return 'That is not a video file. Choose a video from your phone.';
  }
  if (Number(file.size) > limit) {
    return 'This video is too big for this phone. The limit is ' + formatLimit(limit) + '.';
  }
  return null;
}

export function checkMusicFile(file, limit = MAX_MUSIC_BYTES) {
  if (!file) return 'No song was chosen.';
  const type = String(file.type || '');
  const name = String(file.name || '');

  if (type && !type.startsWith('audio/')) {
    return 'That is not a music file. Choose a song from your phone.';
  }
  if (!type && !AUDIO_EXTENSIONS.test(name)) {
    return 'That is not a music file. Choose a song from your phone.';
  }
  if (Number(file.size) > limit) {
    return 'This song is too big for this phone. The limit is ' + formatLimit(limit) + '.';
  }
  return null;
}

// Shown when the browser could not open a file that looked fine.
export function openFailureMessage(kind) {
  if (kind === 'music') {
    return 'This song could not be opened. It may be in a format this phone cannot play. Try an MP3.';
  }
  return 'This video could not be opened. It may be in a format this phone cannot play. Try an MP4 (H.264) video.';
}
