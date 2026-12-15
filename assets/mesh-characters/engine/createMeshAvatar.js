import { addLipLayer } from '../../../src/avatar/renderer/articulation/paint.mjs';
// Current swimsuit renderer, expanded from the exact installed-source bundle.
// Approved swimsuit head/body motion and complementary-alpha hair seam repair.
import { motionWeights, deformPoint, prepareMotion } from './head-body-field.js';
const he = (o, n, e) => {
  (typeof o != "number" || !Number.isFinite(o)) && e.push(`${n}: expected a finite number`);
}, Xe = (o, n, e) => {
  he(o, n, e), typeof o == "number" && o <= 0 && e.push(`${n}: must be positive`);
}, Ye = (o, n, e) => {
  Xe(o, n, e), typeof o == "number" && !Number.isInteger(o) && e.push(`${n}: expected an integer`);
}, Ge = (o, n, e) => {
  he(o, n, e), typeof o == "number" && !Number.isInteger(o) && e.push(`${n}: expected an integer`);
}, ct = (o, n, e) => {
  (typeof o != "string" || !o.trim()) && e.push(`${n}: expected a non-empty string`);
}, ke = (o, n = 0, e = 1 / 0) => (i, p, g) => {
  if (!Array.isArray(i)) {
    g.push(`${p}: expected an array`);
    return;
  }
  (i.length < n || i.length > e) && g.push(`${p}: expected ${n}..${e} items`), i.forEach((E, _) => o(E, `${p}[${_}]`, g));
}, Le = ke(he, 2, 2), ve = (o, n, e) => {
  Le(o, n, e), Array.isArray(o) && o.length === 2 && o[0] >= o[1] && e.push(`${n}: start must be less than end`);
}, be = (o, n = []) => (e, i, p) => {
  if (!e || typeof e != "object" || Array.isArray(e)) {
    p.push(`${i}: expected an object`);
    return;
  }
  const g = e;
  for (const [E, _] of Object.entries(o)) g[E] === void 0 && n.includes(E) || _(g[E], `${i}.${E}`, p);
}, je = { cx: he, cy: he, rx: Xe, ry: Xe }, Te = be(je), $e = ke(Le, 3), ut = ke(Le, 2), et = (o, n, e) => {
  he(o, n, e), typeof o == "number" && (o < 0 || o > 1) && e.push(`${n}: must be between 0 and 1`);
}, wt = (o) => be({ version: (n, e, i) => {
  n !== 1 && i.push(`${e}: only version 1 is supported`);
}, image: be({ width: Ye, height: Ye }), head: be({ ...je, shiftX: he, shiftY: he, pivotX: he, pivotY: he, maxRoll: he, weightBand: ve, turnBand: ve }), body: be({ pivotX: he, pivotY: he, maxRoll: he, breathBand: ve, rollBand: ve, chest: Te, shoulders: ke(Te) }), face: be({ nose: Te, mouth: Te, eyeA: Te, eyeB: Te, earL: Te, earR: Te, brow: be({ ...je, band: ve }), jaw: be({ ...je, band: ve }) }), buns: be({ bunL: Te, bunR: Te }, ["bunL", "bunR"]), eyes: ke(be({ opening: $e, roi: $e, x0: he, x1: he, top: ke(he, 24, 24), bot: ke(he, 24, 24) }, o ? ["x0", "x1", "top", "bot"] : []), 2, 2), mouth: be({ cx: he, cy: he, angle: he, halfLen: Xe, bow: he, area: be({ ...je, angle: he }) }), cheeks: ke(Le, 2, 2), strands: ke(be({ name: ct, nodes: ut, sigma: Xe, k: Xe, max: Xe })), accessories: ke(be({ name: ct, pivot: Le, tip: Le, split: et, box: ke(Ge, 4, 4), color: be({ redness: et, minRed: he }) })), hand: be({ outline: $e, jaw: ut, jawRange: ve, background: $e, elbow: Le, wrist: Le, knuckle: Le, contact: Le, forearmShare: et, armBand: ve, wristBand: ve, handBand: ve, fingerXBand: ve, fingerYBand: ve, pinBand: ve }), mesh: be({ baseCell: Ye, fine: be({ x0: Ge, x1: Ge, y0: Ge, y1: Ge, cell: Ye }), handCell: Ye, tasselCell: Ye, eyeBallCell: Ye, eyeCell: Ye, spriteCell: Ye }), view: be({ padTop: he, padSide: he, gazeCenter: Le }, ["gazeCenter"]) }, ["buns", "strands", "accessories", "hand"]);
function At(o, n = {}) {
  const e = [];
  if (wt(n.draft ?? false)(o, "rig", e), e.length) return e;
  const i = o;
  i.eyes.forEach((p, g) => {
    const E = ["x0", "x1", "top", "bot"];
    if (!(n.draft && E.every((_) => p[_] === void 0))) {
      if (E.some((_) => p[_] === void 0)) {
        e.push(`rig.eyes[${g}]: supply all x0/x1/top/bot fields or omit all in a draft`);
        return;
      }
      p.x0 >= p.x1 && e.push(`rig.eyes[${g}].x1: must exceed x0`), p.top.some((_, H) => _ > p.bot[H]) && e.push(`rig.eyes[${g}].top: must not exceed bottom curve`);
    }
  }), (i.mesh.fine.x0 >= i.mesh.fine.x1 || i.mesh.fine.y0 >= i.mesh.fine.y1) && e.push("rig.mesh.fine: rectangle must have positive area"), (i.view.padTop <= -1 || i.view.padTop >= 1 || i.view.padSide <= -0.5) && e.push("rig.view: margins must leave a positive viewport");
  for (const [p, g] of (i.strands ?? []).entries()) g.nodes.some((E, _) => _ > 0 && E[0] === g.nodes[_ - 1][0] && E[1] === g.nodes[_ - 1][1]) && e.push(`rig.strands[${p}].nodes: consecutive nodes must differ`);
  for (const [p, g] of (i.accessories ?? []).entries()) (g.box[0] < 0 || g.box[1] < 0 || g.box[2] > i.image.width || g.box[3] > i.image.height) && e.push(`rig.accessories[${p}].box: rectangle must stay inside the image`), (g.split <= 0 || g.split >= 1) && e.push(`rig.accessories[${p}].split: must be strictly between 0 and 1`), g.pivot.every((E, _) => E === g.tip[_]) && e.push(`rig.accessories[${p}].tip: must differ from pivot`), (g.box[0] >= g.box[2] || g.box[1] >= g.box[3]) && e.push(`rig.accessories[${p}].box: rectangle must have positive area`);
  return e;
}
function vt(o) {
  const n = At(o);
  if (n.length) throw new Error(`Invalid rig:
${n.join(`
`)}`);
  return structuredClone(o);
}
const Ze = [{ id: "angleX", label: "Face angle X", min: -30, max: 30, def: 0, group: "Head and body" }, { id: "angleY", label: "Face angle Y", min: -30, max: 30, def: 0, group: "Head and body" }, { id: "angleZ", label: "Face roll", min: -30, max: 30, def: 0, group: "Head and body" }, { id: "bodyAngleX", label: "Body angle X", min: -10, max: 10, def: 0, group: "Head and body" }, { id: "bodyAngleZ", label: "Body roll", min: -10, max: 10, def: 0, group: "Head and body" }, { id: "breath", label: "Breath", min: 0, max: 1, def: 0, group: "Head and body" }, { id: "eyeLOpen", label: "Left eye open", min: 0, max: 1.25, def: 1, group: "Eyes and brows" }, { id: "eyeROpen", label: "Right eye open", min: 0, max: 1.25, def: 1, group: "Eyes and brows" }, { id: "eyeSmile", label: "Eye smile", min: 0, max: 1, def: 0, group: "Eyes and brows" }, { id: "gazeX", label: "Gaze X", min: -1, max: 1, def: 0, group: "Eyes and brows" }, { id: "gazeY", label: "Gaze Y", min: -1, max: 1, def: 0, group: "Eyes and brows" }, { id: "browY", label: "Brow Y", min: -1, max: 1, def: 0, group: "Eyes and brows" }, { id: "browAngle", label: "Brow angle", min: -1, max: 1, def: 0, group: "Eyes and brows" }, { id: "mouthOpen", label: "Mouth open", min: 0, max: 1, def: 0, group: "Mouth and cheeks" }, { id: "mouthForm", label: "Mouth form (i to o)", min: -1, max: 1, def: 0, group: "Mouth and cheeks" }, { id: "blush", label: "Blush", min: 0, max: 1, def: 0, group: "Mouth and cheeks" }, { id: "armAngle", label: "Arm angle", min: -10, max: 10, def: 0, group: "Hand" }, { id: "handAngle", label: "Wrist angle", min: -10, max: 10, def: 0, group: "Hand" }, { id: "fingerTap", label: "Finger tap", min: 0, max: 1, def: 0, group: "Hand" }];
function Et(o) {
  const n = { w: o.image.width, h: o.image.height }, e = (f, m, d) => d ? Math.exp(-(((f - d.cx) / d.rx) ** 2 + ((m - d.cy) / d.ry) ** 2)) : 0, i = 24, p = o.eyes;
  function g(f, m) {
    const d = Math.min(1, Math.max(0, m)) * (i - 1), v = Math.min(Math.floor(d), i - 2), a = d - v;
    return f[v] + (f[v + 1] - f[v]) * a;
  }
  function E(f, m, d, v) {
    m = Math.min(1, Math.max(0, m));
    const a = g(f.top, m), y = g(f.bot, m), x = 1 - d, U = 4 * m * (1 - m), T = g(f.bot, 0.5) - g(f.top, 0.5), $ = f.top[0] + (f.top[i - 1] - f.top[0]) * m - 0.3 * T * U, te = Math.max(a, y + 1 + ($ - y - 1) * v);
    return [(te - a) * Math.max(x, -0.07), x > 0 ? (te - y) * x * v : 0];
  }
  const _ = [[-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1]], H = 5;
  function Z(f, m, d, v) {
    let a = 0, y = 0;
    for (const [$, te] of _) {
      const [ie, xe] = E(f, (m + $ * H - f.x0) / (f.x1 - f.x0), d, v);
      a += ie * te / 9, y += xe * te / 9;
    }
    const x = Math.min(1, Math.max(0, (m - f.x0) / (f.x1 - f.x0))), U = g(f.top, x), T = g(f.bot, x);
    return { top: U, bot: T, b: 1 - d, lid: U + a, bc: T + y };
  }
  function C(f, m, d, v, a, y) {
    const x = Z(f, d, a, y);
    return m === "lash" ? x.lid - (x.top - v) * (1 - 0.3 * Math.min(1, Math.max(0, x.b))) : m === "low" ? v + (x.bc - x.bot) : m === "crease" ? v + (x.lid - x.top) * 0.22 : v;
  }
  function k(f, m, d) {
    const v = Math.min(1, Math.max(0, 1 - m));
    return f === "low" ? 1 - Math.min(1, v * d * 1.2) : f === "crease" ? 1 - 0.45 * v : 1;
  }
  const V = o.mouth, I = o.cheeks, w = o.head, u = o.body, l = (f, m, d) => {
    const v = Math.min(1, Math.max(0, (d - f) / (m - f)));
    return v * v * (3 - 2 * v);
  };
  function h(f, m) {
    return 1 - l(...w.weightBand, m);
  }
  function t(f, m) {
    return 1 - l(...w.turnBand, m);
  }
  const s = o.strands ?? [];
  function c(f, m, d) {
    let v = 1 / 0, a = 0;
    const y = d.length - 1;
    for (let x = 0; x < y; x++) {
      const [U, T] = d[x], [$, te] = d[x + 1], ie = $ - U, xe = te - T, de = Math.min(1, Math.max(0, ((f - U) * ie + (m - T) * xe) / (ie * ie + xe * xe))), Me = Math.hypot(f - U - ie * de, m - T - xe * de);
      Me < v && (v = Me, a = (x + de) / y);
    }
    return [v, a];
  }
  function A(f, m, d) {
    if (d < 0.02) return [];
    const v = [];
    let a = 0;
    s.forEach((x, U) => {
      const [T, $] = c(f, m, x.nodes), te = Math.exp(-((T / x.sigma) ** 2));
      te < 0.02 || (v.push([U, te, $]), a += te);
    });
    const y = Math.max(1, a);
    return v.map(([x, U, T]) => [x, d * U / y * l(0.04, 0.55, T), T]);
  }
  function b(f, m, d = 1) {
    return { head: h(f, m), turn: t(f, m), strands: A(f, m, d), bunL: e(f, m, o.buns?.bunL), bunR: e(f, m, o.buns?.bunR), brow: e(f, m, o.face.brow) * (1 - l(...o.face.brow.band, m)), jaw: e(f, m, o.face.jaw) * l(...o.face.jaw.band, m), nose: e(f, m, o.face.nose), mouth: e(f, m, o.face.mouth), eyeA: e(f, m, o.face.eyeA), eyeB: e(f, m, o.face.eyeB), earR: e(f, m, o.face.earR), earL: e(f, m, o.face.earL), chest: e(f, m, u.chest), breath: 1 - l(...u.breathBand, m), shoulder: u.shoulders.reduce((v, a) => v + e(f, m, a), 0) };
  }
  function O(f, m, d, v) {
    const a = (f - w.cx) / w.rx, y = (m - w.cy) / w.ry, x = 1 - a * a - y * y;
    if (x <= 0) return [0, 0];
    const U = l(0, 0.84, x);
    return [d * w.shiftX * U, -v * w.shiftY * U];
  }
  function Y(f, m, d, v) {
    const a = Math.cos(v), y = Math.sin(v), x = f[0] - m, U = f[1] - d;
    f[0] = m + x * a - U * y, f[1] = d + x * y + U * a;
  }
  function z(f, m, d, v = m) {
    const a = O(f[0], f[1], d.angleX / 30, d.angleY / 30);
    f[0] += a[0] * v, f[1] += a[1] * v, !(m <= 0) && Y(f, w.pivotX, w.pivotY, -d.angleZ / 30 * w.maxRoll * m);
  }
  function R(f, m, d, v = 0, a = 1, y = 0) {
    const x = d.breath;
    f[1] -= x * (5 * a + 4 * y), f[0] += (f[0] - u.chest.cx) * 0.012 * x * v, f[0] += d.bodyAngleX / 10 * (7 + 9 * v), Y(f, u.pivotX, u.pivotY, -d.bodyAngleZ / 10 * u.maxRoll * (1 - l(...u.rollBand, m)));
  }
  function F(f, m, d, v, a, y) {
    const x = y;
    x[0] = f, x[1] = m;
    const U = a.gain;
    for (const [te, ie, xe] of d.strands) {
      const de = a.strands?.[te];
      if (!de) continue;
      const Me = xe * 3, W = Math.min(2, Math.floor(Me)), pe = Me - W;
      x[0] += (de[W][0] + (de[W + 1][0] - de[W][0]) * pe) * ie * U, x[1] += (de[W][1] + (de[W + 1][1] - de[W][1]) * pe) * ie * U;
    }
    if (x[0] += (a.bunL[0] * d.bunL + a.bunR[0] * d.bunR) * U, x[1] += (a.bunL[1] * d.bunL + a.bunR[1] * d.bunR) * U, x[1] -= v.browY * 7 * d.brow, d.brow > 0.01) {
      const te = v.browAngle * 0.12 * d.brow;
      x[1] += (f - o.face.brow.cx) * Math.sin(te);
    }
    x[1] += v.mouthOpen * 3.5 * d.jaw;
    const T = v.angleX / 30, $ = v.angleY / 30;
    return x[0] += T * (8 * d.nose + 5 * d.mouth) + (f - o.face.eyeA.cx) * 0.12 * T * d.eyeA - (f - o.face.eyeB.cx) * 0.12 * T * d.eyeB - T * 9 * d.earR + T * 4 * d.earL - T * 10 * (d.bunL + d.bunR), x[1] -= $ * (6 * d.nose + 3 * d.mouth), x[1] += (m - o.face.eyeA.cy) * -0.06 * Math.abs($) * d.eyeA + (m - o.face.eyeB.cy) * -0.06 * Math.abs($) * d.eyeB, z(x, d.head, v, d.turn), R(x, m, v, d.chest, d.breath, d.shoulder), x;
  }
  const M = o.hand, D = M?.elbow ?? [0, 0], oe = M?.wrist ?? [0, 0], ce = M?.knuckle ?? [0, 0], X = M?.contact ?? [0, 0], B = M?.forearmShare ?? 0;
  function G(f, m) {
    return M ? { arm: 1 - l(...M.armBand, m), wrist: 1 - l(...M.wristBand, m), hand: 1 - l(...M.handBand, m), finger: l(...M.fingerXBand, f) * (1 - l(...M.fingerYBand, m)), pinBottom: l(...M.pinBand, m) } : { arm: 0, wrist: 0, hand: 0, finger: 0, pinBottom: 0 };
  }
  const P = (f, m, d, v) => {
    const a = f[0] - m[0], y = f[1] - m[1];
    return [m[0] + a * d - y * v, m[1] + a * v + y * d];
  }, j = (f) => Math.atan2(f[1], f[0]);
  function q(f) {
    const m = [...X];
    z(m, h(...X), f, t(...X)), R(m, X[1], f, 0, 1, 0);
    const d = [...D];
    R(d, D[1], f, 0, 0, 0);
    const a = (j([m[0] - d[0], m[1] - d[1]]) - j([X[0] - D[0], X[1] - D[1]])) * B, y = Math.cos(a), x = Math.sin(a), U = (xe) => {
      const de = P(xe, D, y, x);
      return [de[0] + d[0] - D[0], de[1] + d[1] - D[1]];
    }, T = U(oe), $ = U(X), te = j([m[0] - T[0], m[1] - T[1]]) - j([$[0] - T[0], $[1] - T[1]]), ie = Math.min(1.03, Math.max(0.97, Math.hypot(m[0] - T[0], m[1] - T[1]) / Math.hypot($[0] - T[0], $[1] - T[1])));
    return { tr: U, w: T, b: te, k: ie };
  }
  function K(f, m, d, v, a, y) {
    let x = [f, m];
    x = P(x, ce, Math.cos(v.fingerTap * 0.07 * d.finger), Math.sin(v.fingerTap * 0.07 * d.finger));
    const U = -v.handAngle / 10 * 0.045 * d.wrist, T = -v.armAngle / 10 * 0.015 * d.arm;
    x = P(x, oe, Math.cos(U), Math.sin(U)), x = P(x, D, Math.cos(T), Math.sin(T)), x = a.tr(x);
    const $ = a.b * d.hand, te = 1 + (a.k - 1) * d.hand;
    return x = P(x, a.w, Math.cos($) * te, Math.sin($) * te), x[1] += (m - x[1]) * d.pinBottom, y[0] = x[0], y[1] = x[1], y;
  }
  const le = o.accessories ?? [];
  function ee(f, m, d, v) {
    const a = b(f.pivot[0], f.pivot[1]);
    return F(f.pivot[0], f.pivot[1], a, m, d, v);
  }
  return { IMG: n, EYES: p, MOUTH: V, CHEEKS: I, STRANDS: s, TASSELS: le, headWeight: h, turnWeight: t, baseWeights: b, deformBase: F, applyHead: z, applyBody: R, handWeights: G, handFrame: q, deformHand: K, eyePartY: C, eyePartAlpha: k, tasselAnchor: ee };
}
function gt(o, n) {
  const { IMG: e, EYES: i, MOUTH: p, CHEEKS: g } = o, E = `#version 300 es
  in vec2 aPos; in vec2 aUv;
  uniform vec2 uScale; uniform vec2 uOffset;
  out vec2 vUv;
  void main() { vUv = aUv; gl_Position = vec4(aPos * uScale + uOffset, 0.0, 1.0); }`, _ = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 outColor;
  uniform sampler2D uTex;
  uniform bool uSeamRepair;
  uniform sampler2D uSeamHead;
  uniform vec4 uSeamHeadRect;
  uniform vec4 uSeamBounds;
  uniform bool uNativeGaze;
  uniform sampler2D uNativeIris;
  uniform sampler2D uNativeBackground;
  uniform sampler2D uNativeWindow;
  uniform vec2 uNativeOffset;
  uniform vec4 uRect;        // layer rect in source px
  uniform int uFace;
  uniform float uAlpha;
  uniform vec4 uEyeBox[2];   // x0, x1, -, -
  uniform float uEyeTop[48]; // 2 eyes x EYE_N samples
  uniform float uEyeBot[48];
  uniform vec4 uEyeState[2]; // open, smile, ballX(px), ballY(px)
  uniform vec4 uMouth;       // cx, cy, angle, halfLen
  uniform vec4 uMouthState;  // open, form, bow, -
  uniform vec4 uCheeks;      // x0, y0, x1, y1
  uniform float uCheek;

  const int EYE_N = 24;
  float crv(int e, bool top, float u) {
    float f = clamp(u, 0.0, 1.0) * float(EYE_N - 1);
    int i = min(int(floor(f)), EYE_N - 2);
    float t = f - float(i);
    int k = e * EYE_N + i;
    return top ? mix(uEyeTop[k], uEyeTop[k + 1], t) : mix(uEyeBot[k], uEyeBot[k + 1], t);
  }

  // Upper lid line and lower lid line of eye e at column u, for the current open/smile state.
  // Must match eyeLids() in rig.js, which moves the lash meshes to the same lines.
  // Must match eyeLidsRaw() / eyeLids() in rig.js.
  vec2 eyeLidsRaw(int e, float u) {
    u = clamp(u, 0.0, 1.0);
    vec4 st = uEyeState[e];
    float top = crv(e, true, u), bot = crv(e, false, u);
    float b = 1.0 - st.x, smile = st.y, hump = 4.0 * u * (1.0 - u);
    float H = crv(e, false, 0.5) - crv(e, true, 0.5);
    float arc = mix(uEyeTop[e * EYE_N], uEyeTop[e * EYE_N + EYE_N - 1], u) - 0.3 * H * hump;
    float closed = max(top, bot + 1.0 + (arc - bot - 1.0) * smile);
    return vec2((closed - top) * max(b, -0.07), b > 0.0 ? (closed - bot) * b * smile : 0.0);
  }

  vec2 eyeLids(int e, float u, float top, float bot) {
    vec4 box = uEyeBox[e];
    float du = 5.0 / (box.y - box.x);
    vec2 raw = eyeLidsRaw(e, u);
    vec2 d = (eyeLidsRaw(e, u - 2.0 * du) + 2.0 * eyeLidsRaw(e, u - du) + 3.0 * raw
            + 2.0 * eyeLidsRaw(e, u + du) + eyeLidsRaw(e, u + 2.0 * du)) / 9.0;
    // for hiding the ball take whichever closes more: the smoothed lash can sit a little
    // above the raw lid near the corners, and the gap must show lid skin, not eye white
    return vec2(top + max(d.x, raw.x), bot + min(d.y, raw.y));
  }

  vec4 texAt(vec2 p) { return texture(uTex, (p - uRect.xy) / uRect.zw); }

  // Eye white + iris layer: shown only between the lids (the lids cover it, it never squashes);
  // the iris slides inside the opening for the gaze.
  vec4 eyeBall(int e, vec2 p) {
    vec4 box = uEyeBox[e]; vec4 st = uEyeState[e];
    float u = clamp((p.x - box.x) / (box.y - box.x), 0.0, 1.0);
    float top = crv(e, true, u), bot = crv(e, false, u);
    vec2 lids = eyeLids(e, u, top, bot);
    float v = clamp((p.y - top) / max(bot - top, 1.0), 0.0, 1.0);
    float w = sqrt(4.0 * u * (1.0 - u)) * sqrt(4.0 * v * (1.0 - v));
    vec4 c = texAt(p - vec2(st.z, st.w) * w);
      // the lash covers ~2px of the ball's upper edge, so the cut can sit under it (no seam)
    return c * smoothstep(lids.x - 1.0, lids.x + 0.5, p.y) * (1.0 - smoothstep(lids.y - 0.9, lids.y + 0.6, p.y));
  }

  vec4 mouth(vec2 p, vec4 base) {
    float open = uMouthState.x;
    if (open < 0.01) return base;
    vec2 d = vec2(cos(uMouth.z), sin(uMouth.z)), n = vec2(-d.y, d.x);
    vec2 r = p - uMouth.xy;
    float s = dot(r, d) / uMouth.w, t = dot(r, n);
    float form = uMouthState.y;                       // -1 wide "i" .. +1 round "o"
    float wf = mix(0.78, 0.46, clamp(form * 0.5 + 0.5, 0.0, 1.0));
    float k = 1.0 - (s / wf) * (s / wf);
    if (k <= 0.0) return base;
    float line = uMouthState.z * (1.0 - s * s);
    float hk = pow(k, mix(0.55, 0.85, clamp(form, 0.0, 1.0)));
    float H = mix(20.0, 26.0, clamp(form, 0.0, 1.0));
    float up = line - 0.6 - open * 2.5 * hk;
    float lo = line + open * H * hk;
    float cov = smoothstep(-0.7, 0.7, t - up) * smoothstep(-0.7, 0.7, lo - t);
    if (cov <= 0.0) return base;
    float tv = clamp((t - up) / max(lo - up, 1.0), 0.0, 1.0);
    vec3 col = mix(vec3(0.24, 0.05, 0.08), vec3(0.48, 0.15, 0.19), tv);
    float tongue = smoothstep(0.5, 0.78, tv) * (1.0 - smoothstep(0.45, 0.8, abs(s) / wf));
    col = mix(col, vec3(0.86, 0.44, 0.47), tongue * 0.9);
    float teeth = (1.0 - smoothstep(0.12, 0.22, tv)) * smoothstep(0.25, 0.45, open) * (1.0 - smoothstep(0.55, 0.85, abs(s) / wf));
    col = mix(col, vec3(0.99, 0.96, 0.94), teeth);
    float rim = 1.0 - smoothstep(0.6, 1.8, lo - t);
    col = mix(col, vec3(0.36, 0.09, 0.11), rim * 0.85);
    return vec4(mix(base.rgb, col, cov), 1.0);
  }

  void main() {
    vec2 p = uRect.xy + vUv * uRect.zw;
    vec4 c;
    if (uNativeGaze) {
      // One translated iris, clipped by this eyelid's fixed visibility field.
      // The base already contains the fixed foreground. Add only the change
      // from eye white to iris, preserving lashes/glasses and their antialiasing.
      c = texAt(p);
      vec4 iris = texture(uNativeIris, vUv - uNativeOffset / uRect.zw);
      vec3 background = texture(uNativeBackground, vUv).rgb;
      float visible = texture(uNativeWindow, vUv).r;
      c.rgb = clamp(c.rgb + visible * (iris.rgb - background * iris.a), 0.0, c.a);
    } else if (uFace == 1) {
      c = mouth(p, texAt(p));
      float blush = exp(-dot((p - uCheeks.xy) / vec2(48.0, 22.0), (p - uCheeks.xy) / vec2(48.0, 22.0)))
                  + exp(-dot((p - uCheeks.zw) / vec2(40.0, 20.0), (p - uCheeks.zw) / vec2(40.0, 20.0)));
      c.rgb = mix(c.rgb, c.rgb * vec3(1.0, 0.62, 0.64) , clamp(blush * uCheek * 0.55, 0.0, 1.0) * c.a);
    } else if (uFace >= 2) {
      c = eyeBall(uFace - 2, p);
    } else {
      c = texAt(p);
    }
    if (uSeamRepair) {
      // These original cutouts have complementary coverage. Ordinary over
      // multiplies their two filtered edge alphas and exposes the background.
      // Compensate only the tail's shared cut: corrected tail over head = H+T.
      // This also preserves the partially transparent outer edge at each end.
      // Keep the derivative-based texture lookup outside the per-fragment
      // bounds branch; otherwise some WebGL drivers choose a spurious mip
      // level at that branch boundary and draw a horizontal line there.
      vec4 h = texture(uSeamHead,(p-uSeamHeadRect.xy)/uSeamHeadRect.zw);
      if (all(greaterThanEqual(p,uSeamBounds.xy)) && all(lessThan(p,uSeamBounds.zw)) && c.a > 0.0 && h.a > 0.0) {
        float a = min(1.0,c.a/max(1.0-h.a,0.000001));
        c = vec4(min(c.rgb+h.rgb*a,vec3(a)),a);
      }
    }
    outColor = c * uAlpha;
  }`, H = `#version 300 es
  in vec2 aPos; uniform vec2 uScale; uniform vec2 uOffset;
  void main() { gl_Position = vec4(aPos * uScale + uOffset, 0.0, 1.0); gl_PointSize = 7.0; }`, Z = `#version 300 es
  precision mediump float; uniform vec4 uColor; out vec4 o; void main() { o = uColor; }`;
  function C(u, l, h) {
    const t = u.createProgram();
    for (const [A, b] of [[u.VERTEX_SHADER, l], [u.FRAGMENT_SHADER, h]]) {
      const O = u.createShader(A);
      if (u.shaderSource(O, b), u.compileShader(O), !u.getShaderParameter(O, u.COMPILE_STATUS)) throw new Error(u.getShaderInfoLog(O));
      u.attachShader(t, O), u.deleteShader(O);
    }
    if (u.linkProgram(t), !u.getProgramParameter(t, u.LINK_STATUS)) throw new Error(u.getProgramInfoLog(t));
    const s = {}, c = u.getProgramParameter(t, u.ACTIVE_UNIFORMS);
    for (let A = 0; A < c; A++) {
      const b = u.getActiveUniform(t, A).name.replace("[0]", "");
      s[b] = u.getUniformLocation(t, b);
    }
    return { prog: t, u: s };
  }
  function k(u, l, h, t) {
    const s = [u];
    let c = u;
    for (; c < u + l - 0.5; ) {
      const A = t && c >= t.from && c < t.to ? t.cell : h;
      c = Math.min(u + l, c + A), s.push(c);
    }
    return s;
  }
  function V(u, l, h, t, s = null) {
    const [c, A, b, O] = u, Y = k(c, b, l, s && { from: s.x0, to: s.x1, cell: s.cell }), z = k(A, O, l, s && { from: s.y0, to: s.y1, cell: s.cell }), R = Y.length - 1, F = z.length - 1, M = (R + 1) * (F + 1), D = new Float32Array(M * 2), oe = new Float32Array(M * 2);
    for (let j = 0; j <= F; j++) for (let q = 0; q <= R; q++) {
      const K = j * (R + 1) + q;
      D[K * 2] = Y[q], D[K * 2 + 1] = z[j], oe[K * 2] = (Y[q] - c) / b, oe[K * 2 + 1] = (z[j] - A) / O;
    }
    const ce = [], X = [], B = h.length / t, G = t === 1 ? 0 : t / b, P = B === 1 ? 0 : B / O;
    for (let j = 0; j < F; j++) for (let q = 0; q < R; q++) {
      const K = Math.floor((Y[q] - c) * G) - 2, le = Math.ceil((Y[q + 1] - c) * G) + 2, ee = Math.floor((z[j] - A) * P) - 2, f = Math.ceil((z[j + 1] - A) * P) + 2;
      let m = false;
      for (let x = Math.max(0, ee); x < Math.min(B, f) && !m; x += 1) for (let U = Math.max(0, K); U < Math.min(t, le); U += 1) if (h[x * t + U] > 3) {
        m = true;
        break;
      }
      if (!m) continue;
      const d = j * (R + 1) + q, v = d + 1, a = d + R + 1, y = a + 1;
      ce.push(d, v, a, v, y, a), X.push(d, v, d, a, v, a), q === R - 1 && X.push(v, y), j === F - 1 && X.push(a, y);
    }
    return { rect: u, cols: R, rows: F, rest: D, uv: oe, pos: new Float32Array(D), tris: new Uint32Array(ce), lines: new Uint32Array(X) };
  }
  function I(u) {
    const l = new Uint8Array(u.rest.length / 2);
    for (const b of u.tris) l[b] = 1;
    for (const b of u.lines) l[b] = 1;
    let h = 0;
    for (const b of l) h += b;
    if (h === l.length) return u;
    const t = new Uint32Array(l.length), s = new Float32Array(h * 2), c = new Float32Array(h * 2), A = new Float32Array(h * 2);
    for (let b = 0, O = 0; b < l.length; b++) if (l[b]) {
      t[b] = O;
      for (let Y = 0; Y < 2; Y++) s[O * 2 + Y] = u.rest[b * 2 + Y], c[O * 2 + Y] = u.uv[b * 2 + Y], A[O * 2 + Y] = u.pos[b * 2 + Y];
      O++;
    }
    return { ...u, rest: s, uv: c, pos: A, tris: u.tris.map((b) => t[b]), lines: u.lines.map((b) => t[b]) };
  }
  class w {
    constructor(l, { padTop: h = 0, padSide: t = 0 } = {}) {
      this.pad = { top: h, side: t };
      const s = l.getContext("webgl2", { premultipliedAlpha: true, antialias: true, alpha: true, preserveDrawingBuffer: true });
      if (!s) throw new Error("WebGL2 is not available");
      this.gl = s, this.canvas = l, this.main = C(s, E, _), this.line = C(s, H, Z), this.layers = [], this.textures = /* @__PURE__ */ new Set(), this.geometries = /* @__PURE__ */ new Map(), s.enable(s.BLEND), s.blendFunc(s.ONE, s.ONE_MINUS_SRC_ALPHA);
    }
    texture(l, { red: h = null } = {}) {
      const t = this.gl, s = t.createTexture();
      if (this.textures.add(s), t.bindTexture(t.TEXTURE_2D, s), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true), h) {
        const c = t.getParameter(t.UNPACK_ALIGNMENT);
        t.pixelStorei(t.UNPACK_ALIGNMENT, 1), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        try {
          t.texImage2D(t.TEXTURE_2D, 0, t.R8, l.width, l.height, 0, t.RED, t.UNSIGNED_BYTE, h);
        } finally {
          t.pixelStorei(t.UNPACK_ALIGNMENT, c), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        }
      } else t.texImage2D(t.TEXTURE_2D, 0, t.RGBA, t.RGBA, t.UNSIGNED_BYTE, l);
      return t.generateMipmap(t.TEXTURE_2D), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MIN_FILTER, t.LINEAR_MIPMAP_LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MAG_FILTER, t.LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_S, t.CLAMP_TO_EDGE), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_T, t.CLAMP_TO_EDGE), s;
    }
    geometry(l) {
      const h = this.geometries.get(l);
      if (h) return h;
      const t = this.gl, s = t.createVertexArray();
      t.bindVertexArray(s);
      const c = t.createBuffer();
      t.bindBuffer(t.ARRAY_BUFFER, c), t.bufferData(t.ARRAY_BUFFER, l.pos, t.DYNAMIC_DRAW);
      for (const R of [this.main, this.line]) {
        const F = t.getAttribLocation(R.prog, "aPos");
        t.enableVertexAttribArray(F), t.vertexAttribPointer(F, 2, t.FLOAT, false, 0, 0);
      }
      const A = t.createBuffer();
      t.bindBuffer(t.ARRAY_BUFFER, A), t.bufferData(t.ARRAY_BUFFER, l.uv, t.STATIC_DRAW);
      const b = t.getAttribLocation(this.main.prog, "aUv");
      t.enableVertexAttribArray(b), t.vertexAttribPointer(b, 2, t.FLOAT, false, 0, 0);
      const O = t.createBuffer();
      t.bindBuffer(t.ELEMENT_ARRAY_BUFFER, O), t.bufferData(t.ELEMENT_ARRAY_BUFFER, l.tris, t.STATIC_DRAW), t.bindVertexArray(null);
      const Y = t.createBuffer();
      t.bindBuffer(t.ELEMENT_ARRAY_BUFFER, Y), t.bufferData(t.ELEMENT_ARRAY_BUFFER, l.lines, t.STATIC_DRAW);
      const z = { vao: s, posBuf: c, uvBuf: A, triBuf: O, lineBuf: Y };
      return this.geometries.set(l, z), z;
    }
    addLayer(l, h, t, s = {}) {
      const c = this.geometry(t), A = { name: l, mesh: t, tex: this.texture(h), ...c, visible: true, face: !!s.face, eyeBall: s.eyeBall, color: s.color || [1, 1, 1, 1] };
      return this.layers.push(A), A;
    }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      const l = this.gl;
      for (const h of this.textures) l.deleteTexture(h);
      this.textures.clear();
      for (const h of this.geometries.values()) {
        l.deleteVertexArray(h.vao);
        for (const t of [h.posBuf, h.uvBuf, h.triBuf, h.lineBuf]) l.deleteBuffer(t);
      }
      this.geometries.clear(), this.pointVao && l.deleteVertexArray(this.pointVao), this.pointBuf && l.deleteBuffer(this.pointBuf), l.deleteProgram(this.main.prog), l.deleteProgram(this.line.prog), this.layers.length = 0;
    }
    resize() {
      const l = this.canvas, h = Math.min(window.devicePixelRatio || 1, 2), t = Math.round(l.getBoundingClientRect().width * h), s = Math.round(l.getBoundingClientRect().height * h);
      (l.width !== t || l.height !== s) && (l.width = t, l.height = s);
      const c = Math.min(t / (e.w * (1 + 2 * this.pad.side)), s / (e.h * (1 + this.pad.top))) * (this.view?.zoom ?? 1), A = this.view?.center ? t * 0.5 - this.view.center[0] * c : (t - e.w * c) / 2, b = this.view?.center ? s * 0.47 - this.view.center[1] * c : s - e.h * c;
      this.scale = [2 * c / t, -2 * c / s], this.offset = [-1 + 2 * (A + (this.sceneOffset?.[0] ?? 0) * c) / t, 1 - 2 * (b + (this.sceneOffset?.[1] ?? 0) * c) / s], this.pxScale = c, this.pxOff = [A, b];
    }
    draw(l) {
      const h = this.gl;
      this.resize(), h.viewport(0, 0, this.canvas.width, this.canvas.height), h.clearColor(0, 0, 0, 0), h.clear(h.COLOR_BUFFER_BIT);
      const t = this.main;
      h.useProgram(t.prog), h.uniform2fv(t.u.uScale, this.scale), h.uniform2fv(t.u.uOffset, this.offset), h.uniform1i(t.u.uTex, 0), h.uniform1i(t.u.uNativeIris, 1), h.uniform1i(t.u.uNativeBackground, 2), h.uniform1i(t.u.uNativeWindow, 3), h.uniform4fv(t.u.uEyeBox, i.flatMap((s) => [s.x0, s.x1, 0, 0])), h.uniform1fv(t.u.uEyeTop, i.flatMap((s) => s.top)), h.uniform1fv(t.u.uEyeBot, i.flatMap((s) => s.bot)), h.uniform4fv(t.u.uEyeState, l.eyes), h.uniform4f(t.u.uMouth, p.cx, p.cy, p.angle, p.halfLen), h.uniform4f(t.u.uMouthState, l.mouthOpen, l.mouthForm, p.bow, 0), h.uniform4f(t.u.uCheeks, g[0][0], g[0][1], g[1][0], g[1][1]), h.uniform1f(t.u.uCheek, l.cheek), h.activeTexture(h.TEXTURE0);
      for (const s of this.layers) !s.visible || s.overlay || this.drawLayer(s, s.alpha ?? 1);
      if (this.original && l.originalAlpha > 0 && this.drawLayer(this.original, l.originalAlpha), l.showMesh) {
        const s = this.line;
        h.useProgram(s.prog), h.uniform2fv(s.u.uScale, this.scale), h.uniform2fv(s.u.uOffset, this.offset);
        for (const c of this.layers) !c.visible || c.overlay || (h.bindVertexArray(c.vao), h.bindBuffer(h.ELEMENT_ARRAY_BUFFER, c.lineBuf), h.uniform4fv(s.u.uColor, c.color), h.drawElements(h.LINES, c.mesh.lines.length, h.UNSIGNED_INT, 0), h.bindBuffer(h.ELEMENT_ARRAY_BUFFER, c.triBuf));
        l.joints?.length && this.drawPoints(l.joints), h.bindVertexArray(null);
      }
    }
    drawLayer(l, h) {
      const t = this.gl, s = this.main;
      t.useProgram(s.prog);
      t.uniform1i(s.u.uSeamRepair,l.seamHead?1:0);
      if (l.seamHead) {
        t.activeTexture(t.TEXTURE4);t.bindTexture(t.TEXTURE_2D,l.seamHead.tex);
        t.uniform1i(s.u.uSeamHead,4);t.uniform4fv(s.u.uSeamHeadRect,l.seamHead.rect);t.uniform4fv(s.u.uSeamBounds,l.seamHead.bounds);
      }
      if (t.useProgram(s.prog), t.bindVertexArray(l.vao), t.bindBuffer(t.ARRAY_BUFFER, l.posBuf), t.bufferSubData(t.ARRAY_BUFFER, 0, l.mesh.pos), t.uniform1i(s.u.uNativeGaze, l.nativeGaze ? 1 : 0), l.nativeGaze) {
        const c = l.nativeGaze;
        for (const [A, b] of [[1, c.iris], [2, c.background], [3, c.mask]]) t.activeTexture(t.TEXTURE0 + A), t.bindTexture(t.TEXTURE_2D, b);
        t.uniform2fv(s.u.uNativeOffset, c.offset);
      }
      t.activeTexture(t.TEXTURE0), t.bindTexture(t.TEXTURE_2D, l.tex), t.uniform4fv(s.u.uRect, l.mesh.rect), t.uniform1i(s.u.uFace, l.eyeBall !== void 0 ? 2 + l.eyeBall : l.face ? 1 : 0), t.uniform1f(s.u.uAlpha, h), t.drawElements(t.TRIANGLES, l.mesh.tris.length, t.UNSIGNED_INT, 0);
    }
    drawPoints(l) {
      const h = this.gl, t = this.line;
      if (!this.pointBuf) {
        this.pointBuf = h.createBuffer(), this.pointVao = h.createVertexArray(), h.bindVertexArray(this.pointVao), h.bindBuffer(h.ARRAY_BUFFER, this.pointBuf);
        const s = h.getAttribLocation(t.prog, "aPos");
        h.enableVertexAttribArray(s), h.vertexAttribPointer(s, 2, h.FLOAT, false, 0, 0);
      }
      h.bindVertexArray(this.pointVao), h.bindBuffer(h.ARRAY_BUFFER, this.pointBuf), h.bufferData(h.ARRAY_BUFFER, new Float32Array(l.flat()), h.DYNAMIC_DRAW), h.uniform4f(t.u.uColor, 1, 0.85, 0.2, 1), h.drawArrays(h.POINTS, 0, l.length);
    }
    toImage(l, h) {
      if (!this.pxOff) return null;
      const t = this.canvas.width / this.canvas.clientWidth;
      return [(l * t - this.pxOff[0]) / this.pxScale, (h * t - this.pxOff[1]) / this.pxScale];
    }
  }
  return { Renderer: w, buildGrid: V, compactGrid: I };
}
function yt(o, n) {
  const { applyHead: e, applyBody: i, TASSELS: p, tasselAnchor: g } = o, E = (n.strands ?? []).map((t) => {
    if (t.nodes.length === 4) return t;
    const s = Array.from({ length: 4 }, (c, A) => {
      const b = A / 3 * (t.nodes.length - 1), O = Math.min(t.nodes.length - 2, Math.floor(b)), Y = b - O;
      return [0, 1].map((z) => t.nodes[O][z] + (t.nodes[O + 1][z] - t.nodes[O][z]) * Y);
    });
    return { ...t, nodes: s };
  }), _ = [0, 300, 200, 140], H = 0.9, Z = 7, C = { stiff: 1.7, damp: 1.6, couple: 0.85, reach: 0.9, bind: 4 }, k = Math.min(6, E.filter((t) => t.name.startsWith("bang")).length), V = { freq: 0.7, zeta: 0.22, hang: 0.85, inertia: 0.32, wind: 0.03, max: 0.55, smooth: 6 }, I = (t, s) => [t[0] * Math.cos(s) - t[1] * Math.sin(s), t[0] * Math.sin(s) + t[1] * Math.cos(s)], w = (t, s) => {
    const c = Math.hypot(t[0], t[1]);
    if (c < 1e-6) return t;
    const A = s * Math.tanh(c / s) / c;
    return [t[0] * A, t[1] * A];
  }, u = Object.fromEntries(Object.entries(n.buns ?? {}).map(([t, s]) => [t, { at: [s.cx, s.cy], k: 260, c: 11, hang: 3, max: 4 }])), l = (t, s) => {
    const c = Math.hypot(t[0], t[1]);
    c > s && (t[0] *= s / c, t[1] *= s / c);
  };
  class h {
    constructor() {
      this.gain = 1, this.out = { gain: 1, bunL: [0, 0], bunR: [0, 0] }, this.hair = {};
      for (const s of Object.keys(u)) this.hair[s] = { p: null, v: [0, 0] }, this.out[s] = [0, 0];
      this.strands = E.map(() => ({ p: null, v: [[0, 0], [0, 0], [0, 0], [0, 0]] })), this.out.strands = E.map(() => [[0, 0], [0, 0], [0, 0], [0, 0]]), this.chains = p.map((s) => {
        const c = s.tip[0] - s.pivot[0], A = s.tip[1] - s.pivot[1], b = Math.hypot(c, A), O = [c / b, A / b];
        return { t: s, dir: O, L1: b * s.split, L2: b * (1 - s.split), pts: null, prev: null, phi: [0, 0], anchor: [0, 0] };
      }), this.time = 0;
    }
    hairAnchor(s, c) {
      const A = [s[0], s[1]];
      return e(A, 1, c), i(A, s[1], c), A;
    }
    step(s, c) {
      const A = Math.max(1, Math.ceil(c / 0.004166666666666667)), b = Math.min(c, 0.05) / A, O = -s.angleZ / 30 * n.head.maxRoll - s.bodyAngleZ / 10 * n.body.maxRoll, Y = this.gain;
      E.forEach((R, F) => {
        const M = this.strands[F], D = this.out.strands[F], oe = R.nodes.map((X) => this.hairAnchor(X, s));
        M.p || (M.p = oe.map((X) => [...X]));
        const ce = F * 1.7;
        for (let X = 0; X < A; X++) {
          const B = this.time + X * b;
          for (let G = 1; G < 4; G++) {
            const P = Math.hypot(R.nodes[G][0] - R.nodes[0][0], R.nodes[G][1] - R.nodes[0][1]), j = (Math.sin(B * 1.3) * 0.5 + Math.sin(B * 3.1) * 0.3 + Math.sin(B * 4.7 + ce) * 0.2) * R.max * 0.1 * G / 3, q = [M.p[G - 1][0] - oe[G - 1][0], M.p[G - 1][1] - oe[G - 1][1]], K = oe[G][0] + q[0] * H * C.couple - Math.sin(O) * P * 0.12 + j, le = oe[G][1] + q[1] * H * C.couple, ee = _[G] * R.k * C.stiff / Math.max(0.35, Y), f = Z * C.damp * Math.sqrt(C.stiff) / Math.max(0.5, Math.sqrt(Y)), m = M.v[G], d = M.p[G];
            m[0] += (ee * (K - d[0]) - f * m[0]) * b, m[1] += (ee * (le - d[1]) - f * m[1]) * b, d[0] += m[0] * b, d[1] += m[1] * b;
          }
          M.p[0] = [...oe[0]];
        }
        for (let X = 0; X < 4; X++) {
          const B = [M.p[X][0] - oe[X][0], M.p[X][1] - oe[X][1]];
          D[X] = w(B, Math.max(0.5, R.max * C.reach * Math.max(1, Y) * X / 3));
        }
      });
      for (const [R, F] of Object.entries(u)) {
        const M = this.hair[R], D = this.hairAnchor(F.at, s), oe = Math.sin(this.time * 1.3 + F.at[0] * 0.01) * 0.6 + Math.sin(this.time * 2.9 + F.at[1] * 0.02) * 0.4, ce = D[0] - Math.sin(O) * F.hang + oe * F.max * 0.12, X = D[1];
        M.p || (M.p = [ce, X]);
        const B = F.k / Math.max(0.35, Y), G = F.c / Math.max(0.5, Math.sqrt(Y));
        for (let j = 0; j < A; j++) M.v[0] += (B * (ce - M.p[0]) - G * M.v[0]) * b, M.v[1] += (B * (X - M.p[1]) - G * M.v[1]) * b, M.p[0] += M.v[0] * b, M.p[1] += M.v[1] * b;
        const P = [M.p[0] - D[0], M.p[1] - D[1]];
        l(P, F.max * Math.max(1, Y)), this.out[R] = P;
      }
      this.out.gain = 1;
      const z = this.out.strands;
      for (let R = 0; R < C.bind; R++) for (let F = 1; F < 4; F++) {
        const M = z.slice(0, k).map((D) => [...D[F]]);
        for (let D = 0; D < k; D++) {
          const oe = M[Math.max(0, D - 1)], ce = M[Math.min(k - 1, D + 1)];
          for (const X of [0, 1]) z[D][F][X] = M[D][X] * 0.5 + (oe[X] + ce[X]) * 0.25;
        }
      }
      for (const R of this.chains) {
        const F = g(R.t, s, this.out, [0, 0]);
        R.st || (R.st = { th: [0, 0], w: [0, 0], pos: [...F], vel: [0, 0], acc: [0, 0] });
        const M = R.st, D = V, oe = [(F[0] - M.pos[0]) / Math.max(c, 1e-3), (F[1] - M.pos[1]) / Math.max(c, 1e-3)], ce = 1 - Math.exp(-c * D.smooth), X = [(oe[0] - M.vel[0]) / Math.max(c, 1e-3), (oe[1] - M.vel[1]) / Math.max(c, 1e-3)];
        M.acc = [M.acc[0] + (X[0] - M.acc[0]) * ce, M.acc[1] + (X[1] - M.acc[1]) * ce], M.vel = [M.vel[0] + (oe[0] - M.vel[0]) * ce, M.vel[1] + (oe[1] - M.vel[1]) * ce], M.pos = [...F];
        const B = [-R.dir[1], R.dir[0]], G = -(M.acc[0] * B[0] + M.acc[1] * B[1]) / (R.L1 + R.L2) * D.inertia, P = (Math.sin(this.time * 0.9 + R.t.pivot[0]) * 0.6 + Math.sin(this.time * 0.37 + R.t.pivot[1]) * 0.4) * D.wind, j = -O * D.hang + P, q = 2 * Math.PI * D.freq / Math.sqrt(Math.max(0.4, Y)), K = q * 1.35;
        for (let m = 0; m < A; m++) {
          const d = -q * q * (M.th[0] - j) - 2 * D.zeta * q * M.w[0] + G;
          M.w[0] += d * b, M.th[0] += M.w[0] * b;
          const v = -K * K * (M.th[1] - M.th[0]) - 2 * D.zeta * K * M.w[1] + G * 0.4 + d * 0.5;
          M.w[1] += v * b, M.th[1] += M.w[1] * b;
        }
        M.th[0] = Math.max(-0.55, Math.min(D.max, M.th[0])), M.th[1] = Math.max(-0.55 * 1.4, Math.min(D.max * 1.4, M.th[1])), R.phi = [M.th[0], M.th[1]];
        const le = I(R.dir, M.th[0]), ee = I(R.dir, M.th[1]), f = [F[0] + le[0] * R.L1, F[1] + le[1] * R.L1];
        R.pts = [[...F], f, [f[0] + ee[0] * R.L2, f[1] + ee[1] * R.L2]], R.anchor = F;
      }
      return this.time += c, this.out;
    }
  }
  return { Physics: h };
}
function St(o, n) {
  const { baseWeights: e, deformBase: i, MOUTH: p } = o, g = (s, c, A) => {
    const b = Math.min(1, Math.max(0, (A - s) / (c - s)));
    return b * b * (3 - 2 * b);
  }, E = n.mouth.area, _ = { a: { sprite: "mouth_a", ref: 0.9, width: 1 }, aHalf: { sprite: "mouth_a_half", ref: 0.55, width: 1 }, i: { sprite: "mouth_i", ref: 0.55, width: 1 }, e: { sprite: "mouth_a_half", ref: 0.65, width: 1.06 }, o: { sprite: "mouth_o", ref: 0.75, width: 1 }, u: { sprite: "mouth_o", ref: 0.75, width: 0.78 } }, H = 0.16;
  function Z(s, c) {
    const b = (z, R, F) => z >= R - (c ? 0.07 : 0) && z < F + (c ? 0.07 : 0), O = [["i", -9, -0.55], ["e", -0.55, -0.2], ["a", -0.2, 0.35], ["o", 0.35, 0.75], ["u", 0.75, 9]], Y = c && O.find((z) => z[0] === c || c === "aHalf" && z[0] === "a");
    return Y && b(s, Y[1], Y[2]) ? Y[0] : O.find((z) => s >= z[1] && s < z[2])[0];
  }
  const C = 0.75, k = 0.3, V = 0.06;
  function I(s, c) {
    return s >= C ? null : s < k ? c >= 0.5 ? "eyes_smile" : "eyes_closed" : "eyes_half";
  }
  function w(s, c, A = null) {
    if (s < H) return null;
    const b = Z(c, A);
    return b === "a" ? s >= 0.6 ? "a" : "aHalf" : b;
  }
  function u(s) {
    return p.cy + (s - p.cx) * Math.tan(p.angle);
  }
  function l() {
    return E.cx;
  }
  function h(s, c) {
    const A = Math.cos(-E.angle), b = Math.sin(-E.angle), O = s - E.cx, Y = c - E.cy, z = (O * A - Y * b) / E.rx, R = (O * b + Y * A) / E.ry;
    return 1 - g(0.55, 0.95, Math.hypot(z, R));
  }
  function t(s, c, A, b, O) {
    const Y = {}, z = (B) => B.startsWith("eyes_half") ? 0 : B.startsWith("eyes_") ? 1 : 2, R = Object.entries(c.layers).sort((B, G) => z(B[0]) - z(G[0]));
    for (const [B, G] of R) {
      const P = b(G, n.mesh.spriteCell, O(A[B]), A[B].width), j = [], q = [];
      for (let le = 0; le < P.rest.length / 2; le++) {
        const ee = P.rest[le * 2], f = P.rest[le * 2 + 1];
        j.push(e(ee, f, 0)), q.push(B.startsWith("mouth") ? h(ee, f) : 0);
      }
      const K = s.addLayer(B, A[B], P, { color: [0.4, 1, 0.8, 0.6] });
      K.visible = false, Y[B] = { mesh: P, W: j, inner: q, layer: K };
    }
    const F = [0, 0];
    let M = null;
    const D = [0, 1].map(() => ({ cur: "open", prev: "open", t: 1 })), oe = [0, 1].map((B) => ["eyes_half", "eyes_closed", "eyes_smile"].some((G) => Y[`${G}_${B}`])), ce = Object.values(_).some((B) => Y[B.sprite]);
    function X(B, G, P, j, q = 1) {
      const K = B.mesh.rest, le = B.mesh.pos;
      for (let ee = 0; ee < B.W.length; ee++) {
        let f = K[ee * 2], m = K[ee * 2 + 1];
        const d = B.inner[ee];
        if (d > 0) {
          const v = u(f);
          m = v + (m - v) * (1 + (j - 1) * d), f = l() + (f - l()) * (1 + (q - 1) * d);
        }
        i(f, m, B.W[ee], G, P, F), le[ee * 2] = F[0], le[ee * 2 + 1] = F[1];
      }
    }
    return { update(B, G, P = 1 / 60) {
      for (const m of Object.values(Y)) m.layer.visible = false;
      const j = [false, false], q = [[B.eyeROpen, B.eyeSmile], [B.eyeLOpen, B.eyeSmileL ?? B.eyeSmile]], K = q.map(([m]) => m);
      q.forEach(([m, d], v) => {
        const a = D[v], y = I(m, d) ?? "open";
        if (!oe[v] || y !== "open" && !Y[`${y}_${v}`]) {
          a.cur = "open", a.prev = "open", a.t = 1;
          return;
        }
        K[v] = 1, y !== a.cur && (a.prev = a.cur, a.cur = y, a.t = 0), a.t = Math.min(1, a.t + P / V);
        const x = g(0, 1, a.t), U = ($, te) => {
          if ($ === "open" || te <= 1e-3) return;
          const ie = Y[`${$}_${v}`];
          ie && (ie.layer.visible = true, ie.layer.alpha = te, X(ie, B, G, 1));
        }, T = ($) => $ === "open" ? -1 : $ === "eyes_half" ? 0 : 1;
        a.t >= 1 ? U(a.cur, 1) : T(a.cur) > T(a.prev) ? (U(a.prev, 1), U(a.cur, x)) : (U(a.cur, 1), U(a.prev, 1 - x)), j[v] = a.cur !== "open" && x >= 0.999;
      });
      const le = w(B.mouthOpen, B.mouthForm, M);
      M = le;
      const ee = le && _[le], f = ee && Y[ee.sprite];
      if (f) {
        f.layer.visible = true, f.layer.alpha = g(H, H + 0.04, B.mouthOpen);
        const m = Math.min(1.1, Math.max(0.5, B.mouthOpen / ee.ref));
        X(f, B, G, m, ee.width);
      }
      return { eyes: j, eyeOpen: K, mouth: f ? le : null, mouthReady: le ? !!f : ce };
    } };
  }
  return { createSprites: t, mouthShape: w, eyeSprite: I };
}
const Ot = /* @__PURE__ */ new Set(["angleX", "angleY", "angleZ", "bodyAngleX", "bodyAngleZ", "armAngle", "handAngle", "gazeX", "gazeY"]), Ke = { nod: { label: "Nod", dur: 1.7, tracks: { angleY: [[0, 0], [0.32, -13], [0.62, 2], [0.95, -9], [1.3, 1], [1.7, 0]], angleZ: [[0, 0], [0.4, -2], [1, -1], [1.7, 0]], bodyAngleX: [[0, 0], [0.5, -1.5], [1.7, 0]], eyeSmile: [[0, 0], [0.3, 0.45], [1.3, 0.45], [1.7, 0]], eyeOpen: [[0, 1], [0.3, 0.72], [1.3, 0.72], [1.7, 1]], mouthOpen: [[0, 0], [0.3, 0.12], [1.3, 0.12], [1.7, 0]], mouthForm: [[0, 0], [0.3, -0.6], [1.7, -0.3]] } }, tilt: { label: "Head tilt", dur: 2.6, tracks: { angleZ: [[0, 0], [0.55, 17], [2, 15], [2.6, 0]], angleX: [[0, 0], [0.6, 8], [2, 7], [2.6, 0]], angleY: [[0, 0], [0.6, 4], [2.6, 0]], bodyAngleZ: [[0, 0], [0.8, 3], [2, 3], [2.6, 0]], gazeX: [[0, 0], [0.4, 0.5], [2.1, 0.4], [2.6, 0]], gazeY: [[0, 0], [0.4, 0.35], [2.1, 0.3], [2.6, 0]], browAngle: [[0, 0], [0.5, -0.7], [2.1, -0.6], [2.6, 0]], browY: [[0, 0], [0.5, 0.35], [2.1, 0.3], [2.6, 0]] } }, think: { label: "Thinking", dur: 3.6, tracks: { angleX: [[0, 0], [0.7, -11], [3, -9], [3.6, 0]], angleY: [[0, 0], [0.7, 9], [3, 8], [3.6, 0]], angleZ: [[0, 0], [0.8, 6], [3, 5], [3.6, 0]], gazeX: [[0, 0], [0.35, -0.8], [3.1, -0.7], [3.6, 0]], gazeY: [[0, 0], [0.35, 0.7], [3.1, 0.6], [3.6, 0]], handAngle: [[0, 0], [0.6, 3], [3, 3], [3.6, 0]], fingerTap: [[0, 0], [0.9, 0], [1.05, 1], [1.2, 0], [1.4, 1], [1.55, 0], [1.75, 1], [1.9, 0], [2.3, 0], [2.45, 1], [2.6, 0], [3.6, 0]], browY: [[0, 0], [0.6, 0.25], [3, 0.2], [3.6, 0]], browAngle: [[0, 0], [0.6, -0.3], [3, -0.3], [3.6, 0]], mouthForm: [[0, 0], [0.6, 0.4], [3.6, 0]] } }, giggle: { label: "Chuckle", dur: 2.2, tracks: { eyeOpen: [[0, 1], [0.2, 0], [1.8, 0], [2.2, 1]], eyeSmile: [[0, 0], [0.2, 1], [1.8, 1], [2.2, 0]], mouthOpen: [[0, 0], [0.2, 0.5], [0.45, 0.32], [0.7, 0.55], [0.95, 0.34], [1.2, 0.5], [1.8, 0.3], [2.1, 0]], mouthForm: [[0, 0], [0.2, -0.8], [2.2, -0.2]], blush: [[0, 0], [0.3, 0.7], [1.8, 0.7], [2.2, 0.1]], angleY: [[0, 0], [0.2, -5], [0.45, -1], [0.7, -6], [0.95, -2], [1.2, -5], [1.6, -2], [2.2, 0]], angleZ: [[0, 0], [0.3, -6], [1.8, -5], [2.2, 0]], bodyAngleZ: [[0, 0], [0.25, 2], [0.5, -1], [0.75, 2], [1, -1], [1.3, 1.5], [2.2, 0]], browY: [[0, 0], [0.3, 0.3], [1.8, 0.3], [2.2, 0]] } }, surprise: { label: "Surprise", dur: 2, tracks: { angleY: [[0, 0], [0.12, 10], [0.5, 6], [1.5, 5], [2, 0]], angleX: [[0, 0], [0.12, -4], [2, 0]], bodyAngleX: [[0, 0], [0.15, -4], [1.5, -3], [2, 0]], eyeOpen: [[0, 1], [0.1, 1.25], [1.5, 1.2], [2, 1]], browY: [[0, 0], [0.1, 1], [1.5, 0.9], [2, 0]], mouthOpen: [[0, 0], [0.12, 0.6], [1.4, 0.45], [2, 0]], mouthForm: [[0, 0], [0.12, 0.6], [1.5, 0.55], [2, 0]], armAngle: [[0, 0], [0.15, -4], [1.5, -3], [2, 0]] } }, shy: { label: "Shy", dur: 3.2, tracks: { angleX: [[0, 0], [0.6, 14], [2.6, 12], [3.2, 0]], angleY: [[0, 0], [0.6, -9], [2.6, -8], [3.2, 0]], angleZ: [[0, 0], [0.7, -8], [2.6, -7], [3.2, 0]], gazeX: [[0, 0], [0.3, 0.8], [1.6, 0.8], [1.9, -0.3], [2.2, 0.8], [2.8, 0.6], [3.2, 0]], gazeY: [[0, 0], [0.3, -0.5], [2.8, -0.4], [3.2, 0]], eyeOpen: [[0, 1], [0.5, 0.75], [2.7, 0.75], [3.2, 1]], eyeSmile: [[0, 0], [0.5, 0.5], [2.7, 0.5], [3.2, 0]], blush: [[0, 0], [0.8, 1], [2.7, 1], [3.2, 0]], browAngle: [[0, 0], [0.5, -0.6], [2.7, -0.5], [3.2, 0]], mouthForm: [[0, 0], [0.5, -0.4], [3.2, 0]], handAngle: [[0, 0], [0.8, 4], [2.6, 4], [3.2, 0]] } }, no: { label: "Shake head", dur: 1.9, tracks: { angleX: [[0, 0], [0.2, 13], [0.45, -13], [0.7, 12], [0.95, -10], [1.2, 5], [1.5, 0]], angleY: [[0, 0], [0.2, -3], [1.3, -3], [1.9, 0]], bodyAngleX: [[0, 0], [0.3, 1.5], [0.6, -1.5], [0.9, 1], [1.3, 0]], eyeOpen: [[0, 1], [0.15, 0], [1.4, 0], [1.9, 1]], eyeSmile: [[0, 0], [0.15, 1], [1.4, 1], [1.9, 0]], browAngle: [[0, 0], [0.2, -0.5], [1.4, -0.5], [1.9, 0]] } }, wink: { label: "Wink", dur: 2, tracks: { angleZ: [[0, 0], [0.35, -13], [1.5, -12], [2, 0]], angleX: [[0, 0], [0.35, 9], [1.5, 8], [2, 0]], bodyAngleZ: [[0, 0], [0.5, -2], [1.5, -2], [2, 0]], eyeOpenL: [[0, 1], [0.25, 1], [0.4, 0], [1.4, 0], [1.6, 1]], eyeSmileL: [[0, 0], [0.3, 1], [1.5, 1], [1.7, 0]], mouthOpen: [[0, 0], [2, 0]], mouthForm: [[0, 0], [0.35, -0.8], [2, 0]], blush: [[0, 0], [0.4, 0.5], [1.6, 0.5], [2, 0]] } }, greet: { label: "Greeting", dur: 2.6, tracks: { angleY: [[0, 0], [0.7, -18], [1.2, -17], [1.9, 2], [2.6, 0]], bodyAngleX: [[0, 0], [0.8, 2], [1.8, 0]], bodyAngleZ: [[0, 0], [0.8, 1.5], [2, 0]], armAngle: [[0, 0], [0.8, 3], [2, 0]], eyeOpen: [[0, 1], [0.5, 0], [1.4, 0], [1.8, 1]], eyeSmile: [[0, 0], [0.5, 1], [1.6, 1], [2.3, 0.4], [2.6, 0]], mouthOpen: [[0, 0], [1.6, 0], [1.8, 0.3], [2.3, 0.2], [2.6, 0]], mouthForm: [[0, 0], [1.6, -0.8], [2.6, -0.3]], blush: [[0, 0], [1.6, 0.3], [2.6, 0]] } } }, Je = { lookAround: { label: "Look around", dur: 5.2, idle: true, tracks: { gazeX: [[0, 0], [0.25, -0.85], [1.5, -0.8], [1.8, 0.1], [2.1, 0.85], [3.4, 0.8], [3.7, 0], [5.2, 0]], gazeY: [[0, 0], [0.25, 0.15], [1.8, 0.25], [2.1, 0.1], [3.7, 0], [5.2, 0]], angleX: [[0, 0], [0.7, -20], [1.6, -18], [2.5, 19], [3.5, 17], [4.4, 0], [5.2, 0]], angleY: [[0, 0], [0.7, 3], [1.8, 5], [2.5, 3], [4.4, 0]], angleZ: [[0, 0], [0.8, 4], [1.8, 0], [2.6, -4], [4.4, 0]], bodyAngleX: [[0, 0], [1, -4], [2.8, 4], [4.6, 0]], bodyAngleZ: [[0, 0], [1, 1.5], [2.8, -1.5], [4.6, 0]], handAngle: [[0, 0], [1, -2], [2.8, 2], [4.6, 0]], browY: [[0, 0], [0.5, 0.35], [3.6, 0.3], [4.4, 0]], breath: [[0, 0.2], [0.6, 0.85], [3.6, 0.7], [4.6, 0], [5.2, 0.1]] } }, glance: { label: "Side glance", dur: 4.6, idle: true, tracks: { gazeX: [[0, 0], [0.18, 0.9], [2.6, 0.85], [2.9, 0.15], [3.2, 0], [4.6, 0]], gazeY: [[0, 0], [0.18, 0.4], [2.6, 0.35], [3.2, 0]], angleX: [[0, 0], [0.6, 13], [2.6, 11], [3.6, 0]], angleY: [[0, 0], [0.6, 6], [2.6, 5], [3.6, 0]], angleZ: [[0, 0], [0.7, -5], [2.6, -4], [3.6, 0]], bodyAngleX: [[0, 0], [1, 2.5], [2.8, 2], [4, 0]], eyeOpen: [[0, 1], [0.3, 1.06], [2.5, 1.05], [2.8, 0.85], [3.4, 1]], browY: [[0, 0], [0.4, 0.4], [2.5, 0.35], [3.4, 0]], browAngle: [[0, 0], [0.4, -0.2], [2.5, -0.2], [3.4, 0]], breath: [[0, 0], [0.5, 0.6], [2.6, 0.55], [3.8, 0], [4.6, 0.3]] } }, sway: { label: "Sway", dur: 7, idle: true, tracks: { bodyAngleZ: [[0, 0], [1.6, 6], [3.4, -6], [5.2, 5], [7, 0]], bodyAngleX: [[0, 0], [1.6, 3], [3.4, -3], [5.2, 2.5], [7, 0]], angleZ: [[0, 0], [1.8, -10], [3.6, 10], [5.4, -8], [7, 0]], angleX: [[0, 0], [1.8, 6], [3.6, -6], [5.4, 5], [7, 0]], angleY: [[0, 0], [0.9, 3], [1.8, 0], [2.7, 3], [3.6, 0], [4.5, 3], [5.4, 0], [7, 0]], armAngle: [[0, 0], [1.6, 3], [3.4, -3], [5.2, 2], [7, 0]], handAngle: [[0, 0], [1.8, -4], [3.6, 4], [5.4, -3], [7, 0]], gazeX: [[0, 0], [1.8, -0.3], [3.6, 0.3], [5.4, -0.2], [7, 0]], eyeOpen: [[0, 1], [0.8, 0.82], [6.2, 0.82], [7, 1]], eyeSmile: [[0, 0], [0.8, 0.35], [6.2, 0.35], [7, 0]], breath: [[0, 0], [0.9, 1], [1.8, 0], [2.7, 1], [3.6, 0], [4.5, 1], [5.4, 0], [6.3, 0.8], [7, 0]] } }, sigh: { label: "Sigh", dur: 5.6, idle: true, tracks: { breath: [[0, 0], [1.3, 1.25], [1.9, 1.25], [3.6, 0], [5.6, 0]], angleY: [[0, 0], [1.3, 9], [1.9, 9], [3.3, -9], [4.6, -6], [5.6, 0]], angleZ: [[0, 0], [1.3, -3], [3.3, 5], [5.6, 0]], bodyAngleX: [[0, 0], [1.3, -2.5], [3.3, 2.5], [5.6, 0]], bodyAngleZ: [[0, 0], [1.9, 1], [3.3, -1.5], [5.6, 0]], armAngle: [[0, 0], [1.3, -2.5], [3.3, 2], [5.6, 0]], gazeY: [[0, 0], [1.2, 0.4], [2, 0.3], [3.2, -0.4], [4.8, -0.2], [5.6, 0]], eyeOpen: [[0, 1], [1, 0.95], [1.9, 0.6], [3.4, 0.6], [4.6, 0.78], [5.6, 1]], browY: [[0, 0], [1.3, 0.35], [3.2, -0.2], [5.6, 0]], browAngle: [[0, 0], [1.9, -0.4], [4.6, -0.35], [5.6, 0]] } }, doze: { label: "Drowsy", dur: 7.2, idle: true, tracks: { eyeOpen: [[0, 1], [1.8, 0.78], [3.2, 0.62], [4.5, 0.55], [4.75, 1.1], [5.6, 1.05], [7.2, 1]], angleY: [[0, 0], [1.8, -6], [3.2, -9], [4.5, -17], [4.75, 5], [5.6, 2], [7.2, 0]], angleZ: [[0, 0], [2, 4], [4.5, 10], [4.75, -2], [7.2, 0]], angleX: [[0, 0], [4.5, -4], [4.75, 3], [5.4, -6], [6.2, 5], [7.2, 0]], bodyAngleZ: [[0, 0], [4.5, 3], [4.8, -2], [7.2, 0]], bodyAngleX: [[0, 0], [4.5, 2], [4.8, -1.5], [7.2, 0]], armAngle: [[0, 0], [4.5, 3], [4.8, -2], [7.2, 0]], handAngle: [[0, 0], [4.5, 5], [4.8, -1], [7.2, 0]], gazeY: [[0, 0], [4.5, -0.4], [4.75, 0.2], [7.2, 0]], gazeX: [[0, 0], [4.8, 0], [5.3, -0.6], [6.1, 0.6], [6.8, 0]], browY: [[0, 0], [4.5, -0.35], [4.75, 0.8], [5.8, 0.3], [7.2, 0]], breath: [[0, 0], [1.1, 0.7], [2.6, 0], [3.8, 0.6], [4.5, 0.2], [4.8, 1.1], [6, 0.2], [7.2, 0]] } }, stretch: { label: "Stretch", dur: 6.2, idle: true, tracks: { angleZ: [[0, 0], [1.3, -22], [2.3, -21], [3.8, 20], [4.8, 19], [6.2, 0]], angleY: [[0, 0], [1.3, 5], [2.3, 7], [3.1, -3], [3.8, 5], [4.8, 6], [6.2, 0]], angleX: [[0, 0], [1.3, -5], [3.8, 5], [6.2, 0]], bodyAngleZ: [[0, 0], [1.3, 4], [3.8, -4], [6.2, 0]], bodyAngleX: [[0, 0], [1.3, -2], [3.8, 2], [6.2, 0]], armAngle: [[0, 0], [1.3, 2], [3.8, -2], [6.2, 0]], eyeOpen: [[0, 1], [0.8, 0.62], [4.9, 0.62], [5.6, 1]], browAngle: [[0, 0], [1, -0.3], [4.9, -0.3], [5.8, 0]], breath: [[0, 0], [1.3, 1.1], [2.3, 0.9], [3.1, 0.2], [3.8, 1.1], [4.8, 0.9], [6.2, 0]] } }, lean: { label: "Peek", dur: 4.8, idle: true, tracks: { bodyAngleX: [[0, 0], [0.9, 6], [3.4, 6], [4.4, 0]], bodyAngleZ: [[0, 0], [0.9, -3], [3.4, -3], [4.4, 0]], angleX: [[0, 0], [0.9, 9], [2, 7], [2.6, 10], [3.4, 8], [4.4, 0]], angleY: [[0, 0], [0.9, -6], [3.4, -5], [4.4, 0]], angleZ: [[0, 0], [0.9, 10], [2.2, 12], [3.4, 9], [4.4, 0]], armAngle: [[0, 0], [0.9, -3], [3.4, -3], [4.4, 0]], handAngle: [[0, 0], [0.9, 3], [3.4, 3], [4.4, 0]], gazeY: [[0, 0], [0.6, 0.45], [3.4, 0.4], [4.2, 0]], gazeX: [[0, 0], [1.5, 0], [1.8, -0.3], [2.3, 0.2], [2.8, 0], [4.2, 0]], eyeOpen: [[0, 1], [0.6, 1.1], [3.4, 1.08], [4.2, 1]], browY: [[0, 0], [0.6, 0.45], [3.4, 0.4], [4.2, 0]], browAngle: [[0, 0], [0.6, -0.3], [3.4, -0.3], [4.2, 0]], blush: [[0, 0], [1.2, 0.25], [3.4, 0.25], [4.4, 0]], breath: [[0, 0], [0.8, 0.8], [3.4, 0.6], [4.4, 0], [4.8, 0.2]] } }, hum: { label: "Listen", dur: 5.6, idle: true, tracks: { angleY: [[0, 0], [0.45, -5], [0.9, 2], [1.35, -5], [1.8, 2], [2.25, -5], [2.7, 2], [3.15, -5], [3.6, 2], [4.05, -4], [4.8, 0]], angleZ: [[0, 0], [0.9, 8], [1.8, -8], [2.7, 8], [3.6, -8], [4.6, 0]], angleX: [[0, 0], [0.9, 4], [1.8, -4], [2.7, 4], [3.6, -4], [4.6, 0]], bodyAngleZ: [[0, 0], [0.9, -3], [1.8, 3], [2.7, -3], [3.6, 3], [4.6, 0]], bodyAngleX: [[0, 0], [1.8, 2], [3.6, -2], [4.8, 0]], handAngle: [[0, 0], [0.9, 3], [1.8, -3], [2.7, 3], [3.6, -3], [4.6, 0]], fingerTap: [[0, 0], [0.45, 1], [0.9, 0], [1.35, 1], [1.8, 0], [2.25, 1], [2.7, 0], [3.15, 1], [3.6, 0], [5.6, 0]], gazeX: [[0, 0], [0.9, 0.3], [1.8, -0.3], [2.7, 0.3], [3.6, -0.3], [4.6, 0]], eyeOpen: [[0, 1], [0.4, 0.72], [4.6, 0.72], [5.3, 1]], eyeSmile: [[0, 0], [0.4, 0.55], [4.6, 0.55], [5.3, 0]], blush: [[0, 0], [0.8, 0.3], [4.6, 0.3], [5.6, 0]], browY: [[0, 0], [0.5, 0.25], [4.6, 0.25], [5.4, 0]], breath: [[0, 0], [0.9, 0.9], [1.8, 0.2], [2.7, 0.9], [3.6, 0.2], [4.6, 0.8], [5.6, 0]] } }, tap: { label: "Tap", dur: 5, idle: true, tracks: { gazeX: [[0, 0], [0.3, -0.6], [2.2, -0.5], [2.5, -0.1], [2.8, -0.6], [4.2, -0.5], [4.7, 0]], gazeY: [[0, 0], [0.3, 0.55], [4.2, 0.5], [4.7, 0]], angleX: [[0, 0], [0.8, -11], [2.4, -9], [3, -12], [4.2, -10], [5, 0]], angleY: [[0, 0], [0.8, 8], [4.2, 7], [5, 0]], angleZ: [[0, 0], [0.8, 6], [2.4, 4], [3, 7], [4.2, 5], [5, 0]], bodyAngleX: [[0, 0], [1, -2], [4.2, -2], [5, 0]], handAngle: [[0, 0], [0.8, 3], [4.2, 3], [5, 0]], fingerTap: [[0, 0], [0.9, 0], [1.05, 1], [1.2, 0], [1.4, 1], [1.55, 0], [1.75, 1], [1.9, 0], [2.6, 0], [2.75, 1], [2.9, 0], [3.1, 1], [3.25, 0], [5, 0]], browY: [[0, 0], [0.6, 0.3], [4.2, 0.25], [5, 0]], browAngle: [[0, 0], [0.6, -0.35], [4.2, -0.3], [5, 0]], eyeOpen: [[0, 1], [0.6, 0.9], [4.2, 0.9], [5, 1]], breath: [[0, 0], [0.8, 0.7], [2.2, 0.4], [3.2, 0.8], [4.4, 0], [5, 0.2]] } }, readNote: { label: "Read script", dur: 2.6, idle: true, tracks: { gazeY: [[0, 0], [0.2, -0.85], [1.5, -0.8], [1.75, 0], [2.6, 0]], gazeX: [[0, 0], [0.2, -0.15], [1.5, -0.1], [1.75, 0]], angleY: [[0, 0], [0.45, -9], [1.5, -8], [2, 1], [2.6, 0]], angleZ: [[0, 0], [0.5, 2], [1.6, 2], [2.6, 0]], eyeOpen: [[0, 1], [0.3, 0.78], [1.5, 0.78], [1.75, 1]], breath: [[0, 0.3], [0.8, 0.5], [1.8, 0.2], [2.6, 0.4]] } }, waiting: { label: "Fidget", dur: 6.4, idle: true, tracks: { bodyAngleZ: [[0, 0], [0.9, 5], [2.4, 4], [3.3, -5], [5.2, -4], [6.4, 0]], bodyAngleX: [[0, 0], [0.9, 3], [3.3, -3], [5.2, -2], [6.4, 0]], angleZ: [[0, 0], [1, -6], [2.4, -4], [3.4, 6], [5.2, 5], [6.4, 0]], angleX: [[0, 0], [1.2, -8], [2.2, 2], [3.6, 12], [5, 10], [6.2, 0]], angleY: [[0, 0], [1.2, -3], [2.2, 2], [3.6, -2], [6.2, 0]], armAngle: [[0, 0], [0.9, 3], [3.3, -3], [5.2, -2], [6.4, 0]], handAngle: [[0, 0], [1.2, 3], [3.4, -3], [6.4, 0]], fingerTap: [[0, 0], [4.2, 0], [4.35, 1], [4.5, 0], [4.7, 1], [4.85, 0], [6.4, 0]], gazeX: [[0, 0], [0.9, -0.7], [1.9, -0.6], [2.1, 0], [2.7, 0], [2.9, 0.8], [5, 0.7], [5.4, 0], [6.4, 0]], gazeY: [[0, 0], [0.9, -0.2], [2.1, 0], [2.9, 0.3], [5.4, 0]], eyeOpen: [[0, 1], [2, 1], [2.2, 1.06], [2.8, 1.05], [3.1, 0.85], [5.4, 0.85], [6.2, 1]], browAngle: [[0, 0], [0.9, -0.35], [2, -0.35], [2.3, 0], [3.1, -0.4], [5.4, -0.35], [6.4, 0]], browY: [[0, 0], [2.2, 0.4], [2.8, 0.35], [3.2, 0], [6.4, 0]], breath: [[0, 0.3], [0.9, 0.8], [2, 0.3], [2.6, 0.9], [3.4, 0.2], [4.4, 0.8], [5.6, 0], [6.4, 0.2]] } }, spaceOut: { label: "Daydream", dur: 7.4, idle: true, tracks: { gazeX: [[0, 0], [1.4, -0.55], [4.8, -0.6], [5.6, 0.1], [7, 0]], gazeY: [[0, 0], [1.4, 0.6], [4.8, 0.55], [5.6, 0], [7, 0]], angleX: [[0, 0], [2, -9], [4.8, -10], [6, 2], [7.4, 0]], angleY: [[0, 0], [2, 7], [4.8, 8], [6, -2], [7.4, 0]], angleZ: [[0, 0], [2, 9], [4.8, 11], [6, 2], [7.4, 0]], bodyAngleZ: [[0, 0], [2.2, 3], [4.8, 3.5], [6.4, 0]], bodyAngleX: [[0, 0], [2.2, -2], [4.8, -2], [6.4, 0]], handAngle: [[0, 0], [2.2, 4], [4.8, 5], [6.4, 0]], armAngle: [[0, 0], [2.2, 2], [4.8, 2], [6.4, 0]], eyeOpen: [[0, 1], [1.4, 0.8], [3, 0.8], [3.35, 0.56], [3.8, 0.8], [4.8, 0.8], [5.6, 1.04], [6.4, 1]], browY: [[0, 0], [1.6, 0.15], [4.8, 0.15], [5.6, 0.35], [6.6, 0]], breath: [[0, 0], [1.6, 0.9], [3.4, 0], [5, 0.9], [6.2, 0.1], [7.4, 0]] } } };
function kt(o, n) {
  if (n <= o[0][0]) return o[0][1];
  const e = o.length - 1;
  if (n >= o[e][0]) return o[e][1];
  let i = 0;
  for (; n > o[i + 1][0]; ) i++;
  const [p, g] = o[i], [E, _] = o[i + 1], H = (u) => u <= 0 || u >= e ? 0 : (o[u + 1][1] - o[u - 1][1]) / (o[u + 1][0] - o[u - 1][0]), Z = E - p, C = (n - p) / Z, k = H(i) * Z, V = H(i + 1) * Z, I = C * C, w = I * C;
  return (2 * w - 3 * I + 1) * g + (w - 2 * I + C) * k + (-2 * w + 3 * I) * _ + (w - I) * V;
}
const qe = { a: { open: 0.9, form: 0, label: "\u3042" }, i: { open: 0.5, form: -0.85, label: "\u3044" }, u: { open: 0.4, form: 0.9, label: "\u3046" }, e: { open: 0.62, form: -0.4, label: "\u3048" }, o: { open: 0.75, form: 0.6, label: "\u304A" }, n: { open: 0, form: null, label: "\u3093" } }, Lt = { a: "\u3042\u304B\u3055\u305F\u306A\u306F\u307E\u3084\u3089\u308F\u304C\u3056\u3060\u3070\u3071\u3041", i: "\u3044\u304D\u3057\u3061\u306B\u3072\u307F\u308A\u304E\u3058\u3062\u3073\u3074\u3043", u: "\u3046\u304F\u3059\u3064\u306C\u3075\u3080\u3086\u308B\u3050\u305A\u3065\u3076\u3077\u3045\u3094", e: "\u3048\u3051\u305B\u3066\u306D\u3078\u3081\u308C\u3052\u305C\u3067\u3079\u307A\u3047", o: "\u304A\u3053\u305D\u3068\u306E\u307B\u3082\u3088\u308D\u3092\u3054\u305E\u3069\u307C\u307D\u3049" }, ht = {};
for (const [o, n] of Object.entries(Lt)) for (const e of n) ht[e] = o;
const Rt = /* @__PURE__ */ new Set([..."\u307E\u307F\u3080\u3081\u3082\u3070\u3073\u3076\u3079\u307C\u3071\u3074\u3077\u307A\u307D"]), Tt = /* @__PURE__ */ new Set([..."\u3042\u3044\u3046\u3048\u304A\u3041\u3043\u3045\u3047\u3049"]), rt = { \u3083: "a", \u3085: "u", \u3087: "o" }, bt = /* @__PURE__ */ new Set([..."\u3001\u3002\uFF0C\uFF0E,.\uFF01\uFF1F!? \u3000\u2026"]), xt = (o) => o.replace(/[ァ-ヶ]/g, (n) => String.fromCharCode(n.charCodeAt(0) - 96));
function Gt(o) {
  return [...new Set([...xt(o)].filter((n) => !ht[n] && !rt[n] && n !== "\u30FC" && n !== "\u3063" && n !== "\u3093" && !bt.has(n)))];
}
function Yt(o, n = 0.14) {
  const e = [];
  for (const i of xt(o)) {
    const p = e[e.length - 1];
    if (rt[i] && p) {
      p.vowel = rt[i];
      continue;
    }
    if (i === "\u30FC" && p) {
      p.dur += n;
      continue;
    }
    if (i === "\u3063") {
      e.push({ vowel: "n", dur: n * 0.8, onset: null });
      continue;
    }
    if (i === "\u3093") {
      e.push({ vowel: "n", dur: n, onset: null });
      continue;
    }
    if (bt.has(i)) {
      e.push({ vowel: "n", dur: n * 2.2, onset: null });
      continue;
    }
    const g = ht[i];
    g && e.push({ vowel: g, dur: n, onset: Rt.has(i) ? "lips" : Tt.has(i) ? null : "consonant" });
  }
  return e;
}
function _t(o, n) {
  let e = 0;
  for (const i of o) {
    if (n < e + i.dur) {
      const p = (n - e) / i.dur, g = qe[i.vowel], E = i.onset === "lips" ? 0.05 : i.onset === "consonant" ? 0.45 : 1, _ = p < 0.35 ? E + (1 - E) * (p / 0.35) : 1;
      return { open: g.open * _, form: g.form, vowel: i.vowel };
    }
    e += i.dur;
  }
  return null;
}
const tt = { ...Ke, ...Je }, mt = { amp: 1, stiff: 1.8 }, Bt = /^(angle|bodyAngle|armAngle|handAngle)/, Ft = /* @__PURE__ */ new Set(["eyeOpen", "eyeOpenL", "eyeSmileL", "eyeSmile", "mouthOpen", "mouthForm", "blush", "browY", "browAngle"]), Ve = (o, n, e) => {
  const i = Math.min(1, Math.max(0, (e - o) / (n - o)));
  return i * i * (3 - 2 * i);
};
function ft(o, n) {
  const e = Math.floor(o), i = o - e, p = (E) => {
    const _ = Math.sin((E + n * 57.3) * 127.1) * 43758.5453;
    return _ - Math.floor(_);
  }, g = i * i * (3 - 2 * i);
  return (p(e) * (1 - g) + p(e + 1) * g) * 2 - 1;
}
const _e = (o, n) => ft(o, n) * 0.7 + ft(o * 2.3, n + 9) * 0.3, Oe = (o, n, e) => Math.max(n, Math.min(e, o)), Xt = { normal: { label: "Neutral", p: {} }, smile: { label: "Smile", p: { eyeOpen: 0, eyeSmile: 1, blush: 0.35, browY: 0.2 } }, shy: { label: "Blush", p: { eyeOpen: 0.78, eyeSmile: 0.5, blush: 1, browAngle: -0.5, browY: -0.1, glance: [0.7, 0.35] } }, jito: { label: "Half-lidded", p: { eyeOpen: 0.5, browY: -0.5, browAngle: 0.6 } }, surprise: { label: "Surprise", p: { eyeOpen: 1.22, browY: 1, mouthOpen: 0.6, mouthForm: 0.6 } }, wink: { label: "Wink", p: { eyeOpenL: 0, eyeSmileL: 1, blush: 0.3 } }, happyTalk: { label: "happy", p: { eyeOpen: 0.8, eyeSmile: 0.45, blush: 0.35, browY: 0.25, mouthForm: -0.5 } }, sadTalk: { label: "sad", p: { eyeOpen: 0.78, browAngle: -0.8, browY: -0.2, mouthForm: 0.3, glance: [0, -0.35] } }, angryTalk: { label: "angry", p: { eyeOpen: 0.72, browAngle: 0.85, browY: -0.55, mouthForm: 0.2 } }, surprisedTalk: { label: "surprised", p: { eyeOpen: 1.18, browY: 0.9, mouthForm: 0.9 } }, relaxedTalk: { label: "relaxed", p: { eyeOpen: 0.82, eyeSmile: 0.35, blush: 0.15, browY: 0.1 } } }, pt = { happy: ["happyTalk", "nod"], sad: ["sadTalk", "sigh"], angry: ["angryTalk", "no"], surprised: ["surprisedTalk", "surprise"], relaxed: ["relaxedTalk", "sway"], neutral: ["normal", null] }, Nt = { gazeX: [260, 0.9], gazeY: [260, 0.9], angleX: [55, 0.72], angleY: [55, 0.72], angleZ: [45, 0.75], bodyAngleX: [14, 0.9], bodyAngleZ: [12, 0.9], armAngle: [20, 0.85], handAngle: [30, 0.8] };
class Mt {
  constructor(n) {
    this.mode = "auto", this.P = Object.fromEntries(Ze.map((e) => [e.id, e.def])), this.manual = { ...this.P }, this.cur = { ...this.P }, this.vel = Object.fromEntries(Ze.map((e) => [e.id, 0])), this.expr = "normal", this.exprMix = {}, this.t = 0, this.blink = { t: 0, start: 1.5, double: false }, this.gaze = { x: 0, y: 0, next: 0 }, this.tap = { next: 4, until: -1 }, this.pointer = null, this.faceCenter = [...n], this.lipOpen = null, this.lipForm = 0, this.speaking = false, this.voice = 0, this.mouth = 0, this.vowel = "a", this.vowelForm = 0, this.syllableArmed = true, this.voicePeak = 0, this.voiceTrough = 0, this.kana = null, this.lipHold = null, this.emotionUntil = 0, this.talkGain = 1, this.play = null, this.autoMotion = true, this.nextAuto = 14, this.autoIdle = true, this.nextIdle = 3, this.lastAuto = null, this.onMotion = null;
  }
  setExpression(n) {
    this.expr = n;
  }
  hasMotion(n) {
    return n in tt;
  }
  setVoiceLevel(n) {
    this.voice = Math.min(1, Math.max(0, Number(n) || 0));
  }
  setSpeaking(n) {
    n !== this.speaking && (this.speaking = !!n, n || (this.emotionUntil = this.t + 1.2, this.voice = 0));
  }
  setEmotion(n, { playMotion: e = true } = {}) {
    const i = pt[n] ?? pt.neutral;
    this.expr = i[0], this.emotionUntil = 1 / 0, i[1] && e && this.playMotion(i[1]);
  }
  speakKana(n, { speed: e, loop: i = false } = {}) {
    this.lipHold = null;
    const p = Yt(n, e === void 0 ? 0.14 : 1 / Oe(Number(e) || 7, 4, 12));
    this.kana = p.length ? { moras: p, t: 0, loop: i, duration: p.reduce((g, E) => g + E.dur, 0) } : null;
  }
  holdMouth(n) {
    this.kana = null, this.lipHold = Object.hasOwn(qe, n) ? n : null;
  }
  stopLipSync() {
    this.kana = null, this.lipHold = null, this.lipOpen = null, this.mouth = 0;
  }
  getLipSyncState() {
    return { active: this.kana !== null || this.lipHold !== null, open: this.P.mouthOpen, form: this.P.mouthForm };
  }
  speechMouth(n) {
    if (this.kana || this.lipHold) {
      let k;
      if (this.lipHold ? k = qe[this.lipHold] : (this.kana.t += n, this.kana.loop && (this.kana.t %= this.kana.duration), k = _t(this.kana.moras, this.kana.t)), !k) return this.kana = null, this.mouth > 0.01 ? [this.mouth *= 0.6, this.vowelForm] : null;
      const V = k.open > this.mouth ? 1 - Math.exp(-n * 30) : 1 - Math.exp(-n * 22);
      return this.mouth += (k.open - this.mouth) * V, k.form !== null && (this.vowelForm = k.form), [this.mouth, this.vowelForm];
    }
    const e = this.speaking ? this.voice : 0, i = 1 - Math.exp(-n * 5);
    this.voicePeak = e > this.voicePeak ? e : this.voicePeak + (e - this.voicePeak) * i, this.voiceTrough = e < this.voiceTrough ? e : this.voiceTrough + (e - this.voiceTrough) * i;
    const p = Math.max(this.voicePeak, 0.05);
    if (e < p * 0.6) this.syllableArmed = true;
    else if (this.syllableArmed && e > p * 0.8 && e > 0.1) {
      this.syllableArmed = false;
      const k = Math.random();
      this.vowel = k < 0.4 ? "a" : k < 0.58 ? "o" : k < 0.74 ? "e" : k < 0.88 ? "i" : "u";
    }
    const g = this.voicePeak - this.voiceTrough, E = g < p * 0.3 ? 1 : Math.max(0, (e - this.voiceTrough) / g), _ = qe[this.vowel ?? "a"], H = Math.min(1, Math.pow(e, 0.7) * 1.15) * Math.pow(E, 0.3), Z = this.speaking ? Math.min(0.95, H) * (0.45 + 0.55 * _.open / 0.9) : 0, C = Z > this.mouth ? 1 - Math.exp(-n * 40) : 1 - Math.exp(-n * 32);
    return this.mouth += (Z - this.mouth) * C, this.speaking && (this.vowelForm = _.form), this.speaking || this.mouth > 0.01 ? [this.mouth, this.vowelForm] : null;
  }
  breathValue(n) {
    this.breathPhase = (this.breathPhase ?? 0) + n / (this.breathPeriod ?? 3.8), this.breathPhase >= 1 && (this.breathPhase -= 1, this.breathPeriod = 3.2 + Math.random() * 1.4);
    const e = this.breathPhase;
    return e < 0.4 ? Ve(0, 0.4, e) : e < 0.88 ? 1 - Ve(0.4, 0.88, e) : 0;
  }
  playRandom(n) {
    const e = n.filter((i) => i !== this.lastAuto);
    this.playMotion(e[Math.floor(Math.random() * e.length)]);
  }
  playMotion(n) {
    this.lastAuto = n, this.play = { id: n, t: 0 }, this.onMotion?.(n);
  }
  blinkValue(n) {
    const e = this.blink;
    if (e.t += n, e.t < e.start) return 1;
    const i = (e.t - e.start) / 0.17;
    return i >= 1 ? (e.double ? (e.double = false, e.start = e.t + 0.07) : (e.start = e.t + 1.8 + Math.random() * 4.2, e.double = Math.random() < 0.18), 1) : i < 0.45 ? 1 - i / 0.45 : (i - 0.45) / 0.55;
  }
  update(n) {
    this.t += n;
    const e = this.t, i = {};
    for (const w of Ze) i[w.id] = w.def;
    if (this.mode === "manual") Object.assign(i, this.manual);
    else if (this.mode === "auto") {
      if (i.angleX = _e(e * 0.18, 1) * 10 + this.gaze.x * 11, i.angleY = _e(e * 0.15, 2) * 6 - 1 + this.gaze.y * 7, i.angleZ = _e(e * 0.12, 3) * 10, i.bodyAngleX = _e(e * 0.1, 4) * 5, i.bodyAngleZ = _e(e * 0.09, 5) * 4, i.armAngle = _e(e * 0.14, 6) * 5, i.handAngle = _e(e * 0.21, 7) * 5, e > this.gaze.next) {
        const w = Math.random();
        this.gaze.x = w < 0.45 ? 0 : (Math.random() * 2 - 1) * 0.8, this.gaze.y = w < 0.45 ? 0 : (Math.random() * 2 - 1) * 0.5, this.gaze.next = e + 0.8 + Math.random() * 2.5;
      }
      if (i.gazeX = this.gaze.x + i.angleX / 60, i.gazeY = this.gaze.y + i.angleY / 60, e > this.tap.next && (this.tap.until = e + 1.1, this.tap.next = e + 5 + Math.random() * 6), this.speaking) {
        this.nextIdle = Math.max(this.nextIdle, e + 2.5), this.nextAuto = Math.max(this.nextAuto, e + 6);
        const w = this.talkGain;
        this.talkNod = (this.talkNod ?? 0) + (this.voice * 7 * w - (this.talkNod ?? 0)) * Math.min(1, n * 6), i.angleY -= this.talkNod, i.angleX += _e(e * 0.6, 11) * 5 * w, i.angleZ += _e(e * 0.5, 12) * 4 * w;
      }
      !this.speaking && e > this.emotionUntil && (this.expr = "normal", this.emotionUntil = 1 / 0), this.speaking || (!this.play && this.autoMotion && e > this.nextAuto ? (this.playRandom(Object.keys(Ke).filter((w) => w !== "surprise")), this.nextAuto = e + 15 + Math.random() * 10, this.nextIdle = Math.max(this.nextIdle, e + 5)) : !this.play && this.autoIdle && e > this.nextIdle && (this.playRandom(Object.keys(Je)), this.nextIdle = e + 5 + Math.random() * 5));
    } else if (this.mode === "mouse" && this.pointer) {
      const w = (this.pointer[0] - this.faceCenter[0]) / 500, u = (this.pointer[1] - this.faceCenter[1]) / 500;
      i.angleX = Oe(w * 30, -30, 30), i.angleY = Oe(-u * 30, -30, 30), i.angleZ = Oe(-w * u * 25, -12, 12), i.bodyAngleX = Oe(w * 10, -10, 10) * 0.6, i.gazeX = Oe(w * 1.4, -1, 1), i.gazeY = Oe(-u * 1.4, -1, 1), i.handAngle = Oe(w * 4, -5, 5);
    }
    this.mode !== "manual" && (i.breath = this.breathValue(n), e < this.tap.until && (i.fingerTap = Math.max(0, Math.sin((this.tap.until - e) * Math.PI * 3.6)) ** 2));
    let p = null, g = 0;
    if (this.play) {
      const w = tt[this.play.id];
      if (this.play.t += n, this.play.t >= w.dur) this.play = null, this.onMotion?.(null);
      else {
        p = {};
        for (const [u, l] of Object.entries(w.tracks)) p[u] = kt(l, this.play.t) * (w.idle && Bt.test(u) ? mt.amp : 1);
        g = Ve(0, 0.15, this.play.t) * (1 - Ve(w.dur - 0.25, w.dur, this.play.t));
        for (const [u, l] of Object.entries(p)) Ot.has(u) ? i[u] += l : u === "breath" ? i[u] += (l - i[u]) * g : Ft.has(u) || (i[u] = Math.max(i[u], Math.max(0, l)));
      }
    }
    this.mode !== "manual" && (i.angleY += i.breath * 1.6);
    const E = Xt[this.expr].p, _ = ["eyeOpen", "eyeOpenL", "eyeSmileL", "eyeSmile", "mouthOpen", "mouthForm", "blush", "browY", "browAngle", "gx", "gy"], H = { eyeOpen: E.eyeOpen ?? 1, eyeOpenL: E.eyeOpenL ?? E.eyeOpen ?? 1, eyeSmileL: E.eyeSmileL ?? E.eyeSmile ?? 0, eyeSmile: E.eyeSmile ?? 0, mouthOpen: E.mouthOpen ?? 0, mouthForm: E.mouthForm ?? 0, blush: E.blush ?? 0, browY: E.browY ?? 0, browAngle: E.browAngle ?? 0, gx: E.glance?.[0] ?? 0, gy: E.glance?.[1] ?? 0 }, Z = 1 - Math.exp(-n * 9);
    for (const w of _) this.exprMix[w] === void 0 && (this.exprMix[w] = H[w]), this.exprMix[w] += (H[w] - this.exprMix[w]) * Z;
    const C = this.exprMix, k = {};
    for (const w of Ze) {
      const u = w.id;
      if (this.mode === "manual" && !p) {
        k[u] = i[u], this.cur[u] = i[u], this.vel[u] = 0;
        continue;
      }
      let [l, h] = Nt[u] ?? [120, 0.95];
      p && /^angle|^body/.test(u) && (tt[this.play?.id ?? ""]?.idle ? (l *= mt.stiff, h = 0.8) : /^angle/.test(u) && (l *= 4.5, h = 0.75));
      const t = 2 * Math.sqrt(l) * h;
      this.vel[u] += (l * (i[u] - this.cur[u]) - t * this.vel[u]) * n, this.cur[u] += this.vel[u] * n, k[u] = this.cur[u];
    }
    let V = 1;
    if (this.mode !== "manual" ? (V = this.blinkValue(n), k.eyeROpen = C.eyeOpen * V, k.eyeLOpen = C.eyeOpenL * V, k.eyeSmile = C.eyeSmile, k.eyeSmileL = C.eyeSmileL, k.mouthOpen = C.mouthOpen, k.mouthForm = C.mouthForm, k.blush = C.blush, k.browY = C.browY + (k.angleY > 0 ? k.angleY / 60 : 0) - (1 - V) * 0.18, k.browAngle = C.browAngle, k.gazeX = Oe(k.gazeX + C.gx, -1, 1), k.gazeY = Oe(k.gazeY + C.gy, -1, 1)) : k.eyeSmileL = k.eyeSmile, p) {
      const w = (l, h) => {
        k[l] += (h - k[l]) * g;
      }, u = (l) => Math.min(1.3, Math.max(0, l));
      "eyeOpen" in p && (w("eyeROpen", u(p.eyeOpen) * V), "eyeOpenL" in p || w("eyeLOpen", u(p.eyeOpen) * V)), "eyeOpenL" in p && w("eyeLOpen", u(p.eyeOpenL) * V), "eyeSmile" in p && (w("eyeSmile", p.eyeSmile), "eyeSmileL" in p || w("eyeSmileL", p.eyeSmile)), "eyeSmileL" in p && w("eyeSmileL", p.eyeSmileL);
      for (const l of ["mouthOpen", "mouthForm", "blush", "browY", "browAngle"]) l in p && w(l, l === "mouthOpen" || l === "blush" ? Math.max(0, p[l]) : p[l]);
    }
    const I = this.speechMouth(n);
    return I ? (this.lipOpen = I[0], this.lipForm = I[1]) : this.lipOpen !== null && !this.speaking && !this.kana && (this.lipOpen = null), this.lipOpen !== null && (k.mouthOpen = Math.max(k.mouthOpen * 0.3, this.lipOpen), k.mouthForm = Oe(this.lipForm, -1, 1)), this.P = k, k;
  }
}
const Be = (o, n, e) => Math.max(n, Math.min(e, Number.isFinite(o) ? o : 0)), nt = (o) => (o = Be(o, 0, 1), o * o * (3 - 2 * o));
function It(o, n, e, i = []) {
  let p = nt((n - e.rootY) / (e.tipY - e.rootY));
  const g = e.protectedRectsOverride ?? i, E = e.protectionFeather ?? 28;
  for (const [_, H, Z, C] of [...g, ...e.protectedRects ?? []]) {
    const k = Math.hypot(Math.max(_ - o, 0, o - _ - Z), Math.max(H - n, 0, n - H - C));
    p *= nt(k / E);
  }
  for (const _ of e.seams ?? []) {
    let H = 1 / 0;
    for (let Z = 1; Z < _.points.length; Z++) {
      const [C, k] = _.points[Z - 1], [V, I] = _.points[Z], w = V - C, u = I - k, l = Be(((o - C) * w + (n - k) * u) / (w * w + u * u), 0, 1);
      H = Math.min(H, Math.hypot(o - C - w * l, n - k - u * l));
    }
    p *= nt((H - _.core) / _.feather);
  }
  return p;
}
function zt(o, n = (e, i) => Be(i.angleX, -30, 30)) {
  const e = o.map((g) => ({ def: g, initialized: false, base: [0, 0, 0], anchor: 0, x: [0, 0, 0], v: [0, 0, 0], nodes: [[0, 0], [0, 0], [0, 0], [0, 0]] })), i = Object.fromEntries(e.map((g) => [g.def.name, g.nodes]));
  let p = 0;
  return { step(g, E, _ = 1) {
    const H = Be(E, 0, 0.1);
    _ = Be(_, 0, 2);
    const Z = Math.ceil(H * 240), C = Z ? H / Z : 0, k = g.hairWind === void 0 ? 1 : Be(g.hairWind, 0, 1);
    for (const V of e) {
      const { def: I, x: w, v: u, nodes: l } = V, h = [0, 1, 2].map((c) => n(I, g, c));
      if (V.anchor = n(I, g, -1), !V.initialized || !_) {
        V.initialized = true, V.base = [...h], w.splice(0, 3, ...h), u.fill(0);
        for (const c of l) c.fill(0);
      }
      if (!_ || !H) continue;
      const t = V.base, s = h.map((c, A) => (c - t[A]) / H);
      for (let c = 0; c < Z; c++) {
        const A = p + (c + 1) * C, b = (Math.sin(A * 1.25 + I.phase) * 0.72 + Math.sin(A * 2.13 + I.phase * 0.7) * 0.28) * I.wind * k;
        for (let O = 0; O < 3; O++) {
          const Y = t[O] + (h[O] - t[O]) * (c + 1) / Z, z = I.frequency * [1.8, 1.35, 1][O], R = I.damping ?? 0.62, F = I.airDrag ?? 0.4, M = (Y + b - w[O]) * z * z - 2 * R * z * (u[O] - s[O]) - F * u[O];
          u[O] += M * C, w[O] += u[O] * C;
          const D = w[O] - Y;
          Math.abs(D) > I.maxX && (w[O] = Y + Be(D, -I.maxX, I.maxX), (u[O] - s[O]) * D > 0 && (u[O] = s[O]));
        }
      }
      V.base = h;
      for (let c = 0; c < 3; c++) {
        const A = (c + 1) / 3, b = w[c] - h[c];
        l[c + 1][0] = Be(b * _, -I.maxX, I.maxX) * A;
        const O = Math.max(1, (I.tipY - I.rootY) * A);
        l[c + 1][1] = -Math.min(I.maxY, l[c + 1][0] ** 2 / (2 * O));
      }
    }
    return p += H, i;
  }, snapshot() {
    return Object.fromEntries(e.map((g) => [g.def.name, { anchorX: g.anchor, modeTargets: [...g.base], nodes: g.nodes.map((E) => [...E]) }]));
  } };
}
function Pt(o, n, e) {
  const i = Be(o, 0, 1) * 3, p = Math.min(2, Math.floor(i)), g = i - p;
  return e[0] = n[p][0] + (n[p + 1][0] - n[p][0]) * g, e[1] = n[p][1] + (n[p + 1][1] - n[p][1]) * g, e;
}
const fe = (o, n, e) => Math.max(n, Math.min(e, Number.isFinite(o) ? o : 0)), Ne = (o) => {
  const n = fe(o, 0, 1);
  return n * n * (3 - 2 * n);
}, Ie = (o, n, e, i, p) => Ne((o - n) / (e - n)) * Ne((p - o) / (p - i)), Ut = (o, n) => -0.65 * Ie(n, 495, 534, 552, 585) * (Ie(o, 770, 802, 886, 918) + Ie(o, 994, 1023, 1110, 1140)), Dt = (o, n) => {
  const e = Ie(n, 495, 534, 552, 585), i = e * Ie(o, 770, 802, 886, 918), p = e * Ie(o, 994, 1023, 1110, 1140);
  return -1.6 * i * (0.35 + 0.65 * Ne((o - 800) / 95)) - 0.45 * p;
};
async function Ct(o, n, e, i, p) {
  const isolatedMotion = n.isolatedMotion;
  const { rig: g } = n, { asset: E, loadJson: _, loadImage: H, alphaOf: Z, channelOf: C } = p, { Renderer: k, buildGrid: V, compactGrid: I } = gt(e), { Physics: w } = yt(e, g), { baseWeights: u, deformBase: l } = e, h = i.semantic;
  for (const r of h.layers) if (r.headWeightBand !== void 0 && (!Array.isArray(r.headWeightBand) || r.headWeightBand.length !== 2 || !r.headWeightBand.every(Number.isFinite) || r.headWeightBand[1] <= r.headWeightBand[0])) throw new Error(`Invalid headWeightBand for ${r.name}`);
  const t = (r, S) => r.headWeightBand ? 1 - Ne((S - r.headWeightBand[0]) / (r.headWeightBand[1] - r.headWeightBand[0])) : 1, s = new k(o, { padTop: n.padTop ?? g.view.padTop, padSide: n.padSide ?? g.view.padSide });
  s.sceneOffset = h.sceneOffset;
  const c = h.companionMotion, A = c?.fullbodyIdle;
  let b = null, O = 0;
  const [Y, z] = c?.swayAnchor ?? [0, 0];
  function R(r, S, J, L) {
    const re = J * Math.PI / 180, ue = Math.cos(re), ne = Math.sin(re);
    return L[0] = Y + (r - Y) * ue - (S - z) * ne, L[1] = z + (r - Y) * ne + (S - z) * ue, L;
  }
  const F = h.hairDynamics ? null : C(await H(E(h.hairMask)), 0), M = (r, S) => F[fe(Math.round(S), 0, g.image.height - 1) * g.image.width + fe(Math.round(r), 0, g.image.width - 1)] / 255, D = /* @__PURE__ */ new Map();
  function oe(r, S) {
    let J = 0;
    for (const L of h.bodyPins ?? []) {
      const [re, ue, ne, se] = L.rect, Q = Math.hypot(Math.max(re - r, 0, r - re - ne), Math.max(ue - S, 0, S - ue - se)), ge = fe(Q / L.feather, 0, 1);
      J = Math.max(J, 1 - ge * ge * (3 - 2 * ge));
    }
    return J;
  }
  function ce(r, S, J, L, re) {
    const ue = `${S.rect.join(",")}:${re}`, ne = L === "patch" && D.get(ue), se = ne ? ne.mesh : I(V(S.rect, re, Z(J), J.width, L === "patch" ? void 0 : g.mesh.fine)), Q = ne ? ne.W : [];
    for (let Ae = 0; !ne && Ae < se.rest.length; Ae += 2) {
      const N = se.rest[Ae], me = se.rest[Ae + 1], ae = u(N, me, L === "head" && !h.hairDynamics ? M(N, me) : 0);
      if (ae.softSmileDy = h.expressionAccents === false ? 0 : Ut(N, me), ae.thoughtfulDy = h.expressionAccents === false ? 0 : Dt(N, me), c && L === "body") {
        const ye = c.breath, Se = 1 - Ne((me - ye.bottomFade[0]) / (ye.bottomFade[1] - ye.bottomFade[0])), Re = Ne((me - ye.topFade[0]) / (ye.topFade[1] - ye.topFade[0]));
        ae.torsoDx = (N - ye.anchor[0]) * ye.expansionX * Se * Re, ae.torsoDy = ((me - ye.anchor[1]) * ye.expansionY + ye.lift) * Se * Re, A && (ae.groundPin = Ne((me - A.footFade[0]) / (A.footFade[1] - A.footFade[0])), ae.clothFollow = Ie(me, ...A.clothBand));
      }
      S.hair && (ae.hairProgress = It(N, me, S.hair, h.hairDynamics?.protectedRects)), L === "body" ? (ae.head = ae.turn = S.headWeightBand ? t(S, me) : 0, ae.brow = 0, ae.jaw = 0, ae.bunL = 0, ae.bunR = 0, ae.nose = 0, ae.mouth = 0, ae.eyeA = 0, ae.eyeB = 0, ae.earL = 0, ae.earR = 0, ae.pin = oe(N, me)) : (ae.head = ae.turn = L === "head" ? t(S, me) : 1, ae.brow = 0, ae.jaw = 0), isolatedMotion && (ae.isolated = motionWeights(N, me, isolatedMotion)), Q.push(ae);
    }
    L === "patch" && !ne && D.set(ue, { mesh: se, W: Q });
    const ge = s.addLayer(r, J, se);
    return { ...S, mesh: se, W: Q, layer: ge, owner: L };
  }
  const X = [];
  for (const r of h.layers.filter((S) => S.drawOrder !== "foreground")) X.push(ce(r.name, r, await H(E(r.file)), r.owner, g.mesh.baseCell));
  let seamRepair = null;
  if (n.repairHairSeam) {
    try {
      const head = X.find(item => item.name === 'head');
      const tail = X.find(item => item.name === 'hair-long-right');
      if (!head || !tail || tail.rect.join(',') !== '619,733,191,452' || head.rect.join(',') !== '138,10,822,765') throw new Error('Unexpected hair seam source geometry');
      const bounds = [619,733,660,759];
      tail.layer.seamHead = {tex:head.layer.tex,rect:head.rect,bounds};
      seamRepair = {method:'complementary-alpha',bounds};
    } catch (error) {
      s.destroy();
      throw error;
    }
  }
  async function B(r, S) {
    const J = await _(E(r)), L = r.slice(0, r.lastIndexOf("/") + 1), re = /* @__PURE__ */ new Map();
    if (J.nativeGaze) for (const se of J.nativeGaze.eyes) {
      const [Q, ge] = await Promise.all([se.iris, se.background].map((we) => H(E(L + we))));
      re.set(se.eye, { iris: s.texture(Q), background: s.texture(ge), range: J.nativeGaze.rangePixels, rangeDown: J.nativeGaze.rangeDownPixels ?? J.nativeGaze.rangePixels[1] });
    }
    const ue = await Promise.all(J.frames.map((se) => H(E(L + (re.has(se.eye) ? se.gazeBase : se.file))))), ne = await Promise.all(J.frames.map((se) => re.has(se.eye) ? H(E(L + se.gazeMask)) : null));
    return J.frames.map((se, Q) => {
      const ge = ce(`${S}_${Q}`, se, ue[Q], "patch", g.mesh.spriteCell);
      if (re.has(se.eye)) {
        const we = ne[Q], Ae = Z(we).every((N) => N === 255) ? C(we, 0) : null;
        ge.layer.nativeGaze = { ...re.get(se.eye), mask: s.texture(we, { red: Ae }), offset: [0, 0] };
      }
      return ge.layer.visible = false, ge;
    });
  }
  const G = await B(h.eyes, "eyes"), P = await B(h.mouth, "mouth");
  const articulated=await addLipLayer(s,'swimsuit',P[0].rect,skin=>ce('mouth_articulated',{rect:P[0].rect},skin,'patch',g.mesh.spriteCell));
  for (const r of h.layers.filter((S) => S.drawOrder === "foreground")) X.push(ce(r.name, r, await H(E(r.file)), r.owner, r.cell ?? g.mesh.spriteCell));
  const j = [0, 1].map((r) => G.filter((S) => S.eye === r)), q = Object.fromEntries(["a", "i", "o"].map((r) => [r, P.filter((S) => S.form === r)])), K = P.filter((r) => r.form === "grin"), le = P.filter((r) => r.form === "sleepy"), ee = [["mouthSmile", K], ["mouthSleepy", le], ["mouthDaze", P.filter((r) => r.form === "daze")], ["mouthSoftSmile", P.filter((r) => r.form === "softSmile")], ["mouthThoughtful", P.filter((r) => r.form === "thoughtful")], ...Object.entries(h.expressionMouths ?? {}).map(([r, S]) => [r, P.filter((J) => J.form === S)])];
  if (j.some((r) => !r.length) || Object.values(q).some((r) => !r.length)) throw new Error("Incomplete native expression frames");
  const m = !h.hairDynamics || [...X, ...G, ...P].some((r) => r.W.some((S) => S.strands.length || S.bunL || S.bunR)) ? new w() : null, d = h.layers.filter((r) => r.hair).map((r) => ({ ...r.hair, name: r.name, headWeightBand: r.headWeightBand, anchorX: r.hair.anchorX ?? r.rect[0] + r.rect[2] / 2 })), v = new Map(d.map((r) => {
    const S = u(r.anchorX, r.rootY, 0);
    return S.head = S.turn = t(r, r.rootY), S.brow = S.jaw = 0, [r.name, S];
  })), a = [0, 0], y = { gain: 0, bunL: [0, 0], bunR: [0, 0], strands: [] }, x = zt(d, (r, S, J) => {
    const frame = isolatedMotion && prepareMotion(S);
    if (isolatedMotion) deformPoint(r.anchorX, r.rootY, motionWeights(r.anchorX, r.rootY, isolatedMotion), S, isolatedMotion, a, frame);
    else l(r.anchorX, r.rootY, v.get(r.name), c ? { ...S, breath: 0 } : S, y, a);
    const L = c && !isolatedMotion ? fe(S.ambientRoll, -0.7, 0.7) : 0;
    L && R(a[0], a[1], L, a);
    const re = (J + 1) / 3, ue = isolatedMotion ? frame.horizontal * 1.45 * Math.PI / 180 + frame.sway.angle : -S.angleZ / 30 * g.head.maxRoll + L * Math.PI / 180, ne = ((r.tipX ?? r.anchorX) - r.anchorX) * re, se = (r.tipY - r.rootY) * re;
    return a[0] - r.anchorX + ne * (Math.cos(ue) - 1) - se * Math.sin(ue);
  });
  let U = 1;
  const T = new Mt(g.view.gazeCenter ?? [g.head.cx, g.head.cy]), $ = /* @__PURE__ */ new Set();
  T.onMotion = (r) => {
    for (const S of $) S(r);
  };
  let te = {}, ie = false, xe = 0, de = performance.now(), Me = "a", W = null;
  const pe = [0, 0], Fe = [0, 0];
  function ze(r, S, J, L = {}, re = [1, 0]) {
    const { rest: ue, pos: ne } = r.mesh, se = c ? { ...S, breath: 0 } : S;
    const isolatedFrame = isolatedMotion ? prepareMotion(S) : null;
    for (let Q = 0; Q < r.W.length; Q++) {
      const ge = L[r.name];
      ge ? Pt(r.W[Q].hairProgress, ge, Fe) : Fe.fill(0);
      const we = ue[Q * 2], Ae = ue[Q * 2 + 1], N = r.W[Q];
      if (isolatedMotion) {
        deformPoint(we, Ae, N.isolated, S, isolatedMotion, pe, isolatedFrame);
        ne[Q * 2] = pe[0] + Fe[0]; ne[Q * 2 + 1] = pe[1] + Fe[1];
      } else {
        if (r.owner === "fixed") pe[0] = we, pe[1] = Ae;
        else {
          const ye = N.softSmileDy * fe(S.expressionSoftSmile, 0, 1) + N.thoughtfulDy * fe(S.expressionThoughtful, 0, 1);
          if (l(we, Ae + ye, N, se, J, pe), c && r.owner === "body") {
            const Re = fe(S.breath, 0, 1.1);
            pe[0] += N.torsoDx * Re, pe[1] += N.torsoDy * Re;
          }
          const Se = N.pin ?? 0;
          pe[0] += (we - pe[0]) * Se, pe[1] += (Ae - pe[1]) * Se;
        }
        const me = pe[0] - Y, ae = pe[1] - z;
        ne[Q * 2] = Y + me * re[0] - ae * re[1] + Fe[0]; ne[Q * 2 + 1] = z + me * re[1] + ae * re[0] + Fe[1];
      }
      // The isolated head/body path shares the same final tap transform.
      if (c) {
        const ye = S.tapScaleX === void 0 ? 1 : fe(S.tapScaleX, 0.98, 1.02), Se = S.tapScaleY === void 0 ? 1 : fe(S.tapScaleY, 0.98, 1.02);
        ne[Q * 2] = Y + (ne[Q * 2] - Y) * ye, ne[Q * 2 + 1] = z + (ne[Q * 2 + 1] - z) * Se;
      }
      A && r.owner === "body" && (ne[Q * 2] += O * N.clothFollow, ne[Q * 2] += (we - ne[Q * 2]) * N.groundPin, ne[Q * 2 + 1] += (Ae - ne[Q * 2 + 1]) * N.groundPin);
    }
  }
  function Pe(r, S, J = 0) {
    let L = r[0], re = 1 / 0;
    for (const ue of r) {
      const ne = Math.abs(ue.openness - S) + Math.abs((ue.smile ?? 0) - J) * 1.5;
      ne < re && (L = ue, re = ne);
    }
    return L;
  }
  function Ee(r, S = true, J = 1) {
    const L = { ...T.update(r), ...te };
    if (A) {
      const N = fe(L.ambientRoll, -0.7, 0.7);
      b === null && (b = N), r > 0 && (b += (N - b) * (1 - Math.exp(-r / A.lagSeconds))), O = fe((b - N) * A.lagPixelsPerDegree, -A.maxLagPixels, A.maxLagPixels);
    }
    T.lipOpen !== null && (L.mouthOpen = T.P.mouthOpen, L.mouthForm = T.P.mouthForm);
    for (const N of ["angleX", "angleY", "angleZ"]) L[N] = fe(L[N], -30, 30);
    for (const N of ["bodyAngleX", "bodyAngleZ"]) L[N] = fe(L[N], -10, 10);
    L.mouthOpen = fe(L.mouthOpen, 0, 1);
    const re = m ? m.step(L, r) : y, ue = { ...L };
    if (W && r > 0 && J < 1) for (const N of ["angleX", "angleY", "angleZ", "bodyAngleX", "bodyAngleZ", "breath", "ambientRoll"]) ue[N] = W[N] + (L[N] - W[N]) * J;
    const ne = x.step(ue, r, U);
    if ((!W || r > 0) && S && (W = { ...L }), !S) return;
    const se = c ? fe(L.ambientRoll, -0.7, 0.7) * Math.PI / 180 : 0, Q = [Math.cos(se), Math.sin(se)];
    for (const N of X) ze(N, L, re, ne, Q);
    for (const N of G) N.layer.visible = false;
    for (const N of P) N.layer.visible = false;
    for (let N = 0; N < 2; N++) {
      const me = fe(N === 0 ? L.eyeROpen : L.eyeLOpen, 0, 1), ae = fe(N === 0 ? L.eyeSmile : L.eyeSmileL ?? L.eyeSmile, 0, 1), ye = Pe(j[N], me, ae), Se = fe(L.gazeX, -1, 1), Re = fe(-L.gazeY, -1, 1);
      let Ue = ye;
      if (Ue.layer.nativeGaze) {
        const He = Ue.layer.nativeGaze;
        He.offset = [Se * He.range[0], Re * (Re > 0 ? He.rangeDown : He.range[1])];
      } else Ue = j[N].filter((De) => De.openness === ye.openness && (De.smile ?? 0) === ae).reduce((De, Qe) => Math.hypot((Qe.gazeX ?? 0) - Se, (Qe.gazeY ?? 0) - Re) < Math.hypot((De.gazeX ?? 0) - Se, (De.gazeY ?? 0) - Re) ? Qe : De, ye);
      Ue.layer.visible = true, Ue.layer.alpha = 1, ze(Ue, L, re, {}, Q);
    }
    const ge = 0.06;
    L.mouthForm < -0.42 - (Me === "i" ? -ge : ge) ? Me = "i" : L.mouthForm > 0.42 + (Me === "o" ? -ge : ge) ? Me = "o" : L.mouthForm > -0.36 && L.mouthForm < 0.36 && (Me = "a");
    const we = L.mouthOpen <= 1e-3 ? ee.map(([N, me]) => ({ frames: me, amount: fe(L[N], 0, 1) })).filter((N) => N.frames.length && N.amount > 1e-3).sort((N, me) => me.amount - N.amount)[0] : null, Ae = we ? Pe(we.frames, we.amount) : Pe(q[Me], L.mouthOpen);
    const activeLip=articulated();
    if (activeLip) ze(activeLip, L, re, {}, Q);
    else { Ae.layer.visible = !!we || L.mouthOpen > 1e-3; if(Ae.layer.visible) ze(Ae, L, re, {}, Q); }
    s.draw({ eyes: [1, 0, 0, 0, 1, 0, 0, 0], mouthOpen: 0, mouthForm: 0, cheek: 0, showMesh: false, originalAlpha: 0, joints: [] });
  }
  function We(r) {
    ie || (Ee(Math.min(0.05, (r - de) / 1e3)), de = r, xe = requestAnimationFrame(We));
  }
  return n.manual || (xe = requestAnimationFrame(We)), { motions: [...Object.entries(Ke).map(([r, S]) => ({ id: r, label: S.label, idle: false })), ...Object.entries(Je).map(([r, S]) => ({ id: r, label: S.label, idle: true }))], setParameters(r) {
    te = { ...r };
  }, setVoiceLevel(r) {
    T.setVoiceLevel(r);
  }, setSpeaking(r) {
    T.setSpeaking(r);
  }, setEmotion(r, S) {
    T.setEmotion(r, S);
  }, setTalkGain(r) {
    T.talkGain = Math.max(0, Number(r) || 0);
  }, play(r) {
    T.hasMotion(r) && T.playMotion(r);
  }, speakKana(r, S) {
    T.speakKana(String(r ?? ""), S);
  }, holdMouth(r) {
    T.holdMouth(r);
  }, stopLipSync() {
    T.stopLipSync();
  }, getLipSyncState() {
    return T.getLipSyncState();
  }, setAutoIdle(r) {
    T.autoIdle = !!r;
  }, setAutoMotion(r) {
    T.autoMotion = !!r;
  }, setSwayGain(r) {
    U = fe(r, 0, 2), m && (m.gain = U);
  }, inspectMeshes() {
    if (!n.diagnostics) throw new Error('Diagnostics were not enabled');
    return [...X, ...G.filter(item => item.layer.visible), ...P.filter(item => item.layer.visible)].map(item => ({name:item.layer.name, rect:item.rect, owner:item.owner, rest:Array.from(item.mesh.rest), pos:Array.from(item.mesh.pos), tris:Array.from(item.mesh.tris), weights:item.W.map(w => w.isolated ?? {head:w.head})}));
  }, inspectView() {
    if (!n.diagnostics) throw new Error('Diagnostics were not enabled');
    return {scale:s.pxScale, offset:s.pxOff, size:[o.width,o.height]};
  }, inspectSeam() {
    if (!n.diagnostics) throw new Error('Diagnostics were not enabled');
    return seamRepair;
  }, getHairState() {
    return x.snapshot();
  }, setView(r) {
    s.view = r;
  }, onMotion(r) {
    return $.add(r), () => $.delete(r);
  }, advance(r, S = 60) {
    if (!ie) if (!r) Ee(0);
    else {
      const J = Math.round(r * S);
      for (let L = 0; L < J; L++) Ee(1 / S, L === J - 1, (L + 1) / J);
    }
  }, destroy() {
    ie || (ie = true, cancelAnimationFrame(xe), $.clear(), s.destroy());
  } };
}
const dt = ["ball", "low", "crease", "lash"], ot = /* @__PURE__ */ new Map(), at = /* @__PURE__ */ new Map();
async function st(o) {
  return at.has(o) || at.set(o, fetch(o).then((n) => {
    if (!n.ok) throw new Error(`failed to load ${o}`);
    return n.json();
  })), at.get(o);
}
function it(o) {
  if (ot.has(o)) return ot.get(o);
  const n = new Promise((e, i) => {
    const p = new Image();
    p.onload = () => e(p), p.onerror = () => i(new Error(`failed to load ${o}`)), p.src = o;
  });
  return ot.set(o, n), n;
}
function lt(o, n) {
  const e = document.createElement("canvas");
  e.width = o.width, e.height = o.height;
  const i = e.getContext("2d");
  i.drawImage(o, 0, 0);
  const p = i.getImageData(0, 0, e.width, e.height).data, g = new Uint8Array(e.width * e.height);
  for (let E = 0; E < g.length; E++) g[E] = p[E * 4 + n];
  return g;
}
const Ce = (o) => lt(o, 3);
function Wt(o, n) {
  const [e, i] = o.t.pivot, p = o.dir, g = o.pts, E = (I, w, u) => {
    const l = Math.min(1, Math.max(0, (u - I) / (w - I)));
    return l * l * (3 - 2 * l);
  }, _ = Math.cos(o.phi[0]), H = Math.sin(o.phi[0]), Z = Math.cos(o.phi[1]), C = Math.sin(o.phi[1]), k = n.rest, V = n.pos;
  for (let I = 0; I < k.length; I += 2) {
    const w = k[I] - e, u = k[I + 1] - i, l = w * p[0] + u * p[1], h = g[0][0] + w * _ - u * H, t = g[0][1] + w * H + u * _, s = w - p[0] * o.L1, c = u - p[1] * o.L1, A = g[1][0] + s * Z - c * C, b = g[1][1] + s * C + c * Z, O = E(o.L1 * 0.55, o.L1 * 1.35, l);
    V[I] = h + (A - h) * O, V[I + 1] = t + (b - t) * O;
  }
}
async function Ht(o, n) {
  const e = n.rig, i = Et(e), { IMG: p, EYES: g, baseWeights: E, deformBase: _, eyePartY: H, eyePartAlpha: Z, handWeights: C, handFrame: k, deformHand: V, TASSELS: I } = i, { Renderer: w, buildGrid: u } = gt(i), { Physics: l } = yt(i, e), { createSprites: h } = St(i, e), t = (n.assetsBase ?? "/miko-qipao/built/").replace(/\/?$/, "/"), s = (a, y) => {
    if (n.assets) {
      if (!n.assets[a]) throw new Error(`Missing project asset: ${a}`);
      return n.assets[a];
    }
    return `${t}${a}${y === void 0 ? "" : `?b=${y}`}`;
  }, c = await st(s("layers.json"));
  if (c.semantic) return Ct(o, n, i, c, { asset: s, loadJson: st, loadImage: it, alphaOf: Ce, channelOf: lt });
  const A = ["base", ...e.hand ? ["hand"] : [], ...I.map((a) => a.name), ...[0, 1].flatMap((a) => dt.map((y) => `eye${a}_${y}`)), "hairmask"], b = Object.fromEntries(await Promise.all(A.map(async (a) => [a, await it(s(`${a}.png`, c.build))]))), O = lt(b.hairmask, 0), Y = (a, y) => O[Math.min(p.h - 1, Math.max(0, Math.round(y))) * p.w + Math.min(p.w - 1, Math.max(0, Math.round(a)))] / 255, z = new w(o, { padTop: n.padTop ?? e.view.padTop, padSide: n.padSide ?? e.view.padSide }), R = { base: [0, 0, p.w, p.h], ...c.layers }, F = u(R.base, e.mesh.baseCell, Ce(b.base), b.base.width, e.mesh.fine), M = [];
  for (let a = 0; a < F.rest.length / 2; a++) {
    const y = F.rest[a * 2], x = F.rest[a * 2 + 1];
    M.push(E(y, x, Y(y, x)));
  }
  z.addLayer("base", b.base, F, { face: true });
  const D = [];
  g.forEach((a, y) => {
    for (const x of dt) {
      const U = `eye${y}_${x}`, T = u(R[U], x === "ball" ? e.mesh.eyeBallCell : e.mesh.eyeCell, Ce(b[U]), b[U].width), $ = [];
      for (let ie = 0; ie < T.rest.length / 2; ie++) $.push(E(T.rest[ie * 2], T.rest[ie * 2 + 1], 0));
      const te = z.addLayer(U, b[U], T, { eyeBall: x === "ball" ? y : void 0 });
      D.push({ e: a, eye: y, part: x, mesh: T, W: $, layer: te });
    }
  });
  let oe = null;
  try {
    {
      const a = await st(s("sprites/sprites.json")), y = Object.fromEntries(await Promise.all(Object.keys(a.layers).map(async (x) => [x, await it(s(`sprites/${x}.png`, a.build))])));
      oe = h(z, a, y, u, Ce);
    }
  } catch (a) {
    console.warn("eye / mouth sprites not loaded:", a);
  }
  const ce = I.map((a) => {
    const y = u(R[a.name], e.mesh.tasselCell, Ce(b[a.name]), b[a.name].width);
    return z.addLayer(a.name, b[a.name], y);
  }), X = e.hand ? u(R.hand, e.mesh.handCell, Ce(b.hand), b.hand.width) : { rest: [], pos: [] }, B = [];
  for (let a = 0; a < X.rest.length / 2; a++) B.push(C(X.rest[a * 2], X.rest[a * 2 + 1]));
  e.hand && z.addLayer("hand", b.hand, X);
  const G = new l(), P = new Mt(e.view.gazeCenter ?? [e.head.cx, e.head.cy]), j = /* @__PURE__ */ new Set();
  P.onMotion = (a) => {
    for (const y of j) y(a);
  };
  let q = {};
  const K = [0, 0];
  function le(a) {
    const y = { ...P.update(a), ...q };
    P.lipOpen !== null && (y.mouthOpen = P.P.mouthOpen, y.mouthForm = P.P.mouthForm);
    const x = G.step(y, a), U = F.pos, T = F.rest;
    for (let W = 0; W < M.length; W++) _(T[W * 2], T[W * 2 + 1], M[W], y, x, K), U[W * 2] = K[0], U[W * 2 + 1] = K[1];
    const $ = oe?.update(y, x, a), te = (W, pe) => $?.eyeOpen[pe] ?? W;
    for (const W of D) {
      const pe = te(W.eye === 0 ? y.eyeROpen : y.eyeLOpen, W.eye), Fe = W.eye === 0 ? y.eyeSmile : y.eyeSmileL ?? y.eyeSmile;
      W.layer.alpha = Z(W.part, pe, Fe);
      const ze = W.mesh.rest, Pe = W.mesh.pos;
      for (let Ee = 0; Ee < W.W.length; Ee++) {
        const We = ze[Ee * 2], r = ze[Ee * 2 + 1];
        _(We, H(W.e, W.part, We, r, pe, Fe), W.W[Ee], y, x, K), Pe[Ee * 2] = K[0], Pe[Ee * 2 + 1] = K[1];
      }
    }
    if ($) for (const W of D) $.eyes[W.eye] && (W.layer.alpha = 0);
    const ie = X.pos, xe = X.rest, de = k(y);
    for (let W = 0; W < B.length; W++) V(xe[W * 2], xe[W * 2 + 1], B[W], y, de, K), ie[W * 2] = K[0], ie[W * 2 + 1] = K[1];
    G.chains.forEach((W, pe) => Wt(W, ce[pe].mesh));
    const Me = 7;
    z.draw({ eyes: [te(y.eyeROpen, 0), y.eyeSmile, y.gazeX * Me, -y.gazeY * Me * 0.6, te(y.eyeLOpen, 1), y.eyeSmileL ?? y.eyeSmile, y.gazeX * Me * 0.85, -y.gazeY * Me * 0.6], mouthOpen: $?.mouthReady ? 0 : y.mouthOpen, mouthForm: y.mouthForm, cheek: y.blush, showMesh: false, originalAlpha: 0, joints: [] });
  }
  let ee = 0, f = performance.now(), m = false;
  const d = (a) => {
    const y = Math.min(0.05, (a - f) / 1e3);
    f = a, le(y), ee = requestAnimationFrame(d);
  };
  return n.manual || (ee = requestAnimationFrame(d)), { motions: [...Object.entries(Ke).map(([a, y]) => ({ id: a, label: y.label, idle: false })), ...Object.entries(Je).map(([a, y]) => ({ id: a, label: y.label, idle: true }))], setParameters(a) {
    q = { ...a };
  }, setVoiceLevel(a) {
    P.setVoiceLevel(a);
  }, setSpeaking(a) {
    P.setSpeaking(a);
  }, setEmotion(a, y) {
    P.setEmotion(a, y);
  }, setTalkGain(a) {
    P.talkGain = Math.max(0, Number(a) || 0);
  }, play(a) {
    P.hasMotion(a) && P.playMotion(a);
  }, speakKana(a, y) {
    P.speakKana(String(a ?? ""), y);
  }, holdMouth(a) {
    P.holdMouth(a);
  }, stopLipSync() {
    P.stopLipSync();
  }, getLipSyncState() {
    return P.getLipSyncState();
  }, setAutoIdle(a) {
    P.autoIdle = !!a;
  }, setAutoMotion(a) {
    P.autoMotion = !!a;
  }, setSwayGain(a) {
    G.gain = a;
  }, onMotion(a) {
    return j.add(a), () => j.delete(a);
  }, advance(a, y = 60) {
    if (!m) if (a === 0) le(0);
    else for (let x = 0; x < Math.round(a * y); x++) le(1 / y);
  }, destroy() {
    m || (m = true, cancelAnimationFrame(ee), j.clear(), z.destroy());
  } };
}
async function jt(o, n) {
  return Ht(o, { ...n, rig: vt(n.rig) });
}
export {
  Ze as P,
  qe as V,
  jt as c,
  vt as p,
  Gt as s,
  At as v
};

// Pure geometry exports for source-pixel regression tests.
export { Et as createRig, gt as createRenderer };
