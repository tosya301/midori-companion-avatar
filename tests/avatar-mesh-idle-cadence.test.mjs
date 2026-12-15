import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createNewMeshPlayer, meshEngineUrl } from '../src/avatar/new-mesh-player.mjs';
import { createFrameCadence } from '../src/avatar/frame-cadence.mjs';

test('60 Hz interaction cadence works on high refresh displays', () => {
  for (const hz of [60, 90, 120, 144, 165]) {
    const clock = createFrameCadence(60);
    let count = 0;
    for (let frame = 0; frame <= hz * 2; frame++) {
      if (clock.tick(1000 * frame / hz, 60) !== null) count++;
    }
    assert.equal(count, 120);
  }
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

test('mesh follows MG 30/60 cadence, pauses while hidden and respects reduced motion', async t => {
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
  assert.ok(Math.abs(rate(14, 17) - 30) <= 1);
  player.point(.88, -.64);
  assert.equal(player.getState().scheduler.targetFps, 60);
  assert.ok(Math.abs(rate(17, 17.5) - 60) <= 3);
  media.matches = true;
  media.dispatchEvent(new Event('change'));
  assert.equal(player.getState().scheduler.targetFps, 30);
  player.setHidden(true);
  assert.equal(rate(20, 22), 0);
  player.setHidden(false);
  assert.ok(Math.abs(rate(23, 26) - 30) <= 1);
  player.dispose();
  assert.equal(frames.size, 0);
});
