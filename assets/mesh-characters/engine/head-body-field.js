import { portraitSway, applyPortraitSway } from '../portrait-sway.js';
// Standalone swimsuit rig. Source pixels and expression textures stay unchanged.
// Head ownership, head projection and breathing are deliberately separate.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0));
export const smooth = v => { const t = clamp(v); return t * t * (3 - 2 * t); };
const band = (v, a, b) => smooth((v - a) / (b - a));

export function headWeight(x, y, config) {
  const c = config.head;
  if (!c.bodyBoundary) return 1 - band(y, ...c.fade);
  // A triangle can straddle a steep collar edge although the analytic weight
  // at that edge is zero. Erode ownership by one 6 px neck-grid column, then
  // retain the vertical guard. All vertices of a triangle touching the body
  // share only their parent torso motion, even between authored sample points.
  const radius = c.meshRadius ?? 6;
  let edge = Math.min(bodyBoundaryAt(x - radius, config), bodyBoundaryAt(x, config),
    bodyBoundaryAt(x + radius, config), c.maxFollowY ?? Infinity);
  for (const [px, py] of c.bodyBoundary) if (Math.abs(px - x) <= radius) edge = Math.min(edge, py);
  // Fade entirely on the head side of the traced collar/shoulder boundary.
  // The additional local head turn fades here; the parent lean crosses this seam.
  return band(edge - y, c.meshGuard ?? 0, (c.meshGuard ?? 0) + c.edgeFeather)
    * (1 - band(y, ...c.tailFade));
}

export function bodyBoundaryAt(x, config) {
  const points = config.head.bodyBoundary;
  if (!points) return config.head.fade[1];
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (x <= points[i][0]) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i];
      return ay + (by - ay) * smooth((x - ax) / (bx - ax));
    }
  }
  return points.at(-1)[1];
}

// Adapted from v4 pitch-projection.mjs: shallow depth, no chin corrective lift.
function projectSurface(x, y, amount) {
  if (!amount) return [x, y];
  const cx = 958, cy = 650, focal = 2400, angle = amount * 3 * Math.PI / 180;
  const radial = Math.exp(-(((x - cx) / 260) ** 4));
  const face = band(y, 390, 530) * (1 - band(y, 790, 920));
  const crown = 54 * Math.exp(-(((y - 400) / 340) ** 2));
  const nose = 18 * Math.exp(-(((x - cx) / 78) ** 2) - ((y - 716) / 100) ** 2);
  const chin = 36 * Math.exp(-(((y - 840) / 66) ** 2)) * radial;
  const depth = 28 + crown + 80 * face * radial + nose + chin;
  const x3 = (x - cx) * (focal - depth) / focal, y3 = (y - cy) * (focal - depth) / focal;
  const sy = y3 * Math.cos(angle) + depth * Math.sin(angle);
  const sz = depth * Math.cos(angle) - y3 * Math.sin(angle), scale = focal / (focal - sz);
  return [cx + x3 * scale, cy + sy * scale];
}

function pitch(x, y, amount, c) {
  if (!amount) return [x, y];
  const [cx, cy] = c.projectionCenter, [sx, sy] = c.projectionScale;
  const px = 958 + (x - cx) / sx, py = 650 + (y - cy) / sy;
  const q = projectSurface(px, py, amount);
  // Keep crown/headwear on a local plane, as in v4.
  const blend = band(py, 330, 460);
  if (blend < 1) {
    const a = projectSurface(958, 280, amount), r = projectSurface(959, 280, amount);
    const l = projectSurface(957, 280, amount), b = projectSurface(958, 281, amount), t = projectSurface(958, 279, amount);
    const ax = a[0] + (r[0] - l[0]) / 2 * (px - 958) + (b[0] - t[0]) / 2 * (py - 280);
    const ay = a[1] + (r[1] - l[1]) / 2 * (px - 958) + (b[1] - t[1]) / 2 * (py - 280);
    q[0] = ax + (q[0] - ax) * blend; q[1] = ay + (q[1] - ay) * blend;
  }
  return [cx + (q[0] - 958) * sx, cy + (q[1] - 650) * sy];
}

