import { createMeshPlayback } from './mesh-playback.mjs';
import { getBuiltinCharacter, meshEngineDirectory } from './builtin-characters.mjs';
import { SISTER_FRAMES } from './sister-frame.mjs';

const VISEMES = { rest: [0, 0], small: [.3, 0], half: [.62, 0], open: [1, 0],
  round: [.65, 1], spread: [.65, -1] };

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
  // Match casual's anchor distance from its painted right edge (alpha > 128),
  // not the differently padded maid canvas. Bounds: casual 1189/1254, maid 1135/1230.
  if (modelId === 'lil-maid') return [1135 + (1254 * .94 - 1189) * viewport.width / 1254, 0];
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

export async function createNewMeshPlayer({ canvas, sourceId, readAudio, createCompanion, modelRig, modelCharacter } = {}) {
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
  const pet = await create(canvas, { modelId: character.modelId, rig, assetsBase: new URL('built/', model).href,
    padTop: 0, padSide: 0, characterController: controllerOptions, cheekInteraction: character.modelId === 'milky-white' });
  const supportsGlasses = character.accessories?.includes('glasses') === true;
  if (supportsGlasses && typeof pet.setGlasses !== 'function') { pet.dispose(); throw new Error('Mesh 引擎缺少配饰接口'); }
  const { modelId } = character;
  const portraitFollow = Object.hasOwn(SISTER_FRAMES, modelId) || modelId === 'swimsuit';
  const available = new Set(controllerOptions.availableExpressions);
  const center = rig.view?.gazeCenter;
  const gazeOrigin = Array.isArray(center) && center.length === 2 && center.every(Number.isFinite)
    ? center : [(rig.face?.eyeA?.cx + rig.face?.eyeB?.cx) / 2 || viewport.width / 2,
      (rig.face?.eyeA?.cy + rig.face?.eyeB?.cy) / 2 || viewport.height * .38];
  const view = {
    layout: { viewport, controlsAnchor: meshControlsAnchor(modelId, viewport), bubbleAnchor: [gazeOrigin[0], 0],
      gazeTarget: (cursor, box) => meshGazeTarget(cursor, box, viewport, gazeOrigin) },
    identity: { characterMode: 'mesh', motionRevision: 'mesh-character-1', sourceId, modelId, viewport },
  };
  function resolveFace(visual, preview) {
    const next = visual.intent || {};
    // An ordinary wink preserves the current mouth. A preview overlay may
    // deliver its base expression and wink together before the next frame.
    const overlay = preview?.eyeOverlay === true && visual.preview === preview.key;
    if (next.action === 'wink' && !overlay) return {};
    const key = next.action === 'surprise' ? 'surprise'
      : next.mouthOverride === 'smileReference' ? 'grin'
      : next.mouthOverride === 'round' ? 'daze' : next.expression || 'neutral';
    const mapped = character.expressionMap[key];
    return { expression: available.has(mapped) ? mapped : 'natural' };
  }
  function composeState(state, drawn) {
    if (portraitFollow && drawn.parameters) {
      // Shoulder motion and cheek deformation are resolved after the controller.
      state.parameters = drawn.parameters;
    }
    if (supportsGlasses) {
      state.parameters = { ...state.parameters, accessoryGlasses: Number(state.accessories.glasses) };
    }
    return state;
  }
  return createMeshPlayback({
    canvas, readAudio, pet, visemes: VISEMES, view, resolveFace, portraitFollow, composeState,
    cheekAim([x, y]) {
      const span = rig.face.jaw.rx * 2;
      return [(x - rig.face.nose.cx) / span, (y - gazeOrigin[1]) / span];
    },
  });
}
