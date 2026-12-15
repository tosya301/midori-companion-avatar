import { addLipLayer } from '../../../src/avatar/renderer/articulation/paint.mjs';
import { createCloth } from './cloth.js';
import { maskRedIfOpaque } from './image-channels.js';
import { motionWeights, deformPoint, prepareMotion } from './head-body-field.js';
import { createRenderer } from './renderer.js';
import { createCanonicalMouthMorph } from './canonicalMouthMorph.js';
import { createEyeFrameSampler } from './eyeFrameInterpolation.js';
import { createCheekMesh } from './white-cheek-mesh.js';
import { createPhysics } from './physics.js';
import { Motion } from './motion.js';
import { MOTIONS, IDLE_MOTIONS } from './motions.js';
import { createHairDynamics, hairProgress, hairOffset } from './hairDynamics.js';
import { validateAngryManifest, angryBrowOffset, angryLidAmount, angrySurfaceFade } from './angryExpression.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));
const ease = v => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
const windowAt = (v, a, b, c, d) => ease((v - a) / (b - a)) * ease((d - v) / (d - c));
// Same continuous brow/skin/hair field as the accepted SVG expression accents.
// Moving the shared material field avoids independently floating eyebrow art.
const softSmileOffset = (x, y) => -.65 * windowAt(y, 495, 534, 552, 585)
  * (windowAt(x, 770, 802, 886, 918) + windowAt(x, 994, 1023, 1110, 1140));

// Exact SVG thoughtful brow field, shared by head and every expression patch.
const thoughtfulOffset = (x, y) => {
  const brow = windowAt(y, 495, 534, 552, 585);
  const left = brow * windowAt(x, 770, 802, 886, 918);
  const right = brow * windowAt(x, 994, 1023, 1110, 1140);
  return -1.6 * left * (.35 + .65 * ease((x - 800) / 95)) - .45 * right;
};

