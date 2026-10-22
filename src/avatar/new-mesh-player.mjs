import { createAttention } from '../../assets/characters/v4/motion/attention.mjs';
import { normalizeMotion, resolveVisualPreview } from './expression-controls.mjs';
import { getBuiltinCharacter, meshEngineDirectory } from './builtin-characters.mjs';
import { createPresenceState } from './presence-state.mjs';
import { createFrameCadence } from './frame-cadence.mjs';
import { SISTER_FRAMES } from './sister-frame.mjs';

const VISEMES = { rest: [0, 0], small: [.3, 0], half: [.62, 0], open: [1, 0],
  round: [.65, 1], spread: [.65, -1] };
const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));
// Settled breath, sway and hair render at 12 fps. The engines integrate them in
// fixed 1/120 s and 1/240 s substeps, so fewer draws sample the same curves.
// Input, expressions, winks, taps, automatic blinks, replies and speech keep
// 30 fps, the same rule as the SVG half-body player.
const ACTIVE_FPS = 30, IDLE_FPS = 12, WAKE_MS = 12000;
const runtimeKey = value => JSON.stringify([value?.replying, value?.speechPending, value?.speechPlaying,
  value?.presentation?.phase, value?.voiceChat?.phase]);

// Mirrors the engines' blink clock in controller seconds. `before` spans one
// idle interval plus one 30 fps frame, so the closing stroke is already full rate.
export function meshBlinkNear(elapsed, blink, before = .12, after = .05) {
  const period = blink?.period ?? 5.9;
  if (!Number.isFinite(elapsed) || !Number.isFinite(period) || period <= 0) return false;
  const length = blink?.onsets ? (blink.close ?? .09) + (blink.hold ?? .035) + (blink.open ?? .155) : .34;
  const phase = (elapsed % period + period) % period;
  return (blink?.onsets ?? [blink?.onset ?? 4.75]).some(onset => [-period, 0, period]
    .some(shift => phase >= onset + shift - before && phase <= onset + shift + length + after));
}

export function meshEngineUrl(modelId) {
  return new URL(`../../assets/mesh-characters/${meshEngineDirectory(modelId)}/milky-companion.js`, import.meta.url);
}

export function meshViewport(rig) {
  const { width, height } = rig?.image || {};
  if (![width, height].every(value => Number.isFinite(value) && value > 0)) throw new Error('Mesh 原画尺寸无效');
  return { x: 0, y: 0, width, height };
}

export function meshControlsAnchor(modelId, viewport) {
  // These portraits have wide transparent margins. Follow the outer headwear
  // instead of the image edge; the host still applies its compact-size inset.
  if (SISTER_FRAMES[modelId]) return [...SISTER_FRAMES[modelId].controlsAnchor];
  return [viewport.width * .94, 0];
}

export function meshGazeTarget(cursor, box, viewport, origin) {
  if (![cursor.x, cursor.y, box.left, box.top, box.width, box.height].every(Number.isFinite)
      || box.width <= 0 || box.height <= 0) return null;
  const scale = Math.min(box.width / viewport.width, box.height / viewport.height);
  const center = { x: box.left + (box.width - viewport.width * scale) / 2 + origin[0] * scale,
    y: box.top + box.height - viewport.height * scale + origin[1] * scale };
  const screen = cursor.gazeBounds;
  const valid = screen && [screen.x, screen.y, screen.width, screen.height].every(Number.isFinite)
    && screen.width > 0 && screen.height > 0;
  const axis = (value, middle, low, high, minimum) => {
    const distance = value - middle;
    const span = valid ? Math.max(minimum, distance < 0 ? middle - low : high - middle) : minimum;
    return Math.max(-1, Math.min(1, distance / span));
  };
  const minimum = viewport.width * scale / 2;
  // The host uses screen-down Y; point() converts once to the controller's up Y.
  return { x: axis(cursor.x, center.x, screen?.x, screen ? screen.x + screen.width : 0, minimum),
    y: axis(cursor.y, center.y, screen?.y, screen ? screen.y + screen.height : 0, minimum) };
}

