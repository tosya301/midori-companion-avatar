// Source-image coordinates on the original 1914 × 1989 Milky White portrait.
// The pads sit in the painted blush. The hit outlines follow the exposed
// skin below each lower lid and the notches under the painted side locks.
export const cheekCenters = { left: [848, 718], right: [1068, 720] };
const CHEEKS = [
  {
    name: 'left', sign: -1, center: cheekCenters.left,
    outline: [[797,680],[850,673],[890,680],[914,694],[923,718],[920,746],
      [904,771],[884,790],[867,791],[838,777],[821,762],[813,756],
      [843,759],[861,756],[832,747],[808,736],[830,737],[810,727],[794,708]],
  },
  {
    name: 'right', sign: 1, center: cheekCenters.right,
    outline: [[1016,681],[1060,674],[1105,680],[1102,703],[1095,725],
      [1085,747],[1072,766],[1052,783],[1070,775],[1064,782],[1038,801],
      [1026,789],[1002,774],[989,750],[984,722],[991,698]],
  },
];
const clamp = (x, lower, upper) => Math.max(lower, Math.min(x, upper));
function smooth(lower, upper, value) {
  const t = clamp((value - lower) / (upper - lower), 0, 1);
  return t * t * (3 - 2 * t);
}
function inside(points, x, y) {
  let result = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [x0,y0] = points[j], [x1,y1] = points[i];
    if ((y0 > y) !== (y1 > y) && x < x0 + (x1 - x0) * (y - y0) / (y1 - y0)) result = !result;
  }
  return result;
}
function compactBell(u, v) {
  const core = Math.max(0, 1 - u*u - v*v);
  return core * core;
}

// Composite the preview response onto this frame only. Preserve the eye
// family, including winks and blinks, and leave speech in charge of its mouth.
export function cheekExpression(pose, state, {left, right}) {
  const l = left.reaction, r = right.reaction;
  const smile = .7 * Math.max(l, r);
  if (smile === 0) return {};
  const overlay = {
    eyeROpen: pose.eyeROpen * (1 - .35*l - .035*r),
    eyeLOpen: pose.eyeLOpen * (1 - .35*r - .035*l),
  };
  if (state.talking || (pose.mouthOpen > 0 && state.expression !== 'surprised' && !pose.mouthMorphActive)) return overlay;
  const weights = pose.mouthMorphActive
    ? Object.entries(pose).filter(([key, value]) => key.startsWith('mouthMorph_') && value > 0)
    : [];
  // From rest, use the same 17 native smile frames as the preview. Other
  // expressions use the registered mouth morph so their contours blend back.
  if (!weights.length && ['natural', 'wink', 'softSmile'].includes(state.expression)) {
    overlay.mouthSoftSmile = (pose.mouthSoftSmile || 0) * (1 - smile) + smile;
  } else {
    if (!weights.length) weights.push(['mouthMorph_' + state.expression, 1]);
    overlay.mouthMorphActive = 1;
    for (const [key, value] of weights) overlay[key] = value * (1 - smile);
    overlay.mouthMorph_softSmile = (overlay.mouthMorph_softSmile || 0) + smile;
  }
  return overlay;
}

// Exact spring integration for a stationary target during one time step.
function advance(axis, target, frequency, decay, dt) {
  const offset = axis.value - target;
  const angle = frequency * dt;
  const c = Math.cos(angle), s = Math.sin(angle) / frequency;
  const e = Math.exp(-decay * dt), v = axis.velocity;
  axis.value = target + e * ((c + decay * s) * offset + s * v);
  axis.velocity = e * ((c - decay * s) * v - (frequency*frequency + decay*decay) * s * offset);
  if (Math.abs(axis.value - target) < 0.0005 && Math.abs(axis.velocity) < 0.009) {
    axis.value = target; axis.velocity = 0;
  }
}
function makeState(config) {
  const axis = () => ({value: 0, velocity: 0});
  return {...config, x: axis(), y: axis(), pressure: axis(), reaction: 0,
    cx: config.center[0], cy: config.center[1], revision: 0, targetX: 0, targetY: 0};
}

