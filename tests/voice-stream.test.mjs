import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { readVoiceStream } from '../assets/companion/voice-stream.mjs';

const url = '/media/' + 'b'.repeat(32) + '.wav';
const packet = { type: 'pcm', sequence: 0, data: Buffer.from([0, 128, 0, 0, 255, 127]).toString('base64') };
const done = { type: 'done', frames: 3, request_id: 'turn', audio_url: url };
function body(...rows) {
  const data = rows.map(v => JSON.stringify(v) + '\n').join('');
  return new Response(new ReadableStream({
    start(ctrl) {
      // Both JSON and base64 may span transport reads.
      for (let i = 0; i < data.length; i += 17) ctrl.enqueue(Buffer.from(data.slice(i, i + 17)));
      ctrl.close();
    },
  }));
}

test('decode mono PCM across transport reads and only expose a validated replay', async () => {
  const blocks = [];
  const result = await readVoiceStream(body(packet, done), 'turn', b => blocks.push(...b));
  assert.deepEqual(blocks, [-1, 0, 32767 / 32768]);
  assert.deepEqual(result, { audio_url: url, streamed: true });
});

test('reject missing, duplicate, malformed or mismatched packets and foreign replays', async () => {
  for (const rows of [
    [], [packet], [done], [packet, packet, done], [packet, done, packet],
    [{ ...packet, sequence: 1 }, done], [{ ...packet, data: 'AA==' }, done],
    [packet, { ...done, frames: 2 }], [packet, { ...done, request_id: 'another' }],
    [packet, { ...done, audio_url: 'https://invalid.example/clip' }],
    [packet, { type: 'error', code: 'voice_vox' }],
  ]) await assert.rejects(readVoiceStream(body(...rows), 'turn', () => {}));
});

function setup() {
  const messages = [];
  let Worklet;
  const script = readFileSync(new URL('../assets/companion/pcm-worklet.mjs', import.meta.url), 'utf8');
  vm.runInNewContext(script, {
    AudioWorkletProcessor: class {
      port = { postMessage: m => messages.push(m), close() {} };
    },
    sampleRate: 48000, Float32Array,
    registerProcessor(name, Class) { Worklet = Class; },
  });
  const node = new Worklet();
  const send = data => node.port.onmessage({ data });
  const render = () => {
    const out = new Float32Array(128);
    return node.process([], [[out]]) ? out : null;
  };
  return { send, render, last: () => messages.at(-1) };
}

test('drain a short clip across block boundaries without consuming paused frames', () => {
  const { send, render, last } = setup();
  send(new Float32Array(40).fill(.25));
  send(new Float32Array(98).fill(-.5));
  assert(!render().some(Boolean));
  send('end');
  send('pause');
  assert(!render().some(Boolean));
  assert.equal(last().frames, 0);
  send('resume');
  const out = render();
  assert(out.slice(0, 40).every(v => v === .25));
  assert(out.slice(40).every(v => v === -.5));
  const tail = render();
  assert(tail.slice(0, 10).every(v => v === -.5));
  assert(!tail.slice(10).some(Boolean));
  assert.equal(render(), null);
  assert.equal(last().phase, 'done');
  assert.equal(last().frames, 138);
});

test('a stall buffers once, preserves the clock and a stop discards queued sound', () => {
  const { send, render, last } = setup();
  send(new Float32Array(48000).fill(1));
  for (let i = 0; i < 375; i++) assert(render().every(v => v === 1));
  assert(!render().some(Boolean));
  assert.equal(last().phase, 'buffering');
  send(new Float32Array(48).fill(.5));
  assert(!render().some(Boolean));
  assert.equal(last().frames, 48000);
  send('stop');
  assert.equal(render(), null);
});
