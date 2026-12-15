import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createCompanionController } from '../assets/fullbody/engine/milky-companion.js';
import { createPortraitSprings, hairWeight } from '../assets/fullbody/engine/v4-springs.js';
import { createSecondaryDynamics } from '../assets/fullbody/engine/secondary-dynamics.js';
import { portraitLayers } from '../src/avatar/v4-half-mesh.mjs';

const base = new URL('../assets/fullbody/model/built/', import.meta.url);
const read = name => readFileSync(new URL(name, base));
const { semantic } = JSON.parse(read('layers.json'));
const channels = {
  'hair-front-left': 'front', 'hair-outer-left': 'back',
  'hair-back-left': 'back', 'hair-back-right': 'back', 'hair-curl-right': 'back',
  'ribbon-tail': 'ribbon', 'bow-chain': 'back',
};

test('V4 ships its half portrait, preserving the hair, flower, ribbon, chain and body seam', () => {
  const before = structuredClone(semantic);
  const half = portraitLayers(semantic);
  assert.deepEqual(semantic, before);
  assert.deepEqual(half, semantic);
  assert.equal(half.layers.some(row => row.name === 'fullbody'), false);
  assert.equal(half.layers.find(row => row.name === 'body').file, 'semantic/body.png');
  assert.ok(!semantic.layers.some(l => ['upperbody.png', 'fullbody.png'].includes(l.file)));
  assert.deepEqual(semantic.layers.slice(-3).map(l => l.name), ['lily', 'ribbon-tail', 'bow-chain']);
  assert.equal(semantic.layers.find(l => l.name === 'lily').hair, undefined);
  assert.equal(semantic.fullbody, false);
  assert.equal(half.companionMotion.fullbodyIdle, undefined);
  for (const layer of half.layers) {
    const bytes = read(layer.file);
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], layer.textureSize ?? layer.rect.slice(2), layer.name);
    if (channels[layer.name]) {
      const {rootY, tipY} = layer.hair;
      const expected = layer.name === 'bow-chain' ? [462,610] : layer.name === 'ribbon-tail' ? [580,986]
        : layer.name === 'hair-front-left' ? [810,1265] : [810,985];
      assert.deepEqual([rootY, tipY], expected);
    }
  }
  const brow = semantic.diagonal083.rows.find(row => row.target === 'head');
  assert.equal(brow.source, half.layers.find(l => l.name === 'head').file);
  assert.equal(createHash('sha256').update(read(brow.source)).digest('hex'), brow.sourceSha256);
});

function makeNodes() {
  return Object.fromEntries(Object.keys(channels).map(key => [key, Array.from({length:4}, () => [0,0])]));
}

test('both meshes share their two-axis response without applying strength twice', () => {
  const ref = createSecondaryDynamics();
  const views = [false,true].map(halfBody => {
    const controller = createCompanionController({halfBody, random: () => .6});
    controller.setOptions({natural:false});
    return {controller, springs:createPortraitSprings(), nodes:makeNodes()};
  });
  const peak = {front:0,back:0,ribbon:0};
  for (let i=0; i<900; i++) {
    const dt = [1/60,1/30,1/120,1/12,0][i%5], strength = [80,120,160][Math.floor(i/300)];
    for (const {controller,springs,nodes} of views) {
      controller.setMotionStrength(strength);
      controller.point(.93*Math.sin(i*.15),.71*Math.cos(i*.17));
      controller.advance(dt);
      springs.advance(controller.snapshot(),dt);
      springs.apply(nodes);
    }
    const {elapsed, ambient} = views[0].controller.snapshot();
    const expected = ref.update(elapsed,dt,{x:ambient.headX,y:-ambient.headY,strength:strength/100});
    assert.deepEqual(views[0].nodes,views[1].nodes);
    for (const [key,channel] of Object.entries(channels)) {
      const chain = views[0].nodes[key], gain = key === 'bow-chain' ? .44 : 1;
      const {x,y} = expected[channel];
      assert.deepEqual(chain[0],[0,0]);
      assert.deepEqual(chain.at(-1),[x*gain,y*gain]);
      peak[channel] = Math.max(peak[channel], Math.abs(chain.at(-1)[0]));
    }
  }
  assert.deepEqual(peak,{front:14,back:7,ribbon:18});
  views.forEach(v => v.controller.dispose());
});

test('rear hair fades across the original neckline and retains seam weights', () => {
  for (const [x,weight] of [[835,1],[875,.5],[915,0]]) assert.equal(hairWeight('hair-back-left',x,.8),weight*.8);
  for (const [x,weight] of [[1008,0],[1059,.5],[1110,1]]) assert.equal(hairWeight('hair-back-right',x,.8),weight*.8);
  for (const layer of ['cheek-left','cheek-right','hair-front-left','ribbon-tail']) assert.equal(hairWeight(layer,900,.71),.71);
});

test('when paused, hidden or disabled, independent V4 instances keep their own state and leave cheek physics intact', () => {
  const a = createPortraitSprings(), b = createPortraitSprings();
  const nodes = makeNodes(), rest = makeNodes();
  nodes['cheek-left'] = [[1,2],[3,4]];
  const state = {elapsed:0,options:{headFollow:true,follow:true,hair:true},ambient:{headX:0,headY:0},motionStrength:120};
  a.advance(state,0);
  for (let i=1; i<=5; i++) a.advance({...state,elapsed:i*.05,ambient:{headX:.85,headY:.5}},.05);
  a.apply(nodes);
  const hold = structuredClone(nodes);
  assert.notEqual(hold['ribbon-tail'][3][0],0);
  for (const key of ['hidden','paused']) {
    a.advance({...state,elapsed:.31,[key]:true},.06);
    a.apply(nodes);
    assert.deepEqual(nodes,hold);
  }
  b.apply(rest);
  assert.deepEqual(rest,makeNodes());
  a.advance({...state,elapsed:.32,options:{...state.options,headFollow:false}},.07);
  a.apply(nodes);
  assert.deepEqual(nodes,{...rest,'cheek-left':[[1,2],[3,4]]});
  a.advance({...state,elapsed:.33},.01);
  a.advance({...state,elapsed:.35,ambient:{headX:-.9,headY:.6}},.02);
  a.apply(nodes);
  assert.notEqual(nodes['hair-front-left'][3][0],0);
  a.advance({...state,elapsed:.35,motionStrength:0},0);
  a.apply(nodes);
  assert.deepEqual(nodes,{...rest,'cheek-left':[[1,2],[3,4]]});
});