function coordinateAt(pos, triangle) {
  const {a,b,c,u,v} = triangle, w = 1-u-v;
  return [pos[a]*w + pos[b]*u + pos[c]*v, pos[a+1]*w + pos[b+1]*u + pos[c+1]*v];
}
function coordinatesIn(pos, a, b, c, x, y) {
  const bx = pos[b]-pos[a], by = pos[b+1]-pos[a+1];
  const cx = pos[c]-pos[a], cy = pos[c+1]-pos[a+1];
  const denominator = bx*cy - by*cx;
  if (Math.abs(denominator) < 1e-7) return null;
  const px = x - pos[a], py = y - pos[a+1];
  const u = (px*cy - py*cx)/denominator, v = (bx*py - by*px)/denominator;
  return u >= -0.00001 && v >= -0.00001 && u+v <= 1.00001 ? {a,b,c,u,v} : null;
}

// All source and expression meshes sample this identical material-space field.
// Its upper edge fades below the lower lashes. Its outer edge protects the long
// green hair stripe and earring. The gradually narrower inner wing carries the
// nearby mouth corner while the bridge of the nose and chin stay anchored.
function makeWeights(mesh, side) {
  const offsets = [], {rest} = mesh;
  for (let i = 0; i < rest.length; i += 2) {
    const x = rest[i], y = rest[i+1];
    if (y < 660 || y > 840 || side.sign*(x - 955) < 8) continue;
    // The lower half of the cheek carries the pull down to the rounded jaw.
    // A shorter upper half keeps the eyelashes and lower lid planted.
    const u = (x - side.cx) / 131;
    const v = (y - side.cy - 7) / (y < side.cy + 7 ? 76 : 111);
    const eyelid = smooth(682, 731, y);
    const jaw = 1 - smooth(817, 845, y);
    const outer = side.sign < 0 ? smooth(744, 839, x) : 1 - smooth(1079, 1186, x);
    const center = smooth(8, 45, side.sign*(x-955));
    const weight = compactBell(u, v) * eyelid * jaw * outer * center;
    if (weight <= 0.000001) continue;
    // A poke compresses the contact patch. Displaced volume lifts and rounds
    // the lower/outside pad, with the opposite motion as the spring returns.
    const contact = compactBell((x - side.cx) / 72, (y - side.cy) / 53);
    const lowerPad = compactBell((x - side.cx - side.sign*18) / 84, (y - side.cy - 28) / 61);
    const pushX = side.sign * (-10*contact + 5.5*lowerPad) * weight;
    const pushY = (-5*contact + 2*lowerPad) * weight;
    const lift = (.08 + .13*lowerPad) * weight;
    offsets.push(i, weight, pushX, pushY, lift);
  }
  return offsets;
}
function triangleList(mesh) {
  const triangles = [];
  for (let n = 0; n < mesh.tris.length; n += 3) {
    const a = 2*mesh.tris[n], b = 2*mesh.tris[n+1], c = 2*mesh.tris[n+2];
    if ([a,b,c].some(i => mesh.rest[i] > 730 && mesh.rest[i] < 1197 && mesh.rest[i+1] > 650 && mesh.rest[i+1] < 853)) triangles.push(a,b,c);
  }
  return triangles;
}
function areaRatioSafe(pos, delta, triangles, gain) {
  for (let i = 0; i < triangles.length; i += 3) {
    const a = triangles[i], b = triangles[i+1], c = triangles[i+2];
    const bx = pos[b]-pos[a], by = pos[b+1]-pos[a+1];
    const cx = pos[c]-pos[a], cy = pos[c+1]-pos[a+1];
    const before = bx*cy - by*cx;
    if (Math.abs(before) < 1e-7) continue;
    const xb = bx + gain*(delta[b]-delta[a]), yb = by + gain*(delta[b+1]-delta[a+1]);
    const xc = cx + gain*(delta[c]-delta[a]), yc = cy + gain*(delta[c+1]-delta[a+1]);
    if ((xb*yc-yb*xc)/before < 0.25) return false;
  }
  return true;
}

