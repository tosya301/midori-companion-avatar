import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createFrameCadence } from '../src/avatar/frame-cadence.mjs';

function sample(refreshRate, { duration = 20000, jitter = false } = {}) {
  const cadence = createFrameCadence(), frames = [], start = 1000;
  for (let index = 0; index <= refreshRate * duration / 1000; index++) {
    const now = start + index * 1000 / refreshRate + (jitter ? Math.sin(index * 1.37) * 1.2 : 0);
    const delta = cadence.tick(now);
    if (delta !== null) frames.push({ now, delta });
  }
  return { frames, start };
}

for (const refreshRate of [60, 120, 144, 165]) test(`30 fps keeps fractional deadlines at ${refreshRate} Hz without changing animation time`, () => {
  const { frames, start } = sample(refreshRate);
  assert.equal(frames.length, 600);
  let previous = start, accumulated = 0;
  for (const frame of frames) {
    assert.equal(frame.delta, frame.now - previous);
    assert.ok(Math.abs(frame.now - start - (accumulated + frame.delta)) < 1e-8);
    accumulated += frame.delta; previous = frame.now;
  }
  assert.ok(Math.abs(accumulated - 20000) < 1e-8);
});

test('refresh jitter does not accumulate drift or invent elapsed animation time', () => {
  for (const refreshRate of [60, 120, 144, 165]) {
    const { frames, start } = sample(refreshRate, { jitter: true });
    assert.ok(frames.length >= 599 && frames.length <= 600, `${refreshRate} Hz: ${frames.length} frames`);
    const accumulated = frames.reduce((total, frame) => total + frame.delta, 0);
    assert.ok(Math.abs(accumulated - (frames.at(-1).now - start)) < 1e-8);
    assert.ok(frames.every(frame => frame.delta > 0));
  }
});

test('dropped callbacks skip overdue frames without a catch-up burst', () => {
  const cadence = createFrameCadence();
  assert.equal(cadence.tick(0), null);
  assert.equal(cadence.tick(34), 34);
  assert.equal(cadence.tick(234), 200);
  for (const now of [234, 235, 242, 250, 258]) assert.equal(cadence.tick(now), null);
  assert.equal(cadence.tick(267), 33);
});

test('slightly early callbacks retain their residual and cannot trigger a duplicate frame', () => {
  const cadence = createFrameCadence();
  assert.equal(cadence.tick(0), null);
  assert.equal(cadence.tick(32.5), 32.5);
  assert.equal(cadence.tick(33.34), null);
  assert.equal(cadence.tick(66), 33.5);
  assert.equal(cadence.tick(66.67), null);
});

test('visibility resets and long gaps preserve the paused clock and restart the deadline', () => {
  const cadence = createFrameCadence();
  assert.equal(cadence.tick(0), null);
  assert.equal(cadence.tick(34), 34);
  assert.equal(cadence.tick(3034), 0);
  assert.equal(cadence.tick(3035), null);
  assert.equal(cadence.tick(3068), 34);
  cadence.reset();
  assert.equal(cadence.tick(10000), null);
  assert.equal(cadence.tick(10034), 34);
});

test('refresh rates below 30 Hz render at most once per callback using actual elapsed time', () => {
  const { frames } = sample(20);
  assert.equal(frames.length, 400);
  assert.ok(frames.every(frame => Math.abs(frame.delta - 50) < 1e-8));
});

test('the motion player pauses its own clock while hidden and never queues multiple animation callbacks', () => {
  const source = fs.readFileSync(new URL('../src/avatar/motion-player.mjs', import.meta.url), 'utf8');
  const pending = new Map(), listeners = new Map(), renders = [];
  let serial = 0;
  const stage = {
    controller: { mouth: { poseNames: ['rest'] } }, leave() {}, dispose() {},
    render(value) { renders.push(value); return { speech: {} }; },
  };
  const context = vm.createContext({
    createFrameCadence, createDesktopStage: () => stage,
    createPresenceState: () => ({ update: () => ({}) }),
    normalizeMotion: () => ({}), resolveVisualPreview: () => ({ behavior: 'idle' }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    document: { hidden: false, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) },
    requestAnimationFrame: fn => { pending.set(++serial, fn); return serial; }, cancelAnimationFrame: id => pending.delete(id),
  });
  vm.runInContext(source.replace(/^import[^\n]+\n/gm, '').replaceAll('export function', 'function'), context);
  const player = context.createMotionPlayer({ svg: { dataset: {} } });
  const tick = now => {
    assert.equal(pending.size, 1);
    const [id, callback] = pending.entries().next().value;
    pending.delete(id); callback(now);
  };
  tick(0); tick(34);
  assert.equal(renders.at(-1).time, 34);
  context.document.hidden = true; listeners.get('visibilitychange')();
  assert.equal(pending.size, 0);
  context.document.hidden = false; listeners.get('visibilitychange')();
  assert.equal(renders.at(-1).time, 34);
  tick(10000); tick(10034);
  assert.equal(renders.at(-1).time, 68);
  assert.equal(renders.at(-1).delta, 34);
  tick(13034);
  assert.equal(renders.at(-1).time, 68);
  assert.equal(renders.at(-1).delta, 0);
  assert.equal(pending.size, 1);
  player.dispose(); assert.equal(pending.size, 0);
});

