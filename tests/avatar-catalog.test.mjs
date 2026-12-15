import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { AVATAR_CATALOG, getAvatar, expressionIntent } from '../src/avatar/catalog.mjs';
import { characterControllerOptions, meshEngineUrl } from '../src/avatar/new-mesh-player.mjs';
import { getBuiltinCharacter } from '../src/avatar/builtin-characters.mjs';

test('the animated-only portrait choices keep their order and complete controller profiles', () => {
  assert.deepEqual(AVATAR_CATALOG.map(item => item.id), ['green', 'white', 'black', 'swim', 'lil', 'lil-maid', 'lil-casual']);
  assert.deepEqual(getAvatar('lil-maid').accessories, ['glasses']);
  assert.ok(getAvatar('green').expressions.includes('confused'));
  assert.equal(getAvatar('green').builtinView, 'half');
  assert.equal(getAvatar('green').fullView, undefined);
  assert.deepEqual(getBuiltinCharacter('default').views, ['half']);
  for (const removed of ['classic', 'off', 'green-full']) assert.equal(getAvatar(removed), null);
  assert.equal(getAvatar('../../bad'), null);
  for (const item of AVATAR_CATALOG) {
    assert.equal(item.renderer, 'mesh');
    const character = getBuiltinCharacter(item.sourceId);
    if (item.sourceId === 'default') continue;
    assert.ok(existsSync(meshEngineUrl(character.modelId)), item.id + ' engine');
    const profile = JSON.parse(readFileSync(new URL(`../assets/mesh-characters/${character.modelId}/character.json`, import.meta.url)));
    const options = characterControllerOptions(profile, character.modelId);
    for (const expression of item.expressions.filter(value => !value.startsWith('wink'))) {
      assert.ok(options.availableExpressions.includes(character.expressionMap[expression]), item.id + ': ' + expression);
    }
  }
});

test('wink and surprise are timed overlays with the current expression as their return target', () => {
  const wink = expressionIntent('winkRight', 'softSmile', 1000);
  assert.equal(wink.expression, 'softSmile'); assert.equal(wink.side, 'right'); assert.equal(wink.actionUntil, 2320);
  const surprise = expressionIntent('surprise', 'cat', 2000);
  assert.equal(surprise.expression, 'cat'); assert.equal(surprise.action, 'surprise'); assert.equal(surprise.actionUntil, 2900);
  assert.deepEqual(expressionIntent('smile'), { expression: 'smile', action: null, mouthOverride: null });
});
