import test from 'node:test';
import assert from 'node:assert/strict';
import { CompanionBehavior, AUTO_DELAYS_MS, AUTO_GRIN_MS, DAZE_MS, SLEEP_IDLE_MS } from '../src/avatar/behavior.mjs';
import { getBuiltinCharacter } from '../src/avatar/builtin-characters.mjs';

function fixture(random = () => 0, options = {}) {
  let now = 0;
  const behavior = new CompanionBehavior({ now: () => now, random, ...options });
  return { behavior, now: () => now,
    jump(ms) { now += ms; return behavior.tick(); },
    advance(ms) { const end = now + ms; while (now < end) { now = Math.min(end, now + 100); behavior.tick(); } return behavior.getState(); },
  };
}

for (const [choice, delay] of [[0, 30000], [.4, 45000], [.8, 60000]]) test(`natural artwork waits ${delay / 1000} seconds before an automatic expression`, () => {
  const f = fixture(() => choice);
  assert.equal(f.advance(delay - 1).mode, 'neutral');
  assert.notEqual(f.advance(1).mode, 'neutral');
  assert.deepEqual(AUTO_DELAYS_MS, [30000, 45000, 60000]);
});

for (const [random, mode, mouth, duration] of [[0, 'auto-grin', 'smileReference', AUTO_GRIN_MS], [.5, 'daze', 'round', DAZE_MS]]) {
  test(`${mode} holds exactly sixteen seconds and expires to the natural portrait`, () => {
    const f = fixture(() => random), delay = random === 0 ? 30000 : 45000;
    const started = f.advance(delay);
    assert.equal(started.mode, mode); assert.equal(started.mouthOverride, mouth); assert.equal(duration, 16000);
    assert.equal(started.expressionUntil, f.now() + duration);
    assert.equal(f.advance(duration - 1).mode, mode);
    assert.equal(f.advance(1).mode, 'neutral'); assert.equal(f.behavior.getState().mouthOverride, null);
  });
}

test('speech uses the existing mouth deadline, then releases only to a still-valid expression', () => {
  const f = fixture(); f.advance(30000);
  const deadline = f.behavior.getState().expressionUntil;
  f.behavior.setBusy({ speaking: true }); f.advance(5000);
  assert.equal(f.behavior.getState().expressionUntil, deadline);
  f.behavior.setBusy({ speaking: false }); assert.equal(f.behavior.getState().mode, 'auto-grin');
  f.behavior.setBusy({ speaking: true }); f.advance(12000);
  assert.equal(f.behavior.getState().mode, 'neutral');
  f.behavior.setBusy({ speaking: false }); assert.equal(f.behavior.getState().mouthOverride, null);
});

test('hidden intervals do not queue missed automatic actions or restart an old mouth', () => {
  const f = fixture(); f.advance(29000); f.behavior.setBusy({ hidden: true });
  f.jump(90000); f.behavior.setBusy({ hidden: false });
  assert.equal(f.behavior.getState().mode, 'neutral');
  assert.equal(f.advance(29999).mode, 'neutral'); assert.equal(f.advance(1).mode, 'auto-grin');
  f.behavior.setBusy({ hidden: true }); f.jump(20000); f.behavior.setBusy({ hidden: false });
  assert.equal(f.behavior.getState().mode, 'neutral');
});

test('mouse-only inactivity becomes sleepy after five minutes and page pointer activity wakes it', () => {
  const f = fixture();
  assert.equal(f.behavior.setMouseIdle(SLEEP_IDLE_MS - 1).mode, 'neutral');
  assert.equal(f.advance(1).mode, 'sleepy');
  assert.equal(f.behavior.mouseActivity().mode, 'neutral');
  assert.equal(f.advance(29999).mode, 'neutral'); assert.equal(f.advance(1).mode, 'auto-grin');
});

test('pointer activity during an automatic mouth does not truncate or extend its sixteen seconds', () => {
  const f = fixture(); f.advance(30000); const deadline = f.behavior.getState().expressionUntil;
  f.advance(9000); f.behavior.mouseActivity(); assert.equal(f.behavior.getState().expressionUntil, deadline);
  assert.equal(f.advance(6999).mode, 'auto-grin'); assert.equal(f.advance(1).mode, 'neutral');
});

for (let index = 0; index < 4; index++) test(`little Midori retains authored automatic expression ${index + 1}`, () => {
  const variants = getBuiltinCharacter('builtin-lil').idleExpressions;
  const sample = index / 4 + .01, f = fixture(() => sample, { getIdleExpressions: () => variants });
  const state = f.advance(AUTO_DELAYS_MS[Math.floor(sample * AUTO_DELAYS_MS.length)]);
  assert.equal(state.mode, 'auto-expression'); assert.equal(state.expression, variants[index].intent.expression);
  assert.equal(state.mouthOverride, variants[index].intent.mouthOverride);
  assert.equal(state.expressionUntil - f.now(), 16000);
  assert.equal(f.advance(16000).mode, 'neutral');
});
