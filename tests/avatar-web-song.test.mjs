import assert from 'node:assert/strict';
import test from 'node:test';
import { localPlaybackState } from '../assets/local-audition/model.mjs';
import { articulationAt } from '../src/avatar/renderer/articulation/track.mjs';
import { createWebSong } from '../src/avatar/web-song.mjs';

const start = 100000;
const row = (text, timeMs, endMs) => ({ text, timeMs, endMs });
const remote = (lines, positionMs = 0, isPlaying = true) => ({
  ok: true, connection: 'connected',
  track: { type: 'track', id: 'test', durationMs: 20000 },
  playback: { isPlaying, state: isPlaying ? 'playing' : 'paused', positionMs, sampledAtMs: start },
  lyrics: { source: 'public', status: 'ready', lines },
});
function shape(song) {
  const frame = song.read();
  return frame && articulationAt(frame).shape;
}

test('public word stamps preserve consonants, word gaps and seek without recompiling', async () => {
  let now = start;
  const words = [row('妈', 200, 700), row('绿', 1100, 1800)];
  const state = remote([{ ...row('妈绿', 0, 1800), words }]);
  const saved = structuredClone(state);
  const song = createWebSong({ now: () => now });
  await song.update(state);
  assert.equal(song.read(), null);
  now = start + 210;
  assert.equal(shape(song), 'mbp');
  assert.equal(song.read().timing, 'word');
  const { track } = song.read();
  now = start + 450;
  assert.equal(shape(song), 'a');
  now = start + 700;
  assert.equal(song.read(), null);
  now = start + 1300;
  assert.equal(shape(song), 'yu');
  now = start + 1800;
  assert.equal(song.read(), null);
  now = start;
  await song.update(remote(state.lyrics.lines, 470, false));
  assert.equal(song.read(), null);
  await song.update(remote(structuredClone(state.lyrics.lines), 470));
  assert.equal(shape(song), 'a');
  assert.equal(song.read().track, track);
  assert.deepEqual(state, saved);
});

test('mixed lyric precision and a same-track upgrade preserve the current position', async () => {
  let now = start + 300;
  const song = createWebSong({ now: () => now });
  const first = row('女', 0, 700), second = row('儿', 850, 1500);
  const stamped = { ...first, words: [row('女', 0, 500)] };
  await song.update(remote([first, second]));
  assert.equal(song.read().timing, 'line');
  await song.update(remote([stamped, second]));
  assert.equal(song.read().timing, 'word');
  assert.equal(song.read().positionMs, 300);
  now = start + 520;
  assert.equal(song.read(), null);
  now = start + 920;
  assert.equal(song.read().timing, 'line');
});

test('both languages reach all 17 desktop shapes through the live scheduler', async () => {
  let now = start;
  const song = createWebSong({ now: () => now });
  await song.update(remote([
    row('爸爸买风筝，春天的女孩儿去北京！', 0, 7000),
    row('あいうえおっ', 9000, 11000),
  ]));
  const expected = new Set('a i u e o jaU yu eh er mbp fv tdnl sz sh kg n rest'.split(' '));
  const observed = new Set();
  for (const frame of song.read().track) {
    now = start + (frame.timeMs + frame.endMs) / 2;
    observed.add(shape(song));
  }
  assert.deepEqual(observed, expected);
  assert.equal(song.read().timing, 'line');
  // A still-valid snapshot can remain unchanged for many polls (HTTP 304).
  assert.ok(song.read().positionMs > 10000);
  now = start + 20000;
  assert.equal(song.read(), null);
});

test('local audition follows currentTime and caption ends, not event or wall time', async () => {
  const audio = { duration: 7, paused: false, ended: false, readyState: 4, currentTime: 0 };
  const lines = [
    { timeMs: 150, endTimeMs: 600, text: 'う' },
    { timeMs: 1200, endTimeMs: 1600, text: 'あ' },
  ];
  const song = createWebSong({
    now: () => start + 20000,
    getAudio: id => id === 'localAuditionAudio' ? audio : null,
  });
  await song.update(localPlaybackState(audio, lines, 'ready'));
  audio.currentTime = 0.33;
  assert.equal(shape(song), 'jaU');
  audio.currentTime = 0.6;
  assert.equal(song.read(), null);
  audio.currentTime = 1.35;
  assert.equal(shape(song), 'a');
  for (const key of ['seeking', 'paused', 'ended', 'error']) {
    audio[key] = true;
    assert.equal(song.read(), null);
    audio[key] = false;
  }
  audio.readyState = 1;
  assert.equal(song.read(), null);
  audio.readyState = 4;
  await song.update(localPlaybackState(audio, lines, 'ready', true));
  assert.equal(song.read(), null);
  await song.update(localPlaybackState(audio, lines, 'ready'));
  audio.currentTime = 0.38;
  assert.equal(song.read().positionMs, 380);
  await song.update(null);
  assert.equal(song.read(), null);
});

