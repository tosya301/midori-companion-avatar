import test from 'node:test';
import assert from 'node:assert/strict';
import {toFoliaLines} from '../vendor/folia-084/timeline.mjs';
import {lineAt} from '../lyrics-stage/aurora/timeline.mjs';

test('Folia preserves real word timestamps, including a silence before the second word', () => {
  const [line] = toFoliaLines([{text: '晴天', timeMs: 1500, endMs: 4200, words: [
    {text: '晴', timeMs: 1500, endMs: 1825},
    {text: '天', timeMs: 2600, endMs: 4100},
  ]}]);
  assert.deepEqual(line.words, [
    {text: '晴', startTime: 1.5, endTime: 1.825},
    {text: '天', startTime: 2.6, endTime: 4.1},
  ]);
  assert.equal(line.endTime, 4.2);
});

test('Folia accepts local audio cues, estimates complete graphemes and preserves rests', () => {
  const cues = [{timeMs: 3000, text: '冬天'}, {timeMs: 0, endTimeMs: 2000, text: '雪❄️'}];
  const lines = toFoliaLines(cues, 9100);
  assert.deepEqual(lines[0].words, [
    {text: '雪', startTime: 0, endTime: 1},
    {text: '❄️', startTime: 1, endTime: 2},
  ]);
  assert.equal(lineAt(lines, 2.5), -1);
  assert.equal(lineAt(lines, 3), 1);
  assert.equal(lines[1].endTime, 9.1);
  assert.equal(cues[0].text, '冬天');
  assert.equal(cues[0].words, undefined);
});

test('Folia ignores malformed lines and does not propagate incomplete timing as NaN', () => {
  assert.deepEqual(toFoliaLines([{text: '无时间'}, {text: ' ', timeMs: 5}]), []);
  const lines = toFoliaLines([{timeMs: 0, text: '一二', words: [{text: '一', timeMs: 0}]},
    {timeMs: 1500, text: '続く'}]);
  assert.equal(lines[0].words[1].endTime, 1.5);
  assert.equal(lines[0].words[1].text, '二');
});
