import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { characterControllerOptions, meshEngineUrl } from '../src/avatar/new-mesh-player.mjs';

const eyes = [['eyeROpen', 'eyeSmile'], ['eyeLOpen', 'eyeSmileL']];
const level = open => Math.round(32 * open);

async function fixture(t, model) {
  const { createCompanionController } = await import(meshEngineUrl(model));
  const profile = JSON.parse(readFileSync(new URL('../assets/mesh-characters/' + model + '/character.json', import.meta.url)));
  const c = createCompanionController({ ...characterControllerOptions(profile, model), random: () => .5 });
  c.setOptions({ natural: false, idle: true });
  c.setExpression('natural');
  t.after(() => c.dispose());
  function run(count) {
    let before = c.snapshot().parameters;
    return Array.from({ length: count }, () => {
      const pose = c.advance(1 / 60);
      for (const [key, family] of eyes) {
        if (pose[family] !== before[family]) assert.equal(level(pose[key]), 32, 'bank changed with a hidden lid');
        assert.ok(Math.abs(level(pose[key]) - level(before[key])) <= 11, 'one paint cannot jump between endpoints');
        assert.equal(c.snapshot().parameters[key], pose[key]);
      }
      before = pose;
      return pose;
    });
  }
  return { c, run };
}

for (const id of ['lil', 'lil-casual', 'lil-maid']) {
  test(id + ': scheduled blink follows its original clock and only borrows fast frames locally', async t => {
    const { c, run } = await fixture(t, id);
    run(120);
    assert.equal(c.needsEyeFrames(), false);
    run(5);
    assert.equal(c.needsEyeFrames(), true);
    const samples = run(20);
    assert.equal(level(samples[0].eyeROpen), 32);
    assert.equal(level(samples[6].eyeROpen), 0);
    assert.equal(level(samples.at(-1).eyeROpen), 32);
    assert.equal(c.needsEyeFrames(), false);
    assert.ok(samples.every(p => p.eyeSmile === 0 && p.eyeSmileL === 0));
  });

  for (const [side, wink, other] of [['left', 'eyeROpen', 'eyeLOpen'], ['right', 'eyeLOpen', 'eyeROpen']]) {
    test(id + ': ' + side + ' wink starts from a closed automatic blink and retains its deadline', async t => {
      const { c, run } = await fixture(t, id);
      c.setExpression('cat');
      run(132); // 2.200 s, inside the 35 ms closed hold.
      assert.equal(c.snapshot().parameters[wink], 0);
      c.playWink(side);
      const entry = run(12);
      assert.ok(entry[0][wink] < .05 && entry[0][other] < .05);
      assert.ok(entry.every((p, i) => !i || p[wink] >= entry[i - 1][wink]));
      assert.equal(level(entry.at(-1)[wink]), 32);
      assert.ok(c.needsEyeFrames());
      const held = run(25).at(-1);
      assert.equal(level(held[wink]), 0);
      assert.equal(level(held[other]), 32);
      assert.equal(held.mouthCat, 1);
      run(63);
      assert.ok(c.snapshot().winking);
      run(2);
      assert.equal(c.snapshot().winking, false);
      assert.equal(c.needsEyeFrames(), false);
    });
  }

  test(id + ': enter and leave a closed smile through the common full-open sample', async t => {
    const { c, run } = await fixture(t, id);
    run(132);
    c.setExpression('happy');
    const entry = run(39);
    assert.ok(entry[0].eyeROpen < .05);
    assert.equal(entry.at(-1).eyeSmile, 1);
    assert.equal(level(entry.at(-1).eyeROpen), 0);
    c.setExpression('natural');
    const exit = run(40);
    assert.equal(exit[0].eyeSmile, 1);
    assert.equal(exit.at(-1).eyeSmile, 0);
    assert.equal(level(exit.at(-1).eyeROpen), 32);
    assert.equal(c.needsEyeFrames(), false);
  });

  test(id + ': rapid overrides preserve the drawn eye and release the fast clock', async t => {
    const { c, run } = await fixture(t, id);
    c.setExpression('happy');
    run(40);
    c.playWink('left');
    run(34);
    c.playWink('right');
    run(20);
    c.setExpression('cat');
    run(3);
    c.setExpression('happy');
    run(4);
    c.setExpression('natural');
    run(60);
    assert.equal(c.needsEyeFrames(), false);
    assert.equal(c.snapshot().parameters.eyeROpen, 1);
  });

  test(id + ': a wink ending during a scheduled blink cannot expose a mid-blink jump', async t => {
    const { c, run } = await fixture(t, id);
    run(31);
    c.playWink('left'); // 0.517 + 1.680 falls in the automatic closed hold.
    run(140);
    assert.equal(c.needsEyeFrames(), false);
    assert.equal(c.snapshot().parameters.eyeLOpen, 1);
  });
}