test('voice, disable, resume on latest clock and final disposal', async () => {
  let now = start;
  const voice = { paused: false, ended: false };
  const song = createWebSong({ now: () => now, getAudio: id => id === 'audio' ? voice : null });
  await song.update(remote([row('啊', 0, 900)]));
  assert.equal(song.read(), null);
  voice.ended = true;
  assert.equal(shape(song), 'a');
  song.setEnabled(false);
  assert.equal(song.read(), null);
  await song.update(remote([row('鱼', 0, 1200)]));
  now += 500;
  assert.equal(song.read(), null);
  await song.setEnabled(true);
  assert.equal(shape(song), 'yu');
  assert.equal(song.read().positionMs, 500);
  song.dispose();
  await song.update(remote([row('啊', 0, 1200)]));
  assert.equal(song.read(), null);
});

test('an explicit public music clip neither blocks nor retimes an independent lyric clock', async () => {
  const audio = { paused: false, ended: false, currentTime: 10, dataset: {} };
  const song = createWebSong({ now: () => start + 400, getAudio: id => id === 'audio' ? audio : null });
  await song.update(remote([row('鱼', 0, 1200)]));
  for (const kind of ['speech', 'unknown', 'test', undefined, '', 'Music', 'music ']) {
    audio.dataset.originalKind = kind;
    assert.equal(song.read(), null);
  }
  audio.dataset.originalKind = 'music';
  assert.equal(shape(song), 'yu');
  assert.equal(song.read().positionMs, 400);
  await song.update(null);
  assert.equal(song.read(), null);
});

test('late compilation cannot reopen a previous song after a change or clear', async () => {
  const pending = [];
  const song = createWebSong({ now: () => start, compile: () => new Promise(done => pending.push(done)) });
  const old = song.update(remote([row('啊', 0, 500)]));
  const next = song.update(remote([row('衣', 0, 500)]));
  pending[1]([{ shape: 'i', timeMs: 0, endMs: 500 }]);
  await next;
  pending[0]([{ shape: 'a', timeMs: 0, endMs: 500 }]);
  await old;
  assert.equal(shape(song), 'i');
  const final = song.update(remote([row('啊', 0, 500)]));
  assert.equal(song.read(), null);
  await song.update(null);
  pending[2]([{ shape: 'a', timeMs: 0, endMs: 500 }]);
  await final;
  assert.equal(song.read(), null);
});

test('offline, missing timestamps, metadata and invalid clocks leave the face idle', async () => {
  const song = createWebSong({ now: () => start });
  const valid = remote([row('啊', 0, 2000)]);
  for (const state of [
    { ...valid, connection: 'error' }, { ...valid, track: null },
    { ...valid, lyrics: { ...valid.lyrics, status: 'loading' } },
    { ...valid, lyrics: { ...valid.lyrics, trackId: 'old' } },
    remote([]), remote([{ text: '啊' }]), remote([{ text: '啊', timeMs: 0 }]),
    remote([row('作词：小绿', 0, 1500)]), remote([row('间奏', 0, 1500)]),
    { ...valid, playback: { ...valid.playback, sampledAtMs: start + 2000 } },
    { ...valid, playback: { ...valid.playback, sampledAtMs: start - 30000 } },
    { ...valid, playback: { ...valid.playback, positionAvailable: false } },
    { ...valid, playback: { ...valid.playback, extrapolateUntilMs: start } },
    { ...valid, playback: { ...valid.playback, positionMs: NaN } },
  ]) {
    await song.update(valid);
    assert.equal(shape(song), 'a');
    await song.update(state);
    assert.equal(song.read(), null);
  }
});
