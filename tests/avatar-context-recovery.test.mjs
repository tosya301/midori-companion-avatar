import test from 'node:test';
import assert from 'node:assert/strict';
import { createAvatarContextRecovery } from '../src/avatar/avatar-context-recovery.mjs';

const settle = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const lose = canvas => { const event = new Event('webglcontextlost', { cancelable: true }); canvas.dispatchEvent(event); return event; };
const restore = canvas => canvas.dispatchEvent(new Event('webglcontextrestored'));

function fixture() {
  const canvas = new EventTarget(), loads = [], commits = [], disposed = [], errors = [];
  let blocked = false, suspensions = 0;
  const recovery = createAvatarContextRecovery({
    prepare(descriptor) { const pending = deferred(); loads.push({ descriptor, ...pending }); return pending.promise; },
    commit: value => commits.push(value), disposePrepared: value => disposed.push(value),
    isBlocked: () => blocked, suspend: () => suspensions++, onError: error => errors.push(error),
  });
  recovery.watch(canvas, { sourceId: 'builtin-lil-maid', builtinView: 'half' });
  return { canvas, recovery, loads, commits, disposed, errors, get suspensions() { return suspensions; }, set blocked(value) { blocked = value; } };
}

test('context loss allows restoration, suspends rendering, and coalesces duplicate restored events', async () => {
  const f = fixture();
  restore(f.canvas); await settle(); assert.equal(f.loads.length, 0);
  assert.equal(lose(f.canvas).defaultPrevented, true); assert.equal(f.suspensions, 1);
  restore(f.canvas); restore(f.canvas); await settle();
  assert.equal(f.loads.length, 1); assert.equal(f.recovery.snapshot().phase, 'restoring');
  assert.deepEqual(f.loads[0].descriptor, { sourceId: 'builtin-lil-maid', builtinView: 'half' });
  const replacement = {}; f.loads[0].resolve(replacement); await settle();
  assert.deepEqual(f.commits, [replacement]); assert.equal(f.recovery.snapshot().phase, 'ready');
  restore(f.canvas); await settle(); assert.equal(f.loads.length, 1);
});

test('an old canvas cannot commit after a different character has been bound', async () => {
  const f = fixture(); lose(f.canvas); restore(f.canvas); await settle();
  const next = new EventTarget(); f.recovery.watch(next, { sourceId: 'default', builtinView: 'half' });
  const obsolete = {}; f.loads[0].resolve(obsolete); await settle();
  assert.deepEqual(f.disposed, [obsolete]); assert.deepEqual(f.commits, []);
  lose(f.canvas); restore(f.canvas); await settle(); assert.equal(f.loads.length, 1);
  assert.equal(f.recovery.snapshot().phase, 'ready');
});

for (const restoredBeforeCommit of [false, true]) test(`a replacement damaged during preload is recovered when committed (already restored=${restoredBeforeCommit})`, async () => {
  const f = fixture(), next = new EventTarget(); f.recovery.protect(next);
  assert.equal(lose(next).defaultPrevented, true);
  if (restoredBeforeCommit) restore(next);
  f.recovery.watch(next, { sourceId: 'default', builtinView: 'half' }); await settle();
  assert.equal(f.suspensions, 1);
  if (!restoredBeforeCommit) { assert.equal(f.loads.length, 0); restore(next); await settle(); }
  assert.equal(f.loads.length, 1); f.loads[0].resolve({}); await settle(); assert.equal(f.commits.length, 1);
});

test('hidden or switching hosts defer recovery and discard an in-flight replacement if they become blocked', async () => {
  const f = fixture(); f.blocked = true;
  lose(f.canvas); restore(f.canvas); await settle(); assert.equal(f.loads.length, 0);
  f.blocked = false; f.recovery.notify(); await settle(); assert.equal(f.loads.length, 1);
  f.blocked = true; const obsolete = {}; f.loads[0].resolve(obsolete); await settle();
  assert.deepEqual(f.disposed, [obsolete]); assert.deepEqual(f.commits, []);
  assert.equal(f.recovery.snapshot().phase, 'lost');
  f.blocked = false; f.recovery.notify(); await settle(); assert.equal(f.loads.length, 2);
  const replacement = {}; f.loads[1].resolve(replacement); await settle(); assert.deepEqual(f.commits, [replacement]);
});

test('a second loss during rebuilding invalidates the first result and recovers only after its own restore', async () => {
  const f = fixture(); lose(f.canvas); restore(f.canvas); await settle();
  lose(f.canvas); restore(f.canvas);
  const obsolete = {}; f.loads[0].resolve(obsolete); await settle();
  assert.deepEqual(f.disposed, [obsolete]); assert.equal(f.loads.length, 2);
  const replacement = {}; f.loads[1].resolve(replacement); await settle(); assert.deepEqual(f.commits, [replacement]);
});

test('failed rebuild reports once without a retry loop and a later restoration can retry', async () => {
  const f = fixture(); lose(f.canvas); restore(f.canvas); await settle();
  f.loads[0].reject(new Error('atlas load failed')); await settle();
  f.recovery.notify(); await settle(); assert.equal(f.loads.length, 1);
  assert.equal(f.errors.length, 1); assert.equal(f.recovery.snapshot().phase, 'failed');
  restore(f.canvas); await settle(); assert.equal(f.loads.length, 2);
  f.loads[1].resolve({}); await settle(); assert.equal(f.commits.length, 1);
});

test('disposal cancels scheduled work and releases already loading resources without committing', async () => {
  const queued = fixture(); lose(queued.canvas); restore(queued.canvas); queued.recovery.dispose();
  await settle(); assert.equal(queued.loads.length, 0);
  const running = fixture(); lose(running.canvas); restore(running.canvas); await settle();
  running.recovery.dispose(); const obsolete = {}; running.loads[0].resolve(obsolete); await settle();
  assert.deepEqual(running.disposed, [obsolete]); assert.deepEqual(running.commits, []);
});

test('cancelled preparation waits for a host notification and a notification during load is retained', async () => {
  const f = fixture(); lose(f.canvas); restore(f.canvas); await settle();
  f.loads[0].resolve(null); await settle(); assert.equal(f.loads.length, 1);
  f.recovery.notify(); await settle(); assert.equal(f.loads.length, 2);
  f.recovery.notify(); f.loads[1].resolve(null); await settle(); assert.equal(f.loads.length, 3);
  f.loads[2].resolve({}); await settle(); assert.equal(f.commits.length, 1);
});