test('AVATAR-09: a motion player whose first frame fails releases its stage and listeners', () => {
  const source = fs.readFileSync(new URL('../src/avatar/motion-player.mjs', import.meta.url), 'utf8');
  const listeners = new Map(), media = new Map(), pending = new Map();
  let serial = 0, disposed = 0;
  const stage = { controller: { mouth: { poseNames: ['rest'] } }, leave() {}, dispose() { disposed++; }, render() { throw new Error('first frame failed'); } };
  const context = vm.createContext({
    createFrameCadence, createDesktopStage: () => stage,
    createPresenceState: () => ({ update: () => ({}) }),
    normalizeMotion: () => ({}), resolveVisualPreview: () => ({ behavior: 'idle' }),
    matchMedia: () => ({ matches: false, addEventListener: (name, fn) => media.set(name, fn), removeEventListener: name => media.delete(name) }),
    document: { hidden: false, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) },
    requestAnimationFrame: fn => { pending.set(++serial, fn); return serial; }, cancelAnimationFrame: id => pending.delete(id),
  });
  vm.runInContext(source.replace(/^import[^\n]+\n/gm, '').replaceAll('export function', 'function'), context);
  assert.throws(() => context.createMotionPlayer({ svg: { dataset: {} } }), /first frame failed/);
  assert.equal(disposed, 1); assert.equal(listeners.size, 0); assert.equal(media.size, 0); assert.equal(pending.size, 0);
});

test('adaptive cadence changes rate without losing elapsed time or duplicating deadlines',()=>{
  const c=createFrameCadence();let frames=0,total=0;
  for(let i=0;i<=1200;i++){const d=c.tick(i*1000/120,12);if(d!==null){frames++;total+=d;}}
  assert.equal(frames,120);assert.ok(Math.abs(total-10000)<1e-7);
  assert.equal(c.tick(10016,30),null);assert.equal(c.tick(10034,30),34);
  assert.equal(c.tick(10035,30),null);assert.equal(c.tick(10118,12),84);
});

test('settled SVG renders at 12 fps and pointer input immediately restores 30 fps',()=>{
  const source=fs.readFileSync(new URL('../src/avatar/motion-player.mjs',import.meta.url),'utf8');
  let callback,now=0,fullRate=false;const frames=[];
  const context=vm.createContext({createFrameCadence,
    createDesktopStage:()=>({controller:{mouth:{poseNames:['rest']}},point(){},leave(){},dispose(){},
      needsFullRate:()=>fullRate,render:state=>{frames.push(state.time);return {speech:{}};}}),
    createPresenceState:()=>({update:()=>({})}),normalizeMotion:()=>({}),resolveVisualPreview:()=>({behavior:'idle'}),
    matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),
    document:{hidden:false,addEventListener(){},removeEventListener(){}},
    requestAnimationFrame:f=>{callback=f;return 1;},cancelAnimationFrame:()=>{callback=null;}});
  vm.runInContext(source.replace(/^import[^\n]+\n/gm,'').replaceAll('export function','function'),context);
  const player=context.createMotionPlayer({svg:{dataset:{}}});
  const run=ms=>{for(const end=now+ms;now<end;){callback(now);now+=1000/120;}};
  run(15000);let count=frames.length;run(2000);assert.ok(frames.length-count>=23&&frames.length-count<=25);
  player.point(.2,.3);count=frames.length;run(1000);assert.ok(frames.length-count>=29&&frames.length-count<=31);
  run(15000);fullRate=true;count=frames.length;run(1000);assert.ok(frames.length-count>=29&&frames.length-count<=31);
  player.dispose();assert.equal(callback,null);
});
