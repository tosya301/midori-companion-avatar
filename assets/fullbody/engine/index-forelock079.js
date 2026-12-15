import { addLipLayer } from '../../../src/avatar/renderer/articulation/paint.mjs';
import { createPortraitSprings, hairWeight } from './v4-springs.js';
import { createCheekMesh } from './cheek-mesh.js';
let autoBlink = true;
export function setAutoBlink(value) { autoBlink = value; }
const me = (o, n, e) => {
  (typeof o != "number" || !Number.isFinite(o)) && e.push(`${n}: expected a finite number`);
}, Ke = (o, n, e) => {
  me(o, n, e), typeof o == "number" && o <= 0 && e.push(`${n}: must be positive`);
}, ze = (o, n, e) => {
  Ke(o, n, e), typeof o == "number" && !Number.isInteger(o) && e.push(`${n}: expected an integer`);
}, rt = (o, n, e) => {
  me(o, n, e), typeof o == "number" && !Number.isInteger(o) && e.push(`${n}: expected an integer`);
}, nn = (o, n, e) => {
  (typeof o != "string" || !o.trim()) && e.push(`${n}: expected a non-empty string`);
}, Le = (o, n = 0, e = 1 / 0) => (i, r, h) => {
  if (!Array.isArray(i)) {
    h.push(`${r}: expected an array`);
    return;
  }
  (i.length < n || i.length > e) && h.push(`${r}: expected ${n}..${e} items`), i.forEach((p, S) => o(p, `${r}[${S}]`, h));
}, De = Le(me, 2, 2), Te = (o, n, e) => {
  De(o, n, e), Array.isArray(o) && o.length === 2 && o[0] >= o[1] && e.push(`${n}: start must be less than end`);
}, be = (o, n = []) => (e, i, r) => {
  if (!e || typeof e != "object" || Array.isArray(e)) {
    r.push(`${i}: expected an object`);
    return;
  }
  const h = e;
  for (const [p, S] of Object.entries(o))
    h[p] === void 0 && n.includes(p) || S(h[p], `${i}.${p}`, r);
}, ct = { cx: me, cy: me, rx: Ke, ry: Ke }, Ie = be(ct), bt = Le(De, 3), on = Le(De, 2), Nt = (o, n, e) => {
  me(o, n, e), typeof o == "number" && (o < 0 || o > 1) && e.push(`${n}: must be between 0 and 1`);
}, Mn = (o) => be({
  version: (n, e, i) => {
    n !== 1 && i.push(`${e}: only version 1 is supported`);
  },
  image: be({ width: ze, height: ze }),
  head: be({
    ...ct,
    shiftX: me,
    shiftY: me,
    pivotX: me,
    pivotY: me,
    maxRoll: me,
    weightBand: Te,
    turnBand: Te
  }),
  body: be({
    pivotX: me,
    pivotY: me,
    maxRoll: me,
    breathBand: Te,
    rollBand: Te,
    chest: Ie,
    shoulders: Le(Ie)
  }),
  face: be({
    nose: Ie,
    mouth: Ie,
    eyeA: Ie,
    eyeB: Ie,
    earL: Ie,
    earR: Ie,
    brow: be({ ...ct, band: Te }),
    jaw: be({ ...ct, band: Te })
  }),
  buns: be({ bunL: Ie, bunR: Ie }, ["bunL", "bunR"]),
  eyes: Le(be({
    opening: bt,
    roi: bt,
    x0: me,
    x1: me,
    top: Le(me, 24, 24),
    bot: Le(me, 24, 24)
  }, o ? ["x0", "x1", "top", "bot"] : []), 2, 2),
  mouth: be({
    cx: me,
    cy: me,
    angle: me,
    halfLen: Ke,
    bow: me,
    area: be({ ...ct, angle: me })
  }),
  cheeks: Le(De, 2, 2),
  strands: Le(be({ name: nn, nodes: on, sigma: Ke, k: Ke, max: Ke })),
  accessories: Le(be({
    name: nn,
    pivot: De,
    tip: De,
    split: Nt,
    box: Le(rt, 4, 4),
    color: be({ redness: Nt, minRed: me })
  })),
  hand: be({
    outline: bt,
    jaw: on,
    jawRange: Te,
    background: bt,
    elbow: De,
    wrist: De,
    knuckle: De,
    contact: De,
    forearmShare: Nt,
    armBand: Te,
    wristBand: Te,
    handBand: Te,
    fingerXBand: Te,
    fingerYBand: Te,
    pinBand: Te
  }),
  mesh: be({
    baseCell: ze,
    fine: be({
      x0: rt,
      x1: rt,
      y0: rt,
      y1: rt,
      cell: ze
    }),
    handCell: ze,
    tasselCell: ze,
    eyeBallCell: ze,
    eyeCell: ze,
    spriteCell: ze
  }),
  view: be({ padTop: me, padSide: me, gazeCenter: De }, ["gazeCenter"])
}, ["buns", "strands", "accessories", "hand"]);
function En(o, n = {}) {
  const e = [];
  if (Mn(n.draft ?? !1)(o, "rig", e), e.length) return e;
  const i = o;
  i.eyes.forEach((r, h) => {
    const p = ["x0", "x1", "top", "bot"];
    if (!(n.draft && p.every((S) => r[S] === void 0))) {
      if (p.some((S) => r[S] === void 0)) {
        e.push(`rig.eyes[${h}]: supply all x0/x1/top/bot fields or omit all in a draft`);
        return;
      }
      r.x0 >= r.x1 && e.push(`rig.eyes[${h}].x1: must exceed x0`), r.top.some((S, L) => S > r.bot[L]) && e.push(`rig.eyes[${h}].top: must not exceed bottom curve`);
    }
  }), (i.mesh.fine.x0 >= i.mesh.fine.x1 || i.mesh.fine.y0 >= i.mesh.fine.y1) && e.push("rig.mesh.fine: rectangle must have positive area"), (i.view.padTop <= -1 || i.view.padTop >= 1 || i.view.padSide <= -0.5) && e.push("rig.view: margins must leave a positive viewport");
  for (const [r, h] of (i.strands ?? []).entries())
    h.nodes.some((p, S) => S > 0 && p[0] === h.nodes[S - 1][0] && p[1] === h.nodes[S - 1][1]) && e.push(`rig.strands[${r}].nodes: consecutive nodes must differ`);
  for (const [r, h] of (i.accessories ?? []).entries())
    (h.box[0] < 0 || h.box[1] < 0 || h.box[2] > i.image.width || h.box[3] > i.image.height) && e.push(`rig.accessories[${r}].box: rectangle must stay inside the image`), (h.split <= 0 || h.split >= 1) && e.push(`rig.accessories[${r}].split: must be strictly between 0 and 1`), h.pivot.every((p, S) => p === h.tip[S]) && e.push(`rig.accessories[${r}].tip: must differ from pivot`), (h.box[0] >= h.box[2] || h.box[1] >= h.box[3]) && e.push(`rig.accessories[${r}].box: rectangle must have positive area`);
  return e;
}
function _n(o) {
  const n = En(o);
  if (n.length) throw new Error(`Invalid rig:
${n.join(`
`)}`);
  return structuredClone(o);
}
const xt = [
  { id: "angleX", label: "Face angle X", min: -30, max: 30, def: 0, group: "Head and body" },
  { id: "angleY", label: "Face angle Y", min: -30, max: 30, def: 0, group: "Head and body" },
  { id: "angleZ", label: "Face roll", min: -30, max: 30, def: 0, group: "Head and body" },
  { id: "bodyAngleX", label: "Body angle X", min: -10, max: 10, def: 0, group: "Head and body" },
  { id: "bodyAngleZ", label: "Body roll", min: -10, max: 10, def: 0, group: "Head and body" },
  { id: "breath", label: "Breath", min: 0, max: 1, def: 0, group: "Head and body" },
  { id: "eyeLOpen", label: "Left eye open", min: 0, max: 1.25, def: 1, group: "Eyes and brows" },
  { id: "eyeROpen", label: "Right eye open", min: 0, max: 1.25, def: 1, group: "Eyes and brows" },
  { id: "eyeSmile", label: "Eye smile", min: 0, max: 1, def: 0, group: "Eyes and brows" },
  { id: "gazeX", label: "Gaze X", min: -1, max: 1, def: 0, group: "Eyes and brows" },
  { id: "gazeY", label: "Gaze Y", min: -1, max: 1, def: 0, group: "Eyes and brows" },
  { id: "browY", label: "Brow Y", min: -1, max: 1, def: 0, group: "Eyes and brows" },
  { id: "browAngle", label: "Brow angle", min: -1, max: 1, def: 0, group: "Eyes and brows" },
  { id: "mouthOpen", label: "Mouth open", min: 0, max: 1, def: 0, group: "Mouth and cheeks" },
  { id: "mouthForm", label: "Mouth form (i to o)", min: -1, max: 1, def: 0, group: "Mouth and cheeks" },
  { id: "blush", label: "Blush", min: 0, max: 1, def: 0, group: "Mouth and cheeks" },
  { id: "armAngle", label: "Arm angle", min: -10, max: 10, def: 0, group: "Hand" },
  { id: "handAngle", label: "Wrist angle", min: -10, max: 10, def: 0, group: "Hand" },
  { id: "fingerTap", label: "Finger tap", min: 0, max: 1, def: 0, group: "Hand" }
];
function Sn(o) {
  const n = { w: o.image.width, h: o.image.height }, e = (m, a, d) => d ? Math.exp(-(((m - d.cx) / d.rx) ** 2 + ((a - d.cy) / d.ry) ** 2)) : 0, i = 24, r = o.eyes;
  function h(m, a) {
    const d = Math.min(1, Math.max(0, a)) * (i - 1), F = Math.min(Math.floor(d), i - 2), f = d - F;
    return m[F] + (m[F + 1] - m[F]) * f;
  }
  function p(m, a, d, F) {
    a = Math.min(1, Math.max(0, a));
    const f = h(m.top, a), M = h(m.bot, a), x = 1 - d, W = 4 * a * (1 - a), D = h(m.bot, 0.5) - h(m.top, 0.5), ee = m.top[0] + (m.top[i - 1] - m.top[0]) * a - 0.3 * D * W, oe = Math.max(f, M + 1 + (ee - M - 1) * F);
    return [(oe - f) * Math.max(x, -0.07), x > 0 ? (oe - M) * x * F : 0];
  }
  const S = [[-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1]], L = 5;
  function Z(m, a, d, F) {
    let f = 0, M = 0;
    for (const [ee, oe] of S) {
      const [H, re] = p(m, (a + ee * L - m.x0) / (m.x1 - m.x0), d, F);
      f += H * oe / 9, M += re * oe / 9;
    }
    const x = Math.min(1, Math.max(0, (a - m.x0) / (m.x1 - m.x0))), W = h(m.top, x), D = h(m.bot, x);
    return { top: W, bot: D, b: 1 - d, lid: W + f, bc: D + M };
  }
  function B(m, a, d, F, f, M) {
    const x = Z(m, d, f, M);
    return a === "lash" ? x.lid - (x.top - F) * (1 - 0.3 * Math.min(1, Math.max(0, x.b))) : a === "low" ? F + (x.bc - x.bot) : a === "crease" ? F + (x.lid - x.top) * 0.22 : F;
  }
  function k(m, a, d) {
    const F = Math.min(1, Math.max(0, 1 - a));
    return m === "low" ? 1 - Math.min(1, F * d * 1.2) : m === "crease" ? 1 - 0.45 * F : 1;
  }
  const P = o.mouth, X = o.cheeks, _ = o.head, v = o.body, N = (m, a, d) => {
    const F = Math.min(1, Math.max(0, (d - m) / (a - m)));
    return F * F * (3 - 2 * F);
  };
  function z(m, a) {
    return 1 - N(..._.weightBand, a);
  }
  function R(m, a) {
    return 1 - N(..._.turnBand, a);
  }
  const w = o.strands ?? [];
  function y(m, a, d) {
    let F = 1 / 0, f = 0;
    const M = d.length - 1;
    for (let x = 0; x < M; x++) {
      const [W, D] = d[x], [ee, oe] = d[x + 1], H = ee - W, re = oe - D, de = Math.min(1, Math.max(0, ((m - W) * H + (a - D) * re) / (H * H + re * re))), ve = Math.hypot(m - W - H * de, a - D - re * de);
      ve < F && (F = ve, f = (x + de) / M);
    }
    return [F, f];
  }
  function l(m, a, d) {
    if (d < 0.02) return [];
    const F = [];
    let f = 0;
    w.forEach((x, W) => {
      const [D, ee] = y(m, a, x.nodes), oe = Math.exp(-((D / x.sigma) ** 2));
      oe < 0.02 || (F.push([W, oe, ee]), f += oe);
    });
    const M = Math.max(1, f);
    return F.map(([x, W, D]) => [x, d * W / M * N(0.04, 0.55, D), D]);
  }
  function s(m, a, d = 1) {
    return {
      head: z(m, a),
      turn: R(m, a),
      strands: l(m, a, d),
      bunL: e(m, a, o.buns?.bunL),
      bunR: e(m, a, o.buns?.bunR),
      brow: e(m, a, o.face.brow) * (1 - N(...o.face.brow.band, a)),
      // chin below the mouth line drops a little when the mouth opens
      jaw: e(m, a, o.face.jaw) * N(...o.face.jaw.band, a),
      // per-feature depth for head turns (nose sticks out most, ears sit at the back)
      nose: e(m, a, o.face.nose),
      mouth: e(m, a, o.face.mouth),
      eyeA: e(m, a, o.face.eyeA),
      eyeB: e(m, a, o.face.eyeB),
      earR: e(m, a, o.face.earR),
      earL: e(m, a, o.face.earL),
      chest: e(m, a, v.chest),
      breath: 1 - N(...v.breathBand, a),
      shoulder: v.shoulders.reduce((F, f) => F + e(m, a, f), 0)
    };
  }
  function t(m, a, d, F) {
    const f = (m - _.cx) / _.rx, M = (a - _.cy) / _.ry, x = 1 - f * f - M * M;
    if (x <= 0) return [0, 0];
    const W = N(0, 0.84, x);
    return [d * _.shiftX * W, -F * _.shiftY * W];
  }
  function c(m, a, d, F) {
    const f = Math.cos(F), M = Math.sin(F), x = m[0] - a, W = m[1] - d;
    m[0] = a + x * f - W * M, m[1] = d + x * M + W * f;
  }
  function g(m, a, d, F = a) {
    const f = t(m[0], m[1], d.angleX / 30, d.angleY / 30);
    m[0] += f[0] * F, m[1] += f[1] * F, !(a <= 0) && c(m, _.pivotX, _.pivotY, -d.angleZ / 30 * _.maxRoll * a);
  }
  function A(m, a, d, F = 0, f = 1, M = 0) {
    const x = d.breath;
    m[1] -= x * (5 * f + 4 * M), m[0] += (m[0] - v.chest.cx) * 0.012 * x * F, m[0] += d.bodyAngleX / 10 * (7 + 9 * F), c(m, v.pivotX, v.pivotY, -d.bodyAngleZ / 10 * v.maxRoll * (1 - N(...v.rollBand, a)));
  }
  function E(m, a, d, F, f, M) {
    const x = M;
    x[0] = m, x[1] = a;
    const W = f.gain;
    for (const [oe, H, re] of d.strands) {
      const de = f.strands?.[oe];
      if (!de) continue;
      const ve = re * 3, V = Math.min(2, Math.floor(ve)), Ye = ve - V;
      x[0] += (de[V][0] + (de[V + 1][0] - de[V][0]) * Ye) * H * W, x[1] += (de[V][1] + (de[V + 1][1] - de[V][1]) * Ye) * H * W;
    }
    if (x[0] += (f.bunL[0] * d.bunL + f.bunR[0] * d.bunR) * W, x[1] += (f.bunL[1] * d.bunL + f.bunR[1] * d.bunR) * W, x[1] -= F.browY * 7 * d.brow, d.brow > 0.01) {
      const oe = F.browAngle * 0.12 * d.brow;
      x[1] += (m - o.face.brow.cx) * Math.sin(oe);
    }
    x[1] += F.mouthOpen * 3.5 * d.jaw;
    const D = F.angleX / 30, ee = F.angleY / 30;
    return x[0] += D * (8 * d.nose + 5 * d.mouth) + (m - o.face.eyeA.cx) * 0.12 * D * d.eyeA - (m - o.face.eyeB.cx) * 0.12 * D * d.eyeB - D * 9 * d.earR + D * 4 * d.earL - D * 10 * (d.bunL + d.bunR), x[1] -= ee * (6 * d.nose + 3 * d.mouth), x[1] += (a - o.face.eyeA.cy) * -0.06 * Math.abs(ee) * d.eyeA + (a - o.face.eyeB.cy) * -0.06 * Math.abs(ee) * d.eyeB, g(x, d.head, F, d.turn), A(x, a, F, d.chest, d.breath, d.shoulder), x;
  }
  const b = o.hand, I = b?.elbow ?? [0, 0], C = b?.wrist ?? [0, 0], K = b?.knuckle ?? [0, 0], U = b?.contact ?? [0, 0], G = b?.forearmShare ?? 0;
  function Q(m, a) {
    return b ? {
      arm: 1 - N(...b.armBand, a),
      wrist: 1 - N(...b.wristBand, a),
      hand: 1 - N(...b.handBand, a),
      finger: N(...b.fingerXBand, m) * (1 - N(...b.fingerYBand, a)),
      pinBottom: N(...b.pinBand, a)
    } : { arm: 0, wrist: 0, hand: 0, finger: 0, pinBottom: 0 };
  }
  const j = (m, a, d, F) => {
    const f = m[0] - a[0], M = m[1] - a[1];
    return [a[0] + f * d - M * F, a[1] + f * F + M * d];
  }, ue = (m) => Math.atan2(m[1], m[0]);
  function ae(m) {
    const a = [...U];
    g(a, z(...U), m, R(...U)), A(a, U[1], m, 0, 1, 0);
    const d = [...I];
    A(d, I[1], m, 0, 0, 0);
    const f = (ue([a[0] - d[0], a[1] - d[1]]) - ue([U[0] - I[0], U[1] - I[1]])) * G, M = Math.cos(f), x = Math.sin(f), W = (re) => {
      const de = j(re, I, M, x);
      return [de[0] + d[0] - I[0], de[1] + d[1] - I[1]];
    }, D = W(C), ee = W(U), oe = ue([a[0] - D[0], a[1] - D[1]]) - ue([ee[0] - D[0], ee[1] - D[1]]), H = Math.min(1.03, Math.max(0.97, Math.hypot(a[0] - D[0], a[1] - D[1]) / Math.hypot(ee[0] - D[0], ee[1] - D[1])));
    return { tr: W, w: D, b: oe, k: H };
  }
  function te(m, a, d, F, f, M) {
    let x = [m, a];
    x = j(x, K, Math.cos(F.fingerTap * 0.07 * d.finger), Math.sin(F.fingerTap * 0.07 * d.finger));
    const W = -F.handAngle / 10 * 0.045 * d.wrist, D = -F.armAngle / 10 * 0.015 * d.arm;
    x = j(x, C, Math.cos(W), Math.sin(W)), x = j(x, I, Math.cos(D), Math.sin(D)), x = f.tr(x);
    const ee = f.b * d.hand, oe = 1 + (f.k - 1) * d.hand;
    return x = j(x, f.w, Math.cos(ee) * oe, Math.sin(ee) * oe), x[1] += (a - x[1]) * d.pinBottom, M[0] = x[0], M[1] = x[1], M;
  }
  const se = o.accessories ?? [];
  function ne(m, a, d, F) {
    const f = s(m.pivot[0], m.pivot[1]);
    return E(m.pivot[0], m.pivot[1], f, a, d, F);
  }
  return { IMG: n, EYES: r, MOUTH: P, CHEEKS: X, STRANDS: w, TASSELS: se, headWeight: z, turnWeight: R, baseWeights: s, deformBase: E, applyHead: g, applyBody: A, handWeights: Q, handFrame: ae, deformHand: te, eyePartY: B, eyePartAlpha: k, tasselAnchor: ne };
}
function gn(o, n) {
  const { IMG: e, EYES: i, MOUTH: r, CHEEKS: h } = o, p = `#version 300 es
  in vec2 aPos; in vec2 aUv;
  uniform vec2 uScale; uniform vec2 uOffset;
  out vec2 vUv;
  void main() { vUv = aUv; gl_Position = vec4(aPos * uScale + uOffset, 0.0, 1.0); }`, S = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 outColor;
  uniform sampler2D uTex;
  uniform bool uNativeGaze;
  uniform sampler2D uNativeIris;
  uniform sampler2D uNativeBackground;
  uniform sampler2D uNativeWindow;
  uniform sampler2D uNativeRest;
  uniform float uNativeReconstruction;
  uniform vec2 uNativeOffset;
  uniform vec4 uRect;        // layer rect in source px
  uniform int uFace;
  uniform float uAlpha;
  uniform sampler2D uWarpField;
  uniform vec4 uWarpRect;
  uniform float uWarpAmount;
  uniform sampler2D uSeparatedTex;
  uniform float uSeparation;
  vec2 warpAt(vec2 p) {
    if (p.x <= uWarpRect.x || p.y <= uWarpRect.y || p.x >= uWarpRect.x + uWarpRect.z || p.y >= uWarpRect.y + uWarpRect.w) return vec2(0.0);
    vec2 s = (p-uWarpRect.xy)/uWarpRect.zw*vec2(textureSize(uWarpField,0)-1);
    ivec2 i=ivec2(floor(s));vec2 f=fract(s);
    return mix(mix(texelFetch(uWarpField,i,0).rg,texelFetch(uWarpField,i+ivec2(1,0),0).rg,f.x),
      mix(texelFetch(uWarpField,i+ivec2(0,1),0).rg,texelFetch(uWarpField,i+ivec2(1,1),0).rg,f.x),f.y);
  }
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

  vec4 texAt(vec2 p) {
    vec2 uv=(p-uRect.xy)/uRect.zw;
    vec4 c=texture(uTex,uv);
    return uSeparation>0.0?mix(c,texture(uSeparatedTex,uv),uSeparation):c;
  }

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
    vec2 uv=vUv;
    if (uWarpAmount > 0.0) {
      vec2 destination=p;
      for(int iteration=0;iteration<5;iteration++)p=destination-uWarpAmount*warpAt(p);
      uv=(p-uRect.xy)/uRect.zw;
    }
    vec4 c;
    if (uNativeGaze) {
      // One translated iris, clipped by this eyelid's fixed visibility field.
      // The base already contains the fixed foreground. Add only the change
      // from eye white to iris, preserving lashes/glasses and their antialiasing.
      c = texAt(p);
      vec4 iris = texture(uNativeIris, uv - uNativeOffset / uRect.zw);
      vec3 background = texture(uNativeBackground, uv).rgb;
      float visible = texture(uNativeWindow, uv).r;
      c.rgb = clamp(c.rgb + visible * (iris.rgb - background * iris.a), 0.0, c.a);
      // v22 keeps its native centered artwork, then reveals the reconstructed
      // iris with the same smooth zero-to-.2 gaze transition as the SVG.
      if (uNativeReconstruction < 1.0) c = mix(texture(uNativeRest, uv), c, uNativeReconstruction);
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
    outColor = c * uAlpha;
  }`, L = S.replace(/ {2}uniform sampler2D uWarpField;[\s\S]*?(?= {2}uniform vec4 uEyeBox)/, "").replace(/ {2}vec4 texAt\(vec2 p\) \{[\s\S]*?\n {2}\}/, "  vec4 texAt(vec2 p) { return texture(uTex, (p - uRect.xy) / uRect.zw); }").replace(/ {4}vec2 uv=vUv;[\s\S]*?(?= {4}vec4 c;)/, "").replace(/texture\(uNative(Iris|Background|Window|Rest), uv/g, "texture(uNative$1, vUv"), Z = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 outColor;
  uniform sampler2D uNativeTex, uDeterminedTex, uNativeContour, uDeterminedContour;
  uniform vec4 uRect, uNativeRect, uDeterminedRect;
  uniform vec2 uNativeBounds, uDeterminedBounds;
  uniform vec2 uDepth;
  uniform float uWeight;
  vec2 contour(sampler2D curve,float u){
    float at=clamp(u,0.0,1.0)*float(textureSize(curve,0).x-1);
    int i=min(int(floor(at)),textureSize(curve,0).x-2);
    return mix(texelFetch(curve,ivec2(i,0),0).rg,texelFetch(curve,ivec2(i+1,0),0).rg,at-float(i));
  }
  vec2 registered(vec2 p,vec2 bounds,vec2 edge,vec2 commonBounds,vec2 commonEdge,float u){
    // Clear the whole original width, including the wide-mouth corners when
    // the common shape is round. Fading from the narrower common bounds alone
    // would leave the original corners as detached dots.
    vec2 span=vec2(min(bounds.x,commonBounds.x),max(bounds.y,commonBounds.y));
    float dx=abs(p.x-clamp(p.x,span.x,span.y));
    float influence=1.0-smoothstep(0.0,10.0,dx);
    // Beyond the lip use original nearby opaque skin; extrapolating beyond
    // the sprite crop would make its transparent border reveal old pigment.
    float x=clamp(mix(bounds.x,bounds.y,u),bounds.x-4.0,bounds.y+4.0);
    float y;
    if(p.y<commonEdge.x)y=p.y+edge.x-commonEdge.x;
    else if(p.y>commonEdge.y)y=p.y+edge.y-commonEdge.y;
    else y=mix(edge.x,edge.y,(p.y-commonEdge.x)/max(commonEdge.y-commonEdge.x,.2));
    float dy=abs(p.y-clamp(p.y,commonEdge.x,commonEdge.y));
    influence*=1.0-smoothstep(3.0,14.0,dy);
    return p+influence*(vec2(x,y)-p);
  }
  void main(){
    vec2 p=uRect.xy+vUv*uRect.zw;
    vec2 bounds=mix(uNativeBounds,uDeterminedBounds,uWeight);
    float u=(p.x-bounds.x)/max(bounds.y-bounds.x,1.0);
    vec2 a=contour(uNativeContour,u),b=contour(uDeterminedContour,u),edge=mix(a,b,uWeight);
    vec2 pa=registered(p,uNativeBounds,a,bounds,edge,u);
    vec2 pb=registered(p,uDeterminedBounds,b,bounds,edge,u);
    vec4 ca=texture(uNativeTex,(pa-uNativeRect.xy)/uNativeRect.zw);
    vec4 cb=texture(uDeterminedTex,(pb-uDeterminedRect.xy)/uDeterminedRect.zw);
    // A closed ink line has no cavity pigment to stretch. As that line opens,
    // reveal the existing open family's registered interior instead. The
    // surrounding original lip paint keeps the ordinary material blend.
    float inside=smoothstep(-.6,.5,p.y-edge.x)*(1.0-smoothstep(.5,2.0,p.y-edge.y));
    inside*=smoothstep(-.5,.5,p.x-bounds.x)*(1.0-smoothstep(-.5,.5,p.x-bounds.y));
    float depth=mix(uDepth.x,uDepth.y,uWeight);
    float fromClosed=(1.0-smoothstep(3.2,5.5,uDepth.x))*smoothstep(0.0,3.5,depth-uDepth.x)*inside;
    float toClosed=(1.0-smoothstep(3.2,5.5,uDepth.y))*smoothstep(0.0,3.5,depth-uDepth.y)*inside;
    vec4 aPaint=mix(ca,cb,fromClosed),bPaint=mix(cb,ca,toClosed);
    // Original mouth sprites also contain distant jaw pixels at their lower
    // corners. Keep those with the existing face, not this registered lip pass.
    // All 411 original lip/shadow supports fit [914,772,1000,809]. This fixed
    // head-coordinate envelope retains additional warp/antialias margin.
    float coverage=smoothstep(906.0,910.0,p.x)*(1.0-smoothstep(1005.0,1009.0,p.x));
    coverage*=smoothstep(761.0,765.0,p.y)*(1.0-smoothstep(819.0,823.0,p.y));
    outColor=mix(aPaint,bPaint,uWeight)*coverage;
  }`, B = `#version 300 es
  in vec2 aPos; uniform vec2 uScale; uniform vec2 uOffset;
  void main() { gl_Position = vec4(aPos * uScale + uOffset, 0.0, 1.0); gl_PointSize = 7.0; }`, k = `#version 300 es
  precision mediump float; uniform vec4 uColor; out vec4 o; void main() { o = uColor; }`, P = `#version 300 es
  in vec2 aPos; out vec2 vUv;
  void main(){vUv=(aPos+1.0)*.5;gl_Position=vec4(aPos,0.0,1.0);}`, X = `#version 300 es
  precision highp float;in vec2 vUv;out vec4 outColor;
  uniform sampler2D uTex;uniform float uAlpha;
  void main(){outColor=texture(uTex,vUv)*uAlpha;}`, _ = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 outColor;
  uniform sampler2D uTex; uniform sampler2D uCoverage;
  uniform sampler2D uBrow; uniform sampler2D uField;
  uniform vec4 uRect; uniform vec4 uBrowRect; uniform vec4 uFieldRect;
  uniform float uAmount; uniform float uAlpha; uniform vec2 uAccents;
  float ease(float t){t=clamp(t,0.0,1.0);return t*t*(3.0-2.0*t);}
  float band(float v,float a,float b,float c,float d){return ease((v-a)/(b-a))*ease((d-v)/(d-c));}
  float accent(vec2 p){float b=band(p.y,495.0,534.0,552.0,585.0),l=b*band(p.x,770.0,802.0,886.0,918.0),r=b*band(p.x,994.0,1023.0,1110.0,1140.0);return -.65*(l+r)*uAccents.x+(-1.6*l*(.35+.65*ease((p.x-800.0)/95.0))-.45*r)*uAccents.y;}
  vec2 field(vec2 p){
    if(p.x<=uFieldRect.x||p.y<=uFieldRect.y||p.x>=uFieldRect.x+uFieldRect.z||p.y>=uFieldRect.y+uFieldRect.w)return vec2(0.0);
    vec2 s=(p-uFieldRect.xy)/uFieldRect.zw*vec2(textureSize(uField,0)-1);ivec2 i=ivec2(floor(s));vec2 f=fract(s);
    return mix(mix(texelFetch(uField,i,0).rg,texelFetch(uField,i+ivec2(1,0),0).rg,f.x),mix(texelFetch(uField,i+ivec2(0,1),0).rg,texelFetch(uField,i+ivec2(1,1),0).rg,f.x),f.y);
  }
  void main(){
    vec2 destination=uRect.xy+vUv*uRect.zw,q=destination;
    for(int i=0;i<3;i++)q=destination-vec2(0.0,accent(q));
    vec2 p=q;for(int i=0;i<5;i++)p=q-uAmount*field(p);
    float brow=texture(uBrow,(p-uBrowRect.xy)/uBrowRect.zw).r;
    float coverage=texture(uCoverage,vUv).r*(1.0-brow)*uAlpha;
    outColor=vec4(texture(uTex,vUv).rgb*(1.0-brow)*uAlpha,coverage);
  }`;
  function v(y, l, s, t = null) {
    const c = y.createProgram();
    for (const [E, b] of [[y.VERTEX_SHADER, l], [y.FRAGMENT_SHADER, s]]) {
      const I = y.createShader(E);
      if (y.shaderSource(I, b), y.compileShader(I), !y.getShaderParameter(I, y.COMPILE_STATUS)) throw new Error(y.getShaderInfoLog(I));
      y.attachShader(c, I), y.deleteShader(I);
    }
    if (t) for (const [E, b] of Object.entries(t)) y.bindAttribLocation(c, b, E);
    if (y.linkProgram(c), !y.getProgramParameter(c, y.LINK_STATUS)) throw new Error(y.getProgramInfoLog(c));
    const g = {}, A = y.getProgramParameter(c, y.ACTIVE_UNIFORMS);
    for (let E = 0; E < A; E++) {
      const b = y.getActiveUniform(c, E).name.replace("[0]", "");
      g[b] = y.getUniformLocation(c, b);
    }
    return { prog: c, u: g };
  }
  function N(y, l, s, t) {
    const c = [y];
    let g = y;
    for (; g < y + l - 0.5; ) {
      const A = t && g >= t.from && g < t.to ? t.cell : s;
      g = Math.min(y + l, g + A), c.push(g);
    }
    return c;
  }
  function z(y, l, s, t, c = null) {
    const [g, A, E, b] = y, I = N(g, E, l, c && { from: c.x0, to: c.x1, cell: c.cell }), C = N(A, b, l, c && { from: c.y0, to: c.y1, cell: c.cell }), K = I.length - 1, U = C.length - 1, G = (K + 1) * (U + 1), Q = new Float32Array(G * 2), j = new Float32Array(G * 2);
    for (let m = 0; m <= U; m++) for (let a = 0; a <= K; a++) {
      const d = m * (K + 1) + a;
      Q[d * 2] = I[a], Q[d * 2 + 1] = C[m], j[d * 2] = (I[a] - g) / E, j[d * 2 + 1] = (C[m] - A) / b;
    }
    const ue = [], ae = [], te = s.length / t, se = t === 1 ? 0 : t / E, ne = te === 1 ? 0 : te / b;
    for (let m = 0; m < U; m++) for (let a = 0; a < K; a++) {
      const d = Math.floor((I[a] - g) * se) - 2, F = Math.ceil((I[a + 1] - g) * se) + 2, f = Math.floor((C[m] - A) * ne) - 2, M = Math.ceil((C[m + 1] - A) * ne) + 2;
      let x = !1;
      for (let H = Math.max(0, f); H < Math.min(te, M) && !x; H += 1)
        for (let re = Math.max(0, d); re < Math.min(t, F); re += 1)
          if (s[H * t + re] > 3) {
            x = !0;
            break;
          }
      if (!x) continue;
      const W = m * (K + 1) + a, D = W + 1, ee = W + K + 1, oe = ee + 1;
      ue.push(W, D, ee, D, oe, ee), ae.push(W, D, W, ee, D, ee), a === K - 1 && ae.push(D, oe), m === U - 1 && ae.push(ee, oe);
    }
    return { rect: y, cols: K, rows: U, rest: Q, uv: j, pos: new Float32Array(Q), tris: new Uint32Array(ue), lines: new Uint32Array(ae) };
  }
  function R(y) {
    const l = new Uint8Array(y.rest.length / 2);
    for (const E of y.tris) l[E] = 1;
    for (const E of y.lines) l[E] = 1;
    let s = 0;
    for (const E of l) s += E;
    if (s === l.length) return y;
    const t = new Uint32Array(l.length), c = new Float32Array(s * 2), g = new Float32Array(s * 2), A = new Float32Array(s * 2);
    for (let E = 0, b = 0; E < l.length; E++)
      if (l[E]) {
        t[E] = b;
        for (let I = 0; I < 2; I++)
          c[b * 2 + I] = y.rest[E * 2 + I], g[b * 2 + I] = y.uv[E * 2 + I], A[b * 2 + I] = y.pos[E * 2 + I];
        b++;
      }
    return { ...y, rest: c, uv: g, pos: A, tris: y.tris.map((E) => t[E]), lines: y.lines.map((E) => t[E]) };
  }
  class w {
    // padTop / padSide: margin around the image, as a share of its height / width. A negative
    // padTop pushes the top of the image above the canvas (hides a cut-off top edge).
    constructor(l, { padTop: s = 0, padSide: t = 0 } = {}) {
      this.pad = { top: s, side: t };
      const c = l.getContext("webgl2", { premultipliedAlpha: !0, antialias: !0, alpha: !0, preserveDrawingBuffer: !0 });
      if (!c) throw new Error("WebGL2 is not available");
      this.gl = c, this.canvas = l, this.baseMain = v(c, p, L), this.warpMain = v(c, p, S), this.main = this.baseMain, this.forelockMain = v(c, p, _, { aPos: c.getAttribLocation(this.main.prog, "aPos"), aUv: c.getAttribLocation(this.main.prog, "aUv") }), this.mouthTransitionMain = v(c, p, Z, { aPos: c.getAttribLocation(this.main.prog, "aPos"), aUv: c.getAttribLocation(this.main.prog, "aUv") }), this.line = v(c, B, k), this.group = null, this.layers = [], this.textures = /* @__PURE__ */ new Set(), this.geometries = /* @__PURE__ */ new Map(), c.enable(c.BLEND), c.blendFunc(c.ONE, c.ONE_MINUS_SRC_ALPHA);
    }
    // `red` is reserved for native-gaze window masks, whose shader reads .r.
    // Color/alpha artwork continues to use the original RGBA upload path.
    texture(l, { red: s = null } = {}) {
      const t = this.gl, c = t.createTexture();
      if (this.textures.add(c), t.bindTexture(t.TEXTURE_2D, c), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !0), s) {
        const g = t.getParameter(t.UNPACK_ALIGNMENT);
        t.pixelStorei(t.UNPACK_ALIGNMENT, 1), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !1);
        try {
          t.texImage2D(t.TEXTURE_2D, 0, t.R8, l.width, l.height, 0, t.RED, t.UNSIGNED_BYTE, s);
        } finally {
          t.pixelStorei(t.UNPACK_ALIGNMENT, g), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !0);
        }
      } else t.texImage2D(t.TEXTURE_2D, 0, t.RGBA, t.RGBA, t.UNSIGNED_BYTE, l);
      return t.generateMipmap(t.TEXTURE_2D), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MIN_FILTER, t.LINEAR_MIPMAP_LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MAG_FILTER, t.LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_S, t.CLAMP_TO_EDGE), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_T, t.CLAMP_TO_EDGE), c;
    }
    fieldTexture(l, s) {
      const t = this.gl, c = t.createTexture();
      return this.textures.add(c), t.bindTexture(t.TEXTURE_2D, c), t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !1), t.texImage2D(t.TEXTURE_2D, 0, t.RG32F, l.width, l.height, 0, t.RG, t.FLOAT, new Float32Array(l[s].flat().map((g) => g / l.quantization))), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MIN_FILTER, t.NEAREST), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MAG_FILTER, t.NEAREST), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_S, t.CLAMP_TO_EDGE), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_T, t.CLAMP_TO_EDGE), c;
    }
    geometry(l) {
      const s = this.geometries.get(l);
      if (s) return s;
      const t = this.gl, c = t.createVertexArray();
      t.bindVertexArray(c);
      const g = t.createBuffer();
      t.bindBuffer(t.ARRAY_BUFFER, g), t.bufferData(t.ARRAY_BUFFER, l.pos, t.DYNAMIC_DRAW);
      for (const K of [this.main, this.line]) {
        const U = t.getAttribLocation(K.prog, "aPos");
        t.enableVertexAttribArray(U), t.vertexAttribPointer(U, 2, t.FLOAT, !1, 0, 0);
      }
      const A = t.createBuffer();
      t.bindBuffer(t.ARRAY_BUFFER, A), t.bufferData(t.ARRAY_BUFFER, l.uv, t.STATIC_DRAW);
      const E = t.getAttribLocation(this.main.prog, "aUv");
      t.enableVertexAttribArray(E), t.vertexAttribPointer(E, 2, t.FLOAT, !1, 0, 0);
      const b = t.createBuffer();
      t.bindBuffer(t.ELEMENT_ARRAY_BUFFER, b), t.bufferData(t.ELEMENT_ARRAY_BUFFER, l.tris, t.STATIC_DRAW), t.bindVertexArray(null);
      const I = t.createBuffer();
      t.bindBuffer(t.ELEMENT_ARRAY_BUFFER, I), t.bufferData(t.ELEMENT_ARRAY_BUFFER, l.lines, t.STATIC_DRAW);
      const C = { vao: c, posBuf: g, uvBuf: A, triBuf: b, lineBuf: I };
      return this.geometries.set(l, C), C;
    }
    addLayer(l, s, t, c = {}) {
      const g = this.geometry(t), A = { name: l, mesh: t, tex: this.texture(s), ...g, visible: !0, face: !!c.face, eyeBall: c.eyeBall, color: c.color || [1, 1, 1, 1] };
      return this.layers.push(A), A;
    }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = !0;
      const l = this.gl;
      for (const s of this.textures) l.deleteTexture(s);
      this.textures.clear();
      for (const s of this.geometries.values()) {
        l.deleteVertexArray(s.vao);
        for (const t of [s.posBuf, s.uvBuf, s.triBuf, s.lineBuf]) l.deleteBuffer(t);
      }
      this.geometries.clear(), this.pointVao && l.deleteVertexArray(this.pointVao), this.pointBuf && l.deleteBuffer(this.pointBuf), l.deleteProgram(this.baseMain.prog), l.deleteProgram(this.warpMain.prog), l.deleteProgram(this.forelockMain.prog), l.deleteProgram(this.mouthTransitionMain.prog), l.deleteProgram(this.line.prog), this.group && (l.deleteProgram(this.group.program.prog), l.deleteTexture(this.group.tex), l.deleteFramebuffer(this.group.framebuffer), l.deleteBuffer(this.group.buffer), l.deleteVertexArray(this.group.vao)), this.layers.length = 0;
    }
    resize() {
      const l = this.canvas, s = Math.min(window.devicePixelRatio || 1, 2), t = Math.round(l.getBoundingClientRect().width * s), c = Math.round(l.getBoundingClientRect().height * s);
      (l.width !== t || l.height !== c) && (l.width = t, l.height = c);
      const g = Math.min(t / (e.w * (1 + 2 * this.pad.side)), c / (e.h * (1 + this.pad.top))) * (this.view?.zoom ?? 1), A = this.view?.center ? t * 0.5 - this.view.center[0] * g : (t - e.w * g) / 2, E = this.view?.center ? c * 0.47 - this.view.center[1] * g : c - e.h * g;
      this.scale = [2 * g / t, -2 * g / c], this.offset = [-1 + 2 * (A + (this.sceneOffset?.[0] ?? 0) * g) / t, 1 - 2 * (E + (this.sceneOffset?.[1] ?? 0) * g) / c], this.pxScale = g, this.pxOff = [A, E];
    }
    draw(l) {
      const s = this.gl;
      this.main = this.layers.some((g) => g.visible && g.warp?.amount > 0) ? this.warpMain : this.baseMain, this.resize(), s.viewport(0, 0, this.canvas.width, this.canvas.height), s.clearColor(0, 0, 0, 0), s.clear(s.COLOR_BUFFER_BIT);
      const t = this.main;
      s.useProgram(t.prog), s.uniform2fv(t.u.uScale, this.scale), s.uniform2fv(t.u.uOffset, this.offset), s.uniform1i(t.u.uTex, 0), s.uniform1i(t.u.uNativeIris, 1), s.uniform1i(t.u.uNativeBackground, 2), s.uniform1i(t.u.uNativeWindow, 3), s.uniform1i(t.u.uNativeRest, 4), s.uniform1i(t.u.uWarpField, 5), s.uniform4fv(t.u.uEyeBox, i.flatMap((g) => [g.x0, g.x1, 0, 0])), s.uniform1fv(t.u.uEyeTop, i.flatMap((g) => g.top)), s.uniform1fv(t.u.uEyeBot, i.flatMap((g) => g.bot)), s.uniform4fv(t.u.uEyeState, l.eyes), s.uniform4f(t.u.uMouth, r.cx, r.cy, r.angle, r.halfLen), s.uniform4f(t.u.uMouthState, l.mouthOpen, l.mouthForm, r.bow, 0), s.uniform4f(t.u.uCheeks, h[0][0], h[0][1], h[1][0], h[1][1]), s.uniform1f(t.u.uCheek, l.cheek), s.activeTexture(s.TEXTURE0);
      const c = /* @__PURE__ */ new Set();
      for (const g of this.layers)
        if (!(!g.visible || g.overlay))
          if (g.compositeGroup) {
            if (c.has(g.compositeGroup)) continue;
            c.add(g.compositeGroup), this.drawGroup(this.layers.filter((A) => A.visible && A.compositeGroup === g.compositeGroup), g.alpha ?? 1);
          } else this.drawLayer(g, g.alpha ?? 1);
      if (this.original && l.originalAlpha > 0 && this.drawLayer(this.original, l.originalAlpha), l.showMesh) {
        const g = this.line;
        s.useProgram(g.prog), s.uniform2fv(g.u.uScale, this.scale), s.uniform2fv(g.u.uOffset, this.offset);
        for (const A of this.layers)
          !A.visible || A.overlay || (s.bindVertexArray(A.vao), s.bindBuffer(s.ELEMENT_ARRAY_BUFFER, A.lineBuf), s.uniform4fv(g.u.uColor, A.color), s.drawElements(s.LINES, A.mesh.lines.length, s.UNSIGNED_INT, 0), s.bindBuffer(s.ELEMENT_ARRAY_BUFFER, A.triBuf));
        l.joints?.length && this.drawPoints(l.joints), s.bindVertexArray(null);
      }
    }
    drawGroup(l, s) {
      if (s <= 0) return;
      if (s >= 1) {
        for (const g of l) this.drawLayer(g, 1);
        return;
      }
      const t = this.gl;
      if (!this.group) {
        const g = v(t, P, X), A = t.createTexture(), E = t.createFramebuffer(), b = t.createVertexArray(), I = t.createBuffer();
        t.bindVertexArray(b), t.bindBuffer(t.ARRAY_BUFFER, I), t.bufferData(t.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), t.STATIC_DRAW);
        const C = t.getAttribLocation(g.prog, "aPos");
        t.enableVertexAttribArray(C), t.vertexAttribPointer(C, 2, t.FLOAT, !1, 0, 0), t.bindTexture(t.TEXTURE_2D, A), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MIN_FILTER, t.NEAREST), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MAG_FILTER, t.NEAREST), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_S, t.CLAMP_TO_EDGE), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_T, t.CLAMP_TO_EDGE), this.group = { program: g, tex: A, framebuffer: E, vao: b, buffer: I, width: 0, height: 0 };
      }
      const c = this.group;
      if (t.activeTexture(t.TEXTURE0), t.bindTexture(t.TEXTURE_2D, c.tex), (c.width !== this.canvas.width || c.height !== this.canvas.height) && (c.width = this.canvas.width, c.height = this.canvas.height, t.texImage2D(t.TEXTURE_2D, 0, t.RGBA, c.width, c.height, 0, t.RGBA, t.UNSIGNED_BYTE, null)), t.bindFramebuffer(t.FRAMEBUFFER, c.framebuffer), t.framebufferTexture2D(t.FRAMEBUFFER, t.COLOR_ATTACHMENT0, t.TEXTURE_2D, c.tex, 0), t.checkFramebufferStatus(t.FRAMEBUFFER) !== t.FRAMEBUFFER_COMPLETE) throw new Error("Incomplete local expression framebuffer");
      t.clearColor(0, 0, 0, 0), t.clear(t.COLOR_BUFFER_BIT);
      for (const g of l) this.drawLayer(g, 1);
      t.bindFramebuffer(t.FRAMEBUFFER, null), t.useProgram(c.program.prog), t.bindVertexArray(c.vao), t.activeTexture(t.TEXTURE0), t.bindTexture(t.TEXTURE_2D, c.tex), t.uniform1i(c.program.u.uTex, 0), t.uniform1f(c.program.u.uAlpha, s), t.drawArrays(t.TRIANGLES, 0, 3);
    }
    drawForelock(l, s) {
      const t = this.gl, c = this.forelockMain, g = l.forelock;
      t.useProgram(c.prog), t.bindVertexArray(l.vao), t.bindBuffer(t.ARRAY_BUFFER, l.posBuf), t.bufferSubData(t.ARRAY_BUFFER, 0, l.mesh.pos), t.uniform2fv(c.u.uScale, this.scale), t.uniform2fv(c.u.uOffset, this.offset), t.uniform4fv(c.u.uRect, l.mesh.rect), t.uniform4fv(c.u.uBrowRect, g.browRect), t.uniform4fv(c.u.uFieldRect, g.fieldRect), t.uniform1f(c.u.uAmount, g.amount), t.uniform1f(c.u.uAlpha, s), t.uniform2fv(c.u.uAccents, g.accents);
      for (const [A, E, b] of [[0, "uTex", l.tex], [1, "uCoverage", g.coverage], [2, "uBrow", g.brow], [3, "uField", g.field]])
        t.activeTexture(t.TEXTURE0 + A), t.bindTexture(t.TEXTURE_2D, b), t.uniform1i(c.u[E], A);
      t.drawElements(t.TRIANGLES, l.mesh.tris.length, t.UNSIGNED_INT, 0), t.activeTexture(t.TEXTURE0);
    }
    drawLayer(l, s) {
      if (s *= l.separatedInkOpacity ?? 1, l.forelock) {
        this.drawForelock(l, s);
        return;
      }
      if (l.mouthTransition) {
        this.drawMouthTransition(l);
        return;
      }
      const t = this.gl, c = this.main;
      if (t.useProgram(c.prog), t.bindVertexArray(l.vao), t.bindBuffer(t.ARRAY_BUFFER, l.posBuf), t.bufferSubData(t.ARRAY_BUFFER, 0, l.mesh.pos), t.uniform1f(c.u.uWarpAmount, l.warp?.amount ?? 0), t.uniform1f(c.u.uSeparation, l.diagonal083?.strength ?? 0), t.activeTexture(t.TEXTURE6), t.bindTexture(t.TEXTURE_2D, l.diagonal083?.clean ?? l.tex), t.uniform1i(c.u.uSeparatedTex, 6), t.activeTexture(t.TEXTURE5), t.bindTexture(t.TEXTURE_2D, l.warp?.texture ?? l.tex), l.warp && t.uniform4fv(c.u.uWarpRect, l.warp.rect), t.uniform1i(c.u.uNativeGaze, l.nativeGaze ? 1 : 0), t.uniform1f(c.u.uNativeReconstruction, l.nativeGaze?.reconstruction ?? 1), l.nativeGaze) {
        const g = l.nativeGaze;
        for (const [A, E] of [[1, g.iris], [2, g.background], [3, g.mask]])
          t.activeTexture(t.TEXTURE0 + A), t.bindTexture(t.TEXTURE_2D, E);
        t.uniform2fv(c.u.uNativeOffset, g.offset), t.activeTexture(t.TEXTURE4), t.bindTexture(t.TEXTURE_2D, g.rest ?? l.tex);
      }
      t.activeTexture(t.TEXTURE0), t.bindTexture(t.TEXTURE_2D, l.tex), t.uniform4fv(c.u.uRect, l.mesh.rect), t.uniform1i(c.u.uFace, l.eyeBall !== void 0 ? 2 + l.eyeBall : l.face ? 1 : 0), t.uniform1f(c.u.uAlpha, s), t.drawElements(t.TRIANGLES, l.mesh.tris.length, t.UNSIGNED_INT, 0);
    }
    drawMouthTransition(l) {
      const s = this.gl, t = this.mouthTransitionMain, c = l.mouthTransition;
      s.useProgram(t.prog), s.bindVertexArray(l.vao), s.bindBuffer(s.ARRAY_BUFFER, l.posBuf), s.bufferSubData(s.ARRAY_BUFFER, 0, l.mesh.pos), s.uniform2fv(t.u.uScale, this.scale), s.uniform2fv(t.u.uOffset, this.offset), s.uniform4fv(t.u.uRect, l.mesh.rect), s.uniform4fv(t.u.uNativeRect, c.native.mesh.rect), s.uniform4fv(t.u.uDeterminedRect, c.determined.mesh.rect), s.uniform2fv(t.u.uNativeBounds, c.native.mouthContour.bounds), s.uniform2fv(t.u.uDeterminedBounds, c.determined.mouthContour.bounds), s.uniform1f(t.u.uWeight, c.weight), s.uniform2f(t.u.uDepth, c.native.mouthContour.depth, c.determined.mouthContour.depth);
      for (const [g, A, E] of [[0, "uNativeTex", c.native.layer.tex], [1, "uDeterminedTex", c.determined.layer.tex], [2, "uNativeContour", c.native.mouthContour.texture], [3, "uDeterminedContour", c.determined.mouthContour.texture]])
        s.activeTexture(s.TEXTURE0 + g), s.bindTexture(s.TEXTURE_2D, E), s.uniform1i(t.u[A], g);
      s.drawElements(s.TRIANGLES, l.mesh.tris.length, s.UNSIGNED_INT, 0), s.activeTexture(s.TEXTURE0);
    }
    drawPoints(l) {
      const s = this.gl, t = this.line;
      if (!this.pointBuf) {
        this.pointBuf = s.createBuffer(), this.pointVao = s.createVertexArray(), s.bindVertexArray(this.pointVao), s.bindBuffer(s.ARRAY_BUFFER, this.pointBuf);
        const c = s.getAttribLocation(t.prog, "aPos");
        s.enableVertexAttribArray(c), s.vertexAttribPointer(c, 2, s.FLOAT, !1, 0, 0);
      }
      s.bindVertexArray(this.pointVao), s.bindBuffer(s.ARRAY_BUFFER, this.pointBuf), s.bufferData(s.ARRAY_BUFFER, new Float32Array(l.flat()), s.DYNAMIC_DRAW), s.uniform4f(t.u.uColor, 1, 0.85, 0.2, 1), s.drawArrays(s.POINTS, 0, l.length);
    }
    // canvas CSS px -> source image px
    toImage(l, s) {
      if (!this.pxOff) return null;
      const t = this.canvas.width / this.canvas.clientWidth;
      return [(l * t - this.pxOff[0]) / this.pxScale, (s * t - this.pxOff[1]) / this.pxScale];
    }
  }
  return { Renderer: w, buildGrid: z, compactGrid: R };
}
function yn(o, n) {
  const { applyHead: e, applyBody: i, TASSELS: r, tasselAnchor: h } = o, p = (n.strands ?? []).map((R) => {
    if (R.nodes.length === 4) return R;
    const w = Array.from({ length: 4 }, (y, l) => {
      const s = l / 3 * (R.nodes.length - 1), t = Math.min(R.nodes.length - 2, Math.floor(s)), c = s - t;
      return [0, 1].map((g) => R.nodes[t][g] + (R.nodes[t + 1][g] - R.nodes[t][g]) * c);
    });
    return { ...R, nodes: w };
  }), S = [0, 300, 200, 140], L = 0.9, Z = 7, B = { stiff: 1.7, damp: 1.6, couple: 0.85, reach: 0.9, bind: 4 }, k = Math.min(6, p.filter((R) => R.name.startsWith("bang")).length), P = { freq: 0.7, zeta: 0.22, hang: 0.85, inertia: 0.32, wind: 0.03, max: 0.55, smooth: 6 }, X = (R, w) => [R[0] * Math.cos(w) - R[1] * Math.sin(w), R[0] * Math.sin(w) + R[1] * Math.cos(w)], _ = (R, w) => {
    const y = Math.hypot(R[0], R[1]);
    if (y < 1e-6) return R;
    const l = w * Math.tanh(y / w) / y;
    return [R[0] * l, R[1] * l];
  }, v = Object.fromEntries(Object.entries(n.buns ?? {}).map(([R, w]) => [R, { at: [w.cx, w.cy], k: 260, c: 11, hang: 3, max: 4 }])), N = (R, w) => {
    const y = Math.hypot(R[0], R[1]);
    y > w && (R[0] *= w / y, R[1] *= w / y);
  };
  class z {
    constructor() {
      this.gain = 1, this.out = { gain: 1, bunL: [0, 0], bunR: [0, 0] }, this.hair = {};
      for (const w of Object.keys(v))
        this.hair[w] = { p: null, v: [0, 0] }, this.out[w] = [0, 0];
      this.strands = p.map(() => ({ p: null, v: [[0, 0], [0, 0], [0, 0], [0, 0]] })), this.out.strands = p.map(() => [[0, 0], [0, 0], [0, 0], [0, 0]]), this.chains = r.map((w) => {
        const y = w.tip[0] - w.pivot[0], l = w.tip[1] - w.pivot[1], s = Math.hypot(y, l), t = [y / s, l / s];
        return { t: w, dir: t, L1: s * w.split, L2: s * (1 - w.split), pts: null, prev: null, phi: [0, 0], anchor: [0, 0] };
      }), this.time = 0;
    }
    hairAnchor(w, y) {
      const l = [w[0], w[1]];
      return e(l, 1, y), i(l, w[1], y), l;
    }
    step(w, y) {
      const l = Math.max(1, Math.ceil(y / 0.004166666666666667)), s = Math.min(y, 0.05) / l, t = -w.angleZ / 30 * n.head.maxRoll - w.bodyAngleZ / 10 * n.body.maxRoll, c = this.gain;
      p.forEach((A, E) => {
        const b = this.strands[E], I = this.out.strands[E], C = A.nodes.map((U) => this.hairAnchor(U, w));
        b.p || (b.p = C.map((U) => [...U]));
        const K = E * 1.7;
        for (let U = 0; U < l; U++) {
          const G = this.time + U * s;
          for (let Q = 1; Q < 4; Q++) {
            const j = Math.hypot(A.nodes[Q][0] - A.nodes[0][0], A.nodes[Q][1] - A.nodes[0][1]), ue = (Math.sin(G * 1.3) * 0.5 + Math.sin(G * 3.1) * 0.3 + Math.sin(G * 4.7 + K) * 0.2) * A.max * 0.1 * Q / 3, ae = [b.p[Q - 1][0] - C[Q - 1][0], b.p[Q - 1][1] - C[Q - 1][1]], te = C[Q][0] + ae[0] * L * B.couple - Math.sin(t) * j * 0.12 + ue, se = C[Q][1] + ae[1] * L * B.couple, ne = S[Q] * A.k * B.stiff / Math.max(0.35, c), m = Z * B.damp * Math.sqrt(B.stiff) / Math.max(0.5, Math.sqrt(c)), a = b.v[Q], d = b.p[Q];
            a[0] += (ne * (te - d[0]) - m * a[0]) * s, a[1] += (ne * (se - d[1]) - m * a[1]) * s, d[0] += a[0] * s, d[1] += a[1] * s;
          }
          b.p[0] = [...C[0]];
        }
        for (let U = 0; U < 4; U++) {
          const G = [b.p[U][0] - C[U][0], b.p[U][1] - C[U][1]];
          I[U] = _(G, Math.max(0.5, A.max * B.reach * Math.max(1, c) * U / 3));
        }
      });
      for (const [A, E] of Object.entries(v)) {
        const b = this.hair[A], I = this.hairAnchor(E.at, w), C = Math.sin(this.time * 1.3 + E.at[0] * 0.01) * 0.6 + Math.sin(this.time * 2.9 + E.at[1] * 0.02) * 0.4, K = I[0] - Math.sin(t) * E.hang + C * E.max * 0.12, U = I[1];
        b.p || (b.p = [K, U]);
        const G = E.k / Math.max(0.35, c), Q = E.c / Math.max(0.5, Math.sqrt(c));
        for (let ue = 0; ue < l; ue++)
          b.v[0] += (G * (K - b.p[0]) - Q * b.v[0]) * s, b.v[1] += (G * (U - b.p[1]) - Q * b.v[1]) * s, b.p[0] += b.v[0] * s, b.p[1] += b.v[1] * s;
        const j = [b.p[0] - I[0], b.p[1] - I[1]];
        N(j, E.max * Math.max(1, c)), this.out[A] = j;
      }
      this.out.gain = 1;
      const g = this.out.strands;
      for (let A = 0; A < B.bind; A++) for (let E = 1; E < 4; E++) {
        const b = g.slice(0, k).map((I) => [...I[E]]);
        for (let I = 0; I < k; I++) {
          const C = b[Math.max(0, I - 1)], K = b[Math.min(k - 1, I + 1)];
          for (const U of [0, 1]) g[I][E][U] = b[I][U] * 0.5 + (C[U] + K[U]) * 0.25;
        }
      }
      for (const A of this.chains) {
        const E = h(A.t, w, this.out, [0, 0]);
        A.st || (A.st = { th: [0, 0], w: [0, 0], pos: [...E], vel: [0, 0], acc: [0, 0] });
        const b = A.st, I = P, C = [(E[0] - b.pos[0]) / Math.max(y, 1e-3), (E[1] - b.pos[1]) / Math.max(y, 1e-3)], K = 1 - Math.exp(-y * I.smooth), U = [(C[0] - b.vel[0]) / Math.max(y, 1e-3), (C[1] - b.vel[1]) / Math.max(y, 1e-3)];
        b.acc = [b.acc[0] + (U[0] - b.acc[0]) * K, b.acc[1] + (U[1] - b.acc[1]) * K], b.vel = [b.vel[0] + (C[0] - b.vel[0]) * K, b.vel[1] + (C[1] - b.vel[1]) * K], b.pos = [...E];
        const G = [-A.dir[1], A.dir[0]], Q = -(b.acc[0] * G[0] + b.acc[1] * G[1]) / (A.L1 + A.L2) * I.inertia, j = (Math.sin(this.time * 0.9 + A.t.pivot[0]) * 0.6 + Math.sin(this.time * 0.37 + A.t.pivot[1]) * 0.4) * I.wind, ue = -t * I.hang + j, ae = 2 * Math.PI * I.freq / Math.sqrt(Math.max(0.4, c)), te = ae * 1.35;
        for (let a = 0; a < l; a++) {
          const d = -ae * ae * (b.th[0] - ue) - 2 * I.zeta * ae * b.w[0] + Q;
          b.w[0] += d * s, b.th[0] += b.w[0] * s;
          const F = -te * te * (b.th[1] - b.th[0]) - 2 * I.zeta * te * b.w[1] + Q * 0.4 + d * 0.5;
          b.w[1] += F * s, b.th[1] += b.w[1] * s;
        }
        b.th[0] = Math.max(-0.55, Math.min(I.max, b.th[0])), b.th[1] = Math.max(-0.55 * 1.4, Math.min(I.max * 1.4, b.th[1])), A.phi = [b.th[0], b.th[1]];
        const se = X(A.dir, b.th[0]), ne = X(A.dir, b.th[1]), m = [E[0] + se[0] * A.L1, E[1] + se[1] * A.L1];
        A.pts = [[...E], m, [m[0] + ne[0] * A.L2, m[1] + ne[1] * A.L2]], A.anchor = E;
      }
      return this.time += y, this.out;
    }
  }
  return { Physics: z };
}
function Tn(o, n) {
  const { baseWeights: e, deformBase: i, MOUTH: r } = o, h = (w, y, l) => {
    const s = Math.min(1, Math.max(0, (l - w) / (y - w)));
    return s * s * (3 - 2 * s);
  }, p = n.mouth.area, S = {
    a: { sprite: "mouth_a", ref: 0.9, width: 1 },
    aHalf: { sprite: "mouth_a_half", ref: 0.55, width: 1 },
    i: { sprite: "mouth_i", ref: 0.55, width: 1 },
    e: { sprite: "mouth_a_half", ref: 0.65, width: 1.06 },
    o: { sprite: "mouth_o", ref: 0.75, width: 1 },
    u: { sprite: "mouth_o", ref: 0.75, width: 0.78 }
  }, L = 0.16;
  function Z(w, y) {
    const s = (g, A, E) => g >= A - (y ? 0.07 : 0) && g < E + (y ? 0.07 : 0), t = [["i", -9, -0.55], ["e", -0.55, -0.2], ["a", -0.2, 0.35], ["o", 0.35, 0.75], ["u", 0.75, 9]], c = y && t.find((g) => g[0] === y || y === "aHalf" && g[0] === "a");
    return c && s(w, c[1], c[2]) ? c[0] : t.find((g) => w >= g[1] && w < g[2])[0];
  }
  const B = 0.75, k = 0.3, P = 0.06;
  function X(w, y) {
    return w >= B ? null : w < k ? y >= 0.5 ? "eyes_smile" : "eyes_closed" : "eyes_half";
  }
  function _(w, y, l = null) {
    if (w < L) return null;
    const s = Z(y, l);
    return s === "a" ? w >= 0.6 ? "a" : "aHalf" : s;
  }
  function v(w) {
    return r.cy + (w - r.cx) * Math.tan(r.angle);
  }
  function N() {
    return p.cx;
  }
  function z(w, y) {
    const l = Math.cos(-p.angle), s = Math.sin(-p.angle), t = w - p.cx, c = y - p.cy, g = (t * l - c * s) / p.rx, A = (t * s + c * l) / p.ry;
    return 1 - h(0.55, 0.95, Math.hypot(g, A));
  }
  function R(w, y, l, s, t) {
    const c = {}, g = (G) => G.startsWith("eyes_half") ? 0 : G.startsWith("eyes_") ? 1 : 2, A = Object.entries(y.layers).sort((G, Q) => g(G[0]) - g(Q[0]));
    for (const [G, Q] of A) {
      const j = s(Q, n.mesh.spriteCell, t(l[G]), l[G].width), ue = [], ae = [];
      for (let se = 0; se < j.rest.length / 2; se++) {
        const ne = j.rest[se * 2], m = j.rest[se * 2 + 1];
        ue.push(e(ne, m, 0)), ae.push(G.startsWith("mouth") ? z(ne, m) : 0);
      }
      const te = w.addLayer(G, l[G], j, { color: [0.4, 1, 0.8, 0.6] });
      te.visible = !1, c[G] = { mesh: j, W: ue, inner: ae, layer: te };
    }
    const E = [0, 0];
    let b = null;
    const I = [0, 1].map(() => ({ cur: "open", prev: "open", t: 1 })), C = [0, 1].map((G) => ["eyes_half", "eyes_closed", "eyes_smile"].some((Q) => c[`${Q}_${G}`])), K = Object.values(S).some((G) => c[G.sprite]);
    function U(G, Q, j, ue, ae = 1) {
      const te = G.mesh.rest, se = G.mesh.pos;
      for (let ne = 0; ne < G.W.length; ne++) {
        let m = te[ne * 2], a = te[ne * 2 + 1];
        const d = G.inner[ne];
        if (d > 0) {
          const F = v(m);
          a = F + (a - F) * (1 + (ue - 1) * d), m = N() + (m - N()) * (1 + (ae - 1) * d);
        }
        i(m, a, G.W[ne], Q, j, E), se[ne * 2] = E[0], se[ne * 2 + 1] = E[1];
      }
    }
    return {
      /**
       * Show / hide and deform the sprites for this frame.
       * Returns which eyes are covered by a sprite, so the layered eye parts can be hidden.
       */
      update(G, Q, j = 1 / 60) {
        for (const a of Object.values(c)) a.layer.visible = !1;
        const ue = [!1, !1], ae = [
          [G.eyeROpen, G.eyeSmile],
          [G.eyeLOpen, G.eyeSmileL ?? G.eyeSmile]
        ], te = ae.map(([a]) => a);
        ae.forEach(([a, d], F) => {
          const f = I[F], M = X(a, d) ?? "open";
          if (!C[F] || M !== "open" && !c[`${M}_${F}`]) {
            f.cur = "open", f.prev = "open", f.t = 1;
            return;
          }
          te[F] = 1, M !== f.cur && (f.prev = f.cur, f.cur = M, f.t = 0), f.t = Math.min(1, f.t + j / P);
          const x = h(0, 1, f.t), W = (ee, oe) => {
            if (ee === "open" || oe <= 1e-3) return;
            const H = c[`${ee}_${F}`];
            H && (H.layer.visible = !0, H.layer.alpha = oe, U(H, G, Q, 1));
          }, D = (ee) => ee === "open" ? -1 : ee === "eyes_half" ? 0 : 1;
          f.t >= 1 ? W(f.cur, 1) : D(f.cur) > D(f.prev) ? (W(f.prev, 1), W(f.cur, x)) : (W(f.cur, 1), W(f.prev, 1 - x)), ue[F] = f.cur !== "open" && x >= 0.999;
        });
        const se = _(G.mouthOpen, G.mouthForm, b);
        b = se;
        const ne = se && S[se], m = ne && c[ne.sprite];
        if (m) {
          m.layer.visible = !0, m.layer.alpha = h(L, L + 0.04, G.mouthOpen);
          const a = Math.min(1.1, Math.max(0.5, G.mouthOpen / ne.ref));
          U(m, G, Q, a, ne.width);
        }
        return { eyes: ue, eyeOpen: te, mouth: m ? se : null, mouthReady: se ? !!m : K };
      }
    };
  }
  return { createSprites: R, mouthShape: _, eyeSprite: X };
}
const Rn = /* @__PURE__ */ new Set([
  "angleX",
  "angleY",
  "angleZ",
  "bodyAngleX",
  "bodyAngleZ",
  "armAngle",
  "handAngle",
  "gazeX",
  "gazeY"
]), kt = {
  nod: {
    label: "Nod",
    dur: 1.7,
    tracks: {
      angleY: [[0, 0], [0.32, -13], [0.62, 2], [0.95, -9], [1.3, 1], [1.7, 0]],
      angleZ: [[0, 0], [0.4, -2], [1, -1], [1.7, 0]],
      bodyAngleX: [[0, 0], [0.5, -1.5], [1.7, 0]],
      eyeSmile: [[0, 0], [0.3, 0.45], [1.3, 0.45], [1.7, 0]],
      eyeOpen: [[0, 1], [0.3, 0.72], [1.3, 0.72], [1.7, 1]],
      mouthOpen: [[0, 0], [0.3, 0.12], [1.3, 0.12], [1.7, 0]],
      mouthForm: [[0, 0], [0.3, -0.6], [1.7, -0.3]]
    }
  },
  tilt: {
    label: "Head tilt",
    dur: 2.6,
    tracks: {
      angleZ: [[0, 0], [0.55, 17], [2, 15], [2.6, 0]],
      angleX: [[0, 0], [0.6, 8], [2, 7], [2.6, 0]],
      angleY: [[0, 0], [0.6, 4], [2.6, 0]],
      bodyAngleZ: [[0, 0], [0.8, 3], [2, 3], [2.6, 0]],
      gazeX: [[0, 0], [0.4, 0.5], [2.1, 0.4], [2.6, 0]],
      gazeY: [[0, 0], [0.4, 0.35], [2.1, 0.3], [2.6, 0]],
      browAngle: [[0, 0], [0.5, -0.7], [2.1, -0.6], [2.6, 0]],
      browY: [[0, 0], [0.5, 0.35], [2.1, 0.3], [2.6, 0]]
      // closed mouth: a barely open round mouth read as a squashed blob
    }
  },
  think: {
    label: "Thinking",
    dur: 3.6,
    tracks: {
      angleX: [[0, 0], [0.7, -11], [3, -9], [3.6, 0]],
      angleY: [[0, 0], [0.7, 9], [3, 8], [3.6, 0]],
      angleZ: [[0, 0], [0.8, 6], [3, 5], [3.6, 0]],
      gazeX: [[0, 0], [0.35, -0.8], [3.1, -0.7], [3.6, 0]],
      gazeY: [[0, 0], [0.35, 0.7], [3.1, 0.6], [3.6, 0]],
      handAngle: [[0, 0], [0.6, 3], [3, 3], [3.6, 0]],
      fingerTap: [
        [0, 0],
        [0.9, 0],
        [1.05, 1],
        [1.2, 0],
        [1.4, 1],
        [1.55, 0],
        [1.75, 1],
        [1.9, 0],
        [2.3, 0],
        [2.45, 1],
        [2.6, 0],
        [3.6, 0]
      ],
      browY: [[0, 0], [0.6, 0.25], [3, 0.2], [3.6, 0]],
      browAngle: [[0, 0], [0.6, -0.3], [3, -0.3], [3.6, 0]],
      mouthForm: [[0, 0], [0.6, 0.4], [3.6, 0]]
    }
  },
  giggle: {
    label: "Chuckle",
    dur: 2.2,
    tracks: {
      eyeOpen: [[0, 1], [0.2, 0], [1.8, 0], [2.2, 1]],
      eyeSmile: [[0, 0], [0.2, 1], [1.8, 1], [2.2, 0]],
      mouthOpen: [[0, 0], [0.2, 0.5], [0.45, 0.32], [0.7, 0.55], [0.95, 0.34], [1.2, 0.5], [1.8, 0.3], [2.1, 0]],
      mouthForm: [[0, 0], [0.2, -0.8], [2.2, -0.2]],
      blush: [[0, 0], [0.3, 0.7], [1.8, 0.7], [2.2, 0.1]],
      angleY: [[0, 0], [0.2, -5], [0.45, -1], [0.7, -6], [0.95, -2], [1.2, -5], [1.6, -2], [2.2, 0]],
      angleZ: [[0, 0], [0.3, -6], [1.8, -5], [2.2, 0]],
      bodyAngleZ: [[0, 0], [0.25, 2], [0.5, -1], [0.75, 2], [1, -1], [1.3, 1.5], [2.2, 0]],
      browY: [[0, 0], [0.3, 0.3], [1.8, 0.3], [2.2, 0]]
    }
  },
  surprise: {
    label: "Surprise",
    dur: 2,
    tracks: {
      angleY: [[0, 0], [0.12, 10], [0.5, 6], [1.5, 5], [2, 0]],
      angleX: [[0, 0], [0.12, -4], [2, 0]],
      bodyAngleX: [[0, 0], [0.15, -4], [1.5, -3], [2, 0]],
      eyeOpen: [[0, 1], [0.1, 1.25], [1.5, 1.2], [2, 1]],
      browY: [[0, 0], [0.1, 1], [1.5, 0.9], [2, 0]],
      mouthOpen: [[0, 0], [0.12, 0.6], [1.4, 0.45], [2, 0]],
      mouthForm: [[0, 0], [0.12, 0.6], [1.5, 0.55], [2, 0]],
      // o
      armAngle: [[0, 0], [0.15, -4], [1.5, -3], [2, 0]]
    }
  },
  shy: {
    label: "Shy",
    dur: 3.2,
    tracks: {
      angleX: [[0, 0], [0.6, 14], [2.6, 12], [3.2, 0]],
      angleY: [[0, 0], [0.6, -9], [2.6, -8], [3.2, 0]],
      angleZ: [[0, 0], [0.7, -8], [2.6, -7], [3.2, 0]],
      gazeX: [[0, 0], [0.3, 0.8], [1.6, 0.8], [1.9, -0.3], [2.2, 0.8], [2.8, 0.6], [3.2, 0]],
      gazeY: [[0, 0], [0.3, -0.5], [2.8, -0.4], [3.2, 0]],
      eyeOpen: [[0, 1], [0.5, 0.75], [2.7, 0.75], [3.2, 1]],
      eyeSmile: [[0, 0], [0.5, 0.5], [2.7, 0.5], [3.2, 0]],
      blush: [[0, 0], [0.8, 1], [2.7, 1], [3.2, 0]],
      browAngle: [[0, 0], [0.5, -0.6], [2.7, -0.5], [3.2, 0]],
      mouthForm: [[0, 0], [0.5, -0.4], [3.2, 0]],
      handAngle: [[0, 0], [0.8, 4], [2.6, 4], [3.2, 0]]
    }
  },
  no: {
    label: "Shake head",
    dur: 1.9,
    tracks: {
      angleX: [[0, 0], [0.2, 13], [0.45, -13], [0.7, 12], [0.95, -10], [1.2, 5], [1.5, 0]],
      angleY: [[0, 0], [0.2, -3], [1.3, -3], [1.9, 0]],
      bodyAngleX: [[0, 0], [0.3, 1.5], [0.6, -1.5], [0.9, 1], [1.3, 0]],
      eyeOpen: [[0, 1], [0.15, 0], [1.4, 0], [1.9, 1]],
      eyeSmile: [[0, 0], [0.15, 1], [1.4, 1], [1.9, 0]],
      // closed mouth while shaking the head
      browAngle: [[0, 0], [0.2, -0.5], [1.4, -0.5], [1.9, 0]]
    }
  },
  wink: {
    label: "Wink",
    dur: 2,
    tracks: {
      angleZ: [[0, 0], [0.35, -13], [1.5, -12], [2, 0]],
      angleX: [[0, 0], [0.35, 9], [1.5, 8], [2, 0]],
      bodyAngleZ: [[0, 0], [0.5, -2], [1.5, -2], [2, 0]],
      eyeOpenL: [[0, 1], [0.25, 1], [0.4, 0], [1.4, 0], [1.6, 1]],
      eyeSmileL: [[0, 0], [0.3, 1], [1.5, 1], [1.7, 0]],
      mouthOpen: [[0, 0], [2, 0]],
      // wink with a closed smile
      mouthForm: [[0, 0], [0.35, -0.8], [2, 0]],
      blush: [[0, 0], [0.4, 0.5], [1.6, 0.5], [2, 0]]
    }
  },
  greet: {
    label: "Greeting",
    dur: 2.6,
    tracks: {
      angleY: [[0, 0], [0.7, -18], [1.2, -17], [1.9, 2], [2.6, 0]],
      bodyAngleX: [[0, 0], [0.8, 2], [1.8, 0]],
      bodyAngleZ: [[0, 0], [0.8, 1.5], [2, 0]],
      armAngle: [[0, 0], [0.8, 3], [2, 0]],
      eyeOpen: [[0, 1], [0.5, 0], [1.4, 0], [1.8, 1]],
      eyeSmile: [[0, 0], [0.5, 1], [1.6, 1], [2.3, 0.4], [2.6, 0]],
      mouthOpen: [[0, 0], [1.6, 0], [1.8, 0.3], [2.3, 0.2], [2.6, 0]],
      mouthForm: [[0, 0], [1.6, -0.8], [2.6, -0.3]],
      blush: [[0, 0], [1.6, 0.3], [2.6, 0]]
    }
  }
}, Ft = {
  lookAround: {
    label: "Look around",
    dur: 5.2,
    idle: !0,
    tracks: {
      gazeX: [[0, 0], [0.25, -0.85], [1.5, -0.8], [1.8, 0.1], [2.1, 0.85], [3.4, 0.8], [3.7, 0], [5.2, 0]],
      gazeY: [[0, 0], [0.25, 0.15], [1.8, 0.25], [2.1, 0.1], [3.7, 0], [5.2, 0]],
      angleX: [[0, 0], [0.7, -20], [1.6, -18], [2.5, 19], [3.5, 17], [4.4, 0], [5.2, 0]],
      angleY: [[0, 0], [0.7, 3], [1.8, 5], [2.5, 3], [4.4, 0]],
      angleZ: [[0, 0], [0.8, 4], [1.8, 0], [2.6, -4], [4.4, 0]],
      bodyAngleX: [[0, 0], [1, -4], [2.8, 4], [4.6, 0]],
      bodyAngleZ: [[0, 0], [1, 1.5], [2.8, -1.5], [4.6, 0]],
      handAngle: [[0, 0], [1, -2], [2.8, 2], [4.6, 0]],
      browY: [[0, 0], [0.5, 0.35], [3.6, 0.3], [4.4, 0]],
      // curious: a quick inhale, held while looking, let out at the end
      breath: [[0, 0.2], [0.6, 0.85], [3.6, 0.7], [4.6, 0], [5.2, 0.1]]
    }
  },
  glance: {
    label: "Side glance",
    dur: 4.6,
    idle: !0,
    tracks: {
      gazeX: [[0, 0], [0.18, 0.9], [2.6, 0.85], [2.9, 0.15], [3.2, 0], [4.6, 0]],
      gazeY: [[0, 0], [0.18, 0.4], [2.6, 0.35], [3.2, 0]],
      angleX: [[0, 0], [0.6, 13], [2.6, 11], [3.6, 0]],
      angleY: [[0, 0], [0.6, 6], [2.6, 5], [3.6, 0]],
      angleZ: [[0, 0], [0.7, -5], [2.6, -4], [3.6, 0]],
      bodyAngleX: [[0, 0], [1, 2.5], [2.8, 2], [4, 0]],
      eyeOpen: [[0, 1], [0.3, 1.06], [2.5, 1.05], [2.8, 0.85], [3.4, 1]],
      browY: [[0, 0], [0.4, 0.4], [2.5, 0.35], [3.4, 0]],
      browAngle: [[0, 0], [0.4, -0.2], [2.5, -0.2], [3.4, 0]],
      breath: [[0, 0], [0.5, 0.6], [2.6, 0.55], [3.8, 0], [4.6, 0.3]]
    }
  },
  sway: {
    label: "Sway",
    dur: 7,
    idle: !0,
    tracks: {
      bodyAngleZ: [[0, 0], [1.6, 6], [3.4, -6], [5.2, 5], [7, 0]],
      bodyAngleX: [[0, 0], [1.6, 3], [3.4, -3], [5.2, 2.5], [7, 0]],
      angleZ: [[0, 0], [1.8, -10], [3.6, 10], [5.4, -8], [7, 0]],
      angleX: [[0, 0], [1.8, 6], [3.6, -6], [5.4, 5], [7, 0]],
      angleY: [[0, 0], [0.9, 3], [1.8, 0], [2.7, 3], [3.6, 0], [4.5, 3], [5.4, 0], [7, 0]],
      armAngle: [[0, 0], [1.6, 3], [3.4, -3], [5.2, 2], [7, 0]],
      handAngle: [[0, 0], [1.8, -4], [3.6, 4], [5.4, -3], [7, 0]],
      gazeX: [[0, 0], [1.8, -0.3], [3.6, 0.3], [5.4, -0.2], [7, 0]],
      eyeOpen: [[0, 1], [0.8, 0.82], [6.2, 0.82], [7, 1]],
      eyeSmile: [[0, 0], [0.8, 0.35], [6.2, 0.35], [7, 0]],
      // slow, even breaths in time with the sway
      breath: [[0, 0], [0.9, 1], [1.8, 0], [2.7, 1], [3.6, 0], [4.5, 1], [5.4, 0], [6.3, 0.8], [7, 0]]
    }
  },
  sigh: {
    label: "Sigh",
    dur: 5.6,
    idle: !0,
    tracks: {
      breath: [[0, 0], [1.3, 1.25], [1.9, 1.25], [3.6, 0], [5.6, 0]],
      angleY: [[0, 0], [1.3, 9], [1.9, 9], [3.3, -9], [4.6, -6], [5.6, 0]],
      angleZ: [[0, 0], [1.3, -3], [3.3, 5], [5.6, 0]],
      bodyAngleX: [[0, 0], [1.3, -2.5], [3.3, 2.5], [5.6, 0]],
      bodyAngleZ: [[0, 0], [1.9, 1], [3.3, -1.5], [5.6, 0]],
      armAngle: [[0, 0], [1.3, -2.5], [3.3, 2], [5.6, 0]],
      gazeY: [[0, 0], [1.2, 0.4], [2, 0.3], [3.2, -0.4], [4.8, -0.2], [5.6, 0]],
      eyeOpen: [[0, 1], [1, 0.95], [1.9, 0.6], [3.4, 0.6], [4.6, 0.78], [5.6, 1]],
      browY: [[0, 0], [1.3, 0.35], [3.2, -0.2], [5.6, 0]],
      browAngle: [[0, 0], [1.9, -0.4], [4.6, -0.35], [5.6, 0]]
    }
  },
  doze: {
    label: "Drowsy",
    dur: 7.2,
    idle: !0,
    tracks: {
      eyeOpen: [[0, 1], [1.8, 0.78], [3.2, 0.62], [4.5, 0.55], [4.75, 1.1], [5.6, 1.05], [7.2, 1]],
      angleY: [[0, 0], [1.8, -6], [3.2, -9], [4.5, -17], [4.75, 5], [5.6, 2], [7.2, 0]],
      angleZ: [[0, 0], [2, 4], [4.5, 10], [4.75, -2], [7.2, 0]],
      angleX: [[0, 0], [4.5, -4], [4.75, 3], [5.4, -6], [6.2, 5], [7.2, 0]],
      bodyAngleZ: [[0, 0], [4.5, 3], [4.8, -2], [7.2, 0]],
      bodyAngleX: [[0, 0], [4.5, 2], [4.8, -1.5], [7.2, 0]],
      armAngle: [[0, 0], [4.5, 3], [4.8, -2], [7.2, 0]],
      handAngle: [[0, 0], [4.5, 5], [4.8, -1], [7.2, 0]],
      gazeY: [[0, 0], [4.5, -0.4], [4.75, 0.2], [7.2, 0]],
      gazeX: [[0, 0], [4.8, 0], [5.3, -0.6], [6.1, 0.6], [6.8, 0]],
      browY: [[0, 0], [4.5, -0.35], [4.75, 0.8], [5.8, 0.3], [7.2, 0]],
      // long, slow, deepening breaths; a sharp inhale on waking
      breath: [[0, 0], [1.1, 0.7], [2.6, 0], [3.8, 0.6], [4.5, 0.2], [4.8, 1.1], [6, 0.2], [7.2, 0]]
    }
  },
  stretch: {
    label: "Stretch",
    dur: 6.2,
    idle: !0,
    tracks: {
      angleZ: [[0, 0], [1.3, -22], [2.3, -21], [3.8, 20], [4.8, 19], [6.2, 0]],
      angleY: [[0, 0], [1.3, 5], [2.3, 7], [3.1, -3], [3.8, 5], [4.8, 6], [6.2, 0]],
      angleX: [[0, 0], [1.3, -5], [3.8, 5], [6.2, 0]],
      bodyAngleZ: [[0, 0], [1.3, 4], [3.8, -4], [6.2, 0]],
      bodyAngleX: [[0, 0], [1.3, -2], [3.8, 2], [6.2, 0]],
      armAngle: [[0, 0], [1.3, 2], [3.8, -2], [6.2, 0]],
      eyeOpen: [[0, 1], [0.8, 0.62], [4.9, 0.62], [5.6, 1]],
      browAngle: [[0, 0], [1, -0.3], [4.9, -0.3], [5.8, 0]],
      breath: [[0, 0], [1.3, 1.1], [2.3, 0.9], [3.1, 0.2], [3.8, 1.1], [4.8, 0.9], [6.2, 0]]
    }
  },
  lean: {
    label: "Peek",
    dur: 4.8,
    idle: !0,
    tracks: {
      bodyAngleX: [[0, 0], [0.9, 6], [3.4, 6], [4.4, 0]],
      bodyAngleZ: [[0, 0], [0.9, -3], [3.4, -3], [4.4, 0]],
      angleX: [[0, 0], [0.9, 9], [2, 7], [2.6, 10], [3.4, 8], [4.4, 0]],
      angleY: [[0, 0], [0.9, -6], [3.4, -5], [4.4, 0]],
      angleZ: [[0, 0], [0.9, 10], [2.2, 12], [3.4, 9], [4.4, 0]],
      armAngle: [[0, 0], [0.9, -3], [3.4, -3], [4.4, 0]],
      handAngle: [[0, 0], [0.9, 3], [3.4, 3], [4.4, 0]],
      gazeY: [[0, 0], [0.6, 0.45], [3.4, 0.4], [4.2, 0]],
      gazeX: [[0, 0], [1.5, 0], [1.8, -0.3], [2.3, 0.2], [2.8, 0], [4.2, 0]],
      eyeOpen: [[0, 1], [0.6, 1.1], [3.4, 1.08], [4.2, 1]],
      browY: [[0, 0], [0.6, 0.45], [3.4, 0.4], [4.2, 0]],
      browAngle: [[0, 0], [0.6, -0.3], [3.4, -0.3], [4.2, 0]],
      blush: [[0, 0], [1.2, 0.25], [3.4, 0.25], [4.4, 0]],
      breath: [[0, 0], [0.8, 0.8], [3.4, 0.6], [4.4, 0], [4.8, 0.2]]
    }
  },
  hum: {
    label: "Listen",
    dur: 5.6,
    idle: !0,
    tracks: {
      angleY: [[0, 0], [0.45, -5], [0.9, 2], [1.35, -5], [1.8, 2], [2.25, -5], [2.7, 2], [3.15, -5], [3.6, 2], [4.05, -4], [4.8, 0]],
      angleZ: [[0, 0], [0.9, 8], [1.8, -8], [2.7, 8], [3.6, -8], [4.6, 0]],
      angleX: [[0, 0], [0.9, 4], [1.8, -4], [2.7, 4], [3.6, -4], [4.6, 0]],
      bodyAngleZ: [[0, 0], [0.9, -3], [1.8, 3], [2.7, -3], [3.6, 3], [4.6, 0]],
      bodyAngleX: [[0, 0], [1.8, 2], [3.6, -2], [4.8, 0]],
      handAngle: [[0, 0], [0.9, 3], [1.8, -3], [2.7, 3], [3.6, -3], [4.6, 0]],
      fingerTap: [[0, 0], [0.45, 1], [0.9, 0], [1.35, 1], [1.8, 0], [2.25, 1], [2.7, 0], [3.15, 1], [3.6, 0], [5.6, 0]],
      gazeX: [[0, 0], [0.9, 0.3], [1.8, -0.3], [2.7, 0.3], [3.6, -0.3], [4.6, 0]],
      eyeOpen: [[0, 1], [0.4, 0.72], [4.6, 0.72], [5.3, 1]],
      eyeSmile: [[0, 0], [0.4, 0.55], [4.6, 0.55], [5.3, 0]],
      blush: [[0, 0], [0.8, 0.3], [4.6, 0.3], [5.6, 0]],
      browY: [[0, 0], [0.5, 0.25], [4.6, 0.25], [5.4, 0]],
      breath: [[0, 0], [0.9, 0.9], [1.8, 0.2], [2.7, 0.9], [3.6, 0.2], [4.6, 0.8], [5.6, 0]]
    }
  },
  tap: {
    label: "Tap",
    dur: 5,
    idle: !0,
    tracks: {
      gazeX: [[0, 0], [0.3, -0.6], [2.2, -0.5], [2.5, -0.1], [2.8, -0.6], [4.2, -0.5], [4.7, 0]],
      gazeY: [[0, 0], [0.3, 0.55], [4.2, 0.5], [4.7, 0]],
      angleX: [[0, 0], [0.8, -11], [2.4, -9], [3, -12], [4.2, -10], [5, 0]],
      angleY: [[0, 0], [0.8, 8], [4.2, 7], [5, 0]],
      angleZ: [[0, 0], [0.8, 6], [2.4, 4], [3, 7], [4.2, 5], [5, 0]],
      bodyAngleX: [[0, 0], [1, -2], [4.2, -2], [5, 0]],
      handAngle: [[0, 0], [0.8, 3], [4.2, 3], [5, 0]],
      fingerTap: [
        [0, 0],
        [0.9, 0],
        [1.05, 1],
        [1.2, 0],
        [1.4, 1],
        [1.55, 0],
        [1.75, 1],
        [1.9, 0],
        [2.6, 0],
        [2.75, 1],
        [2.9, 0],
        [3.1, 1],
        [3.25, 0],
        [5, 0]
      ],
      browY: [[0, 0], [0.6, 0.3], [4.2, 0.25], [5, 0]],
      browAngle: [[0, 0], [0.6, -0.35], [4.2, -0.3], [5, 0]],
      eyeOpen: [[0, 1], [0.6, 0.9], [4.2, 0.9], [5, 1]],
      breath: [[0, 0], [0.8, 0.7], [2.2, 0.4], [3.2, 0.8], [4.4, 0], [5, 0.2]]
    }
  },
  readNote: {
    label: "Read script",
    dur: 2.6,
    idle: !0,
    tracks: {
      // a quick look down at the notes on the desk and back to the camera
      gazeY: [[0, 0], [0.2, -0.85], [1.5, -0.8], [1.75, 0], [2.6, 0]],
      gazeX: [[0, 0], [0.2, -0.15], [1.5, -0.1], [1.75, 0]],
      angleY: [[0, 0], [0.45, -9], [1.5, -8], [2, 1], [2.6, 0]],
      angleZ: [[0, 0], [0.5, 2], [1.6, 2], [2.6, 0]],
      eyeOpen: [[0, 1], [0.3, 0.78], [1.5, 0.78], [1.75, 1]],
      breath: [[0, 0.3], [0.8, 0.5], [1.8, 0.2], [2.6, 0.4]]
    }
  },
  waiting: {
    label: "Fidget",
    dur: 6.4,
    idle: !0,
    tracks: {
      // shifts her weight, checks the viewer, looks away, shifts back
      bodyAngleZ: [[0, 0], [0.9, 5], [2.4, 4], [3.3, -5], [5.2, -4], [6.4, 0]],
      bodyAngleX: [[0, 0], [0.9, 3], [3.3, -3], [5.2, -2], [6.4, 0]],
      angleZ: [[0, 0], [1, -6], [2.4, -4], [3.4, 6], [5.2, 5], [6.4, 0]],
      angleX: [[0, 0], [1.2, -8], [2.2, 2], [3.6, 12], [5, 10], [6.2, 0]],
      angleY: [[0, 0], [1.2, -3], [2.2, 2], [3.6, -2], [6.2, 0]],
      armAngle: [[0, 0], [0.9, 3], [3.3, -3], [5.2, -2], [6.4, 0]],
      handAngle: [[0, 0], [1.2, 3], [3.4, -3], [6.4, 0]],
      fingerTap: [[0, 0], [4.2, 0], [4.35, 1], [4.5, 0], [4.7, 1], [4.85, 0], [6.4, 0]],
      gazeX: [[0, 0], [0.9, -0.7], [1.9, -0.6], [2.1, 0], [2.7, 0], [2.9, 0.8], [5, 0.7], [5.4, 0], [6.4, 0]],
      gazeY: [[0, 0], [0.9, -0.2], [2.1, 0], [2.9, 0.3], [5.4, 0]],
      eyeOpen: [[0, 1], [2, 1], [2.2, 1.06], [2.8, 1.05], [3.1, 0.85], [5.4, 0.85], [6.2, 1]],
      browAngle: [[0, 0], [0.9, -0.35], [2, -0.35], [2.3, 0], [3.1, -0.4], [5.4, -0.35], [6.4, 0]],
      browY: [[0, 0], [2.2, 0.4], [2.8, 0.35], [3.2, 0], [6.4, 0]],
      breath: [[0, 0.3], [0.9, 0.8], [2, 0.3], [2.6, 0.9], [3.4, 0.2], [4.4, 0.8], [5.6, 0], [6.4, 0.2]]
    }
  },
  spaceOut: {
    label: "Daydream",
    dur: 7.4,
    idle: !0,
    tracks: {
      // gaze drifts up and away, breaths get slow and long, one slow blink
      gazeX: [[0, 0], [1.4, -0.55], [4.8, -0.6], [5.6, 0.1], [7, 0]],
      gazeY: [[0, 0], [1.4, 0.6], [4.8, 0.55], [5.6, 0], [7, 0]],
      angleX: [[0, 0], [2, -9], [4.8, -10], [6, 2], [7.4, 0]],
      angleY: [[0, 0], [2, 7], [4.8, 8], [6, -2], [7.4, 0]],
      angleZ: [[0, 0], [2, 9], [4.8, 11], [6, 2], [7.4, 0]],
      bodyAngleZ: [[0, 0], [2.2, 3], [4.8, 3.5], [6.4, 0]],
      bodyAngleX: [[0, 0], [2.2, -2], [4.8, -2], [6.4, 0]],
      handAngle: [[0, 0], [2.2, 4], [4.8, 5], [6.4, 0]],
      armAngle: [[0, 0], [2.2, 2], [4.8, 2], [6.4, 0]],
      eyeOpen: [[0, 1], [1.4, 0.8], [3, 0.8], [3.35, 0.56], [3.8, 0.8], [4.8, 0.8], [5.6, 1.04], [6.4, 1]],
      browY: [[0, 0], [1.6, 0.15], [4.8, 0.15], [5.6, 0.35], [6.6, 0]],
      breath: [[0, 0], [1.6, 0.9], [3.4, 0], [5, 0.9], [6.2, 0.1], [7.4, 0]]
    }
  }
};
function On(o, n) {
  if (n <= o[0][0]) return o[0][1];
  const e = o.length - 1;
  if (n >= o[e][0]) return o[e][1];
  let i = 0;
  for (; n > o[i + 1][0]; ) i++;
  const [r, h] = o[i], [p, S] = o[i + 1], L = (v) => v <= 0 || v >= e ? 0 : (o[v + 1][1] - o[v - 1][1]) / (o[v + 1][0] - o[v - 1][0]), Z = p - r, B = (n - r) / Z, k = L(i) * Z, P = L(i + 1) * Z, X = B * B, _ = X * B;
  return (2 * _ - 3 * X + 1) * h + (_ - 2 * X + B) * k + (-2 * _ + 3 * X) * S + (_ - X) * P;
}
const Tt = {
  a: { open: 0.9, form: 0, label: "あ" },
  i: { open: 0.5, form: -0.85, label: "い" },
  u: { open: 0.4, form: 0.9, label: "う" },
  e: { open: 0.62, form: -0.4, label: "え" },
  o: { open: 0.75, form: 0.6, label: "お" },
  n: { open: 0, form: null, label: "ん" }
  // closes with the previous shape
}, kn = {
  a: "あかさたなはまやらわがざだばぱぁ",
  i: "いきしちにひみりぎじぢびぴぃ",
  u: "うくすつぬふむゆるぐずづぶぷぅゔ",
  e: "えけせてねへめれげぜでべぺぇ",
  o: "おこそとのほもよろをごぞどぼぽぉ"
}, bn = {};
for (const [o, n] of Object.entries(kn)) for (const e of n) bn[e] = o;
const Fn = /* @__PURE__ */ new Set([..."まみむめもばびぶべぼぱぴぷぺぽ"]), Ln = /* @__PURE__ */ new Set([..."あいうえおぁぃぅぇぉ"]), an = { ゃ: "a", ゅ: "u", ょ: "o" }, Dn = /* @__PURE__ */ new Set([..."、。，．,.！？!? 　…"]), Yn = (o) => o.replace(/[ァ-ヶ]/g, (n) => String.fromCharCode(n.charCodeAt(0) - 96));
function Nn(o, n = 0.14) {
  const e = [];
  for (const i of Yn(o)) {
    const r = e[e.length - 1];
    if (an[i] && r) {
      r.vowel = an[i];
      continue;
    }
    if (i === "ー" && r) {
      r.dur += n;
      continue;
    }
    if (i === "っ") {
      e.push({ vowel: "n", dur: n * 0.8, onset: null });
      continue;
    }
    if (i === "ん") {
      e.push({ vowel: "n", dur: n, onset: null });
      continue;
    }
    if (Dn.has(i)) {
      e.push({ vowel: "n", dur: n * 2.2, onset: null });
      continue;
    }
    const h = bn[i];
    h && e.push({ vowel: h, dur: n, onset: Fn.has(i) ? "lips" : Ln.has(i) ? null : "consonant" });
  }
  return e;
}
function Xn(o, n) {
  let e = 0;
  for (const i of o) {
    if (n < e + i.dur) {
      const r = (n - e) / i.dur, h = Tt[i.vowel], p = i.onset === "lips" ? 0.05 : i.onset === "consonant" ? 0.45 : 1, S = r < 0.35 ? p + (1 - p) * (r / 0.35) : 1;
      return { open: h.open * S, form: h.form, vowel: i.vowel };
    }
    e += i.dur;
  }
  return null;
}
const Xt = { ...kt, ...Ft }, sn = { amp: 1, stiff: 1.8 }, Bn = /^(angle|bodyAngle|armAngle|handAngle)/, In = /* @__PURE__ */ new Set([
  "eyeOpen",
  "eyeOpenL",
  "eyeSmileL",
  "eyeSmile",
  "mouthOpen",
  "mouthForm",
  "blush",
  "browY",
  "browAngle"
]), vt = (o, n, e) => {
  const i = Math.min(1, Math.max(0, (e - o) / (n - o)));
  return i * i * (3 - 2 * i);
};
function rn(o, n) {
  const e = Math.floor(o), i = o - e, r = (p) => {
    const S = Math.sin((p + n * 57.3) * 127.1) * 43758.5453;
    return S - Math.floor(S);
  }, h = i * i * (3 - 2 * i);
  return (r(e) * (1 - h) + r(e + 1) * h) * 2 - 1;
}
const Ce = (o, n) => rn(o, n) * 0.7 + rn(o * 2.3, n + 9) * 0.3, Fe = (o, n, e) => Math.max(n, Math.min(e, o)), Un = {
  normal: { label: "Neutral", p: {} },
  smile: { label: "Smile", p: { eyeOpen: 0, eyeSmile: 1, blush: 0.35, browY: 0.2 } },
  shy: { label: "Blush", p: { eyeOpen: 0.78, eyeSmile: 0.5, blush: 1, browAngle: -0.5, browY: -0.1, glance: [0.7, 0.35] } },
  jito: { label: "Half-lidded", p: { eyeOpen: 0.5, browY: -0.5, browAngle: 0.6 } },
  surprise: { label: "Surprise", p: { eyeOpen: 1.22, browY: 1, mouthOpen: 0.6, mouthForm: 0.6 } },
  wink: { label: "Wink", p: { eyeOpenL: 0, eyeSmileL: 1, blush: 0.3 } },
  // talking faces for AITuber OnAir emotion tags: eyes stay mostly open (closed / ^^ eyes are
  // what a single image fakes worst, and they would stay shut for a whole sentence)
  happyTalk: { label: "happy", p: { eyeOpen: 0.8, eyeSmile: 0.45, blush: 0.35, browY: 0.25, mouthForm: -0.5 } },
  sadTalk: { label: "sad", p: { eyeOpen: 0.78, browAngle: -0.8, browY: -0.2, mouthForm: 0.3, glance: [0, -0.35] } },
  angryTalk: { label: "angry", p: { eyeOpen: 0.72, browAngle: 0.85, browY: -0.55, mouthForm: 0.2 } },
  surprisedTalk: { label: "surprised", p: { eyeOpen: 1.18, browY: 0.9, mouthForm: 0.9 } },
  relaxedTalk: { label: "relaxed", p: { eyeOpen: 0.82, eyeSmile: 0.35, blush: 0.15, browY: 0.1 } }
}, ln = {
  happy: ["happyTalk", "nod"],
  sad: ["sadTalk", "sigh"],
  angry: ["angryTalk", "no"],
  surprised: ["surprisedTalk", "surprise"],
  relaxed: ["relaxedTalk", "sway"],
  neutral: ["normal", null]
}, Pn = {
  gazeX: [260, 0.9],
  gazeY: [260, 0.9],
  angleX: [55, 0.72],
  angleY: [55, 0.72],
  angleZ: [45, 0.75],
  bodyAngleX: [14, 0.9],
  bodyAngleZ: [12, 0.9],
  armAngle: [20, 0.85],
  handAngle: [30, 0.8]
};
class xn {
  /** @param {number[]} gazeCenter */
  constructor(n) {
    this.mode = "auto", this.P = Object.fromEntries(xt.map((e) => [e.id, e.def])), this.manual = { ...this.P }, this.cur = { ...this.P }, this.vel = Object.fromEntries(xt.map((e) => [e.id, 0])), this.expr = "normal", this.exprMix = {}, this.t = 0, this.blink = { t: 0, start: 1.5, double: !1 }, this.gaze = { x: 0, y: 0, next: 0 }, this.tap = { next: 4, until: -1 }, this.pointer = null, this.faceCenter = [...n], this.lipOpen = null, this.lipForm = 0, this.speaking = !1, this.voice = 0, this.mouth = 0, this.vowel = "a", this.vowelForm = 0, this.syllableArmed = !0, this.voicePeak = 0, this.voiceTrough = 0, this.kana = null, this.lipHold = null, this.emotionUntil = 0, this.talkGain = 1, this.play = null, this.autoMotion = !0, this.nextAuto = 14, this.autoIdle = !0, this.nextIdle = 3, this.lastAuto = null, this.onMotion = null;
  }
  setExpression(n) {
    this.expr = n;
  }
  hasMotion(n) {
    return n in Xt;
  }
  // ---- speech (driven from outside, e.g. by the TTS audio analyser) ----
  setVoiceLevel(n) {
    this.voice = Math.min(1, Math.max(0, Number(n) || 0));
  }
  setSpeaking(n) {
    n !== this.speaking && (this.speaking = !!n, n || (this.emotionUntil = this.t + 1.2, this.voice = 0));
  }
  /** `playMotion: false` changes only the face (a caller that picks motions itself). */
  setEmotion(n, { playMotion: e = !0 } = {}) {
    const i = ln[n] ?? ln.neutral;
    this.expr = i[0], this.emotionUntil = 1 / 0, i[1] && e && this.playMotion(i[1]);
  }
  /** Mouth shapes from kana text, without audio (preview / tuning). */
  /** @param {string} text @param {{ speed?: number, loop?: boolean }} [options] */
  speakKana(n, { speed: e, loop: i = !1 } = {}) {
    this.lipHold = null;
    const r = Nn(n, e === void 0 ? 0.14 : 1 / Fe(Number(e) || 7, 4, 12));
    this.kana = r.length ? { moras: r, t: 0, loop: i, duration: r.reduce((h, p) => h + p.dur, 0) } : null;
  }
  holdMouth(n) {
    this.kana = null, this.lipHold = Object.hasOwn(Tt, n) ? n : null;
  }
  stopLipSync() {
    this.kana = null, this.lipHold = null, this.lipOpen = null, this.mouth = 0;
  }
  getLipSyncState() {
    return { active: this.kana !== null || this.lipHold !== null, open: this.P.mouthOpen, form: this.P.mouthForm };
  }
  // Mouth from the TTS loudness. A volume signal has no vowel information, so each syllable
  // (the voice dipping and rising again) gets one vowel at random, weighted towards a, and
  // keeps it until the next syllable: the drawn mouths must not change shape mid-syllable.
  // Syllables are found relative to the recent peak (not an absolute level), and the mouth
  // is scaled by where the voice sits between the recent trough and peak, so it closes in
  // the dip before each mora even when a loud voice never gets quiet.
  speechMouth(n) {
    if (this.kana || this.lipHold) {
      let k;
      if (this.lipHold ? k = Tt[this.lipHold] : (this.kana.t += n, this.kana.loop && (this.kana.t %= this.kana.duration), k = Xn(this.kana.moras, this.kana.t)), !k)
        return this.kana = null, this.mouth > 0.01 ? [this.mouth *= 0.6, this.vowelForm] : null;
      const P = k.open > this.mouth ? 1 - Math.exp(-n * 30) : 1 - Math.exp(-n * 22);
      return this.mouth += (k.open - this.mouth) * P, k.form !== null && (this.vowelForm = k.form), [this.mouth, this.vowelForm];
    }
    const e = this.speaking ? this.voice : 0, i = 1 - Math.exp(-n * 5);
    this.voicePeak = e > this.voicePeak ? e : this.voicePeak + (e - this.voicePeak) * i, this.voiceTrough = e < this.voiceTrough ? e : this.voiceTrough + (e - this.voiceTrough) * i;
    const r = Math.max(this.voicePeak, 0.05);
    if (e < r * 0.6) this.syllableArmed = !0;
    else if (this.syllableArmed && e > r * 0.8 && e > 0.1) {
      this.syllableArmed = !1;
      const k = Math.random();
      this.vowel = k < 0.4 ? "a" : k < 0.58 ? "o" : k < 0.74 ? "e" : k < 0.88 ? "i" : "u";
    }
    const h = this.voicePeak - this.voiceTrough, p = h < r * 0.3 ? 1 : Math.max(0, (e - this.voiceTrough) / h), S = Tt[this.vowel ?? "a"], L = Math.min(1, Math.pow(e, 0.7) * 1.15) * Math.pow(p, 0.3), Z = this.speaking ? Math.min(0.95, L) * (0.45 + 0.55 * S.open / 0.9) : 0, B = Z > this.mouth ? 1 - Math.exp(-n * 40) : 1 - Math.exp(-n * 32);
    return this.mouth += (Z - this.mouth) * B, this.speaking && (this.vowelForm = S.form), this.speaking || this.mouth > 0.01 ? [this.mouth, this.vowelForm] : null;
  }
  // Breathing: inhale ~40% of the cycle, a slower exhale, a short pause at the bottom,
  // and a period that drifts between ~3.2 and 4.6 s so it never looks metronomic.
  breathValue(n) {
    this.breathPhase = (this.breathPhase ?? 0) + n / (this.breathPeriod ?? 3.8), this.breathPhase >= 1 && (this.breathPhase -= 1, this.breathPeriod = 3.2 + Math.random() * 1.4);
    const e = this.breathPhase;
    return e < 0.4 ? vt(0, 0.4, e) : e < 0.88 ? 1 - vt(0.4, 0.88, e) : 0;
  }
  // pick one at random, never the one that just played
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
    return i >= 1 ? (e.double ? (e.double = !1, e.start = e.t + 0.07) : (e.start = e.t + 1.8 + Math.random() * 4.2, e.double = Math.random() < 0.18), 1) : i < 0.45 ? 1 - i / 0.45 : (i - 0.45) / 0.55;
  }
  update(n) {
    this.t += n;
    const e = this.t, i = {};
    for (const _ of xt) i[_.id] = _.def;
    if (this.mode === "manual")
      Object.assign(i, this.manual);
    else if (this.mode === "auto") {
      if (i.angleX = Ce(e * 0.18, 1) * 10 + this.gaze.x * 11, i.angleY = Ce(e * 0.15, 2) * 6 - 1 + this.gaze.y * 7, i.angleZ = Ce(e * 0.12, 3) * 10, i.bodyAngleX = Ce(e * 0.1, 4) * 5, i.bodyAngleZ = Ce(e * 0.09, 5) * 4, i.armAngle = Ce(e * 0.14, 6) * 5, i.handAngle = Ce(e * 0.21, 7) * 5, e > this.gaze.next) {
        const _ = Math.random();
        this.gaze.x = _ < 0.45 ? 0 : (Math.random() * 2 - 1) * 0.8, this.gaze.y = _ < 0.45 ? 0 : (Math.random() * 2 - 1) * 0.5, this.gaze.next = e + 0.8 + Math.random() * 2.5;
      }
      if (i.gazeX = this.gaze.x + i.angleX / 60, i.gazeY = this.gaze.y + i.angleY / 60, e > this.tap.next && (this.tap.until = e + 1.1, this.tap.next = e + 5 + Math.random() * 6), this.speaking) {
        this.nextIdle = Math.max(this.nextIdle, e + 2.5), this.nextAuto = Math.max(this.nextAuto, e + 6);
        const _ = this.talkGain;
        this.talkNod = (this.talkNod ?? 0) + (this.voice * 7 * _ - (this.talkNod ?? 0)) * Math.min(1, n * 6), i.angleY -= this.talkNod, i.angleX += Ce(e * 0.6, 11) * 5 * _, i.angleZ += Ce(e * 0.5, 12) * 4 * _;
      }
      !this.speaking && e > this.emotionUntil && (this.expr = "normal", this.emotionUntil = 1 / 0), this.speaking || (!this.play && this.autoMotion && e > this.nextAuto ? (this.playRandom(Object.keys(kt).filter((_) => _ !== "surprise")), this.nextAuto = e + 15 + Math.random() * 10, this.nextIdle = Math.max(this.nextIdle, e + 5)) : !this.play && this.autoIdle && e > this.nextIdle && (this.playRandom(Object.keys(Ft)), this.nextIdle = e + 5 + Math.random() * 5));
    } else if (this.mode === "mouse" && this.pointer) {
      const _ = (this.pointer[0] - this.faceCenter[0]) / 500, v = (this.pointer[1] - this.faceCenter[1]) / 500;
      i.angleX = Fe(_ * 30, -30, 30), i.angleY = Fe(-v * 30, -30, 30), i.angleZ = Fe(-_ * v * 25, -12, 12), i.bodyAngleX = Fe(_ * 10, -10, 10) * 0.6, i.gazeX = Fe(_ * 1.4, -1, 1), i.gazeY = Fe(-v * 1.4, -1, 1), i.handAngle = Fe(_ * 4, -5, 5);
    }
    this.mode !== "manual" && (i.breath = this.breathValue(n), e < this.tap.until && (i.fingerTap = Math.max(0, Math.sin((this.tap.until - e) * Math.PI * 3.6)) ** 2));
    let r = null, h = 0;
    if (this.play) {
      const _ = Xt[this.play.id];
      if (this.play.t += n, this.play.t >= _.dur)
        this.play = null, this.onMotion?.(null);
      else {
        r = {};
        for (const [v, N] of Object.entries(_.tracks))
          r[v] = On(N, this.play.t) * (_.idle && Bn.test(v) ? sn.amp : 1);
        h = vt(0, 0.15, this.play.t) * (1 - vt(_.dur - 0.25, _.dur, this.play.t));
        for (const [v, N] of Object.entries(r))
          Rn.has(v) ? i[v] += N : v === "breath" ? i[v] += (N - i[v]) * h : In.has(v) || (i[v] = Math.max(i[v], Math.max(0, N)));
      }
    }
    this.mode !== "manual" && (i.angleY += i.breath * 1.6);
    const p = Un[this.expr].p, S = ["eyeOpen", "eyeOpenL", "eyeSmileL", "eyeSmile", "mouthOpen", "mouthForm", "blush", "browY", "browAngle", "gx", "gy"], L = {
      eyeOpen: p.eyeOpen ?? 1,
      eyeOpenL: p.eyeOpenL ?? p.eyeOpen ?? 1,
      eyeSmileL: p.eyeSmileL ?? p.eyeSmile ?? 0,
      eyeSmile: p.eyeSmile ?? 0,
      mouthOpen: p.mouthOpen ?? 0,
      mouthForm: p.mouthForm ?? 0,
      blush: p.blush ?? 0,
      browY: p.browY ?? 0,
      browAngle: p.browAngle ?? 0,
      gx: p.glance?.[0] ?? 0,
      gy: p.glance?.[1] ?? 0
    }, Z = 1 - Math.exp(-n * 9);
    for (const _ of S)
      this.exprMix[_] === void 0 && (this.exprMix[_] = L[_]), this.exprMix[_] += (L[_] - this.exprMix[_]) * Z;
    const B = this.exprMix, k = {};
    for (const _ of xt) {
      const v = _.id;
      if (this.mode === "manual" && !r) {
        k[v] = i[v], this.cur[v] = i[v], this.vel[v] = 0;
        continue;
      }
      let [N, z] = Pn[v] ?? [120, 0.95];
      r && /^angle|^body/.test(v) && (Xt[this.play?.id ?? ""]?.idle ? (N *= sn.stiff, z = 0.8) : /^angle/.test(v) && (N *= 4.5, z = 0.75));
      const R = 2 * Math.sqrt(N) * z;
      this.vel[v] += (N * (i[v] - this.cur[v]) - R * this.vel[v]) * n, this.cur[v] += this.vel[v] * n, k[v] = this.cur[v];
    }
    let P = 1;
    if (this.mode !== "manual" ? (P = this.blinkValue(n), k.eyeROpen = B.eyeOpen * P, k.eyeLOpen = B.eyeOpenL * P, k.eyeSmile = B.eyeSmile, k.eyeSmileL = B.eyeSmileL, k.mouthOpen = B.mouthOpen, k.mouthForm = B.mouthForm, k.blush = B.blush, k.browY = B.browY + (k.angleY > 0 ? k.angleY / 60 : 0) - (1 - P) * 0.18, k.browAngle = B.browAngle, k.gazeX = Fe(k.gazeX + B.gx, -1, 1), k.gazeY = Fe(k.gazeY + B.gy, -1, 1)) : k.eyeSmileL = k.eyeSmile, r) {
      const _ = (N, z) => {
        k[N] += (z - k[N]) * h;
      }, v = (N) => Math.min(1.3, Math.max(0, N));
      "eyeOpen" in r && (_("eyeROpen", v(r.eyeOpen) * P), "eyeOpenL" in r || _("eyeLOpen", v(r.eyeOpen) * P)), "eyeOpenL" in r && _("eyeLOpen", v(r.eyeOpenL) * P), "eyeSmile" in r && (_("eyeSmile", r.eyeSmile), "eyeSmileL" in r || _("eyeSmileL", r.eyeSmile)), "eyeSmileL" in r && _("eyeSmileL", r.eyeSmileL);
      for (const N of ["mouthOpen", "mouthForm", "blush", "browY", "browAngle"])
        N in r && _(N, N === "mouthOpen" || N === "blush" ? Math.max(0, r[N]) : r[N]);
    }
    const X = this.speechMouth(n);
    return X ? (this.lipOpen = X[0], this.lipForm = X[1]) : this.lipOpen !== null && !this.speaking && !this.kana && (this.lipOpen = null), this.lipOpen !== null && (k.mouthOpen = Math.max(k.mouthOpen * 0.3, this.lipOpen), k.mouthForm = Fe(this.lipForm, -1, 1)), this.P = k, k;
  }
}
const Ge = (o, n, e) => Math.max(n, Math.min(e, Number.isFinite(o) ? o : 0)), Bt = (o) => (o = Ge(o, 0, 1), o * o * (3 - 2 * o));
function zn(o, n, e, i = []) {
  let r = Bt((n - e.rootY) / (e.tipY - e.rootY));
  const h = e.protectedRectsOverride ?? i, p = e.protectionFeather ?? 28;
  for (const [S, L, Z, B] of [...h, ...e.protectedRects ?? []]) {
    const k = Math.hypot(Math.max(S - o, 0, o - S - Z), Math.max(L - n, 0, n - L - B));
    r *= Bt(k / p);
  }
  for (const S of e.seams ?? []) {
    let L = 1 / 0;
    for (let Z = 1; Z < S.points.length; Z++) {
      const [B, k] = S.points[Z - 1], [P, X] = S.points[Z], _ = P - B, v = X - k, N = Ge(((o - B) * _ + (n - k) * v) / (_ * _ + v * v), 0, 1);
      L = Math.min(L, Math.hypot(o - B - _ * N, n - k - v * N));
    }
    r *= Bt((L - S.core) / S.feather);
  }
  return r;
}
function Cn(o, n = (e, i) => Ge(i.angleX, -30, 30)) {
  const e = o.map((h) => ({ def: h, initialized: !1, base: [0, 0, 0], anchor: 0, x: [0, 0, 0], v: [0, 0, 0], nodes: [[0, 0], [0, 0], [0, 0], [0, 0]] })), i = Object.fromEntries(e.map((h) => [h.def.name, h.nodes]));
  let r = 0;
  return {
    step(h, p, S = 1) {
      const L = Ge(p, 0, 0.1);
      S = Ge(S, 0, 2);
      const Z = Math.ceil(L * 240), B = Z ? L / Z : 0, k = h.hairWind === void 0 ? 1 : Ge(h.hairWind, 0, 1);
      for (const P of e) {
        const { def: X, x: _, v, nodes: N } = P, z = [0, 1, 2].map((y) => n(X, h, y));
        if (P.anchor = n(X, h, -1), !P.initialized || !S) {
          P.initialized = !0, P.base = [...z], _.splice(0, 3, ...z), v.fill(0);
          for (const y of N) y.fill(0);
        }
        if (!S || !L) continue;
        const R = P.base, w = z.map((y, l) => (y - R[l]) / L);
        for (let y = 0; y < Z; y++) {
          const l = r + (y + 1) * B, s = (Math.sin(l * 1.25 + X.phase) * 0.72 + Math.sin(l * 2.13 + X.phase * 0.7) * 0.28) * X.wind * k;
          for (let t = 0; t < 3; t++) {
            const c = R[t] + (z[t] - R[t]) * (y + 1) / Z, g = X.frequency * [1.8, 1.35, 1][t], A = X.damping ?? 0.62, E = X.airDrag ?? 0.4, b = (c + s - _[t]) * g * g - 2 * A * g * (v[t] - w[t]) - E * v[t];
            v[t] += b * B, _[t] += v[t] * B;
            const I = _[t] - c;
            Math.abs(I) > X.maxX && (_[t] = c + Ge(I, -X.maxX, X.maxX), (v[t] - w[t]) * I > 0 && (v[t] = w[t]));
          }
        }
        P.base = z;
        for (let y = 0; y < 3; y++) {
          const l = (y + 1) / 3, s = _[y] - z[y];
          N[y + 1][0] = Ge(s * S, -X.maxX, X.maxX) * l;
          const t = Math.max(1, (X.tipY - X.rootY) * l);
          N[y + 1][1] = -Math.min(X.maxY, N[y + 1][0] ** 2 / (2 * t));
        }
      }
      return r += L, i;
    },
    snapshot() {
      return Object.fromEntries(e.map((h) => [h.def.name, { anchorX: h.anchor, modeTargets: [...h.base], nodes: h.nodes.map((p) => [...p]) }]));
    }
  };
}
function Gn(o, n, e) {
  const i = Ge(o, 0, 1) * 3, r = Math.min(2, Math.floor(i)), h = i - r;
  return e[0] = n[r][0] + (n[r + 1][0] - n[r][0]) * h, e[1] = n[r][1] + (n[r + 1][1] - n[r][1]) * h, e;
}
const qt = (o) => Math.max(0, Math.min(1, o)), un = (o) => (o = qt(o), o * o * (3 - 2 * o)), It = (o, n, e, i, r) => un((o - n) / (e - n)) * un((r - o) / (r - i));
function vn(o, n) {
  const e = It(n, 485, 520, 536, 610), i = It(o, 749, 787, 902, 932), r = It(o, 977, 1005, 1118, 1148);
  return e * (i * (2 + 25 * qt((o - 787) / 112) + 9 * (1 - ((o - 842.5) / 56.5) ** 2)) + r * (0.88 * (-2 + 32 * qt((1120 - o) / 114)) + 8 * (1 - ((o - 1069) / 56) ** 2)));
}
function Wn(o, n) {
  if (n < 485 || n > 610 || o < 749 || o > 1148) return 0;
  let e = n - 48, i = n + 8;
  for (let r = 0; r < 22; r++) {
    const h = (e + i) / 2;
    h + vn(o, h) < n ? e = h : i = h;
  }
  return (e + i) / 2 - n;
}
function cn(o, n, e, i) {
  if (!o) return [0, i === "forward" ? vn(n, e) : Wn(n, e)];
  const [r, h, p, S] = o.rect;
  if (n <= r || e <= h || n >= r + p || e >= h + S) return [0, 0];
  const L = (n - r) / o.step, Z = (e - h) / o.step, B = Math.floor(L), k = Math.floor(Z), P = L - B, X = Z - k, _ = o[i], v = [0, 0];
  for (let N = 0; N < 2; N++) for (let z = 0; z < 2; z++) {
    const R = _[(k + N) * o.width + B + z], w = (z ? P : 1 - P) * (N ? X : 1 - X) / o.quantization;
    v[0] += R[0] * w, v[1] += R[1] * w;
  }
  return v;
}
const fe = (o, n, e) => Math.max(n, Math.min(e, Number.isFinite(o) ? o : 0)), We = (o) => {
  const n = fe(o, 0, 1);
  return n * n * (3 - 2 * n);
}, Je = (o, n, e, i, r) => We((o - n) / (e - n)) * We((r - o) / (r - i)), Hn = (o, n) => -0.65 * Je(n, 495, 534, 552, 585) * (Je(o, 770, 802, 886, 918) + Je(o, 994, 1023, 1110, 1140)), $n = (o, n) => {
  const e = Je(n, 495, 534, 552, 585), i = e * Je(o, 770, 802, 886, 918), r = e * Je(o, 994, 1023, 1110, 1140);
  return -1.6 * i * (0.35 + 0.65 * We((o - 800) / 95)) - 0.45 * r;
};
async function jn(o, n, e, i, r) {
  const { rig: h } = n, { asset: p, loadJson: S, loadImage: L, alphaOf: Z, channelOf: B } = r, { Renderer: k, buildGrid: P, compactGrid: X } = gn(e), { Physics: _ } = yn(e, h), { baseWeights: v, deformBase: N } = e, z = new k(o, { padTop: n.padTop ?? h.view.padTop, padSide: n.padSide ?? h.view.padSide }), R = i.semantic, w = R.determined?.correspondence ? await S(p(R.determined.correspondence)) : null, y = R.mouthTransition ? await S(p(R.mouthTransition)) : null, l = w ? { forward: z.fieldTexture(w, "forward"), backward: z.fieldTexture(w, "backward") } : null, s = R.diagonal083 ? await S(p(R.diagonal083.correspondence)) : null, t = s ? { forward: z.fieldTexture(s, "forward"), backward: z.fieldTexture(s, "backward") } : null, c = [], g = [];
  z.sceneOffset = R.sceneOffset;
  const cheekLayers = new Set(['head', 'jaw', 'hair-back-left', 'hair-back-right',
    'cheek-face-underlay', 'cheek-left', 'cheek-right']);
  const cheekGrid = { x0: 740, x1: 1165, y0: 675, y1: 870, cell: 5 };
  const A = R.companionMotion, E = A?.fullbodyIdle;
  let b = null, I = 0;
  const [C, K] = A?.swayAnchor ?? [0, 0];
  function U(u, T, q, Y) {
    const J = q * Math.PI / 180, ce = Math.cos(J), he = Math.sin(J);
    return Y[0] = C + (u - C) * ce - (T - K) * he, Y[1] = K + (u - C) * he + (T - K) * ce, Y;
  }
  const G = R.hairDynamics ? null : B(await L(p(R.hairMask)), 0), Q = (u, T) => G[fe(Math.round(T), 0, h.image.height - 1) * h.image.width + fe(Math.round(u), 0, h.image.width - 1)] / 255, j = /* @__PURE__ */ new Map();
  function ue(u, T) {
    let q = 0;
    for (const Y of R.bodyPins ?? []) {
      const [J, ce, he, xe] = Y.rect, $ = Math.hypot(Math.max(J - u, 0, u - J - he), Math.max(ce - T, 0, T - ce - xe)), ie = fe($ / Y.feather, 0, 1);
      q = Math.max(q, 1 - ie * ie * (3 - 2 * ie));
    }
    return q;
  }
  function ae(u, T, q, Y, J, ce = null) {
    const he = `${T.rect.join(",")}:${J}`, xe = Y === "patch" && j.get(he), $ = xe ? xe.mesh : X(P(T.rect, J, T.warpCoverage ? new Uint8Array(q.width * q.height).fill(255) : ce ? B(ce, 0) : Z(q), q.width, Y === "patch" ? void 0 : n.cheekInteraction && cheekLayers.has(u) ? cheekGrid : h.mesh.fine)), ie = xe ? xe.W : [];
    for (let pe = 0; !xe && pe < $.rest.length; pe += 2) {
      const ye = $.rest[pe], ge = $.rest[pe + 1], O = v(ye, ge, Y === "head" && !R.hairDynamics ? Q(ye, ge) : 0);
      if (O.softSmileDy = Hn(ye, ge), O.thoughtfulDy = $n(ye, ge), O.determinedOffset = R.determined ? cn(w, ye, ge, "forward") : [0, 0], O.nativeOffset = R.determined ? cn(w, ye, ge, "backward") : [0, 0], A && Y === "body") {
        const le = A.breath, Re = 1 - We((ge - le.bottomFade[0]) / (le.bottomFade[1] - le.bottomFade[0])), Se = We((ge - le.topFade[0]) / (le.topFade[1] - le.topFade[0]));
        O.torsoDx = (ye - le.anchor[0]) * le.expansionX * Re * Se, O.torsoDy = ((ge - le.anchor[1]) * le.expansionY + le.lift) * Re * Se, E && (O.groundPin = We((ge - E.footFade[0]) / (E.footFade[1] - E.footFade[0])), O.clothFollow = Je(ge, ...E.clothBand));
      }
      if (T.hair) {
        const progress = zn(ye, ge, T.hair, R.hairDynamics?.protectedRects);
        O.hairProgress = n.secondary ? hairWeight(T.name, ye, progress) : progress;
      }
      Y === "body" ? (O.head = 0, O.turn = 0, O.brow = 0, O.jaw = 0, O.bunL = 0, O.bunR = 0, O.nose = 0, O.mouth = 0, O.eyeA = 0, O.eyeB = 0, O.earL = 0, O.earR = 0, O.pin = ue(ye, ge)) : (O.head = 1, O.turn = 1, O.brow = 0, O.jaw = 0), ie.push(O);
    }
    Y === "patch" && !xe && j.set(he, { mesh: $, W: ie });
    const Ae = z.addLayer(u, q, $);
    return l && T.drawOrder !== "foreground" && !T.forelockOwned && (Ae.warp = { texture: l.forward, rect: w.rect, amount: 0 }), { ...T, mesh: $, W: ie, layer: Ae, owner: Y };
  }
  const te = [];
  async function se(u) {
    const T = R.diagonal083?.rows.find((q) => q.target === u.name);
    T && (u.layer.diagonal083 = {
      original: u.layer.tex,
      clean: z.texture(await L(p(T.withoutBrow))),
      field: t[T.family === "native" ? "forward" : "backward"],
      active: !1,
      strength: 0
    }, c.push(u));
  }
  for (const u of R.layers.filter((T) => T.drawOrder !== "foreground")) {
    const T = ae(u.name, u, await L(p(u.file)), u.owner, h.mesh.baseCell);
    await se(T), te.push(T);
  }
  async function ne(u, T) {
    const q = await S(p(u)), Y = u.slice(0, u.lastIndexOf("/") + 1), J = /* @__PURE__ */ new Map();
    if (q.nativeGaze)
      for (const $ of q.nativeGaze.eyes) {
        const [ie, Ae] = await Promise.all([$.iris, $.background].map((Ee) => L(p(Y + Ee))));
        J.set($.eye, {
          iris: z.texture(ie),
          background: z.texture(Ae),
          range: q.nativeGaze.rangePixels,
          rangeDown: q.nativeGaze.rangeDownPixels ?? q.nativeGaze.rangePixels[1]
        });
      }
    const ce = await Promise.all(q.frames.map(($) => L(p(Y + (J.has($.eye) ? $.gazeBase : $.file))))), he = await Promise.all(q.frames.map(($) => J.has($.eye) ? L(p(Y + $.gazeMask)) : null)), xe = await Promise.all(q.frames.map(($) => $.nativeRest ? L(p(Y + $.nativeRest)) : null));
    return q.frames.map(($, ie) => {
      const Ae = ae(`${T}_${ie}`, $, ce[ie], "patch", h.mesh.spriteCell);
      if (J.has($.eye)) {
        const Ee = he[ie], pe = Z(Ee).every((ye) => ye === 255) ? B(Ee, 0) : null;
        Ae.layer.nativeGaze = {
          ...J.get($.eye),
          mask: z.texture(Ee, { red: pe }),
          offset: [0, 0],
          ...xe[ie] ? { rest: z.texture(xe[ie]), reconstruction: 0 } : {}
        };
      }
      return Ae.layer.visible = !1, Ae;
    });
  }
  const m = await ne(R.eyes, "eyes"), a = await ne(R.mouth, "mouth"), d = [];
  const articulated=await addLipLayer(z,'v4',a[0].rect,skin=>ae('mouth_articulated',{rect:a[0].rect},skin,'patch',h.mesh.spriteCell));
  async function F(u) {
    const T = R.forelock079?.[u];
    if (!T) return;
    const [q, Y, J] = await Promise.all([T.file, T.coverage, T.browMask].map((he) => L(p(he)))), ce = ae("forelock079-" + u, { ...T, forelockOwned: !0 }, q, "head", h.mesh.baseCell, Y);
    ce.layer.forelock = {
      coverage: z.texture(Y, { red: B(Y, 0) }),
      brow: z.texture(J, { red: B(J, 0) }),
      browRect: T.browRect,
      field: u === "determined" ? l.backward : l.forward,
      fieldRect: w.rect,
      amount: 0,
      accents: [0, 0]
    }, u === "determined" && (ce.layer.compositeGroup = "determined-face"), d.push(ce);
  }
  await F("native");
  async function f(u) {
    const T = R.diagonal083?.rows.find((Y) => Y.family === u);
    if (!T) return;
    const q = ae("diagonal083-brow-" + u, { rect: T.rect, warpCoverage: !0 }, await L(p(T.brow)), "head", h.mesh.spriteCell);
    u === "determined" && (q.layer.compositeGroup = "determined-face", q.layer.warp.texture = l.backward), q.layer.visible = !1, g.push(q);
  }
  await f("native");
  const M = [];
  if (R.determined) {
    const u = await S(p(R.determined.surface)), T = R.determined.surface.slice(0, R.determined.surface.lastIndexOf("/") + 1);
    for (const q of u.layers) {
      const Y = ae(q.name, q, await L(p(T + q.file)), "patch", h.mesh.spriteCell);
      await se(Y), Y.layer.visible = !1, M.push(Y);
    }
  }
  const x = R.determined ? await ne(R.determined.eyes, "determined_eyes") : [], W = R.determined ? await ne(R.determined.mouth, "determined_mouth") : [];
  let determinedLip;
  const alternate=W.length ? await addLipLayer(z,'determined',W[0].rect,skin=>determinedLip=ae('determined_speech',{rect:W[0].rect},skin,'patch',h.mesh.spriteCell)) : ()=>null;
  for (const u of [...M, ...x, ...W, ...(determinedLip?[determinedLip]:[])])
    u.layer.compositeGroup = "determined-face", l && (u.layer.warp.texture = l.backward);
  await F("determined"), await f("determined");
  const D = Object.fromEntries(["a", "grin", "daze"].map((u) => [u, W.filter((T) => T.form === u)]));
  for (const u of R.layers.filter((T) => T.drawOrder === "foreground"))
    te.push(ae(u.name, u, await L(p(u.file)), u.owner, u.cell ?? h.mesh.spriteCell));
  const ee = [0, 1].map((u) => m.filter((T) => T.eye === u)), oe = [0, 1].map((u) => x.filter((T) => T.eye === u));
  if (R.determined && (oe.some((u) => !u.length) || !W.length)) throw new Error("Incomplete determined v22 materials");
  const H = Object.fromEntries(["a", "i", "o"].map((u) => [u, a.filter((T) => T.form === u)])), re = a.filter((u) => u.form === "grin"), de = a.filter((u) => u.form === "sleepy"), ve = [
    ["mouthSmile", re],
    ["mouthSleepy", de],
    ["mouthDaze", a.filter((u) => u.form === "daze")],
    ["mouthSoftSmile", a.filter((u) => u.form === "softSmile")],
    ["mouthThoughtful", a.filter((u) => u.form === "thoughtful")]
  ];
  const faceMesh = n.cheekInteraction ? te.find(item => item.name === 'head').mesh : null;
  const cheeks = faceMesh ? createCheekMesh(faceMesh) : null;
  const thoughtfulFrames = a.filter(frame => frame.form === 'thoughtful');
  let animateCheekMouth = false, wasDeformed = false;
  function deformCheeks() {
    if (!cheeks) return;
    const active = cheeks.isMoving();
    if (!active && !wasDeformed) return;
    wasDeformed = active;
    // The visible eye and mouth patches can share a CPU grid. Apply the
    // same bounded material displacement once to each unique geometry.
    cheeks.deform(faceMesh);
    const seen = new Set([faceMesh]);
    for (const layer of z.layers) {
      if (!layer.visible || seen.has(layer.mesh)) continue;
      if (!cheekLayers.has(layer.name) && !/^(eyes_|mouth_|determined_|determined-surface|registered-mouth-transition)/.test(layer.name)) continue;
      cheeks.deform(layer.mesh);
      seen.add(layer.mesh);
    }
  }
  const thinkingMouth = st(thoughtfulFrames, 1);
  let V = null;
  if (y) {
    for (const [q, Y] of [["native", a], ["determined", W]]) for (const J of Y) {
      const ce = y[q][J.file];
      if (!ce) throw Error("Missing mouth contour " + q + "/" + J.file);
      J.mouthContour = { ...ce, texture: z.fieldTexture({ width: ce.curve.length, height: 1, quantization: 1, curve: ce.curve }, "curve") };
    }
    const u = H.a[0], T = R.mouth.slice(0, R.mouth.lastIndexOf("/") + 1);
    V = ae("registered-mouth-transition", { ...u, forelockOwned: !0 }, await L(p(T + u.file)), "patch", h.mesh.spriteCell), V.layer.visible = !1;
  }
  if (ee.some((u) => !u.length) || Object.values(H).some((u) => !u.length)) throw new Error("Incomplete native expression frames");
  const portraitFace = n.portrait && await n.portrait.loadFace(S, L, (name, frame, image) => {
    const patch = ae(name, { ...frame, forelockOwned: true }, image, 'patch', h.mesh.spriteCell);
    patch.layer.visible = false;
    return patch;
  });
  const $e = !R.hairDynamics || [...te, ...m, ...a].some((u) => u.W.some((T) => T.strands.length || T.bunL || T.bunR)) ? new _() : null, ot = R.layers.filter((u) => u.hair).map((u) => ({ ...u.hair, name: u.name, anchorX: u.hair.anchorX ?? u.rect[0] + u.rect[2] / 2 })), mt = new Map(ot.map((u) => {
    const T = v(u.anchorX, u.rootY, 0);
    return T.head = T.turn = 1, T.brow = T.jaw = 0, [u.name, T];
  })), _e = [0, 0], it = { gain: 0, bunL: [0, 0], bunR: [0, 0], strands: [] }, dt = Cn(ot, (u, T, q) => {
    N(u.anchorX, u.rootY, mt.get(u.name), A ? { ...T, breath: 0 } : T, it, _e);
    const Y = A ? fe(T.ambientRoll, -0.7, 0.7) : 0;
    Y && U(_e[0], _e[1], Y, _e);
    const J = (q + 1) / 3, ce = -T.angleZ / 30 * h.head.maxRoll + Y * Math.PI / 180, he = ((u.tipX ?? u.anchorX) - u.anchorX) * J, xe = (u.tipY - u.rootY) * J;
    return _e[0] - u.anchorX + he * (Math.cos(ce) - 1) - xe * Math.sin(ce);
  });
  let Lt = 1;
  // Review-only addition inside the approved fullscreen mesh's existing draw.
// Source authoring units precede sceneOffset [240,0]. Collar Y≈920, shoulders
// ≈1020, title badge ≈1800, pelvis ≈2970. Existing skirt and foot pins stay active.
let reviewAim = 0;
function updateReviewTorso(pose, delta) {
  if (n.portrait) return n.portrait.updateShoulders(pose, delta);
  const target = Math.max(-1,Math.min(1,(pose.angleX || 0)/7));
  if (delta > 0) reviewAim += (target-reviewAim) * -Math.expm1(-Math.min(.1,delta)/.14);
}
function applyReviewTorso(points, index, x, y) {
  if (n.portrait) return n.portrait.shoulders(points, index);
  if (y >= 3050 || reviewAim === 0) return;
  const t = Math.max(0, Math.min(1,(y-1100)/(3050-1100)));
  const weight = (1-t*t*(3-2*t))*reviewAim;
  points[index*2] += 16*weight;
  points[index*2+1] += (x-956)*Math.sin(.15*Math.PI/180)*weight;
}

  const we = new xn(h.view.gazeCenter ?? [h.head.cx, h.head.cy]), pt = /* @__PURE__ */ new Set();
  we.onMotion = (u) => {
    for (const T of pt) T(u);
  };
  let Qt = {}, gt = !1, Dt = 0, en = performance.now(), Qe = "a", at = null;
  const ke = [0, 0], yt = [0, 0];
  function Ue(u, T, q, Y = {}, J = [1, 0]) {
    const { rest: ce, pos: he } = u.mesh, xe = A ? { ...T, breath: 0 } : T;
    if (u.layer.forelock) {
      const $ = fe(T.expressionDetermined, 0, 1), ie = u.layer.compositeGroup === "determined-face";
      u.layer.forelock.amount = ie ? 1 - $ : $ * We((1 - $) / 0.08), u.layer.forelock.accents = ie ? [0, 0] : [fe(T.expressionSoftSmile, 0, 1), fe(T.expressionThoughtful, 0, 1)];
    }
    if (u.layer.warp) {
      const $ = fe(T.expressionDetermined, 0, 1);
      u.layer.warp.amount = u.layer.compositeGroup === "determined-face" ? 1 - $ : $ * We((1 - $) / 0.08);
    }
    for (let $ = 0; $ < u.W.length; $++) {
      const ie = Y[u.name];
      ie ? Gn(u.W[$].hairProgress, ie, yt) : yt.fill(0);
      const Ae = ce[$ * 2], Ee = ce[$ * 2 + 1], pe = u.W[$];
      if (u.owner === "fixed")
        ke[0] = Ae, ke[1] = Ee;
      else {
        const O = R.determined ? fe(T.expressionDetermined, 0, 1) : 0, le = u.layer.compositeGroup === "determined-face", Re = u.forelockOwned ? 0 : pe.softSmileDy * fe(T.expressionSoftSmile, 0, 1) + pe.thoughtfulDy * fe(T.expressionThoughtful, 0, 1), Se = le ? pe.nativeOffset : pe.determinedOffset, Ne = le ? 1 - O : O;
        if (N(Ae + (l ? 0 : Se[0] * Ne), Ee + Re + (l ? 0 : Se[1] * Ne), pe, xe, q, ke), A && u.owner === "body") {
          const Pe = fe(T.breath, 0, 1.1);
          ke[0] += pe.torsoDx * Pe, ke[1] += pe.torsoDy * Pe;
        }
        const Xe = pe.pin ?? 0;
        ke[0] += (Ae - ke[0]) * Xe, ke[1] += (Ee - ke[1]) * Xe;
      }
      const ye = ke[0] - C, ge = ke[1] - K;
      if (he[$ * 2] = C + ye * J[0] - ge * J[1] + yt[0], he[$ * 2 + 1] = K + ye * J[1] + ge * J[0] + yt[1], A) {
        const O = T.tapScaleX === void 0 ? 1 : fe(T.tapScaleX, 0.98, 1.02), le = T.tapScaleY === void 0 ? 1 : fe(T.tapScaleY, 0.98, 1.02);
        he[$ * 2] = C + (he[$ * 2] - C) * O, he[$ * 2 + 1] = K + (he[$ * 2 + 1] - K) * le;
      }
      applyReviewTorso(he, $, Ae, Ee);
      E && u.owner === "body" && (he[$ * 2] += I * pe.clothFollow, he[$ * 2] += (Ae - he[$ * 2]) * pe.groundPin, he[$ * 2 + 1] += (Ee - he[$ * 2 + 1]) * pe.groundPin);
    }
  }
  function st(u, T, q = 0) {
    let Y = u[0], J = 1 / 0;
    for (const ce of u) {
      const he = Math.abs(ce.openness - T) + Math.abs((ce.smile ?? 0) - q) * 1.5;
      he < J && (Y = ce, J = he);
    }
    return Y;
  }
  function Yt(u, T = !0, q = 1) {
    const Y = { ...we.update(u), ...Qt };
    cheeks?.step(u);
    updateReviewTorso(Y, u);
    if (E) {
      const O = fe(Y.ambientRoll, -0.7, 0.7);
      b === null && (b = O), u > 0 && (b += (O - b) * (1 - Math.exp(-u / E.lagSeconds))), I = fe((b - O) * E.lagPixelsPerDegree, -E.maxLagPixels, E.maxLagPixels);
    }
    we.lipOpen !== null && (Y.mouthOpen = we.P.mouthOpen, Y.mouthForm = we.P.mouthForm);
    for (const O of ["angleX", "angleY", "angleZ"]) Y[O] = fe(Y[O], -30, 30);
    for (const O of ["bodyAngleX", "bodyAngleZ"]) Y[O] = fe(Y[O], -10, 10);
    Y.mouthOpen = fe(Y.mouthOpen, 0, 1);
    const J = $e ? $e.step(Y, u) : it, ce = { ...Y };
    if (at && u > 0 && q < 1)
      for (const O of ["angleX", "angleY", "angleZ", "bodyAngleX", "bodyAngleZ", "breath", "ambientRoll"])
        ce[O] = at[O] + (Y[O] - at[O]) * q;
    const he = dt.step(ce, u, Lt);
    if (T) n.secondary?.apply(he);
    if ((!at || u > 0) && T && (at = { ...Y }), !T) return;
    const xe = A ? fe(Y.ambientRoll, -0.7, 0.7) * Math.PI / 180 : 0, $ = [Math.cos(xe), Math.sin(xe)], ie = R.determined ? fe(Y.expressionDetermined, 0, 1) : 0, Ae = ie > 0 && ie < 1, Ee = We(Math.min(ie, 1 - ie) / 0.06);
    for (const O of c) {
      const le = O.layer.diagonal083;
      le.active = Ae, le.strength = Ee, O.layer.warp.texture = Ae ? le.field : O.layer.compositeGroup === "determined-face" ? l.backward : l.forward;
    }
    for (const O of te)
      O.name === "glasses-rim-right" && (O.layer.alpha = 1 - ie), Ue(O, Y, J, he, $);
    for (const O of m) O.layer.visible = !1;
    for (const O of a) O.layer.visible = !1;
    for (const O of d) {
      const le = O.layer.compositeGroup === "determined-face";
      O.layer.visible = !le || ie > 1e-4, O.layer.alpha = le ? ie : 1, O.layer.visible && Ue(O, Y, J, {}, $);
    }
    for (const O of g) {
      const le = O.layer.compositeGroup === "determined-face";
      O.layer.visible = Ae && (!le || ie > 1e-4), O.layer.alpha = le ? ie : 1, O.layer.separatedInkOpacity = Ee, O.layer.visible && Ue(O, Y, J, {}, $);
    }
    for (const O of x) O.layer.visible = !1;
    for (const O of W) O.layer.visible = !1;
    V && (V.layer.visible = !1);
    for (const O of M)
      O.layer.visible = ie > 1e-4, O.layer.alpha = ie, O.layer.visible && Ue(O, { ...Y, expressionSoftSmile: 0, expressionThoughtful: 0 }, J, {}, $);
    for (let O = 0; O < 2; O++) {
      const le = fe(O === 0 ? Y.eyeROpen : Y.eyeLOpen, 0, 1), Re = fe(O === 0 ? Y.eyeSmile : Y.eyeSmileL ?? Y.eyeSmile, 0, 1), Se = st(ee[O], le, Re), Ne = fe(Y.gazeX, -1, 1), Xe = fe(-Y.gazeY, -1, 1);
      let Pe = Se;
      if (Pe.layer.nativeGaze) {
        const Be = Pe.layer.nativeGaze;
        Be.offset = [Ne * Be.range[0], Xe * (Xe > 0 ? Be.rangeDown : Be.range[1])];
      } else
        Pe = ee[O].filter((Oe) => Oe.openness === Se.openness && (Oe.smile ?? 0) === Re).reduce((Oe, je) => Math.hypot((je.gazeX ?? 0) - Ne, (je.gazeY ?? 0) - Xe) < Math.hypot((Oe.gazeX ?? 0) - Ne, (Oe.gazeY ?? 0) - Xe) ? je : Oe, Se);
      if (Pe.layer.visible = !0, Pe.layer.alpha = 1, Ue(Pe, Y, J, {}, $), ie > 1e-4) {
        const Be = st(oe[O], le, 0), Oe = Be.layer.nativeGaze, je = fe(Math.hypot(Ne, Xe) / 0.2, 0, 1);
        Oe.reconstruction = je * je * (3 - 2 * je), Oe.offset = [Ne * Oe.range[0], Xe * (Xe > 0 ? Oe.rangeDown : Oe.range[1])], Be.layer.visible = !0, Be.layer.alpha = ie, Ue(Be, { ...Y, expressionSoftSmile: 0, expressionThoughtful: 0 }, J, {}, $);
      }
    }
    const pe = 0.06;
    Y.mouthForm < -0.42 - (Qe === "i" ? -pe : pe) ? Qe = "i" : Y.mouthForm > 0.42 + (Qe === "o" ? -pe : pe) ? Qe = "o" : Y.mouthForm > -0.36 && Y.mouthForm < 0.36 && (Qe = "a");
    const ye = Y.mouthOpen <= 1e-3 ? ve.map(([O, le]) => ({ frames: le, amount: fe(Y[O], 0, 1) })).filter((O) => O.frames.length && O.amount > 1e-3).sort((O, le) => le.amount - O.amount)[0] : null, ge = ye ? st(ye.frames, ye.amount) : st(H[Qe], Y.mouthOpen);
    const activeLip=articulated(), altLip=alternate(ie > 1e-4);
    if(activeLip){
      Ue(activeLip,Y,J,{},$);
      if(altLip){altLip.layer.alpha=ie; Ue(altLip,Y,J,{},$);}
      Y.mouthConfused=0;
    } else if (ge.layer.visible = !!ye || Y.mouthOpen > 1e-3, ge.layer.visible && Ue(ge, Y, J, {}, $), ie > 1e-4) {
      const O = Y.mouthOpen > 1e-3 ? null : [["grin", Y.mouthDeterminedGrin], ["daze", Y.mouthDeterminedDaze]].filter(([, Se]) => Se > 1e-3).sort((Se, Ne) => Ne[1] - Se[1])[0], le = O && D[O[0]].length ? D[O[0]] : D.a, Re = st(le, O ? O[1] : Y.mouthOpen);
      Re.layer.visible = !0, Re.layer.alpha = ie, Ue(Re, Y, J, {}, $);
      if (V && (ie < 1 || Y.mouthDeterminedThoughtful > 0)) {
        const thinking = fe(Y.mouthDeterminedThoughtful, 0, 1);
        const native = thinking > 0 ? (animateCheekMouth ? st(thoughtfulFrames, thinking) : thinkingMouth) : ge;
        V.layer.visible = true;
        V.layer.mouthTransition = { native, determined: Re, weight: ie * (1 - thinking) };
        Ue(V, Y, J, {}, $);
      }
    }
    if (portraitFace) {
      portraitFace.update(Y, patch => Ue(patch, Y, J, {}, $));
    }
    deformCheeks();
    z.draw({ eyes: [1, 0, 0, 0, 1, 0, 0, 0], mouthOpen: 0, mouthForm: 0, cheek: 0, showMesh: !1, originalAlpha: 0, joints: [] });
  }
  function tn(u) {
    gt || (Yt(Math.min(0.05, (u - en) / 1e3)), en = u, Dt = requestAnimationFrame(tn));
  }
  return n.manual || (Dt = requestAnimationFrame(tn)), {
    motions: [...Object.entries(kt).map(([u, T]) => ({ id: u, label: T.label, idle: !1 })), ...Object.entries(Ft).map(([u, T]) => ({ id: u, label: T.label, idle: !0 }))],
    setParameters(u) {
      Qt = { ...u };
    },
    setVoiceLevel(u) {
      we.setVoiceLevel(u);
    },
    setSpeaking(u) {
      we.setSpeaking(u);
    },
    setEmotion(u, T) {
      we.setEmotion(u, T);
    },
    setTalkGain(u) {
      we.talkGain = Math.max(0, Number(u) || 0);
    },
    play(u) {
      we.hasMotion(u) && we.playMotion(u);
    },
    speakKana(u, T) {
      we.speakKana(String(u ?? ""), T);
    },
    holdMouth(u) {
      we.holdMouth(u);
    },
    stopLipSync() {
      we.stopLipSync();
    },
    getLipSyncState() {
      return we.getLipSyncState();
    },
    setAutoIdle(u) {
      we.autoIdle = !!u;
    },
    setAutoMotion(u) {
      we.autoMotion = !!u;
    },
    setSwayGain(u) {
      Lt = fe(u, 0, 2), $e && ($e.gain = Lt);
    },
    getHairState() {
      return dt.snapshot();
    },
    getForelockState() {
      return { revision: R.forelock079?.revision ?? null, layers: d.map((u) => ({ name: u.layer.name, visible: u.layer.visible, alpha: u.layer.alpha, amount: u.layer.forelock.amount, accents: [...u.layer.forelock.accents], rect: [...u.mesh.rect], positions: Array.from(u.mesh.pos) })) };
    },
    getDiagonalState() {
      return { sources: c.map((u) => ({ name: u.name, active: u.layer.diagonal083.active })), brows: g.map((u) => ({ name: u.name, visible: u.layer.visible, alpha: u.layer.alpha, warp: u.layer.warp.amount })) };
    },
    cheekInteraction: cheeks && {
      ...cheeks,
      useThoughtfulFrames(active) { animateCheekMouth = active; },
      // Coordinates here use backing pixels, independent of CSS size and DPR.
      // pxOff excludes the semantic scene offset used in the vertex shader.
      toImage(x, y) {
        if (!z.pxOff || !(z.pxScale > 0)) return null;
        return [(x-z.pxOff[0])/z.pxScale - (z.sceneOffset?.[0] ?? 0),
          (y-z.pxOff[1])/z.pxScale - (z.sceneOffset?.[1] ?? 0)];
      },
      toBuffer(x, y) {
        if (!z.pxOff || !(z.pxScale > 0)) return null;
        return [(x+(z.sceneOffset?.[0] ?? 0))*z.pxScale + z.pxOff[0],
          (y+(z.sceneOffset?.[1] ?? 0))*z.pxScale + z.pxOff[1]];
      },
    },
    getMouthTransitionState(u = !1) {
      const T = V?.layer.mouthTransition, q = !!V?.layer.visible, Y = (J) => ({ rest: Array.from(J.mesh.rest), positions: Array.from(J.mesh.pos), triangles: Array.from(J.mesh.tris) });
      return {
        active: q,
        weight: T?.weight ?? null,
        native: T?.native.file ?? null,
        determined: T?.determined.file ?? null,
        opaqueLipCoverage: q,
        backingNativeLayers: a.filter((J) => J.layer.visible).length,
        backingDeterminedLayers: W.filter((J) => J.layer.visible).length,
        rect: V ? [...V.mesh.rect] : null,
        ...u && q ? { geometry: { registered: Y(V), native: Y(T.native), determined: Y(T.determined) } } : {}
      };
    },
    setView(u) {
      z.view = u;
    },
    onMotion(u) {
      return pt.add(u), () => pt.delete(u);
    },
    advance(u, T = 60) {
      if (!gt)
        if (!u) Yt(0);
        else {
          const q = Math.round(u * T);
          for (let Y = 0; Y < q; Y++) Yt(1 / T, Y === q - 1, (Y + 1) / q);
        }
    },
    destroy() {
      gt || (gt = !0, cancelAnimationFrame(Dt), pt.clear(), z.destroy());
    }
  };
}
const hn = ["ball", "low", "crease", "lash"], Ut = /* @__PURE__ */ new Map(), Pt = /* @__PURE__ */ new Map();
async function zt(o) {
  return Pt.has(o) || Pt.set(o, fetch(o).then((n) => {
    if (!n.ok) throw new Error(`failed to load ${o}`);
    return n.json();
  })), Pt.get(o);
}
function Ct(o) {
  if (Ut.has(o)) return Ut.get(o);
  const n = new Promise((e, i) => {
    const r = new Image();
    r.onload = () => e(r), r.onerror = () => i(new Error(`failed to load ${o}`)), r.src = o;
  });
  return Ut.set(o, n), n;
}
function Kt(o, n) {
  const e = document.createElement("canvas");
  e.width = o.width, e.height = o.height;
  const i = e.getContext("2d");
  i.drawImage(o, 0, 0);
  const r = i.getImageData(0, 0, e.width, e.height).data, h = new Uint8Array(e.width * e.height);
  for (let p = 0; p < h.length; p++) h[p] = r[p * 4 + n];
  return h;
}
const et = (o) => Kt(o, 3);
function Zn(o, n) {
  const [e, i] = o.t.pivot, r = o.dir, h = o.pts, p = (X, _, v) => {
    const N = Math.min(1, Math.max(0, (v - X) / (_ - X)));
    return N * N * (3 - 2 * N);
  }, S = Math.cos(o.phi[0]), L = Math.sin(o.phi[0]), Z = Math.cos(o.phi[1]), B = Math.sin(o.phi[1]), k = n.rest, P = n.pos;
  for (let X = 0; X < k.length; X += 2) {
    const _ = k[X] - e, v = k[X + 1] - i, N = _ * r[0] + v * r[1], z = h[0][0] + _ * S - v * L, R = h[0][1] + _ * L + v * S, w = _ - r[0] * o.L1, y = v - r[1] * o.L1, l = h[1][0] + w * Z - y * B, s = h[1][1] + w * B + y * Z, t = p(o.L1 * 0.55, o.L1 * 1.35, N);
    P[X] = z + (l - z) * t, P[X + 1] = R + (s - R) * t;
  }
}
async function Vn(o, n) {
  const e = n.rig, i = Sn(e), {
    IMG: r,
    EYES: h,
    baseWeights: p,
    deformBase: S,
    eyePartY: L,
    eyePartAlpha: Z,
    handWeights: B,
    handFrame: k,
    deformHand: P,
    TASSELS: X
  } = i, { Renderer: _, buildGrid: v } = gn(i), { Physics: N } = yn(i, e), { createSprites: z } = Tn(i, e), R = (n.assetsBase ?? "/miko-qipao/built/").replace(/\/?$/, "/"), w = (f, M) => {
    if (n.assets) {
      if (!n.assets[f]) throw new Error(`Missing project asset: ${f}`);
      return n.assets[f];
    }
    return `${R}${f}${M === void 0 ? "" : `?b=${M}`}`;
  }, y = await zt(w("layers.json"));
  if (y.semantic) return jn(o, n, i, n.portrait ? { ...y, semantic: n.portrait.layers(y.semantic) } : y, { asset: w, loadJson: zt, loadImage: Ct, alphaOf: et, channelOf: Kt });
  const l = ["base", ...e.hand ? ["hand"] : [], ...X.map((f) => f.name), ...[0, 1].flatMap((f) => hn.map((M) => `eye${f}_${M}`)), "hairmask"], s = Object.fromEntries(await Promise.all(l.map(async (f) => [f, await Ct(w(`${f}.png`, y.build))]))), t = Kt(s.hairmask, 0), c = (f, M) => t[Math.min(r.h - 1, Math.max(0, Math.round(M))) * r.w + Math.min(r.w - 1, Math.max(0, Math.round(f)))] / 255, g = new _(o, { padTop: n.padTop ?? e.view.padTop, padSide: n.padSide ?? e.view.padSide }), A = { base: [0, 0, r.w, r.h], ...y.layers }, E = v(A.base, e.mesh.baseCell, et(s.base), s.base.width, e.mesh.fine), b = [];
  for (let f = 0; f < E.rest.length / 2; f++) {
    const M = E.rest[f * 2], x = E.rest[f * 2 + 1];
    b.push(p(M, x, c(M, x)));
  }
  g.addLayer("base", s.base, E, { face: !0 });
  const I = [];
  h.forEach((f, M) => {
    for (const x of hn) {
      const W = `eye${M}_${x}`, D = v(A[W], x === "ball" ? e.mesh.eyeBallCell : e.mesh.eyeCell, et(s[W]), s[W].width), ee = [];
      for (let H = 0; H < D.rest.length / 2; H++) ee.push(p(D.rest[H * 2], D.rest[H * 2 + 1], 0));
      const oe = g.addLayer(W, s[W], D, { eyeBall: x === "ball" ? M : void 0 });
      I.push({ e: f, eye: M, part: x, mesh: D, W: ee, layer: oe });
    }
  });
  let C = null;
  try {
    {
      const f = await zt(w("sprites/sprites.json")), M = Object.fromEntries(await Promise.all(Object.keys(f.layers).map(async (x) => [x, await Ct(w(`sprites/${x}.png`, f.build))])));
      C = z(g, f, M, v, et);
    }
  } catch (f) {
    console.warn("eye / mouth sprites not loaded:", f);
  }
  const K = X.map((f) => {
    const M = v(A[f.name], e.mesh.tasselCell, et(s[f.name]), s[f.name].width);
    return g.addLayer(f.name, s[f.name], M);
  }), U = e.hand ? v(A.hand, e.mesh.handCell, et(s.hand), s.hand.width) : { rest: [], pos: [] }, G = [];
  for (let f = 0; f < U.rest.length / 2; f++) G.push(B(U.rest[f * 2], U.rest[f * 2 + 1]));
  e.hand && g.addLayer("hand", s.hand, U);
  const Q = new N(), j = new xn(e.view.gazeCenter ?? [e.head.cx, e.head.cy]), ue = /* @__PURE__ */ new Set();
  j.onMotion = (f) => {
    for (const M of ue) M(f);
  };
  let ae = {};
  const te = [0, 0];
  function se(f) {
    const M = { ...j.update(f), ...ae };
    j.lipOpen !== null && (M.mouthOpen = j.P.mouthOpen, M.mouthForm = j.P.mouthForm);
    const x = Q.step(M, f), W = E.pos, D = E.rest;
    for (let V = 0; V < b.length; V++)
      S(D[V * 2], D[V * 2 + 1], b[V], M, x, te), W[V * 2] = te[0], W[V * 2 + 1] = te[1];
    const ee = C?.update(M, x, f), oe = (V, Ye) => ee?.eyeOpen[Ye] ?? V;
    for (const V of I) {
      const Ye = oe(V.eye === 0 ? M.eyeROpen : M.eyeLOpen, V.eye), $e = V.eye === 0 ? M.eyeSmile : M.eyeSmileL ?? M.eyeSmile;
      V.layer.alpha = Z(V.part, Ye, $e);
      const ot = V.mesh.rest, mt = V.mesh.pos;
      for (let _e = 0; _e < V.W.length; _e++) {
        const it = ot[_e * 2], dt = ot[_e * 2 + 1];
        S(it, L(V.e, V.part, it, dt, Ye, $e), V.W[_e], M, x, te), mt[_e * 2] = te[0], mt[_e * 2 + 1] = te[1];
      }
    }
    if (ee) for (const V of I) ee.eyes[V.eye] && (V.layer.alpha = 0);
    const H = U.pos, re = U.rest, de = k(M);
    for (let V = 0; V < G.length; V++)
      P(re[V * 2], re[V * 2 + 1], G[V], M, de, te), H[V * 2] = te[0], H[V * 2 + 1] = te[1];
    Q.chains.forEach((V, Ye) => Zn(V, K[Ye].mesh));
    const ve = 7;
    g.draw({
      eyes: [
        oe(M.eyeROpen, 0),
        M.eyeSmile,
        M.gazeX * ve,
        -M.gazeY * ve * 0.6,
        oe(M.eyeLOpen, 1),
        M.eyeSmileL ?? M.eyeSmile,
        M.gazeX * ve * 0.85,
        -M.gazeY * ve * 0.6
      ],
      // A missing mouth drawing falls back even when eye sprites are installed.
      mouthOpen: ee?.mouthReady ? 0 : M.mouthOpen,
      mouthForm: M.mouthForm,
      cheek: M.blush,
      showMesh: !1,
      originalAlpha: 0,
      joints: []
    });
  }
  let ne = 0, m = performance.now(), a = !1;
  const d = (f) => {
    const M = Math.min(0.05, (f - m) / 1e3);
    m = f, se(M), ne = requestAnimationFrame(d);
  };
  return n.manual || (ne = requestAnimationFrame(d)), {
    motions: [
      ...Object.entries(kt).map(([f, M]) => ({ id: f, label: M.label, idle: !1 })),
      ...Object.entries(Ft).map(([f, M]) => ({ id: f, label: M.label, idle: !0 }))
    ],
    setParameters(f) {
      ae = { ...f };
    },
    /** 0..1 loudness of the voice being played (e.g. normalised RMS). */
    setVoiceLevel(f) {
      j.setVoiceLevel(f);
    },
    /** true while TTS audio is playing: idle motions pause and the head nods along. */
    setSpeaking(f) {
      j.setSpeaking(f);
    },
    /** AITuber OnAir emotion tag: happy / sad / angry / surprised / relaxed / neutral (or null). */
    setEmotion(f, M) {
      j.setEmotion(f, M);
    },
    /** How much the head moves with the voice while speaking (1 = default, calmer below). */
    setTalkGain(f) {
      j.talkGain = Math.max(0, Number(f) || 0);
    },
    /** Play a motion or idle motion by id (see `motions`). */
    play(f) {
      j.hasMotion(f) && j.playMotion(f);
    },
    /** Move the mouth through the vowels of kana text (no audio; for previews). */
    speakKana(f, M) {
      j.speakKana(String(f ?? ""), M);
    },
    holdMouth(f) {
      j.holdMouth(f);
    },
    stopLipSync() {
      j.stopLipSync();
    },
    getLipSyncState() {
      return j.getLipSyncState();
    },
    setAutoIdle(f) {
      j.autoIdle = !!f;
    },
    setAutoMotion(f) {
      j.autoMotion = !!f;
    },
    /** Hair / tassel sway multiplier (1 = default). */
    setSwayGain(f) {
      Q.gain = f;
    },
    /** Called with the motion id when a motion starts and with null when it ends. */
    onMotion(f) {
      return ue.add(f), () => ue.delete(f);
    },
    /** Advance the simulation by `sec` and draw (for tests / hidden tabs). */
    advance(f, M = 60) {
      if (!a)
        if (f === 0) se(0);
        else for (let x = 0; x < Math.round(f * M); x++) se(1 / M);
    },
    destroy() {
      a || (a = !0, cancelAnimationFrame(ne), ue.clear(), g.destroy());
    }
  };
}
async function qn(o, n) {
  const rig = _n(n.rig);
  return Vn(o, { ...n, rig: n.portrait ? n.portrait.rig(rig) : rig });
}
const tt = 1.32, wn = 9.6, Gt = 14.4, Kn = [
  [0.7, 0.45, 1.6],
  [0.45, 0.6, 1.2],
  [0.6, 0.6, 2],
  [0.6, 0.3, 1.6],
  [0.3, 0.45, 1.2],
  [0.45, 0.45, 2],
  [0.45, 0, 1.6],
  [0, 0.7, 1.2],
  [0.7, 0.7, 2]
], wt = [0, 0.15, 0.27, 0.65, 0.85, 1], Wt = [0, 0, 1, 1, 0, 0], An = (o) => o * o * (3 - 2 * o);
function Jn(o) {
  if (!Number.isFinite(o)) return 0.7;
  let n = (o % Gt + Gt) % Gt;
  for (const [e, i, r] of Kn) {
    if (n < r) return e + (i - e) * An(n / r);
    n -= r;
  }
  return 0.7;
}
function Qn(o) {
  if (!Number.isFinite(o) || o <= 0 || o >= tt) return 0;
  const n = o / tt, e = wt.findIndex((h) => n <= h), i = e - 1, r = An((n - wt[i]) / (wt[e] - wt[i]));
  return Wt[i] + (Wt[e] - Wt[i]) * r;
}
function eo(o) {
  if (!Number.isFinite(o) || o <= 0 || o >= wn) return 0;
  const n = o % 4.8;
  return (n < 3.5 ? Math.sin(Math.PI * n / 3.5) ** 0.5 : 0) * (0.08 + 0.5 * (0.5 + 0.5 * Math.sin(o * 16.7)));
}
const to = 5.8, no = 0.44, nt = 5.2, Rt = 1 / 120, At = {
  idle: { head: 1, breath: 1, sway: 1, rate: 1 },
  listening: { head: 0.72, breath: 0.9, sway: 0.48, rate: 0.94 },
  thinking: { head: 0.8, breath: 0.9, sway: 0.68, rate: 0.94 },
  speaking: { head: 0.82, breath: 1, sway: 0.72, rate: 1 },
  sleepy: { head: 0.52, breath: 0.82, sway: 0.64, rate: 0.76 }
}, Jt = (o) => Number.isFinite(o) ? o : 0, Ot = (o, n = 0, e = 1) => Math.max(n, Math.min(e, Jt(o))), lt = (o, n, e) => o + (n - o) * (1 - Math.exp(-Rt * e)), Mt = (o, n) => n === 0 && Math.abs(o) < 1e-4 ? 0 : o;
function oo(o) {
  const n = (Jt(o) % nt + nt) % nt, e = (i) => (1 - Math.cos(Math.PI * Ot(i))) / 2;
  return n < 2 ? e(n / 2) : 1 - e((n - 2) / 3.2);
}
function io() {
  let o = 0, n = 0, e = 0, i = 0, r = 0, h = 0, p = 0, S = { ...At.idle };
  function L() {
    return {
      headX: i * S.head,
      headY: r * S.head,
      swayDegrees: h === 0 ? 0 : no * h * Math.sin(e),
      breathAmount: oo(o) * p * S.breath,
      time: o,
      phase: e,
      breathPhase: (o % nt + nt) % nt,
      swayGain: h,
      breathGain: p,
      headAim: { x: i, y: r },
      profile: { ...S }
    };
  }
  function Z() {
    return o = n = e = i = r = h = p = 0, S = { ...At.idle }, L();
  }
  function B(k, P) {
    const X = Math.max(0, Jt(k));
    if (X === 0) return L();
    o += X, n += X;
    const _ = Math.floor((n + 1e-10) / Rt);
    n = Math.max(0, n - _ * Rt);
    const v = At[P.mode] ?? At.idle, N = P.headEnabled ? Ot(P.pointerX, -1, 1) : 0, z = P.headEnabled ? Ot(P.pointerY, -1, 1) : 0, R = P.idleEnabled && P.swayEnabled, w = P.idleEnabled && P.breathEnabled ? 1 : 0;
    for (let y = 0; y < _; y++) {
      i = Mt(lt(i, N, 2.8 * 1.3), N), r = Mt(lt(r, z, 2.2 * 1.3), z);
      for (const s of Object.keys(S))
        S[s] = lt(S[s], v[s], 3);
      const l = R ? S.sway * (1 - 0.42 * Ot(P.engaged)) : 0;
      h = Mt(lt(h, l, 3.5), l), p = Mt(lt(p, w, 3.5), w), e = (e + Rt * S.rate * 2 * Math.PI / to) % (2 * Math.PI);
    }
    return L();
  }
  return { update: B, reset: Z, snapshot: L };
}
const ao = 600, so = 2e3, ro = 3e3, lo = 1320, uo = 3e3, co = 8e3, fn = Object.freeze([3e4, 45e3, 6e4]), ho = 12e3, fo = 12e3, mn = 3e5, mo = 2e3, Ze = () => ({ mode: "neutral", expression: "neutral", mouthOverride: null, until: 0 });
class Ht {
  _now;
  _random;
  _onChange;
  _base;
  _winkUntil;
  _side;
  _actionId;
  _burstStart;
  _lastClickAt;
  _lastMouseAt;
  _lastTickAt;
  _hoverInside;
  _lastHoverAt;
  _busy;
  _nextAutoAt;
  _disposed;
  _lastEmitted;
  constructor({ now: n, random: e, onChange: i = () => {
  } }) {
    this._now = n, this._random = e, this._onChange = i;
    const r = n();
    this._base = Ze(), this._winkUntil = 0, this._side = "left", this._actionId = 0, this._burstStart = null, this._lastClickAt = null, this._lastMouseAt = r, this._lastTickAt = r, this._hoverInside = !1, this._lastHoverAt = null, this._busy = { dragging: !1, listening: !1, speaking: !1, thinking: !1, hidden: !1, preview: !1 }, this._nextAutoAt = r + this._delay(), this._disposed = !1, this._lastEmitted = JSON.stringify(this.getState());
  }
  getState() {
    return {
      expression: this._base.expression,
      action: this._winkUntil ? "wink" : null,
      side: this._side,
      actionId: this._actionId,
      mouthOverride: this._base.mouthOverride,
      mode: this._base.mode,
      expressionUntil: this._base.until,
      actionUntil: this._winkUntil
    };
  }
  tick() {
    if (this._disposed) return this.getState();
    const n = this._now(), e = n - this._lastTickAt > mo || n < this._lastTickAt;
    this._lastTickAt = n, e && (this._nextAutoAt = null, this._clearClicks(), this._clearHover());
    const i = this._expire(n);
    return this._reconcile(n, !e, i), this._emit();
  }
  click() {
    if (this._disposed || this._busy.dragging || this._busy.hidden) return this.getState();
    const n = this._now();
    return this._expire(n), this._lastMouseAt = n, (this._base.mode === "sleepy" || this._base.mode === "hover-smile") && (this._base = Ze()), this._nextAutoAt = null, (this._lastClickAt === null || n - this._lastClickAt > ao || n < this._lastClickAt) && (this._burstStart = n), this._lastClickAt = n, this._base.mode === "click-smile" || n - (this._burstStart ?? n) >= so ? (this._winkUntil = 0, this._base = { mode: "click-smile", expression: "smile", mouthOverride: null, until: n + ro }) : this._winkUntil || (this._winkUntil = n + lo, this._side = this._sample() < 0.5 ? "left" : "right", this._actionId += 1), this._emit();
  }
  // The host reports hits on visible artwork, not the transparent window bounds.
  // Busy/click-blocked entries are consumed. A scheduled mouth gets its full
  // turn, then checks the current hover position once at its natural expiry.
  hover(n) {
    if (this._disposed) return this.getState();
    const e = this._now(), i = this._expire(e), r = !!n && !this._busy.hidden, h = r && !this._hoverInside;
    return this._hoverInside = r, h && this._tryHover(e), this._reconcile(e, !1, i), this._emit();
  }
  // Dragging, wheel input and cancelled pointers break a click sequence, but do
  // not interrupt an already playing eye animation or its remaining deadline.
  cancelClicks() {
    if (this._disposed) return this.getState();
    const n = this._now();
    this._clearClicks(), this._nextAutoAt = null;
    const e = this._expire(n);
    return this._reconcile(n, !1, e), this._emit();
  }
  setBusy(n = {}) {
    if (this._disposed) return this.getState();
    const e = this._now(), i = this._blocked(), r = this._expire(e);
    for (const h of Object.keys(this._busy)) {
      if (!(h in n)) continue;
      const p = !!n[h];
      h === "dragging" && p && !this._busy.dragging && this._clearClicks(), this._busy[h] = p;
    }
    return this._busy.hidden && this._clearHover(), this._blocked() && this._base.mode === "hover-smile" && (this._base = Ze()), (this._busy.listening || this._busy.thinking || this._busy.speaking) && this._base.mode === "sleepy" && (this._base = Ze()), (i || this._blocked()) && (this._nextAutoAt = null), this._reconcile(e, !1, r), this._emit();
  }
  mouseActivity() {
    return this.setMouseIdle(0);
  }
  // Supply system-wide mouse-only idle time. Keyboard input is intentionally
  // irrelevant. Repeated polling does not reset random idle expression timers.
  setMouseIdle(n) {
    if (this._disposed || !Number.isFinite(n)) return this.getState();
    const e = this._now(), i = Math.max(0, n);
    this._lastMouseAt = e - i;
    const r = this._expire(e);
    return i < mn && this._base.mode === "sleepy" && (this._base = Ze(), this._nextAutoAt = null), this._reconcile(e, !1, r), this._emit();
  }
  dispose() {
    this._disposed = !0, this._onChange = () => {
    };
  }
  _clearClicks() {
    this._burstStart = null, this._lastClickAt = null;
  }
  _clearHover() {
    this._hoverInside = !1, this._base.mode === "hover-smile" && (this._base = Ze());
  }
  _sample() {
    const n = this._random();
    return Number.isFinite(n) ? Math.max(0, Math.min(1 - Number.EPSILON, n)) : 0;
  }
  _delay() {
    return fn[Math.floor(this._sample() * fn.length)];
  }
  _blocked() {
    return Object.values(this._busy).some(Boolean);
  }
  _expire(n) {
    if (this._winkUntil && n >= this._winkUntil && (this._winkUntil = 0), !this._base.until || n < this._base.until) return !1;
    const e = this._base.mode === "auto-grin" || this._base.mode === "daze";
    return this._base = Ze(), e;
  }
  _tryHover(n) {
    const e = this._lastHoverAt === null || n - this._lastHoverAt >= co;
    !this._hoverInside || !e || this._blocked() || this._winkUntil || this._base.mode !== "neutral" || (this._base = { mode: "hover-smile", expression: "softSmile", mouthOverride: null, until: n + uo }, this._lastHoverAt = n, this._nextAutoAt = null);
  }
  _reconcile(n, e, i = !1) {
    if (i && this._tryHover(n), !(this._winkUntil || this._base.mode !== "neutral") && !this._blocked() && n - this._lastMouseAt >= mn && (this._base = { mode: "sleepy", expression: "sleepy", mouthOverride: null, until: 0 }), this._blocked() || this._winkUntil || this._base.mode !== "neutral") {
      this._nextAutoAt = null;
      return;
    }
    this._nextAutoAt === null ? this._nextAutoAt = n + this._delay() : e && n >= this._nextAutoAt && (this._base = this._sample() < 0.5 ? { mode: "auto-grin", expression: "neutral", mouthOverride: "smileReference", until: n + ho } : { mode: "daze", expression: "neutral", mouthOverride: "round", until: n + fo }, this._nextAutoAt = null);
  }
  _emit() {
    const n = this.getState(), e = JSON.stringify(n);
    return e !== this._lastEmitted && (this._lastEmitted = e, this._onChange(n)), n;
  }
}
const qe = (o, n = -1, e = 1) => Math.max(n, Math.min(e, o)), ht = (o, n = 0) => Number.isFinite(o) ? o : n, $t = (o, n = 0) => qe(ht(o, n), -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER), po = (o) => {
  const n = qe(o, 0, 1);
  return n * n * n * (10 + n * (-15 + 6 * n));
}, Et = Object.freeze({
  idle: { gain: 1, x: 0, y: 0, rate: 5, hold: 1 },
  listening: { gain: 1, x: 0, y: 0, rate: 5.6, hold: 1.3 },
  thinking: { gain: 0.24, x: -0.055, y: -0.075, rate: 3.5, hold: 1 },
  speaking: { gain: 0.34, x: 0, y: -0.015, rate: 4.2, hold: 1 },
  sleepy: { gain: 0.18, x: 0, y: 0.11, rate: 2.8, hold: 1 }
});
function go({ seed: o = 1296519729 } = {}) {
  const n = ht(o, 1296519729) >>> 0 || 1296519729;
  let e, i, r, h, p, S, L, Z, B, k, P, X, _, v, N, z, R, w, y;
  function l() {
    return e ^= e << 13, e ^= e >>> 17, e ^= e << 5, (e >>> 0) / 4294967296;
  }
  function s() {
    return y = {
      x: qe(L.x * Z.gain + Z.x),
      y: qe(L.y * Z.gain + Z.y),
      engaged: qe(L.engaged, 0, 1),
      phase: w,
      holdSeconds: z,
      returnSeconds: R
    }, { ...y };
  }
  function t(C = 0) {
    return e = n, i = $t(C), r = 0, h = !1, p = !1, S = "idle", L = { x: 0, y: 0, engaged: 0 }, Z = { ...Et.idle }, B = { x: 0, y: 0 }, k = -1 / 0, P = !1, X = !1, _ = 0, v = { ...L }, N = z = 2.7, R = 2.2, w = "idle", s();
  }
  function c(C) {
    const K = $t(C, i);
    return K < i && t(K), r + Math.max(0, K - i);
  }
  function g() {
    N = 2 + l() * 1.4, z = N * Et[S].hold, R = 1.8 + l() * 0.8;
  }
  function A(C, K, U) {
    if (h || p) return;
    const G = c(U);
    (!P || X || G - k >= z) && g(), B = { x: qe(ht(C)), y: qe(ht(K)) }, k = G, P = !0, X = !1;
  }
  function E(C) {
    X = !0, _ = C, v = { ...L }, P = !1;
  }
  function b(C) {
    if (h || p) return;
    const K = c(C);
    P && !X && E(K);
  }
  function I(C, K, { mode: U = "idle", demo: G = !1, freeze: Q = !1 } = {}) {
    const j = $t(C, i);
    if (Q)
      return h = !0, i = j, { ...y };
    const ue = h;
    j < i && t(j);
    const ae = ue ? 0 : Math.max(0, j - i);
    r += ae, i = j, h = !1;
    const te = Math.min(0.05, ae, Math.max(0, ht(K)));
    U = typeof U == "string" && Object.hasOwn(Et, U) ? U : "idle";
    const se = Et[U];
    S !== U && P && !X && (z = Math.max(z, N * se.hold)), S = U;
    const ne = 1 - Math.exp(-2.8 * te);
    for (const m of ["gain", "x", "y", "rate"]) Z[m] += (se[m] - Z[m]) * ne;
    if (G && !p && (P = !1, X = !1), !G && p && E(r), p = !!G, p) {
      w = "demo";
      const m = 1 - Math.exp(-Z.rate * te);
      L.x += (0.7 * Math.sin(r * 0.47) - L.x) * m, L.y += (0.8 * Math.sin(r * 0.38 + 0.4) - L.y) * m, L.engaged += (0 - L.engaged) * m;
    } else if (P && !X && r - k >= z && E(k + z), X) {
      const m = 1 - po((r - _) / R);
      L.x = v.x * m, L.y = v.y * m, L.engaged = v.engaged * m, w = "return", m === 0 && (X = !1, w = "idle");
    } else if (P) {
      w = "hold";
      const m = 1 - Math.exp(-Z.rate * te);
      L.x += (B.x - L.x) * m, L.y += (B.y - L.y) * m, L.engaged += (1 - L.engaged) * m;
    } else
      w = "idle", L = { x: 0, y: 0, engaged: 0 };
    return s();
  }
  return t(), { point: A, leave: b, update: I, reset: t, snapshot: () => ({ ...y }) };
}
const yo = 461.538 / 1.15, dn = yo / 1e3, _t = [0, 0.38, 0.7, 1], jt = [1, 1.0066, 0.9978, 1], Zt = [1, 0.989, 1.0033, 1];
function bo(o) {
  let n = 0, e = 1;
  for (let r = 0; r < 18; r++) {
    const h = (n + e) / 2, p = 1 - h;
    3 * p * p * h * 0.42 + 3 * p * h * h * 0.58 + h * h * h < o ? n = h : e = h;
  }
  const i = (n + e) / 2;
  return 3 * (1 - i) * i * i + i * i * i;
}
function pn(o) {
  const n = Number.isFinite(o) ? Math.max(0, Math.min(1, o)) : 0;
  let e = 1;
  for (; n > _t[e] && e < 3; ) e++;
  const i = bo(Math.max(0, Math.min(1, (n - _t[e - 1]) / (_t[e] - _t[e - 1]))));
  return { scaleX: jt[e - 1] + (jt[e] - jt[e - 1]) * i, scaleY: Zt[e - 1] + (Zt[e] - Zt[e - 1]) * i };
}
function xo() {
  let o = 0, n = 0, e = !1, i = 0, r = null, h = { active: !1, progress: 0, scaleX: 1, scaleY: 1, sequence: i };
  const p = () => ({ ...h });
  function S(B = o) {
    return o = Number.isFinite(B) ? B : o, n = 0, r = null, e = !1, h = { active: !1, progress: 0, scaleX: 1, scaleY: 1, sequence: i }, p();
  }
  function L(B, { enabled: k = !0, freeze: P = !1 } = {}) {
    const X = Number.isFinite(B) ? B : o;
    if (!k) return S(X);
    if (P)
      return o = X, e = !0, p();
    if (X < o) return S(X);
    n += e ? 0 : X - o, o = X, e = !1, r !== null && n - r >= dn && (r = null);
    const _ = r === null ? 0 : Math.max(0, Math.min(1, (n - r) / dn)), v = r === null ? { scaleX: 1, scaleY: 1 } : pn(_);
    return h = { active: r !== null, progress: _, ...v, sequence: i }, p();
  }
  function Z(B) {
    return e || (L(B), r !== null) || (r = n, i++, h = { active: !0, progress: 0, ...pn(0), sequence: i }), p();
  }
  return { trigger: Z, update: L, reset: S, snapshot: p };
}
const Vt = { follow: !0, headFollow: !0, gazeFollow: !0, idle: !0, sway: !0, breath: !0, hair: !0, natural: !0, tap: !0 }, Ve = {
  angleX: 0,
  angleY: 0,
  angleZ: 0,
  bodyAngleX: 0,
  bodyAngleZ: 0,
  breath: 0,
  ambientRoll: 0,
  eyeLOpen: 1,
  eyeROpen: 1,
  eyeSmile: 0,
  eyeSmileL: 0,
  gazeX: 0,
  gazeY: 0,
  browY: 0,
  browAngle: 0,
  mouthOpen: 0,
  mouthForm: 0,
  mouthSmile: 0,
  mouthSleepy: 0,
  mouthDaze: 0,
  mouthSoftSmile: 0,
  mouthThoughtful: 0,
  mouthDeterminedGrin: 0,
  mouthDeterminedDaze: 0,
  mouthDeterminedThoughtful: 0,
  expressionSoftSmile: 0,
  expressionThoughtful: 0,
  expressionDetermined: 0,
  blush: 0,
  armAngle: 0,
  handAngle: 0,
  fingerTap: 0,
  hairWind: 1,
  tapScaleX: 1,
  tapScaleY: 1
}, ut = {
  natural: {},
  daze: { mouthDaze: 1 },
  // Approved v22 eye geometry already includes the .92/.88 resting aperture.
  // Keep controller openness at one; multiplying it again would narrow it twice.
  determined: { expressionDetermined: 1 },
  softSmile: { eyeLOpen: 0.94, eyeROpen: 0.94, eyeSmile: 0.22, eyeSmileL: 0.22, mouthSoftSmile: 1, expressionSoftSmile: 1 },
  smile: { mouthSmile: 1 },
  happy: { eyeLOpen: 0, eyeROpen: 0, eyeSmile: 1, eyeSmileL: 1, mouthSmile: 1 },
  // Engine side R is the viewer's left, matching the SVG controller.
  thoughtful: { eyeROpen: 0.9, eyeLOpen: 0.95, mouthThoughtful: 1, expressionThoughtful: 1 },
  sleepy: { eyeLOpen: 0.7, eyeROpen: 0.7, mouthSleepy: 1 },
  surprised: { eyeLOpen: 1.06, eyeROpen: 1.06, browY: 0.18, mouthOpen: 0.72, mouthForm: 0.9 }
}, He = (o, n = 0, e = 1) => Math.max(n, Math.min(e, Number.isFinite(o) ? o : 0)), Me = (o) => {
  const n = He(o);
  return n * n * (3 - 2 * n);
}, ft = ["mouthSmile", "mouthSleepy", "mouthDaze", "mouthSoftSmile", "mouthThoughtful", "mouthDeterminedGrin", "mouthDeterminedDaze", "mouthDeterminedThoughtful"], vo = 0.42, St = (o) => ft.reduce((n, e) => (o[e] ?? 0) > Math.max(1e-3, n ? o[n] : 0) ? e : n, null), wo = [
  ["angleX", 1.8 / 1.45],
  ["angleY", 1],
  ["angleZ", 1.8 / 1.45],
  ["bodyAngleX", 1.25],
  ["bodyAngleZ", 1.25],
  ["ambientRoll", 1.25],
  ["breath", 1.1],
  ["gazeX", 1],
  ["gazeY", 1],
  ["hairWind", 1]
];
function Ao({ random: o = Math.random, halfBody = false } = {}) {
  // The half portrait adds a dedicated material bank. Do not register the
  // expression in the full-length model or mutate the shared pose table.
  const expressions = halfBody ? { ...ut, confused: {} } : ut;
  let n = { ...Vt }, e = 0, i = !1, r = !1, h = !1, p = 100, S = "natural", L = "natural", Z = 0, B = { ...Ve }, k = { ...Ve }, P = null, X = null, _ = null, v = null, N = null, z = null, R = "left", w = null, y = { x: 0, y: 0 }, l = { x: 0, y: 0 }, s = "idle", t = !1, c = { active: !1, level: 0, form: 0, sampledAt: -1 / 0 }, g = 0, A = !1;
  const E = io(), b = go(), I = xo();
  let C = new Ht({ now: () => e * 1e3, random: o });
  const K = () => c.active || N !== null, U = () => C.setBusy({ hidden: r, dragging: t, listening: s === "listening", thinking: s === "thinking", speaking: K(), preview: !n.natural || !n.idle || i }), G = (expression) => {
    const pose = expressions[expression];
    if (expression !== "determined") return pose;
    if (X) return { ...pose, [X === "grin" ? "mouthDeterminedGrin" : "mouthDeterminedDaze"]: 1 };
    return s === "thinking" ? { ...pose, mouthDeterminedThoughtful: 1 } : pose;
  }, Q = (a) => {
    if (!a) return 0;
    const d = w && !K() ? Me((e - w.start - 0.1) / 0.18) : 1;
    return d > 0 ? k[a] / d : 0;
  };
  let savedSleepPhase = null;
  let resumedSleepPhase = null;
  function sleepPhaseAt(elapsed) {
    return resumedSleepPhase === null ? elapsed : resumedSleepPhase + Math.max(0, elapsed - vo);
  }
  function j(a, d = !1) {
    if (a === S && !d) return;
    const elapsed = e - Z;
    const animated = !d && n.idle && !r && !i;
    const returning = animated && S === "happy" && a === "sleepy" && elapsed <= 0.65 + 1e-9;
    const interrupted = animated && S === "sleepy" && a === "happy" ? sleepPhaseAt(elapsed) : null;
    resumedSleepPhase = returning ? savedSleepPhase : null;
    savedSleepPhase = interrupted;
    const F = a === "determined" ? 1 : 0;
    d ? P = null : (P?.to ?? B.expressionDetermined) !== F && (P = { from: B.expressionDetermined, to: F, start: e });
    for (const x of ["eyeLOpen", "eyeROpen", "eyeSmile", "eyeSmileL"]) B[x] = k[x];
    const f = St(k), M = (f === "mouthDeterminedGrin" || f === "mouthDeterminedDaze") && a !== "determined" && (expressions[a].mouthOpen ?? 0) > 0;
    (M || v?.openingAfterDetermined) && (B.mouthOpen = k.mouthOpen, B.mouthForm = k.mouthForm), S = a, Z = e, v = d ? null : { from: f, amount: Q(f), to: St(G(a)), start: e, openingAfterDetermined: M }, _ = a === "sleepy" ? { left: k.eyeLOpen, right: k.eyeROpen, duration: d ? 0 : 0.42 } : null, d && (B = { ...Ve, ...G(a) });
  }
  function ue(a) {
    for (const W of ft) a[W] = G(S)[W] ?? 0;
    if (!v) return;
    const { from: d, amount: F, to: f, start: M } = v, x = He((e - M) / 0.28);
    for (const W of ft) a[W] = 0;
    d === f && f ? a[f] = F + (1 - F) * Me(x) : d && f ? (a[d] = F * (1 - Me(x * 2)), a[f] = Me(x * 2 - 1)) : d && v.openingAfterDetermined ? (a[d] = F * (1 - Me(x * 2)), a.mouthOpen *= Me(x * 2 - 1)) : d ? a[d] = F * (1 - Me(x)) : f && (a[f] = Me(x)), x === 1 && (v = null);
  }
  function ae() {
    U();
    const a = C.tick();
    if (!n.natural && (L === "determined" || (halfBody && L === "confused"))) j(L);
    else if (s === "thinking") j("thoughtful");
    else if (s === "listening") j("natural");
    else if (n.natural && n.idle) {
      const d = a.expression === "smile" ? "happy" : a.expression === "neutral" ? a.mouthOverride === "round" ? "daze" : a.mouthOverride === "smileReference" ? "smile" : "natural" : a.expression;
      j(d), a.action === "wink" && a.actionId !== g && (g = a.actionId, R = a.side, z = e - Math.max(0, tt - (a.actionUntil / 1e3 - e)));
    } else j(L);
  }
  function te(a) {
    ae();
    const d = { ...Ve, ...expressions[S] }, F = a === 0 ? 0 : 1 - Math.exp(-a * 9);
    for (const H in Ve) H !== "expressionDetermined" && (B[H] += (d[H] - B[H]) * F);
    if (P) {
      const H = He((e - P.start) / vo);
      B.expressionDetermined = P.from + (P.to - P.from) * Me(H), H === 1 && (P = null);
    }
    const f = K() ? "speaking" : s !== "idle" ? s : S === "sleepy" ? "sleepy" : "idle", M = b.update(e, a, { mode: f }), x = n.natural && n.idle ? M : { x: y.x, y: y.y, engaged: Math.min(1, Math.hypot(y.x, y.y)) }, W = n.follow && n.gazeFollow;
    l.x += ((W ? x.x : 0) - l.x) * (1 - Math.exp(-a * 12)), l.y += ((W ? x.y : 0) - l.y) * (1 - Math.exp(-a * 12));
    const D = { ...B };
    ue(D);
    const ee = E.update(a, {
      pointerX: n.follow ? x.x : 0,
      pointerY: n.follow ? x.y : 0,
      headEnabled: n.headFollow,
      idleEnabled: n.idle,
      swayEnabled: n.sway,
      breathEnabled: n.breath,
      mode: f,
      engaged: n.follow ? x.engaged : 0
    });
    if (D.hairWind = n.idle ? 0.35 : 0, D.gazeX = l.x * 0.9, D.gazeY = l.y * (l.y < 0 ? 1 : 0.8), D.angleX = ee.headX * 7, D.angleY = ee.headY * 4, D.angleZ = 0, D.ambientRoll = ee.swayDegrees, D.bodyAngleZ = D.bodyAngleX = 0, D.breath = ee.breathAmount, S === "sleepy") {
      const H = n.idle ? Jn(sleepPhaseAt(e - Z)) : 0.7, re = _?.duration ? Me((e - Z) / _.duration) : 1;
      D.eyeLOpen = H * re + (_?.left ?? H) * (1 - re), D.eyeROpen = H * re + (_?.right ?? H) * (1 - re), D.eyeSmile = D.eyeSmileL = 0, re === 1 && (_ = null);
    }
    if (autoBlink && n.idle && S !== "sleepy" && S !== "happy") {
      const H = e % 5.9 - 4.75;
      if (z === null && H >= 0 && H < 0.34) {
        const re = H < 0.11 ? Me(H / 0.11) : 1 - Me((H - 0.11) / 0.23);
        D.eyeLOpen *= 1 - re, D.eyeROpen *= 1 - re;
      }
    }
    if (z !== null) {
      const H = e - z;
      if (H < tt + 0.36) {
        const re = Me((H - tt) / 0.36), de = R === "left" ? "eyeROpen" : "eyeLOpen", ve = R === "left" ? "eyeLOpen" : "eyeROpen";
        D[de] = (1 - Qn(H)) * (1 - re) + D[de] * re, D[ve] = 1 - re + D[ve] * re, H < tt && (D[R === "left" ? "eyeSmile" : "eyeSmileL"] = S === "determined" ? 0 : 1);
      } else z = null;
    }
    if (N !== null && e - N >= wn && (N = null, w = { start: e, open: 0 }), c.active || N !== null) {
      for (const H of ft) D[H] = 0;
      D.mouthOpen = c.active ? e - c.sampledAt <= 0.25 ? c.level : 0 : eo(e - N), D.mouthForm = c.active ? c.form : 0;
    }
    if (w && !K()) {
      D.mouthOpen = w.open * (1 - Me((e - w.start) / 0.1)), D.mouthForm = 0;
      for (const H of ft) D[H] *= Me((e - w.start - 0.1) / 0.18);
      e - w.start >= 0.28 && (w = null);
    }
    const oe = I.update(e, { enabled: n.tap && p > 0 });
    if (D.tapScaleX = oe.scaleX, D.tapScaleY = oe.scaleY, p !== 100) {
      const H = p / 100;
      for (const [de, ve] of wo) D[de] = H === 0 ? 0 : D[de] * Math.min(H, ve);
      const re = Math.min(1, H);
      D.tapScaleX = 1 + (D.tapScaleX - 1) * re, D.tapScaleY = 1 + (D.tapScaleY - 1) * re;
    }
    return (i && A || r) && (D.mouthOpen = 0), k = D;
  }
  function se() {
    w = { start: e, open: k.mouthOpen }, c = { active: !1, level: 0, form: 0, sampledAt: -1 / 0 }, N = null;
  }
  function ne() {
    savedSleepPhase = resumedSleepPhase = null;
    return C.dispose(), e = 0, n = { ...Vt }, p = 100, S = L = "natural", Z = 0, B = { ...Ve }, k = { ...Ve }, _ = v = w = null, P = null, X = null, N = z = null, R = "left", y = { x: 0, y: 0 }, l = { x: 0, y: 0 }, s = "idle", t = r = i = A = !1, g = 0, c = { active: !1, level: 0, form: 0, sampledAt: -1 / 0 }, E.reset(), b.reset(), I.reset(), C = new Ht({ now: () => e * 1e3, random: o }), { ...k };
  }
  function m(a, { force: d = !1 } = {}) {
    if (h || r || i && !d) return { ...k };
    const F = Math.max(0, Number.isFinite(a) ? a : 0), f = Math.max(1, Math.ceil(Math.min(F, 0.1) * 120));
    for (let M = 0; M < f; M++) {
      const x = Math.min(F, 0.1) / f;
      e += x, te(x);
    }
    return { ...k };
  }
  return {
    advance: m,
    reset: ne,
    setExpression(a, { immediate: d = i } = {}) {
      const F = a === "grin" ? "smile" : a;
      if (!(F in expressions)) throw new Error(`Unknown expression: ${a}`);
      return n.natural = !1, L = F, z = null, j(F, d), U(), te(0);
    },
    setMouthOverride(a) {
      if (a !== null && a !== "grin" && a !== "daze") throw new Error(`Unknown determined mouth: ${a}`);
      if (X === a) return te(0);
      const d = St(k);
      return X = a, S === "determined" && (v = {
        from: d,
        amount: Q(d),
        to: St(G(S)),
        start: e
      }), te(0);
    },
    setOptions(a) {
      if (a.idle === false) savedSleepPhase = null;
      for (const d of Object.keys(Vt)) typeof a[d] == "boolean" && (n[d] = a[d]);
      return a.natural === !0 && (L = "natural", C.dispose(), C = new Ht({ now: () => e * 1e3, random: o }), g = 0), (!n.follow || !n.gazeFollow) && i && (l = { x: 0, y: 0 }), U(), te(0);
    },
    setMotionStrength(a) {
      return p = Number.isFinite(a) ? Math.round(He(a, 0, 160)) : 100, te(0);
    },
    point(a, d) {
      !r && !h && (y = { x: He(a, -1, 1), y: He(d, -1, 1) }, b.point(y.x, y.y, e), C.mouseActivity());
    },
    leave() {
      y = { x: 0, y: 0 }, b.leave(e), C.hover(!1);
    },
    hover(a) {
      r || (U(), C.hover(a));
    },
    mouseActivity() {
      r || C.mouseActivity();
    },
    setMouseIdle(a) {
      r || C.setMouseIdle(a);
    },
    setDragging(a) {
      t = a, a && C.cancelClicks(), U();
    },
    pet() {
      r || h || i || t || (n.tap && p > 0 && I.trigger(e), n.natural && n.idle && (U(), C.click()));
    },
    playWink(a) {
      savedSleepPhase = null;
      r || h || (R = a, z = e);
    },
    playSpeechDemo() {
      r || h || c.active || (N = e, w = null, U());
    },
    stopSpeechDemo() {
      N !== null && (N = null, w = { start: e, open: k.mouthOpen });
    },
    setSpeech({ active: a, level: d = 0, form: F = 0 }) {
      r || h || (a ? (N = null, w = null, c = { active: !0, level: He(d), form: He(F, -1, 1), sampledAt: e }) : se(), U());
    },
    setPresence(a) {
      if (s !== a && S === "determined" && !X && (s === "thinking" || a === "thinking")) {
        const from = St(k);
        s = a;
        v = { from, amount: Q(from), to: St(G(S)), start: e };
      } else s = a;
      U();
    },
    setPaused(a, { preserveTransient: d = !1 } = {}) {
      if (a) savedSleepPhase = null;
      i = a, a && !d && (se(), w = null, B.mouthOpen = 0, k.mouthOpen = 0, A = !0), a || (A = !1), d || U();
    },
    setHidden(a) {
      if (a) savedSleepPhase = null;
      a !== r && (r = a, a && (se(), w = null, z = null, y = { x: 0, y: 0 }, b.leave(e), I.reset(e), k.mouthOpen = 0), U());
    },
    snapshot() {
      return {
        elapsed: e,
        paused: i,
        hidden: r,
        expression: S,
        manualExpression: L,
        mouthOverride: X,
        determinedTransition: P ? { ...P } : null,
        options: { ...n },
        motionStrength: p,
        talking: K(),
        speechSource: c.active ? "host-audio" : N !== null ? "silent-preview" : null,
        winking: z !== null,
        winkSide: R,
        parameters: { ...k },
        ambient: E.snapshot(),
        attention: b.snapshot(),
        behavior: C.getState(),
        tap: I.snapshot(),
        presence: s
      };
    },
    dispose() {
      h = !0, C.dispose();
    }
  };
}
async function Mo(o, n) {
  const secondary = createPortraitSprings();
  const e = await qn(o, { ...n, manual: !0, secondary });
  e.setAutoIdle(!1), e.setAutoMotion(!1), e.setTalkGain(0), e.stopLipSync();
  const i = Ao({ halfBody: Boolean(n.portrait) });
  let r = !1;
  function h(p = 0) {
    if (r) return i.snapshot();
    const S = i.snapshot(), L = i.advance(p);
    const dt = S.paused || S.hidden ? 0 : Math.max(0, Math.min(0.1, Number.isFinite(p) ? p : 0));
    const pose = n.portrait ? n.portrait.pose(L, S, dt) : L;
    e.setSwayGain(S.options.hair ? Math.min(1, S.motionStrength / 100) : 0);
    e.setParameters(pose);
    const snapshot = i.snapshot();
    secondary.advance(snapshot, dt);
    e.advance(dt);
    if (n.portrait) snapshot.parameters = pose;
    return snapshot;
  }
  if (n.portrait || n.cheekInteraction) {
    // Warm the intermediate face blend and its framebuffer during staging.
    // No controller time elapses and h(0) repaints the requested resting face.
    e.setParameters({ ...Ve, expressionDetermined: .5 });
    e.advance(0);
  }
  return h(0), {
    controller: i,
    cheeks: e.cheekInteraction,
    render: h,
    getState: () => ({ ...i.snapshot(), hair: e.getHairState?.() }),
    dispose() {
      r || (r = !0, i.dispose(), e.destroy());
    }
  };
}
export {
  Vt as DEFAULT_OPTIONS,
  Ve as DEFAULT_POSE,
  ut as EXPRESSION_POSES,
  qn as c,
  Ao as createCompanionController,
  Mo as createMilkyCompanion
};
//# sourceMappingURL=index-forelock079.js.map