export function createCheekMesh(mainMesh) {
  const sides = CHEEKS.map(makeState);
  const localTriangles = triangleList(mainMesh);
  // Bind the demonstration points once in the undeformed artwork. Their
  // barycentric coordinates remain valid through head turns and rebounds.
  const centers = new Map();
  for (const side of sides) {
    for (let i = 0; i < localTriangles.length; i += 3) {
      const triangle = coordinatesIn(mainMesh.rest, localTriangles[i], localTriangles[i+1], localTriangles[i+2], ...side.center);
      if (triangle) {
        centers.set(side.name, triangle);
        break;
      }
    }
    if (!centers.has(side.name)) throw new Error('脸颊中心未落在面部网格内：' + side.name);
  }
  const cache = new WeakMap();
  let gesture = null, gain = 1;
  function meshInfo(mesh) {
    let info = cache.get(mesh);
    if (!info) {
      info = {weights: [null,null], revisions: [-1,-1], delta: new Float32Array(mesh.pos.length)};
      cache.set(mesh, info);
    }
    return info;
  }
  function hit(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    for (let i = 0; i < localTriangles.length; i += 3) {
      const triangle = coordinatesIn(mainMesh.pos, localTriangles[i], localTriangles[i+1], localTriangles[i+2], x, y);
      if (!triangle) continue;
      const [rx, ry] = coordinateAt(mainMesh.rest, triangle);
      const side = sides.find(s => inside(s.outline, rx, ry));
      if (side) return {side, triangle, rx, ry};
    }
    return null;
  }
  function setTargets() {
    if (!gesture) return;
    const {side, base, initial, pointer} = gesture;
    const dx = gesture.startX + pointer[0] - initial[0] - (base[0] - gesture.baseStart[0]);
    const dy = gesture.startY + pointer[1] - initial[1] - (base[1] - gesture.baseStart[1]);
    const outward = dx * side.sign >= 0;
    const nx = dx / (outward ? 48 : 33), ny = dy / 30;
    const distance = Math.hypot(nx, ny);
    const ratio = distance > 0.000001 ? Math.tanh(distance) / distance : 1;
    side.targetX = dx * ratio; side.targetY = dy * ratio;
  }
  function begin(x,y) {
    if (gesture) return null;
    const result = hit(x,y);
    if (!result) return null;
    const {side, triangle, rx, ry} = result;
    // Re-grabbing a moving cheek keeps its field and spring velocity continuous.
    if (side.reaction < 0.06) {
      side.cx = side.center[0] + clamp((rx-side.center[0])*.50, -19, 19);
      side.cy = side.center[1] + clamp((ry-side.center[1])*.55, -16, 21);
      side.revision++;
    }
    const grabbed = coordinateAt(mainMesh.pos, triangle);
    const delta = meshInfo(mainMesh).delta;
    const d = coordinateAt(delta, triangle);
    const base = [grabbed[0] - d[0]*gain, grabbed[1] - d[1]*gain];
    gesture = {side, triangle, initial:[x,y], pointer:[x,y], baseStart:base, base,
      startX:side.x.value, startY:side.y.value};
    side.pressure.velocity = clamp(Math.max(0, side.pressure.velocity) + 17, 0, 23);
    setTargets();
    return side.name;
  }
  function move(x,y) {
    if (!gesture || !Number.isFinite(x) || !Number.isFinite(y)) return;
    gesture.pointer = [x,y]; setTargets();
  }
  function end() {
    if (!gesture) return;
    gesture.side.targetX = gesture.side.targetY = 0;
    gesture = null;
  }
  function step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    setTargets();
    for (const side of sides) {
      const held = gesture?.side === side;
      advance(side.x, side.targetX, held ? 20 : 22.5, held ? 35 : 13.2, dt);
      advance(side.y, side.targetY, held ? 21 : 25.1, held ? 35 : 15.0, dt);
      advance(side.pressure, held ? 0.86 : 0, held ? 23 : 24, held ? 27 : 13.8, dt);
      const response = Math.min(1, 0.57*Math.abs(side.pressure.value) + Math.hypot(side.x.value,side.y.value)/66);
      side.reaction += (response-side.reaction) * (1-Math.exp(-dt*(response>side.reaction ? 28 : 16)));
      if (response === 0 && side.reaction < 0.001) side.reaction = 0;
    }
  }
  function deform(mesh) {
    const info = meshInfo(mesh), {delta} = info;
    delta.fill(0);
    if (gesture && mesh === mainMesh) gesture.base = coordinateAt(mainMesh.pos, gesture.triangle);
    let active = false;
    for (let s = 0; s < sides.length; s++) {
      const side = sides[s], dx = side.x.value, dy = side.y.value, p = side.pressure.value;
      if (!dx && !dy && !p) continue;
      active = true;
      if (info.revisions[s] !== side.revision) {
        info.weights[s] = makeWeights(mesh, side); info.revisions[s] = side.revision;
      }
      const weights = info.weights[s];
      const outwardPull = Math.max(0, side.sign * dx);
      for (let i = 0; i < weights.length; i += 5) {
        const j = weights[i], w = weights[i+1];
        delta[j] += dx*w + p*weights[i+2];
        delta[j+1] += dy*w + p*weights[i+3] - outwardPull*weights[i+4];
      }
    }
    if (mesh === mainMesh) {
      gain = 1;
      if (active && !areaRatioSafe(mesh.pos, delta, localTriangles, 1)) {
        // A continuous boundary avoids a visible jump as a strong pull crosses
        // a limit. Use the same gain for every expression patch in this frame.
        let safe = 0, unsafe = 1;
        for (let pass = 0; pass < 9; pass++) {
          const trial = (safe + unsafe) * 0.5;
          if (areaRatioSafe(mesh.pos, delta, localTriangles, trial)) safe = trial;
          else unsafe = trial;
        }
        gain = safe;
      }
    }
    if (!active) return;
    for (let s = 0; s < sides.length; s++) {
      const weights = info.weights[s];
      if (!weights) continue;
      // Cheeks have disjoint support. Only visit their sparse vertex lists.
      for (let i = 0; i < weights.length; i += 5) {
        const j = weights[i];
        mesh.pos[j] += gain*delta[j]; mesh.pos[j+1] += gain*delta[j+1];
      }
    }
  }
  function isMoving() {
    return !!gesture || sides.some(side => side.x.value || side.y.value || side.pressure.value
      || side.x.velocity || side.y.velocity || side.pressure.velocity || side.reaction);
  }
  function reset() {
    gesture = null;
    gain = 1;
    cache.delete(mainMesh);
    for (const side of sides) {
      side.targetX = side.targetY = side.reaction = 0;
      for (const axis of [side.x, side.y, side.pressure]) axis.value = axis.velocity = 0;
    }
  }
  function snapshot() {
    const view = side => ({dx:side.x.value, dy:side.y.value, press:side.pressure.value, reaction:side.reaction});
    return {held:gesture?.side.name ?? null, left:view(sides[0]), right:view(sides[1]), gain};
  }
  function contactPoint() {
    return gesture ? coordinateAt(mainMesh.pos, gesture.triangle) : null;
  }
  function cheekPoint(side) {
    const triangle = centers.get(side);
    return triangle ? coordinateAt(mainMesh.pos, triangle) : null;
  }
  return {hitTest:(x,y) => hit(x,y)?.side.name ?? null, begin, move, end, cancel:reset, isMoving, step, deform, snapshot, contactPoint, cheekPoint};
}
