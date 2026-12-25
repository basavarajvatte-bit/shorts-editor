import test from 'node:test';
import assert from 'node:assert';
import { parseYouTubeLink, watchUrl, thumbnailUrl, oembedUrl, describeLink } from '../js/anime/youtube-link.js';

test('a normal watch link gives its id', () => {
  const r = parseYouTubeLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(r.ok, true);
  assert.equal(r.videoId, 'dQw4w9WgXcQ');
  assert.equal(r.kind, 'video');
});

test('a Shorts link gives its id', () => {
  const r = parseYouTubeLink('https://youtube.com/shorts/abcDEF12345');
  assert.equal(r.ok, true);
  assert.equal(r.videoId, 'abcDEF12345');
  assert.equal(r.kind, 'short');
});

test('a youtu.be link gives its id', () => {
  const r = parseYouTubeLink('https://youtu.be/abcDEF12345?t=10');
  assert.equal(r.ok, true);
  assert.equal(r.videoId, 'abcDEF12345');
});

test('an embed link gives its id', () => {
  const r = parseYouTubeLink('https://www.youtube.com/embed/abcDEF12345');
  assert.equal(r.ok, true);
  assert.equal(r.videoId, 'abcDEF12345');
});

test('a link without https is still read', () => {
  const r = parseYouTubeLink('youtube.com/watch?v=abcDEF12345');
  assert.equal(r.ok, true);
  assert.equal(r.videoId, 'abcDEF12345');
});

test('a link with no video id is refused', () => {
  assert.equal(parseYouTubeLink('https://www.youtube.com/watch').ok, false);
  assert.equal(parseYouTubeLink('https://www.youtube.com/').ok, false);
});

test('a short id is refused', () => {
  assert.equal(parseYouTubeLink('https://youtu.be/abc').ok, false);
});

test('a non YouTube host is refused', () => {
  assert.equal(parseYouTubeLink('https://example.com/watch?v=abcDEF12345').ok, false);
  assert.equal(parseYouTubeLink('https://youtube.com.evil.test/watch?v=abcDEF12345').ok, false);
});

test('empty text is refused', () => {
  assert.equal(parseYouTubeLink('').ok, false);
  assert.equal(parseYouTubeLink(null).ok, false);
});

test('the helper links point at the video', () => {
  assert.equal(watchUrl('abcDEF12345'), 'https://www.youtube.com/watch?v=abcDEF12345');
  assert.equal(thumbnailUrl('abcDEF12345'), 'https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg');
  assert.match(oembedUrl('abcDEF12345'), /^https:\/\/www\.youtube\.com\/oembed\?url=/);
});

test('the description says the app cannot download', () => {
  const text = describeLink(parseYouTubeLink('https://youtu.be/abcDEF12345')).text;
  assert.match(text, /cannot be downloaded/);
  assert.match(text, /YouTube Studio/);
});
