import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createNewMeshPlayer, meshBlinkNear, meshEngineUrl } from '../src/avatar/new-mesh-player.mjs';
import { createFrameCadence } from '../src/avatar/frame-cadence.mjs';

const blink = { period: 10.8, onsets: [2.1, 7], close: .09, hold: .035, open: .155 };

test('mesh idle cadence keeps automatic blinks at full rate', () => {
  // Each window is onset - 0.12 s through onset + 0.28 s + 0.05 s.
  assert.equal(meshBlinkNear(1.97, blink), false);
  assert.equal(meshBlinkNear(1.99, blink), true);
  assert.equal(meshBlinkNear(2.2, blink), true);
  assert.equal(meshBlinkNear(2.42, blink), true);
  assert.equal(meshBlinkNear(2.44, blink), false);
  assert.equal(meshBlinkNear(10.8 * 3 + 7.1, blink), true);
  assert.equal(meshBlinkNear(10.8 * 3 + 5, blink), false);
});

test('mesh blink windows wrap across the period and follow the engine default', () => {
  assert.equal(meshBlinkNear(10.75, { ...blink, onsets: [.02] }), true);
  // Without onsets the engines blink at 4.75 s of a 5.9 s period for 0.34 s.
  assert.equal(meshBlinkNear(4.7, undefined), true);
  assert.equal(meshBlinkNear(5.2, undefined), false);
  assert.equal(meshBlinkNear(Number.NaN, blink), false);
  assert.equal(meshBlinkNear(3, { ...blink, onsets: [] }), false);
});

test('frame cadence drops to 12 fps and returns to 30 fps on the next due vsync', () => {
  const cadence = createFrameCadence(), vsync = 1000 / 120;
  let now = 0, rendered = [];
  const run = (fps, frames) => { for (let i = 0; i < frames; i++, now += vsync) if (cadence.tick(now, fps) !== null) rendered.push(now); };
  run(12, 121);
  assert.equal(rendered.length, 12);
  rendered = [];
  run(12, 5);
  assert.equal(rendered.length, 0);
  // 33.3 ms after the last idle frame have passed: render now, not at 83.3 ms.
  const wokenAt = now;
  run(30, 1);
  assert.deepEqual(rendered, [wokenAt]);
  rendered = [];
  run(30, 120);
  assert.ok(rendered.length >= 29 && rendered.length <= 31, String(rendered.length));
});

test('mesh idle cadence keeps replies and voice changes at full rate, like the SVG player', async t => {
  const id = 'lil', load = name => JSON.parse(fs.readFileSync(new URL(`../assets/mesh-characters/${id}/${name}`, import.meta.url)));
  const { createCompanionController } = await import(meshEngineUrl(id).href);
  const keys = ['document', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame'];
  const saved = Object.fromEntries(keys.map(key => [key, globalThis[key]]));
  const frames = new Map(), media = Object.assign(new EventTarget(), { matches: false });
  let serial = 0, now = 0, renders = 0;
  Object.assign(globalThis, { document: Object.assign(new EventTarget(), { hidden: false }), matchMedia: () => media,
    requestAnimationFrame: fn => { frames.set(++serial, fn); return serial; }, cancelAnimationFrame: key => frames.delete(key) });
  // Frame timestamps and performance.now() share one clock in a browser.
  performance.now = () => now;
  const canvas = { width: 100, height: 100, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) };
  const createCompanion = async (_canvas, options) => {
    const controller = createCompanionController({ ...options.characterController, random: () => .5 });
    return { controller, setGlasses() {}, render: dt => { renders++; controller.advance(dt); return controller.snapshot(); }, dispose: () => controller.dispose() };
  };
  const player = await createNewMeshPlayer({ canvas, sourceId: `builtin-${id}`, createCompanion,
    modelRig: load('rig.json'), modelCharacter: load('character.json') });
  t.after(() => {
    player.dispose(); delete performance.now;
    for (const key of keys) if (saved[key] === undefined) delete globalThis[key]; else globalThis[key] = saved[key];
  });
  // A 120 Hz display. Windows avoid the automatic blinks (10.8 s period, onsets 2.1 s and 7 s).
  const runTo = ms => { while (now < ms) { now += 1000 / 120; const due = [...frames.values()]; frames.clear(); due.forEach(fn => fn(now)); } };
  const rate = (from, to) => { runTo(from * 1000); renders = 0; runTo(to * 1000); return renders / (to - from); };
  assert.ok(Math.abs(rate(14, 17) - 12) <= 1, 'idle after the first 12 s');
  player.setRuntime({ replying: true });
  assert.ok(Math.abs(rate(30, 33) - 30) <= 1, 'a long reply stays at full rate past the 12 s wake');
  player.setRuntime({ replying: false });
  assert.ok(Math.abs(rate(46, 49) - 12) <= 1, 'idle again 12 s after the reply ends');
  player.setVoice({ phase: 'listening' });
  assert.ok(Math.abs(rate(49.5, 52.5) - 30) <= 1, 'a voice change wakes the player');
  runTo(62000); player.setVoice({ phase: 'listening' });
  assert.ok(Math.abs(rate(62, 65) - 12) <= 1, 'an unchanged voice state does not');
});
