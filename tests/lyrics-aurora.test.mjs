import test from 'node:test';
import assert from 'node:assert/strict';
import {playbackPosition, toYrc} from '../lyrics-stage/clock.mjs';
import {toAuroraLines, lineAt} from '../lyrics-stage/aurora/timeline.mjs';

const timed = {
  timeMs: 1555, endMs: 4000, text: 'one two',
  words: [
    {text: 'one ', timeMs: 1560, endMs: 1750},
    {text: 'two', timeMs: 1987, endMs: 3200},
  ],
};

test('Aurora preserves absolute word times, line-only timing and local instrumental gaps', () => {
  const lines = toAuroraLines([
    {timeMs: 6000, text: 'last'},
    timed,
    {timeMs: 0, endTimeMs: 1000, text: 'local cue'},
  ], 8000);
  assert.deepEqual(lines[1].words, [
    {text:'one ', startTime:1.56, endTime:1.75},
    {text:'two', startTime:1.987, endTime:3.2},
  ]);
  assert.deepEqual(lines[0].words, []);
  assert.deepEqual([0, 1, 1.555, 4, 6, 8, 0.2].map(time => lineAt(lines, time)), [0,-1,1,-1,2,-1,0]);
  assert.equal(lineAt([], 0), -1);
});

test('Folia uses its YRC parser only if all lines can be represented losslessly', () => {
  assert.equal(toYrc([timed]), '[1555,2445](1560,190,0)one (1987,1213,0)two');
  assert.equal(toYrc([timed, {timeMs: 4000, text: 'line only'}]), '');
  assert.equal(toYrc([{...timed, text: 'one (two)'}]), '');
});

test('clock advances only on playing samples and clamps at the song duration', () => {
  const state = {track:{durationMs: 8000}, playback:{isPlaying:true, sampledAtMs: 1000, positionMs: 2000}};
  assert.equal(playbackPosition(state, 1250), 2250);
  assert.equal(playbackPosition(state, 950), 2000);
  assert.equal(playbackPosition(state, 7200), 8000);
  state.playback.isPlaying = false;
  assert.equal(playbackPosition(state, 7200), 2000);
  state.playback.sampledAtMs = 0;
  state.playback.isPlaying = true;
  assert.equal(playbackPosition(state, 7200), 2000);
});