export function characterControllerOptions(profile, modelId) {
  if (profile?.id !== modelId || !Array.isArray(profile.expressions) || !profile.expressions.length) throw new Error('Mesh 角色配置不匹配');
  const poses = {};
  for (const { id, pose } of profile.expressions) {
    if (typeof id !== 'string' || !pose || typeof pose !== 'object' || Array.isArray(pose)
        || !Object.values(pose).every(Number.isFinite) || Object.hasOwn(poses, id)) throw new Error('Mesh 表情配置无效');
    poses[id] = { ...pose };
  }
  if (!Object.hasOwn(poses, 'natural')) throw new Error('Mesh 缺少自然表情');
  if (profile.thinkingExpression !== undefined
      && (typeof profile.thinkingExpression !== 'string' || !Object.hasOwn(poses, profile.thinkingExpression))) {
    throw new Error('Mesh 思考表情配置无效');
  }
  if (profile.endpointEyeFamilies !== undefined && typeof profile.endpointEyeFamilies !== 'boolean') {
    throw new Error('Mesh 睁眼端点配置无效');
  }
  // Winks are an eye overlay. Never pass an old bundled winkMouth override.
  return { expressionPoses: poses, availableExpressions: Object.keys(poses),
    blink: profile.blink, speechReleaseSeconds: profile.speechReleaseSeconds,
    ...(profile.endpointEyeFamilies !== undefined ? { endpointEyeFamilies: profile.endpointEyeFamilies } : {}),
    ...(profile.thinkingExpression !== undefined ? { thinkingExpression: profile.thinkingExpression } : {}) };
}

