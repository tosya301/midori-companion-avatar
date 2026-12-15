// V4's original portrait and full-length project share the same face, hair
// and jacket coordinates. Keep the portrait's own body and belt-level pivot.
const viewport = Object.freeze({ x: 160, y: 20, width: 1480, height: 1950 });
const controls = [1410, -35], bubble = [820, 80];
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => x * x * (3 - 2 * x);

export function portraitRig(rig) {
  return { ...rig, image: {width: viewport.width, height: viewport.height},
    body: {...rig.body, pivotY: 1989, breathBand: [1110,1920], rollBand: [1090,1950]},
    view: {...rig.view, gazeCenter: [956,642]} };
}

export function portraitLayers(semantic) {
  const { breath } = semantic.companionMotion;
  return { ...semantic, fullbody: false, sceneOffset: [-viewport.x, -viewport.y],
    layers: semantic.layers.filter(layer => layer.name !== 'fullbody')
      .map(layer => layer.name === 'body' ? {...layer, file: 'semantic/body.png'} : layer),
    companionMotion: { swayAnchor: [958,1945], breath: {...breath, bottomFade: [1780,1989]} } };
}

// Interpolate from the displayed weight, including interrupted transitions.
// The socket, brow and mouth use the same clock. Speech retains mouth priority.
export function createHalfPortrait() {
  let weight = 0, from = 0, target = 0, phase = 1, mouthOverride = null;
  let lean = 0, cosine = 1, sine = 0;
  return {
    viewport, controls, bubble, rig: portraitRig, layers: portraitLayers,
    setMouthOverride(value) { mouthOverride = value; },
    loadFace: loadPortraitFace,
    pose(parameters, state, dt) {
      const goal = Number(state.expression === 'confused');
      if (goal !== target) { from = weight; phase = 0; target = goal; }
      phase = state.options.idle ? clamp(phase + dt / .42) : 1;
      weight = from + (target - from) * ease(phase);
      // Opposite brows must pass through the shared neutral face. Drawing both
      // sets of ink with fractional opacity would leave a second brow. A signed
      // blend also keeps an interrupted transition continuous in either direction.
      const determined = parameters.expressionDetermined;
      const sum = weight + determined;
      const signed = sum ? (weight - determined) / sum : 0;
      const confused = sum * Math.max(0, signed) ** 2;
      const pose = { ...parameters, expressionConfused: confused,
        expressionDetermined: sum * Math.max(0, -signed) ** 2,
        mouthConfused: state.talking || mouthOverride || parameters.mouthOpen > .001 ? 0 : confused };
      if (goal && !state.talking && parameters.mouthOpen <= .001) {
        if (mouthOverride === 'round') pose.mouthDaze = 1;
        if (mouthOverride === 'smileReference') pose.mouthSmile = 1;
      }
      // The source portrait has a .55 degree oscillator, independent of the
      // reduced .44 degree full-length gait. Both share the same 5.8 s period.
      pose.ambientRoll *= .55 / .44;
      pose.eyeROpen *= 1 - confused * .244;
      pose.eyeLOpen *= 1 - confused * .251;
      return pose;
    },
    updateShoulders(pose, dt) {
      const aim = Math.max(-1.6, Math.min(1.6, pose.angleX / 7));
      lean += (aim - lean) * -Math.expm1(-dt / .14);
      const angle = .72 * lean * Math.PI / 180;
      cosine = Math.cos(angle); sine = Math.sin(angle);
    },
    shoulders(points, index) {
      const i = 2 * index, x = points[i] - 1025, y = points[i+1] - 1640;
      points[i] = 1025 + x * cosine - y * sine;
      points[i+1] = 1640 + x * sine + y * cosine;
    },
  };
}

// Load the two local R5 material runs once. The regular eye bank still owns
// blinking, both irises, lenses and gaze. Use the same mesh projection as
// the face so nodding and tapping cannot separate the brow or lip patches.
async function loadPortraitFace(loadJSON, loadImage, createPatch) {
  const base = new URL('../../assets/motion-r15/mesh-confused/', import.meta.url);
  const manifest = await loadJSON(new URL('frames.json', base).href);
  const banks = {};
  for (const key of ['brows', 'mouth']) {
    const frames = manifest[key];
    const images = await Promise.all(frames.map(frame => loadImage(new URL(frame.file, base).href)));
    banks[key] = frames.map((frame, index) => createPatch(key + '_confused_' + index, frame, images[index]));
  }
  const previous = {};
  function select(key, amount, place) {
    if (previous[key]) previous[key].layer.visible = false;
    if (amount < .001) return;
    const patch = banks[key].reduce((best, row) =>
      Math.abs(row.weight - amount) < Math.abs(best.weight - amount) ? row : best);
    previous[key] = patch;
    patch.layer.visible = true;
    patch.layer.alpha = ease(clamp(amount / .08));
    place(patch);
  }
  return {
    update(pose, place) {
      select('brows', pose.expressionConfused, place);
      select('mouth', pose.mouthConfused, place);
    },
  };
}
