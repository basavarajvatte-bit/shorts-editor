// youtube-link.js - reads a YouTube link the user pasted.
// It only identifies the video. It never downloads anything: the app cannot
// fetch a YouTube video, and it does not try to.

const ID = /^[A-Za-z0-9_-]{11}$/;

export const URL_SHAPES = ['youtube.com/watch?v=ID', 'youtu.be/ID', 'youtube.com/shorts/ID', 'youtube.com/embed/ID'];

// Returns { ok: true, videoId, kind } or { ok: false, error }.
export function parseYouTubeLink(text) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, error: 'Paste a YouTube link first.' };
  let url;
  try {
    url = new URL(raw.startsWith('http') ? raw : 'https://' + raw);
  } catch (error) {
    return { ok: false, error: 'That does not look like a link.' };
  }
  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');
  if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
    return { ok: false, error: 'That is not a YouTube link. Paste a youtube.com or youtu.be link.' };
  }
  let id = '';
  let kind = '';
  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] || '';
    kind = 'short link';
  } else if (url.pathname === '/watch') {
    id = url.searchParams.get('v') || '';
    kind = 'video';
  } else if (url.pathname.startsWith('/shorts/')) {
    id = url.pathname.split('/')[2] || '';
    kind = 'short';
  } else if (url.pathname.startsWith('/embed/')) {
    id = url.pathname.split('/')[2] || '';
    kind = 'embed';
  } else if (url.pathname.startsWith('/live/')) {
    id = url.pathname.split('/')[2] || '';
    kind = 'live';
  }
  if (!ID.test(id)) return { ok: false, error: 'No video id was found in that link.' };
  return { ok: true, videoId: id, kind };
}

export function watchUrl(videoId) {
  return 'https://www.youtube.com/watch?v=' + videoId;
}

export function thumbnailUrl(videoId) {
  return 'https://i.ytimg.com/vi/' + videoId + '/hqdefault.jpg';
}

// YouTube's public oEmbed endpoint: no key, no login, returns title and author.
export function oembedUrl(videoId) {
  return 'https://www.youtube.com/oembed?url=' + encodeURIComponent(watchUrl(videoId)) + '&format=json';
}

// What the user should do with the link: download their own video through
// YouTube Studio, then pick the file here.
export const AUTHORIZED_STEPS = [
  'Open YouTube Studio on this phone and pick the video you own.',
  'Use the Download option there (YouTube Studio only offers it for your own videos).',
  'Come back here and tap "Select Downloaded Video".',
];

export function describeLink(result) {
  if (!result || !result.ok) return { ok: false, text: (result && result.error) || 'That link could not be read.' };
  return {
    ok: true,
    text: 'Video id ' + result.videoId + ' (' + result.kind + '). YouTube links cannot be downloaded by this app: download your own video from YouTube Studio, then select the file.',
  };
}