export async function createNewMeshPlayer({ canvas, sourceId, createCompanion, modelRig, modelCharacter, readAudio } = {}) {
  const character = getBuiltinCharacter(sourceId);
  if (character?.mode !== 'mesh') throw new Error('未知的内置 Mesh 角色');
  const model = new URL(`../../assets/mesh-characters/${character.modelId}/`, import.meta.url);
  async function load(name) {
    const response = await fetch(new URL(name, model));
    if (!response.ok) throw new Error(`角色配置载入失败：${name}`);
    return response.json();
  }
  const [rig, profile] = await Promise.all([modelRig || load('rig.json'), modelCharacter || load('character.json')]);
  const viewport = meshViewport(rig), controllerOptions = characterControllerOptions(profile, character.modelId);
  const create = createCompanion || (await import(meshEngineUrl(character.modelId).href)).createMilkyCompanion;
  const pet = await create(canvas, { rig, assetsBase: new URL('built/', model).href,
    padTop: 0, padSide: 0, characterController: controllerOptions });
  const c = pet.controller;
  if (typeof c?.setMotionStrength !== 'function') { pet.dispose(); throw new Error('Mesh 引擎缺少动作幅度接口'); }
  const presence = createPresenceState(), cadence = createFrameCadence();
  const attention = createAttention();
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const available = new Set(controllerOptions.availableExpressions);
  const suppliedGaze = rig.view?.gazeCenter;
  const gazeOrigin = Array.isArray(suppliedGaze) && suppliedGaze.length === 2 && suppliedGaze.every(Number.isFinite)
    ? suppliedGaze : [(rig.face?.eyeA?.cx + rig.face?.eyeB?.cx) / 2 || viewport.width / 2,
      (rig.face?.eyeA?.cy + rig.face?.eyeB?.cy) / 2 || viewport.height * .38];
  let runtime = {}, voice = null, intent = {}, preview = null, motion = normalizeMotion();
  let hostHidden = false, dragging = false, playing = false, disposed = false, frame = 0, time = 0, selected = 'natural', action = null, snapshot = null;
  let sample = { level: 0, form: 0, at: -Infinity }, hovered = false, speechActive = false;
  let interactiveUntil = WAKE_MS, renderedAt = 0, presenceMode = 'idle', animated = false;
  let renderCount = 0, targetFps = ACTIVE_FPS;
  const wake = () => { interactiveUntil = time + WAKE_MS; };
  const isHidden = () => document.hidden || hostHidden;
  const mouth = {
    poseNames: Object.keys(VISEMES),
    setLevel(level) { sample = { level: clamp(level), form: 0, at: performance.now() }; },
    setPose(name) {
      if (!Object.hasOwn(VISEMES, name)) throw new Error('Unknown speech pose: ' + name);
      const [level, form] = VISEMES[name]; sample = { level, form, at: performance.now() };
    },
    stop() { sample = { level: 0, form: 0, at: -Infinity }; },
    dispose() { this.stop(); },
  };
  function applyMotion() {
    const enabled = !media.matches, head = enabled && motion.head, gaze = enabled && motion.gaze;
    c.setOptions({ natural: false, idle: enabled, sway: enabled && motion.sway, breath: enabled && motion.breath,
      follow: head || gaze, headFollow: head, gazeFollow: gaze, tap: enabled && motion.tap, hair: enabled });
    c.setMotionStrength(enabled ? motion.strength : 0);
  }
  function writeSpeech(value) {
    if (value.active) { speechActive = true; c.setSpeech(value); }
    else if (speechActive) { speechActive = false; c.setSpeech({ active: false }); }
  }
  function render(deltaMs = 0) {
    const measured = readAudio?.();
    if (measured) { playing = Boolean(measured.playing); if (playing) mouth.setLevel(measured.level); else mouth.stop(); }
    const current = presence.update(runtime, time, { playing, voice });
    const audio = playing && performance.now() - sample.at <= 250 ? sample : { level: 0, form: 0 };
    const visual = resolveVisualPreview(preview, { intent, presence: current, audio });
    const next = visual.intent || {};
    // An overlay carries the saved base expression even when its selection and
    // the wink arrive before one frame. Ordinary winks keep the current mouth.
    const eyeOverlay = preview?.eyeOverlay === true && visual.preview === preview.key;
    if (next.action !== 'wink' || eyeOverlay) {
      const hostExpression = next.action === 'surprise' ? 'surprise'
        : next.mouthOverride === 'smileReference' ? 'grin' : next.mouthOverride === 'round' ? 'daze'
        : next.expression || 'neutral';
      const mapped = character.expressionMap[hostExpression];
      const value = available.has(mapped) ? mapped : 'natural';
      if (value !== selected) { selected = value; c.setExpression(value); wake(); }
    }
    const actionId = next.action === 'wink' ? next.actionId : null;
    if (actionId != null && actionId !== action && !isHidden()) { c.playWink(next.side === 'right' ? 'right' : 'left'); wake(); }
    action = actionId;
    const behavior = visual.behavior === 'thinking' || visual.behavior === 'listening' ? visual.behavior : 'idle';
    if (behavior !== presenceMode) { presenceMode = behavior; wake(); }
    c.setPresence(behavior);
    animated = visual.behavior === 'speaking';
    // Host expressions disable the engine's natural scheduler. Keep gaze on
    // the same hold-and-return controller as the SVG half-body instead.
    const mode = visual.behavior === 'idle' && next.expression === 'sleepy' ? 'sleepy' : visual.behavior;
    const look = attention.update(time / 1000, Math.min(deltaMs / 1000, .05), { mode });
    if (!isHidden()) c.point(media.matches ? 0 : look.x, media.matches ? 0 : -look.y);
    writeSpeech({ active: !isHidden() && visual.behavior === 'speaking', level: visual.audio?.level || 0, form: visual.audio?.form || 0 });
    snapshot = { ...pet.render(deltaMs / 1000), characterMode: 'mesh', modelId: character.modelId,
      sourceId, motionRevision: 'mesh-character-1', preview: visual.preview,
      speech: { source: visual.preview === 'speaking' ? 'silent-preview' : 'desktop-audio', active: playing, level: audio.level }, viewport, hovered, attention: look,
      scheduler: { renderCount: ++renderCount, targetFps, hidden: isHidden() } };
    renderedAt = performance.now();
  }
  function fullRate(now) {
    return time < interactiveUntil || playing || speechActive || dragging || animated
      || runtime.replying === true || runtime.speechPlaying === true || snapshot?.talking === true || snapshot?.winking === true || snapshot?.tap?.active === true
      || meshBlinkNear((snapshot?.elapsed ?? 0) + Math.max(0, now - renderedAt) / 1000, controllerOptions.blink);
  }
  function tick(now) {
    if (disposed || isHidden()) { frame = 0; cadence.reset(); return; }
    targetFps = fullRate(now) ? ACTIVE_FPS : IDLE_FPS;
    const delta = cadence.tick(now, targetFps);
    if (delta !== null) { time += delta; render(delta); }
    frame = requestAnimationFrame(tick);
  }
  function visibility() {
    cancelAnimationFrame(frame); frame = 0; cadence.reset(); c.setHidden(isHidden());
    if (isHidden()) { mouth.stop(); speechActive = false; attention.leave(time / 1000); c.leave(); }
    else if (!disposed) { render(); frame = requestAnimationFrame(tick); }
  }
  const motionChange = () => { wake(); applyMotion(); if (!isHidden()) render(); };
  document.addEventListener('visibilitychange', visibility); media.addEventListener('change', motionChange);
  try {
    applyMotion(); c.setHidden(isHidden()); render(); if (!isHidden()) frame = requestAnimationFrame(tick);
  } catch (error) {
    document.removeEventListener('visibilitychange', visibility); media.removeEventListener('change', motionChange); pet.dispose(); throw error;
  }
  const pixel = new Uint8Array(4), gl = canvas.getContext('webgl2');
  return {
    mouth, viewport, controlsAnchor: meshControlsAnchor(character.modelId, viewport), bubbleAnchor: [gazeOrigin[0], 0],
    apply(next) { if (JSON.stringify(intent) !== JSON.stringify(next)) wake(); intent = { ...next }; }, setRuntime(next) { if (runtimeKey(runtime) !== runtimeKey(next)) wake(); runtime = next || {}; },
    setDragging(active) { dragging = Boolean(active); wake(); c.setDragging(dragging); if (dragging) { attention.leave(time / 1000); c.leave(); } },
    setHidden(hidden) { const next = Boolean(hidden); if (next === hostHidden) return; hostHidden = next; visibility(); },
    setMotion(next) { const value = normalizeMotion(next); if (JSON.stringify(value) !== JSON.stringify(motion)) wake(); motion = value; applyMotion(); },
    setPreview(next) { if (JSON.stringify(preview) !== JSON.stringify(next || null)) wake(); preview = next || null; }, setVoice(next) { if (JSON.stringify(voice) !== JSON.stringify(next || null)) wake(); voice = next || null; },
    setSpeaking(active) { wake(); playing = Boolean(active); if (!playing) { mouth.stop(); writeSpeech({ active: false }); } },
    point(x, y) { if (!isHidden() && !dragging && !media.matches) { wake(); attention.point(x, y, time / 1000); } },
    gazeTarget(cursor, box) { return meshGazeTarget(cursor, box, viewport, gazeOrigin); },
    leave() { wake(); attention.leave(time / 1000); c.leave(); }, hover(active) { hovered = Boolean(active); c.hover?.(hovered); },
    pet() { if (!isHidden() && !media.matches) { wake(); c.pet(); } },
    hitTest(x, y) {
      const box = canvas.getBoundingClientRect();
      if (isHidden() || !gl || canvas.width <= 0 || canvas.height <= 0 || ![x, y].every(Number.isFinite) || x < box.left || y < box.top
          || x >= box.right || y >= box.bottom || !box.width || !box.height) return false;
      const px = Math.min(canvas.width - 1, Math.floor((x - box.left) * canvas.width / box.width));
      const py = Math.min(canvas.height - 1, Math.floor((box.bottom - y) * canvas.height / box.height));
      pixel[3] = 0; gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return pixel[3] >= 16;
    },
    getState() {
      const current = c.snapshot();
      return { ...snapshot, ...current, attention: snapshot?.attention, scheduler: { renderCount, targetFps, hidden: isHidden() } };
    },
    dispose() {
      if (disposed) return; disposed = true; cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', visibility); media.removeEventListener('change', motionChange);
      mouth.stop(); pet.dispose();
    },
  };
}
