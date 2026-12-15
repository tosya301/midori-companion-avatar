import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebSpeech } from '../src/avatar/web-speech.mjs';
import { forms, resolveArt, placements } from '../src/avatar/renderer/articulation/paint.mjs';
import { speechCues, speechVowels } from '../src/avatar/renderer/articulation/speech-motion.mjs';
import { previewSpeech } from '../src/avatar/renderer/articulation/track.mjs';
import { compileSpeech } from '../src/avatar/singing/phonetics.mjs';

test('the eight mesh registrations reuse two rigs and all seventeen song poses', () => {
  assert.equal(forms.length, 17);
  assert.equal(Object.keys(placements).length, 8);
  for (const name of Object.keys(placements)) {
    const art = resolveArt(name);
    assert.equal(art.shapes, resolveArt(name.startsWith('lil') ? 'lil' : 'v4').shapes);
    assert.equal(new Set(forms.map(key => JSON.stringify(art.shapes[key]))).size, 17);
    for (const shape of Object.values(art.shapes)) {
      for (const [i, [opacity, points]] of shape.entries()) {
        assert(opacity >= 0 && opacity <= 1);
        assert(points.every(Number.isFinite));
        assert.equal(points.length, art.shapes.rest[i][1].length);
      }
    }
  }
});

test('conversation and silent preview blend only the nine vowels and a real pause', async () => {
  const allowed = new Set([...speechVowels, 'rest']);
  const shapes = new Set();
  for (let ms = 0; ms < 4800; ms += 10) {
    const frame = previewSpeech(ms);
    shapes.add(frame.shape);
    assert(!frame.from || allowed.has(frame.from));
    if (ms >= 3500) assert.equal(frame.amount, 0);
  }
  assert.deepEqual(shapes, allowed);
  const script = await compileSpeech('奶绿，乌。う。爸爸妈妈。', { durationMs: 3000, includeUnits: true });
  const spoken = speechCues(script).map(row => row.shape);
  assert.deepEqual(spoken.slice(0, 4), ['a','yu','u','jaU']);
  assert(spoken.every(shape => allowed.has(shape)));
});

const fakeHost = t => {
  const before = globalThis.location;
  globalThis.location = new URL('http://127.0.0.1:8123/');
  t.after(() => { if (before) globalThis.location = before; else delete globalThis.location; });
};

test('a replaced recording cannot provide the next speech envelope, even after response headers', async t => {
  fakeHost(t);
  const files = [], begin = [], requests = [];
  const driver = { reset() {}, resetMotion() {}, begin(text) { begin.push(text); }, file(bytes) { files.push(...bytes); } };
  const session = createWebSpeech({ driver, request(url, options) {
    const bytes = Promise.withResolvers();
    requests.push({ url, options, bytes });
    return Promise.resolve({ ok: true, arrayBuffer: () => bytes.promise });
  } });
  const ctx = { sampleRate: 48000, decodeAudioData() {} };
  const first = session.prepare('./audio/first.wav', '第一段', ctx);
  await Promise.resolve();
  const second = session.prepare('/media/' + 'a'.repeat(32) + '.mp3?t=123', '第二段', ctx);
  requests[1].bytes.resolve(Uint8Array.of(2));
  requests[0].bytes.resolve(Uint8Array.of(1));
  await Promise.all([first,second]);
  assert.equal(requests[0].options.signal.aborted, true);
  assert.equal(requests[1].options.mode, 'same-origin');
  assert.equal(requests[1].options.redirect, 'error');
  assert.deepEqual(files, [2]);
  for (const text of [null, '  ', '(无文本)', '(Midori event)']) {
    await session.prepare('./audio/tone.wav', text, ctx);
    assert.equal(begin.at(-1), '');
  }
  await session.prepare('https://example.invalid/audio/sample.mp3', '不读取外部音频', ctx);
  await session.prepare('/api/anything', '不读取其他路径', ctx);
  assert.equal(requests.length, 2);
});

test('PCM phrase alignment follows the media position and keeps its track across pause and seek', async t => {
  fakeHost(t);
  const rate = 24000;
  const pcm = Float32Array.from({ length: rate * 2 }, (_, i) => {
    const t = i / rate;
    return (t < .58 || (t > 1.1 && t < 1.82)) ? .15 * Math.sin(2 * Math.PI * 210 * t) : 0;
  });
  const script = '啊，绿。';
  await compileSpeech(script);
  const session = createWebSpeech({ request: async () => new Response(Uint8Array.of(1)) });
  t.after(() => session.dispose());
  await session.prepare('./audio/sample.wav', script, {
    sampleRate: rate, decodeAudioData: async () => ({ sampleRate: rate, getChannelData: () => pcm }),
  });
  await new Promise(setImmediate);
  const frames = [];
  const read = (ms, now = ms) => session.read(ms, pcm.subarray(ms * 24, ms * 24 + 1024), rate, now);
  for (let ms = 0; ms < 1780; ms += 20) frames.push(read(ms));
  assert.equal(frames[14].timing, 'speech');
  assert.equal(frames[14].shape, 'a');
  assert(frames.slice(39, 52).every(f => f.shape === 'rest' && f.amount === 0));
  assert.equal(frames[74].shape, 'yu');
  session.pause();
  const back = read(220, 2000);
  assert.equal(back.shape, 'a');
  assert.equal(back.from, 'a');
  assert.equal(back.timing, 'speech');
  session.stop();
  const after = read(900, 2100);
  assert.equal(after.timing, 'spectrum');
  assert.equal(after.shape, 'rest');
});

test('upper teeth use the original broad arc and disappear on closed or rounded holds', () => {
  for (const id of ['v4', 'lil']) {
    const { layers, shapes } = resolveArt(id);
    const tooth = layers.findIndex(({ key }) => key === 'teeth');
    const mouth = layers.findIndex(({ key }) => key === 'cavity');
    for (const key of ['yu', 'er', 'n', 'o', 'u', 'jaU', 'mbp', 'rest']) {
      assert.equal(shapes[key][tooth][0], 0, id + ' ' + key);
    }
    const width = ([, xy]) => {
      const xs = xy.filter((_, i) => i % 2 === 0);
      return Math.max(...xs) - Math.min(...xs);
    };
    const ratio = (s) => width(shapes[s][tooth]) / width(shapes[s][mouth]);
    assert.ok(Math.abs(ratio('eh') - ratio('a')) < 0.065);
    for (const key of ['eh', 'sh', 'kg', 'tdnl', 'sz', 'fv']) {
      assert.equal(shapes[key][tooth][0], 1);
      assert.ok(ratio(key) >= ratio('a') * 0.88 && ratio(key) <= 0.78);
    }
  }
});

