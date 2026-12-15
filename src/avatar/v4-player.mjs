import { createMeshPlayback } from './mesh-playback.mjs';
import { createHalfPortrait } from './v4-half-mesh.mjs';

const EXPRESSIONS = { neutral: 'natural', natural: 'natural', softSmile: 'softSmile', smile: 'happy',
  happy: 'happy', thoughtful: 'thoughtful', sleepy: 'sleepy', surprise: 'surprised', surprised: 'surprised',
  grin: 'grin', daze: 'daze', determined: 'determined' };
const VISEMES = { rest: [0, 0], small: [.3, 0], half: [.62, 0], open: [1, 0],
  round: [.65, 1], closedSmile: [0, 0], smileReference: [.7, -.2], sleepySmall: [.2, 0] };

// V4 has a separate determined mouth channel and a short cheek reaction.
export async function createPortraitPlayer({ canvas, readAudio, createCompanion, modelRig } = {}) {
  const createMilkyCompanion = createCompanion || (await import('../../assets/fullbody/engine/milky-companion.js')).createMilkyCompanion;
  const model = new URL('../../assets/fullbody/model/', import.meta.url);
  const response = modelRig ? null : await fetch(new URL('rig.json', model));
  if (response && !response.ok) throw new Error('V4 模型配置载入失败');
  const rig = modelRig || await response.json();
  if (rig.image.width !== 2400 || rig.image.height !== 5400) throw new Error('V4 模型画幅与桌面框架不一致');
  const portrait = createHalfPortrait();
  const pet = await createMilkyCompanion(canvas, { rig, portrait, assetsBase: new URL('built/', model).href, padTop: 0, padSide: 0, cheekInteraction: true });
  const view = {
    layout: { viewport: portrait.viewport, controlsAnchor: portrait.controls, bubbleAnchor: portrait.bubble },
    identity: { characterMode: 'builtin', motionRevision: 'mesh-v4-half', viewport: portrait.viewport },
  };
  function resolveFace(visual, preview, grip, recent) {
    const { expression, action, mouthOverride } = visual.intent || {};
    // A short press can finish after release. A new host action takes priority.
    const resting = !visual.conversational && !visual.preview && !action &&
      (!expression || expression === 'natural' || expression === 'neutral');
    const reacting = Boolean(grip) || (recent && resting);
    pet.cheeks?.useThoughtfulFrames(reacting);
    portrait?.setMouthOverride(mouthOverride);
    const mouth = mouthOverride === 'smileReference' ? 'grin' : mouthOverride === 'round' ? 'daze' : null;
    let pose = EXPRESSIONS[expression] || 'natural';
    if (reacting || expression === 'determined') pose = 'determined';
    else if (action === 'surprise') pose = 'surprised';
    else if (expression === 'confused') pose = 'confused';
    else if (mouth) pose = mouth;
    return { expression: pose, reacting, mouthOverride: !reacting && pose === 'determined' ? mouth : null };
  }
  return createMeshPlayback({
    canvas, readAudio, pet, visemes: VISEMES, view, resolveFace, animateExpressions: true,
    cheekAim: ([x, y]) => [(x - 956) / 250, (y - 650) / 260],
    composeState: (state, drawn) => ({ ...state, parameters: drawn.parameters }),
  });
}