// Optional semantic PNG format. Native frames contain their own local skin,
// lashes, and fixed occluders; they never use the sample's procedural eye or mouth.
export async function createLayeredAvatar(canvas, options, engine, meta, io) {
  const { rig, isolatedMotion } = options;
  const { asset, loadJson, loadImage, alphaOf, channelOf } = io;
  const { Renderer, buildGrid, compactGrid } = createRenderer(engine, rig);
  const { Physics } = createPhysics(engine, rig);
  const { baseWeights, deformBase } = engine;
  const config = meta.semantic;
  const angryManifest = config.anger ? validateAngryManifest(await loadJson(asset(config.anger))) : null;
  const angryFolder = config.anger?.slice(0, config.anger.lastIndexOf('/') + 1) ?? '';
  for (const def of config.layers) {
    if (def.headWeightBand !== undefined && (!Array.isArray(def.headWeightBand) || def.headWeightBand.length !== 2
      || !def.headWeightBand.every(Number.isFinite) || def.headWeightBand[1] <= def.headWeightBand[0])) {
      throw new Error(`Invalid headWeightBand for ${def.name}`);
    }
  }
  const headFollowAt = (def, y) => def.headWeightBand
    ? 1 - ease((y - def.headWeightBand[0]) / (def.headWeightBand[1] - def.headWeightBand[0])) : 1;
  const R = new Renderer(canvas, { padTop: options.padTop ?? rig.view.padTop, padSide: options.padSide ?? rig.view.padSide });
  R.sceneOffset = config.sceneOffset;
  const companion = config.companionMotion;
  const fullbodyIdle = companion?.fullbodyIdle;
  let clothSway = null;
  let clothLag = 0;
  const [swayX, swayY] = companion?.swayAnchor ?? [0, 0];
  // Use the desktop player's actual regional breath, head and tap attachment.
  // The sway channel drives inertia only; its old isolated torso stays in place.
  const garments = rig.cloth ?? [];
  const garmentLayers = new Map();
  for (const garment of garments) {
    const name = 'cloth_' + garment.name;
    const matches = config.layers.filter(layer => layer.name === name);
    if (matches.length !== 1 || matches[0].owner !== 'body') throw Error('Missing semantic garment ' + name);
    garmentLayers.set(name, { garment, def: matches[0] });
  }
  const drive = {
    baseWeights(x, y) { return motionWeights(x, y, isolatedMotion); },
    deformBase(x, y, weights, pose, physics, out) {
      deformPoint(x, y, weights, pose, isolatedMotion, out, physics);
      const sx = clamp(pose.tapScaleX ?? 1, .98, 1.02);
      const sy = clamp(pose.tapScaleY ?? 1, .98, 1.02);
      // The physical cloth root and the painted shoulder already share the same idle spine rotation.
      out[0] = swayX + (out[0] - swayX) * sx;
      out[1] = swayY + (out[1] - swayY) * sy;
    },
  };
  const cloth = garments.length ? new (createCloth(drive, rig).Cloth)() : null;
  function rotateSway(x, y, degrees, out) {
    const radians = degrees * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
    out[0] = swayX + (x - swayX) * c - (y - swayY) * s;
    out[1] = swayY + (x - swayX) * s + (y - swayY) * c;
    return out;
  }
  // Semantic hair dynamics supplies its own weights. The legacy image is only
  // consumed by the older strand-weight path, which remains supported below.
  const hairMask = config.hairDynamics ? null : channelOf(await loadImage(asset(config.hairMask)), 0);
  const hairAt = (x, y) => hairMask[clamp(Math.round(y), 0, rig.image.height - 1) * rig.image.width + clamp(Math.round(x), 0, rig.image.width - 1)] / 255;
  const patchGeometry = new Map();
  function pinAt(x, y) {
    let weight = 0;
    for (const pin of config.bodyPins ?? []) {
      const [px, py, width, height] = pin.rect;
      const distance = Math.hypot(Math.max(px - x, 0, x - px - width), Math.max(py - y, 0, y - py - height));
      const t = clamp(distance / pin.feather, 0, 1);
      weight = Math.max(weight, 1 - t * t * (3 - 2 * t));
    }
    return weight;
  }
  function makeItem(name, def, img, owner, cell) {
    // Native expression frames share the same rect/alpha footprint and head
    // field. Keep one CPU grid per patch rather than hundreds of identical rigs.
    const garment = garmentLayers.get(name)?.garment;
    if (garment) cell = rig.mesh.clothCell ?? 8;
    const key = `${def.rect.join(',')}:${cell}`;
    const cached = owner === 'patch' && patchGeometry.get(key);
    const mesh = cached ? cached.mesh : compactGrid(buildGrid(def.rect, cell, alphaOf(img), img.width, owner === 'patch' ? undefined : rig.mesh.fine));
    const W = cached ? cached.W : [];
    for (let i = 0; !cached && i < mesh.rest.length; i += 2) {
      const x = mesh.rest[i], y = mesh.rest[i + 1];
      const w = baseWeights(x, y, owner === 'head' && !config.hairDynamics ? hairAt(x, y) : 0);
      w.softSmileDy = config.expressionAccents === false ? 0 : softSmileOffset(x, y);
      w.thoughtfulDy = config.expressionAccents === false ? 0 : thoughtfulOffset(x, y);
      if (companion && (owner === 'body' || companion.continuousSurface === true)) {
        const b = companion.breath;
        const bottom = 1 - ease((y - b.bottomFade[0]) / (b.bottomFade[1] - b.bottomFade[0]));
        // Body underpaint also backs the jaw and neck. Those hidden pixels
        // must remain with the stationary head/neck rather than lift into view.
        const top = ease((y - b.topFade[0]) / (b.topFade[1] - b.topFade[0]));
        w.torsoDx = (x - b.anchor[0]) * b.expansionX * bottom * top;
        w.torsoDy = ((y - b.anchor[1]) * b.expansionY + b.lift) * bottom * top;
        if (fullbodyIdle) {
          w.groundPin = ease((y - fullbodyIdle.footFade[0]) / (fullbodyIdle.footFade[1] - fullbodyIdle.footFade[0]));
          w.clothFollow = windowAt(y, ...fullbodyIdle.clothBand);
        }
      }
      if (def.hair) w.hairProgress = hairProgress(x, y, def.hair, config.hairDynamics?.protectedRects);
      if (owner === 'body') {
        // A continuous torso texture can carry the collar with the head, fading
        // into the breathing torso without introducing a filtered texture seam.
        // Bodies without an authored band retain their existing fixed behavior.
        w.head = w.turn = def.headWeightBand ? headFollowAt(def, y) : 0;
        w.brow = 0; w.jaw = 0;
        w.bunL = 0; w.bunR = 0;
        w.nose = 0; w.mouth = 0; w.eyeA = 0; w.eyeB = 0; w.earL = 0; w.earR = 0;
        w.pin = pinAt(x, y);
      } else {
        w.head = w.turn = owner === 'head' ? headFollowAt(def, y) : 1;
        // The face and attached patches share exactly the same deformation field.
        w.brow = 0; w.jaw = 0;
      }
      if (isolatedMotion) w.isolated = motionWeights(x, y, isolatedMotion);
      W.push(w);
    }
    if (owner === 'patch' && !cached) patchGeometry.set(key, {mesh,W});
    const layer = R.addLayer(name, img, mesh);
    const item = { ...def, name, mesh, W, layer, owner };
    if (garment) cloth.attach(garment.name, mesh);
    return item;
  }
  const permanent = [];
  let angryHead = null;
  const angryBrows = [];
  const backs = [...garmentLayers.values()].filter(item => item.garment.behind).map(item => item.def);
  for (const def of [...backs, ...config.layers.filter(def => def.drawOrder !== 'foreground' && !garmentLayers.has(def.name))]) {
    const item = makeItem(def.name, def, await loadImage(asset(def.file)), def.owner, rig.mesh.baseCell);
    permanent.push(item);
    if (angryManifest && def.name === (angryManifest.cleanHead.sourceLayer ?? 'head')) {
      if (def.owner !== 'head' || def.rect.some((value, i) => value !== angryManifest.cleanHead.rect[i])) {
        throw new Error('Angry clean head must match its original head layer');
      }
      const image = await loadImage(asset(angryFolder + angryManifest.cleanHead.file));
      angryHead = { item, cleanTexture: R.texture(image) };
      item.layer.angryHead = { clean: angryHead.cleanTexture, amount: 0 };
      for (const brow of angryManifest.brows) {
        const image = await loadImage(asset(angryFolder + brow.file));
        const browItem = makeItem(`angry_brow_${brow.eye}`, { ...brow, angryBrow: brow }, image, 'patch', brow.cell ?? 3);
        browItem.layer.visible = false;
        permanent.push(browItem); angryBrows.push(browItem);
      }
    }
  }
  if (angryManifest && !angryHead) throw new Error('Angry expression head layer is missing');
  const cheekSurface = options.modelId === 'milky-white' && options.cheekInteraction === true
    ? permanent.find(item => item.name === 'continuous-art') : null;
  const cheeks = cheekSurface ? createCheekMesh(cheekSurface.mesh) : null;
  const angryEyes = new Map();
  for (const eye of angryManifest?.eyes ?? []) {
    const [mask, protect] = await Promise.all([eye.mask, eye.protect].map(file => loadImage(asset(angryFolder + file))));
    const redTexture = image => R.texture(image, { red: channelOf(image, 0) });
    angryEyes.set(eye.eye, { ...eye, mask: redTexture(mask), protect: redTexture(protect), amount: 0 });
  }
  let eyeInterpolation = null;
  async function framesAt(manifestPath, kind) {
    const manifest = await loadJson(asset(manifestPath));
    if (kind === 'eyes') eyeInterpolation = manifest.interpolation;
    const folder = manifestPath.slice(0, manifestPath.lastIndexOf('/') + 1);
    const native = new Map();
    if (manifest.nativeGaze) {
      for (const eye of manifest.nativeGaze.eyes) {
        const [iris, background] = await Promise.all([eye.iris, eye.background].map(file => loadImage(asset(folder + file))));
        native.set(eye.eye, { iris: R.texture(iris), background: R.texture(background), range: manifest.nativeGaze.rangePixels,
          rangeDown: manifest.nativeGaze.rangeDownPixels ?? manifest.nativeGaze.rangePixels[1] });
      }
    }
    const imgs = await Promise.all(manifest.frames.map(f => loadImage(asset(folder + (native.has(f.eye) ? f.gazeBase : f.file)))));
    const masks = await Promise.all(manifest.frames.map(f => native.has(f.eye) ? loadImage(asset(folder + f.gazeMask)) : null));
    return manifest.frames.map((def, i) => {
      const item = makeItem(`${kind}_${i}`, def, imgs[i], 'patch', rig.mesh.spriteCell);
      if (native.has(def.eye)) {
        // Opaque masks preserve their red samples exactly in R8. Older masks
        // with alpha keep RGBA's browser premultiplication and edge behavior.
        const mask = masks[i];
        const red = maskRedIfOpaque(mask);
        item.layer.nativeGaze = { ...native.get(def.eye), mask: R.texture(mask, { red }), offset: [0, 0] };
        const angryEye = angryEyes.get(def.eye);
        if (kind === 'eyes' && angryEye) {
          if (def.rect.some((value, i) => value !== angryEye.rect[i])) throw new Error('Angry eye mask must match its native eye patch');
          item.layer.nativeGaze.anger = { ...angryEye };
        }
      }
      item.layer.visible = false;
      return item;
    });
  }
  const eyes = await framesAt(config.eyes, 'eyes');
  const lashCurves = [];
  if (options.modelId === 'milky-white' || options.modelId === 'milky-black') {
    const url = new URL('./lash-curves/curves.json', import.meta.url);
    const records = (await loadJson(url))[options.modelId];
    for (const {file, rect} of records) {
      const image = await loadImage(new URL(file, url));
      lashCurves.push({ texture: R.texture(image), rect });
    }
  }
  const mouths = await framesAt(config.mouth, 'mouth');
  let activeSpeechPatch;
  const articulated=await addLipLayer(R,options.modelId,mouths[0].rect,skin=>makeItem('mouth_articulated',{rect:mouths[0].rect},skin,'patch',rig.mesh.spriteCell));
  let mouthMorph = null;
  if (config.mouthMorph) {
    const data = await loadJson(asset(config.mouthMorph));
    const folder = config.mouthMorph.slice(0, config.mouthMorph.lastIndexOf('/') + 1);
    const painter = await createCanonicalMouthMorph(data, file => loadImage(asset(folder + file)));
    painter.render({ natural: 1 });
    const item = makeItem('mouth_canonical_morph', { rect: data.rect }, painter.canvas, 'patch', rig.mesh.spriteCell);
    item.layer.visible = false;
    mouthMorph = { painter, item };
  }
  // A source PNG eye patch can also contain fixed cheek hair. A small, static
  // face underpaint clears only that hair, then its independently moving lock
  // is drawn above the eye patches. Original eye assets remain untouched.
  for (const { garment, def } of garmentLayers.values()) {
    if (!garment.behind) permanent.push(makeItem(def.name, def, await loadImage(asset(def.file)), def.owner, rig.mesh.clothCell ?? 8));
  }
  for (const def of config.layers.filter(def => def.drawOrder === 'foreground' && !garmentLayers.has(def.name))) {
    permanent.push(makeItem(def.name, def, await loadImage(asset(def.file)), def.owner, def.cell ?? rig.mesh.spriteCell));
  }
  const eyesBySide = [0, 1].map(side => eyes.filter(f => f.eye === side));
  const eyeSamplers = eyesBySide.map(frames => createEyeFrameSampler(frames, eyeInterpolation));
  const mouthsByForm = Object.fromEntries(['a', 'i', 'o'].map(form => [form, mouths.filter(f => f.form === form)]));
  const grinFrames = mouths.filter(f => f.form === 'grin');
  const sleepyFrames = mouths.filter(f => f.form === 'sleepy');
  const expressionMouths = [
    ['mouthSmile', grinFrames], ['mouthSleepy', sleepyFrames],
    ['mouthDaze', mouths.filter(f => f.form === 'daze')],
    ['mouthSoftSmile', mouths.filter(f => f.form === 'softSmile')],
    ['mouthThoughtful', mouths.filter(f => f.form === 'thoughtful')],
    ...Object.entries(config.expressionMouths ?? {}).map(([parameter, form]) =>
      [parameter, mouths.filter(f => f.form === form)]),
  ];
  if (eyesBySide.some(frames => !frames.length) || Object.values(mouthsByForm).some(frames => !frames.length)) throw new Error('Incomplete native expression frames');
  // Skip classic springs only when no semantic vertex can consume their
  // output. Rig buns or legacy strand weights keep the original Physics path.
  const needsLegacyPhysics = !config.hairDynamics || [...permanent, ...eyes, ...mouths]
    .some(item => item.W.some(w => w.strands.length || w.bunL || w.bunR));
  const physics = needsLegacyPhysics ? new Physics() : null;
  const hairDefinitions = config.layers.filter(def => def.hair).map(def => ({...def.hair, name: def.name, headWeightBand: def.headWeightBand, anchorX: def.hair.anchorX ?? def.rect[0] + def.rect[2] / 2}));
  const attachmentWeights = new Map(isolatedMotion ? hairDefinitions.map(def =>
    [def.name, motionWeights(def.anchorX, def.rootY, isolatedMotion)]) : []);
  const anchorWeights = new Map(hairDefinitions.map(def => {
    const w = baseWeights(def.anchorX, def.rootY, 0);
    w.head = w.turn = headFollowAt(def, def.rootY); w.brow = w.jaw = 0;
    return [def.name, w];
  }));
  const anchorPoint = [0, 0], stationaryPhysics = { gain: 0, bunL: [0, 0], bunR: [0, 0], strands: [] };
  const hairPhysics = createHairDynamics(hairDefinitions, (def, pose, index) => {
    const frame = isolatedMotion && prepareMotion(pose);
    if (isolatedMotion) deformPoint(def.anchorX, def.rootY, attachmentWeights.get(def.name), pose, isolatedMotion, anchorPoint, frame);
    else deformBase(def.anchorX, def.rootY, anchorWeights.get(def.name), companion ? { ...pose, breath: 0 } : pose, stationaryPhysics, anchorPoint);
    const sway = companion && !isolatedMotion ? clamp(pose.ambientRoll, -.7, .7) : 0;
    if (sway) rotateSway(anchorPoint[0], anchorPoint[1], sway, anchorPoint);
    const amount = (index + 1) / 3;
    const angle = isolatedMotion
      ? frame.horizontal * 1.25 * Math.PI / 180 + frame.parent.roll * attachmentWeights.get(def.name).parent.spine + frame.parent.sway.angle
      : -pose.angleZ / 30 * rig.head.maxRoll + sway * Math.PI / 180;
    const dx = ((def.tipX ?? def.anchorX) - def.anchorX) * amount;
    const dy = (def.tipY - def.rootY) * amount;
    // Translation comes from the attachment. Rotation also moves each section
    // around that attachment; long tips can be on the other side of the pivot.
    return anchorPoint[0] - def.anchorX + dx * (Math.cos(angle) - 1) - dy * Math.sin(angle);
  });
  let swayGain = 1;
  const motion = new Motion(rig.view.gazeCenter ?? [rig.head.cx, rig.head.cy]);
  const listeners = new Set();
  motion.onMotion = id => { for (const fn of listeners) fn(id); };
  let parameters = {}, destroyed = false, raf = 0, last = performance.now();
  let previousForm = 'a';
  let previousHairPose = null;
  const tmp = [0, 0];
  const hairTmp = [0, 0];
  const angryTmp = [0, 0];
  function place(item, P, phys, hair = {}, world = [1, 0]) {
    const { rest, pos } = item.mesh;
    const localPose = companion ? { ...P, breath: 0 } : P;
    const isolatedFrame = isolatedMotion ? prepareMotion(P) : null;
    for (let i = 0; i < item.W.length; i++) {
      const nodes = hair[item.name];
      if (nodes) hairOffset(item.W[i].hairProgress, nodes, hairTmp);
      else hairTmp.fill(0);
      const x = rest[i * 2], y = rest[i * 2 + 1], w = item.W[i];
      if (isolatedMotion) {
        deformPoint(x, y, w.isolated, P, isolatedMotion, tmp, isolatedFrame);
        pos[i * 2] = tmp[0] + hairTmp[0]; pos[i * 2 + 1] = tmp[1] + hairTmp[1];
      } else {
        if (item.owner === 'fixed') { tmp[0] = x; tmp[1] = y; }
        else {
          const accentY = w.softSmileDy * clamp(P.expressionSoftSmile, 0, 1) + w.thoughtfulDy * clamp(P.expressionThoughtful, 0, 1);
          if (item.angryBrow) angryBrowOffset(x, item.angryBrow, P.expressionAngry, angryTmp);
          else angryTmp.fill(0);
          deformBase(x + angryTmp[0], y + accentY + angryTmp[1], w, localPose, phys, tmp);
          if (companion && (item.owner === 'body' || companion.continuousSurface === true)) {
            const breath = clamp(P.breath, 0, 1.1);
            tmp[0] += w.torsoDx * breath; tmp[1] += w.torsoDy * breath;
          }
          const pin = w.pin ?? 0;
          tmp[0] += (x - tmp[0]) * pin; tmp[1] += (y - tmp[1]) * pin;
        }
        // A single rigid world transform carries all layers, including the fixed
        // collar. It cannot stretch its outline or expose duplicate collar art.
        const dx = tmp[0] - swayX, dy = tmp[1] - swayY;
        pos[i * 2] = swayX + dx * world[0] - dy * world[1] + hairTmp[0];
        pos[i * 2 + 1] = swayY + dx * world[1] + dy * world[0] + hairTmp[1];
      }
      // Tap feedback is one coherent, bottom-anchored surface transform.
      // Apply it after either motion path so head/body isolation cannot skip it.
      if (companion) {
        const sx = P.tapScaleX === undefined ? 1 : clamp(P.tapScaleX, .98, 1.02);
        const sy = P.tapScaleY === undefined ? 1 : clamp(P.tapScaleY, .98, 1.02);
        pos[i * 2] = swayX + (pos[i * 2] - swayX) * sx;
        pos[i * 2 + 1] = swayY + (pos[i * 2 + 1] - swayY) * sy;
      }
      if (fullbodyIdle && item.owner === 'body') {
        // Subtle cloth lag ends above the ankles. Shoes remain planted during
        // both idle sway and tap feedback; the head/collar field is unchanged.
        pos[i * 2] += clothLag * w.clothFollow;
        pos[i * 2] += (x - pos[i * 2]) * w.groundPin;
        pos[i * 2 + 1] += (y - pos[i * 2 + 1]) * w.groundPin;
      }
    }
    // The face establishes the safe deformation gain. Visible eye and mouth
    // patches are placed later in this frame and sample the same material field.
    if (cheeks?.isMoving() && (item === cheekSurface || item.owner === 'patch')) cheeks.deform(item.mesh);
  }
  function nearest(frames, open, smile = 0) {
    let best = frames[0], error = Infinity;
    for (const frame of frames) {
      const d = Math.abs(frame.openness - open) + Math.abs((frame.smile ?? 0) - smile) * 1.5;
      if (d < error) { best = frame; error = d; }
    }
    return best;
  }
  function tick(dt, draw = true, fraction = 1) {
    const P = { ...motion.update(dt), ...parameters };
    if (fullbodyIdle) {
      const roll = clamp(P.ambientRoll, -.7, .7);
      if (clothSway === null) clothSway = roll;
      if (dt > 0) clothSway += (roll - clothSway) * (1 - Math.exp(-dt / fullbodyIdle.lagSeconds));
      clothLag = clamp((clothSway - roll) * fullbodyIdle.lagPixelsPerDegree, -fullbodyIdle.maxLagPixels, fullbodyIdle.maxLagPixels);
    }
    if (motion.lipOpen !== null) { P.mouthOpen = motion.P.mouthOpen; P.mouthForm = motion.P.mouthForm; P.mouthMorphActive = 0; }
    // The source is frontal. This release deliberately limits the safe view range.
    for (const k of ['angleX', 'angleY', 'angleZ']) P[k] = clamp(P[k], -30, 30);
    for (const k of ['bodyAngleX', 'bodyAngleZ']) P[k] = clamp(P[k], -10, 10);
    P.mouthOpen = clamp(P.mouthOpen, 0, 1);
    const phys = physics ? physics.step(P, dt) : stationaryPhysics;
    if (cloth) cloth.step(P, dt, prepareMotion(P));
    const hairPose = {...P};
    if (previousHairPose && dt > 0 && fraction < 1) {
      for (const key of ['angleX','angleY','angleZ','bodyAngleX','bodyAngleZ','breath','ambientRoll']) {
        hairPose[key] = previousHairPose[key] + (P[key] - previousHairPose[key]) * fraction;
      }
    }
    const hair = hairPhysics.step(hairPose, dt, swayGain);
    if ((!previousHairPose || dt > 0) && draw) previousHairPose = {...P};
    if (!draw) return;
    const sway = companion ? clamp(P.ambientRoll, -.7, .7) * Math.PI / 180 : 0;
    const world = [Math.cos(sway), Math.sin(sway)];
    const angry = clamp(P.expressionAngry, 0, 1);
    const angrySurface = angrySurfaceFade(angry);
    if (angryHead) angryHead.item.layer.angryHead.amount = angrySurface;
    for (const brow of angryBrows) {
      brow.layer.visible = angry > 0;
      brow.layer.alpha = angrySurface;
    }
    for (const item of permanent) place(item, P, phys, hair, world);
    if (cloth) cloth.applyToDeformedSurface();
    for (const item of eyes) item.layer.visible = false;
    for (const item of mouths) item.layer.visible = false;
    if (mouthMorph) mouthMorph.item.layer.visible = false;
    for (let side = 0; side < 2; side++) {
      const open = clamp(side === 0 ? P.eyeROpen : P.eyeLOpen, 0, 1);
      const smile = clamp(side === 0 ? P.eyeSmile : P.eyeSmileL ?? P.eyeSmile, 0, 1);
      const sampled = eyeSamplers[side]?.(open, smile);
      const candidate = sampled?.lower ?? nearest(eyesBySide[side], open, smile);
      const gx = clamp(P.gazeX, -1, 1), gy = clamp(-P.gazeY, -1, 1);
      let eye = candidate;
      if (eye.layer.nativeGaze) {
        const native = eye.layer.nativeGaze;
        native.closedCurve = open === 0 && smile > 0 && smile < 1 ? lashCurves[side] : null;
        native.curveAmount = smile;
        native.curveReference = candidate.smile ?? 0;
        native.blend = sampled && sampled.amount > 0 ? {
          base: sampled.upper.layer.tex, mask: sampled.upper.layer.nativeGaze.mask, amount: sampled.amount,
        } : null;
        native.offset = [gx * native.range[0], gy * (gy > 0 ? native.rangeDown : native.range[1])];
        if (native.anger) native.anger.amount = angryLidAmount(angry, sampled?.openness ?? candidate.openness, candidate.smile ?? 0);
      } else {
        // Older frame-only manifests remain readable, but never crossfade
        // separate pupil positions: that produces double irises and blur.
        const frames = eyesBySide[side].filter(f => f.openness === candidate.openness && (f.smile ?? 0) === smile);
        eye = frames.reduce((best, frame) => Math.hypot((frame.gazeX ?? 0)-gx, (frame.gazeY ?? 0)-gy) < Math.hypot((best.gazeX ?? 0)-gx, (best.gazeY ?? 0)-gy) ? frame : best, candidate);
      }
      eye.layer.visible = true; eye.layer.alpha = 1;
      place(eye, P, phys, {}, world);
    }
    // Hysteresis keeps adjacent phonemes from chattering at a form boundary.
    const pad = .06;
    if (P.mouthForm < -.42 - (previousForm === 'i' ? -pad : pad)) previousForm = 'i';
    else if (P.mouthForm > .42 + (previousForm === 'o' ? -pad : pad)) previousForm = 'o';
    else if (P.mouthForm > -.36 && P.mouthForm < .36) previousForm = 'a';
    const activeExpression = P.mouthOpen <= .001 ? expressionMouths
      .map(([parameter, frames]) => ({ frames, amount: clamp(P[parameter], 0, 1) }))
      .filter(item => item.frames.length && item.amount > .001)
      .sort((a, b) => b.amount - a.amount)[0] : null;
    const mouth = activeExpression ? nearest(activeExpression.frames, activeExpression.amount) : nearest(mouthsByForm[previousForm], P.mouthOpen);
    const morphWeights = Object.fromEntries(Object.entries(P).filter(([key, value]) => key.startsWith('mouthMorph_') && value > 1e-10).map(([key, value]) => [key.slice('mouthMorph_'.length), value]));
    const morphing = mouthMorph && P.mouthMorphActive > 0 && Object.keys(morphWeights).length > 1;
    const activeLip=activeSpeechPatch=articulated();
    if (activeLip) place(activeLip, P, phys, {}, world);
    else if (morphing) {
      const { painter, item } = mouthMorph;
      if (painter.render(morphWeights)) R.updateTexture(item.layer.tex, painter.canvas);
      item.layer.visible = true;
      place(item, P, phys, {}, world);
    } else {
      mouth.layer.visible = !!activeExpression || P.mouthOpen > .001;
      if (mouth.layer.visible) place(mouth, P, phys, {}, world);
    }
    R.draw({ eyes: [1,0,0,0,1,0,0,0], mouthOpen: 0, mouthForm: 0, cheek: 0, showMesh: false, originalAlpha: 0, joints: [] });
  }
  function frame(now) { if (destroyed) return; tick(Math.min(.05, (now - last) / 1000)); last = now; raf = requestAnimationFrame(frame); }
  if (!options.manual) raf = requestAnimationFrame(frame);
  return {
    supportsMouthMorph: mouthMorph !== null,
    cheeks: cheeks && {
      ...cheeks,
      toImage(x, y) {
        if (!R.pxOff || !(R.pxScale > 0)) return null;
        if (Array.isArray(x)) [x, y] = x;
        return [(x - R.pxOff[0]) / R.pxScale - (R.sceneOffset?.[0] ?? 0),
          (y - R.pxOff[1]) / R.pxScale - (R.sceneOffset?.[1] ?? 0)];
      },
      toBuffer(x, y) {
        if (!R.pxOff || !(R.pxScale > 0)) return null;
        if (Array.isArray(x)) [x, y] = x;
        return [(x + (R.sceneOffset?.[0] ?? 0)) * R.pxScale + R.pxOff[0],
          (y + (R.sceneOffset?.[1] ?? 0)) * R.pxScale + R.pxOff[1]];
      },
    },
    motions: [...Object.entries(MOTIONS).map(([id,m]) => ({id,label:m.label,idle:false})), ...Object.entries(IDLE_MOTIONS).map(([id,m]) => ({id,label:m.label,idle:true}))],
    setParameters(values) { parameters = { ...values }; },
    setVoiceLevel(v) { motion.setVoiceLevel(v); },
    setSpeaking(on) { motion.setSpeaking(on); },
    setEmotion(tag, opts) { motion.setEmotion(tag, opts); },
    setTalkGain(g) { motion.talkGain = Math.max(0, Number(g) || 0); },
    play(id) { if (motion.hasMotion(id)) motion.playMotion(id); },
    speakKana(text, opts) { motion.speakKana(String(text ?? ''), opts); },
    holdMouth(vowel) { motion.holdMouth(vowel); },
    stopLipSync() { motion.stopLipSync(); },
    getLipSyncState() { return motion.getLipSyncState(); },
    setAutoIdle(on) { motion.autoIdle = !!on; },
    setAutoMotion(on) { motion.autoMotion = !!on; },
    setSwayGain(g) { swayGain = clamp(g, 0, 2); if (physics) physics.gain = swayGain; if (cloth) cloth.gain = swayGain; },
    getHairState() { return hairPhysics.snapshot(); },
    inspectMeshes() {
      if (!options.diagnostics) throw new Error("Diagnostics were not enabled");
      return [...permanent, ...eyes.filter(i => i.layer.visible), ...mouths.filter(i => i.layer.visible), ...(mouthMorph?.item.layer.visible ? [mouthMorph.item] : []), ...(activeSpeechPatch?.layer.visible ? [activeSpeechPatch] : [])].map(i => ({name:i.name, rect:i.rect, rest:Array.from(i.mesh.rest), pos:Array.from(i.mesh.pos), tris:Array.from(i.mesh.tris), weights:i.W.map(w=>w.isolated ?? {head:w.head})}));
    },
    setView(view) { R.view = view; },
    onMotion(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    advance(sec, fps = 60) { if (destroyed) return; if (!sec) tick(0); else { const steps=Math.round(sec*fps); for (let i=0;i<steps;i++) tick(1/fps, i===steps-1, (i+1)/steps); } },
    destroy() { if (destroyed) return; destroyed = true; cancelAnimationFrame(raf); listeners.clear(); R.destroy(); },
  };
}