export function breathingOffset(x, y, config) {
  const c = config.breath;
  const top = band(y, ...c.topFade), bottom = 1 - band(y, ...c.bottomFade);
  const gaussian = (cy, ry) => Math.exp(-(((y - cy) / ry) ** 2));
  const shoulders = gaussian(c.shoulderY, c.shoulderRadius ?? 110), chest = gaussian(c.chestY, c.chestRadius ?? 180), abdomen = gaussian(c.waistY, c.waistRadius ?? 175);
  // Blended regional scale fields; all regions use the same 5.2 s breath.
  const expansion = .50 * shoulders + .88 * chest + .25 * abdomen;
  const vertical = .62 * shoulders + .85 * chest + .24 * abdomen;
  return [(x - c.anchor[0]) * c.scaleX * expansion * top * bottom,
    ((y - c.anchor[1]) * c.scaleY - c.lift) * vertical * top * bottom];
}

export function motionWeights(x, y, config) {
  const [breathX, breathY] = breathingOffset(x, y, config);
  const head = headWeight(x, y, config);
  // v4 also interpolates its precomputed +/-3 degree endpoints. Computing
  // them once makes the neck mesh independent of draw rate and avoids a
  // depth-projection calculation at every vertex of every frame.
  const up = head ? pitch(x, y, -1, config.head) : [x, y];
  const down = head ? pitch(x, y, 1, config.head) : [x, y];
  // All painted layers, including the facial patches, follow this same parent.
  // Hold the hat and face on one plane and let the lean die away towards the hips.
  const c = config.torso;
  const carry = 1 - band(y, c.shoulderY, c.seatY);
  const roll = Math.PI / 180;
  const torsoX = carry * c.travelX;
  const bankY = carry * (x - c.centerX) * roll;
  const liftY = carry * c.liftY;
  return { head, breathX, breathY, torsoX, bankY, liftY, pitchUp: [up[0] - x, up[1] - y], pitchDown: [down[0] - x, down[1] - y] };
}

export function prepareMotion(pose) {
  // The existing controller maps normalized aims to 7/4. Recover each once.
  const horizontal = clamp(pose.angleX / 7, -1.25, 1.25);
  const vertical = clamp(-pose.angleY / 4, -1, 1);
  const amount = vertical * (.8 + .2 * vertical * vertical);
  const angle = horizontal * 1.45 * Math.PI / 180;
  const torso = clamp((pose.bodyAngleX || 0) / 7, -1.43, 1.43);
  const bank = clamp(pose.bodyAngleZ || 0, -1.25, 1.25);
  const lift = clamp(pose.shoulderLift || 0, -1.43, 1.43);
  return { horizontal, amount, torso, bank, lift, sway: portraitSway(pose.ambientRoll), cosine: Math.cos(angle), sine: Math.sin(angle), breath: clamp(pose.breath, 0, 1.1) };
}

export function deformPoint(x, y, weights, pose, config, out = [0, 0], frame = prepareMotion(pose)) {
  const {horizontal, amount, cosine, sine, breath} = frame;
  const parentX = weights.torsoX * frame.torso + weights.breathX * breath;
  const parentY = weights.bankY * frame.bank - weights.liftY * frame.lift + weights.breathY * breath;
  if (!weights.head) {
    out[0] = x + parentX;
    out[1] = y + parentY;
    return applyPortraitSway(out, frame.sway, config.torso.centerX, config.imageHeight);
  }
  const delta = amount < 0 ? weights.pitchUp : weights.pitchDown;
  const projected = [x + delta[0] * Math.abs(amount), y + delta[1] * Math.abs(amount)];
  const [cx, cy] = config.head.pivot;
  const dx = projected[0] - cx, dy = projected[1] - cy;
  const hx = cx + dx * cosine - dy * sine + horizontal * 1.2;
  const hy = cy + dx * sine + dy * cosine;
  out[0] = x + (hx - x) * weights.head + parentX;
  out[1] = y + (hy - y) * weights.head + parentY;
  return applyPortraitSway(out, frame.sway, config.torso.centerX, config.imageHeight);
}
