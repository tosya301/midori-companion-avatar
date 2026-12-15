// Live2D Physics, 2.5D Head/Body Deformation, Expressions, Motions & Mesh Rig

const DEG = Math.PI / 180;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

class Spring {
  constructor(stiffness = 120, damping = 10) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.value = 0;
    this.vel = 0;
  }
  step(target, dt, strength = 1.0) {
    if (strength <= 0.001) {
      this.value = lerp(this.value, 0, Math.min(1, dt * 10));
      this.vel = 0;
      return 0;
    }
    const clampedDt = Math.min(dt, 0.04);
    const force = (target - this.value) * this.stiffness;
    this.vel += (force - this.vel * this.damping) * clampedDt;
    this.value += this.vel * clampedDt;
    return this.value * strength;
  }
}

export const PARAM_DEFS = [
  { key: "angleX", label: "角度 X", min: -30, max: 30, def: 0, step: 0.1 },
  { key: "angleY", label: "角度 Y", min: -30, max: 30, def: 0, step: 0.1 },
  { key: "angleZ", label: "角度 Z", min: -25, max: 25, def: 0, step: 0.1 },
  { key: "eyeOpenL", label: "左眼", min: 0, max: 1.15, def: 1, step: 0.01 },
  { key: "eyeOpenR", label: "右眼", min: 0, max: 1.15, def: 1, step: 0.01 },
  { key: "gazeX", label: "视线 X", min: -1, max: 1, def: 0, step: 0.01 },
  { key: "gazeY", label: "视线 Y", min: -1, max: 1, def: 0, step: 0.01 },
  { key: "browL", label: "左眉", min: -1, max: 1, def: 0, step: 0.01 },
  { key: "browR", label: "右眉", min: -1, max: 1, def: 0, step: 0.01 },
  { key: "mouthOpen", label: "口部张开", min: 0, max: 1, def: 0, step: 0.01 },
  { key: "mouthForm", label: "嘴角微笑", min: -1, max: 1, def: 0.2, step: 0.01 },
  { key: "blush", label: "脸颊红晕", min: 0, max: 1, def: 0.25, step: 0.01 },
  { key: "bodyX", label: "身体 X", min: -15, max: 15, def: 0, step: 0.1 },
  { key: "bodyZ", label: "身体 Z", min: -12, max: 12, def: 0, step: 0.1 },
  { key: "chestX", label: "胸摇 X", min: -1, max: 1, def: 0, step: 0.01 },
  { key: "chestY", label: "胸摇 Y", min: -1, max: 1, def: 0, step: 0.01 },
  { key: "breath", label: "呼吸", min: 0, max: 1, def: 0, step: 0.01 },
];

export const PHYSICS_DEFS = [
  { key: "physicsStrength", label: "物理强度", min: 0, max: 2, def: 1.0, step: 0.05 },
  { key: "hairSway", label: "发丝摆动", min: 0, max: 2, def: 1.0, step: 0.05 },
  { key: "bustStrength", label: "胸摇强度", min: 0, max: 2, def: 1.0, step: 0.05 },
];

export const EXPRESSIONS = {
  normal: {
    eyeOpenL: 1.0, eyeOpenR: 1.0, browL: 0.0, browR: 0.0,
    mouthOpen: 0.0, mouthForm: 0.25, blush: 0.20,
  },
  tsun: {
    eyeOpenL: 0.88, eyeOpenR: 0.88, browL: -0.70, browR: -0.70,
    mouthOpen: 0.0, mouthForm: -1.0, blush: 0.45,
  },
  jito: {
    eyeOpenL: 0.56, eyeOpenR: 0.56, browL: -0.28, browR: -0.28,
    mouthOpen: 0.0, mouthForm: -0.18, blush: 0.12,
  },
  shy: {
    eyeOpenL: 0.88, eyeOpenR: 0.88, browL: 0.45, browR: 0.45,
    mouthOpen: 0.0, mouthForm: 0.35, blush: 1.0,
  },
  wink: {
    eyeOpenL: 1.05, eyeOpenR: 0.0, browL: 0.25, browR: -0.15,
    mouthOpen: 0.68, mouthForm: 0.85, blush: 0.45,
  },
  surprised: {
    eyeOpenL: 1.15, eyeOpenR: 1.15, browL: 0.85, browR: 0.85,
    mouthOpen: 0.85, mouthForm: -0.95, blush: 0.28,
  },
  sleep: {
    eyeOpenL: 0.0, eyeOpenR: 0.0, browL: 0.20, browR: 0.20,
    mouthOpen: 0.0, mouthForm: 0.15, blush: 0.25,
  },
};

function rot2D(x, y, px, py, rad) {
  const dx = x - px;
  const dy = y - py;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [px + dx * c - dy * s, py + dx * s + dy * c];
}

export class Live2DRig {
  constructor(manifest, meshesById) {
    this.manifest = manifest;
    this.meshes = meshesById;
    this.canvasSize = manifest.canvas;
    this.anchors = manifest.anchors;

    // Layer visibility toggles for Inspector
    this.layerEnabled = {};
    this.soloLayerId = null;
    for (const p of manifest.parts) {
      this.layerEnabled[p.id] = true;
    }

    // Current parameters (user/base + live computed)
    this.manual = {};
    this.live = {};
    for (const d of PARAM_DEFS) {
      this.manual[d.key] = d.def;
      this.live[d.key] = d.def;
    }
    this.physicsStrength = 1.0;
    this.hairSway = 1.0;
    this.bustStrength = 1.0;

    // Toggles
    this.toggles = {
      tracking: true,
      physics: true,
      breath: true,
      autoBlink: true,
      wind: false,
      autoSway: false,
      mic: false,
      showWireframe: false,
      showBones: false,
    };

    // Live webcam VTuber tracking frame (set externally by WebcamFaceTracker)
    this.webcamInput = null;

    // Expression blending
    this.activeExpr = "normal";
    this.exprCurrent = { ...EXPRESSIONS.normal };
    this.manualOverride = {}; // keys manually dragged by sliders

    // Mouse target (-1..1)
    this.mouseX = 0;
    this.mouseY = 0;
    this.smoothMouseX = 0;
    this.smoothMouseY = 0;

    // Auto-blink state
    this.time = 0;
    this.nextBlinkAt = 2.6;
    this.blinkPhase = 0; // 0 = open, >0 animating
    this.blinkDuration = 0.25;

    // Active one-shot motion
    this.motion = null; // { type, t, duration }
    this.hopOffsetY = 0;
    this.headPatTimer = 0;

    // Mic audio volume (0..1) + real-time 3-band spectral formant hint ("a"|"i"|"u"|"e"|"o"|"fv"|null)
    this.micLevel = 0;
    this.micViseme = null;
    this.talkViseme = null;
    // Manual mouth override ("auto" or exact layer id like "24f_mouth_cat", "24g_mouth_tongue", etc.)
    this.forcedMouth = "auto";

    // Spring physics chains (Cubism-style 2-stage chained root -> tip pendulums for silky S-wave motion!)
    this.springs = {
      ahoge: new Spring(185, 7.5),
      bangs: new Spring(125, 10.5),
      sideL: new Spring(85, 7.2),
      sideLTip: new Spring(54, 5.4),
      sideR: new Spring(85, 7.2),
      sideRTip: new Spring(54, 5.4),
      hairBack: new Spring(72, 6.8),
      hairBackTip: new Spring(48, 5.2),
      braid: new Spring(52, 5.2),
      braidTip: new Spring(38, 4.2),
      ribbons: new Spring(64, 5.5),
      ribbonsTip: new Spring(42, 4.4),
      earring: new Spring(150, 5.8),
      tassel: new Spring(135, 7.0),
      tasselTip: new Spring(88, 5.8),
      skirt: new Spring(68, 6.2),
      bustX: new Spring(155, 8.2),
      bustY: new Spring(170, 7.6),
    };
    this.prevHeadX = 0;
    this.prevHeadY = 0;
    this.prevHopY = 0;

    // Determine mesh bbox lookup
    this.partMeta = {};
    for (const p of manifest.parts) {
      this.partMeta[p.id] = p;
    }
  }

  setExpression(exprName, instant = false) {
    if (!EXPRESSIONS[exprName]) return;
    this.activeExpr = exprName;
    // Clear ALL expression-related overrides & interrupt talk/headPat overlays so old expressions leave ZERO residual!
    const target = EXPRESSIONS[exprName];
    for (const k of Object.keys(target)) {
      delete this.manualOverride[k];
      if (instant) {
        this.exprCurrent[k] = target[k];
      }
    }
    this.headPatTimer = 0;
    if (this.motion && this.motion.type === "talk") {
      this.motion = null;
    }
  }

  setManualParam(key, val) {
    this.manual[key] = val;
    this.manualOverride[key] = true;
  }

  resetAll() {
    this.activeExpr = "normal";
    this.manualOverride = {};
    for (const d of PARAM_DEFS) {
      this.manual[d.key] = d.def;
    }
    this.physicsStrength = 1.0;
    this.hairSway = 1.0;
    this.bustStrength = 1.0;
    this.forcedMouth = "auto";
    this.motion = null;
  }

  triggerMotion(type) {
    const durations = {
      nod: 1.25,
      tilt: 1.8,
      talk: 3.2,
      breeze: 3.5,
      hop: 1.05,
    };
    this.motion = { type, t: 0, duration: durations[type] || 1.5 };
  }

  triggerHeadPat() {
    this.headPatTimer = 1.4;
    this.springs.ahoge.vel += 42;
    this.springs.earring.vel += 25;
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;

    // Crisp expression interpolation with clean snap-to-target (prevents lingering fractional ghosting!)
    const targetExpr = EXPRESSIONS[this.activeExpr] || EXPRESSIONS.normal;
    const exprRate = Math.min(1, dt * 15.0);
    for (const k of Object.keys(targetExpr)) {
      const nextVal = lerp(this.exprCurrent[k], targetExpr[k], exprRate);
      this.exprCurrent[k] = Math.abs(targetExpr[k] - nextVal) < 0.004 ? targetExpr[k] : nextVal;
    }

    // Smooth mouse tracking
    const trackTargetX = this.toggles.tracking ? this.mouseX : 0;
    const trackTargetY = this.toggles.tracking ? this.mouseY : 0;
    this.smoothMouseX = lerp(this.smoothMouseX, trackTargetX, Math.min(1, dt * 7.5));
    this.smoothMouseY = lerp(this.smoothMouseY, trackTargetY, Math.min(1, dt * 7.5));

    // Gentle living idle sway
    const idleX = Math.sin(this.time * 0.72) * 2.2 + Math.sin(this.time * 0.31) * 1.1;
    const idleY = Math.sin(this.time * 0.55 + 1.2) * 1.5;
    const idleZ = Math.sin(this.time * 0.48 + 0.5) * 1.4;

    // Breath wave (0..1)
    let breathVal = this.manualOverride.breath
      ? this.manual.breath
      : (this.toggles.breath ? 0.5 + 0.5 * Math.sin(this.time * 1.85) : 0.0);

    // Auto-blink (#13 Cubism natural blink: rapid close, elastic eyelash micro-overshoot on open, ~22% double-blink)
    let blinkMult = 1.0;
    if (this.time >= this.nextBlinkAt) {
      this.blinkPhase += dt;
      const p = this.blinkPhase / this.blinkDuration;
      if (p >= 1.0) {
        this.blinkPhase = 0;
        const doubleBlink = Math.random() < 0.22;
        this.nextBlinkAt = this.time + (doubleBlink ? 0.16 : 2.5 + Math.random() * 3.1);
      } else if (p < 0.40) {
        blinkMult = 1.0 - smoothstep(0, 0.40, p);
      } else {
        const openU = smoothstep(0.40, 0.92, p);
        const overshoot = Math.sin(smoothstep(0.75, 1.0, p) * Math.PI) * 0.035;
        blinkMult = openU + overshoot;
      }
    }

    // One-shot motions
    let mAngleX = 0, mAngleY = 0, mAngleZ = 0;
    let mBodyX = 0, mBodyZ = 0;
    let mMouthOpen = 0, mMouthForm = 0;
    let mWindBoost = 0;
    let hopY = 0;
    this.talkViseme = null;

    if (this.motion) {
      this.motion.t += dt;
      const t = this.motion.t;
      const u = clamp(t / this.motion.duration, 0, 1);
      const env = Math.sin(u * Math.PI); // smooth in/out

      if (this.motion.type === "nod") {
        mAngleY = -Math.sin(u * Math.PI * 2.0) * 17 * env;
        mBodyZ = Math.sin(u * Math.PI) * 1.5;
      } else if (this.motion.type === "tilt") {
        mAngleZ = Math.sin(u * Math.PI) * 16;
        mAngleX = Math.sin(u * Math.PI) * 8;
        mBodyZ = Math.sin(u * Math.PI) * 3.5;
      } else if (this.motion.type === "talk") {
        // #14 Full JP/ZH/EN AIUEO speech cadence (A / I / U / E / O + natural closures)
        const script = [
          { v: "24d_mouth_e", open: 0.45, form:  0.30 }, // え/eh
          { v: "22_mouth_open_a", open: 0.88, form: 0.45 }, // あ/ah
          { v: "24b_mouth_i", open: 0.36, form:  0.85 }, // い/ee
          { v: "21_mouth_neutral", open: 0.05, form: 0.25 }, // m/b/p
          { v: "23_mouth_open_o", open: 0.82, form: -0.80 }, // お/aw
          { v: "24c_mouth_u", open: 0.38, form: -0.75 }, // う/oo
          { v: "24d_mouth_e", open: 0.50, form:  0.35 }, // え/ai
          { v: "22_mouth_open_a", open: 0.90, form: 0.55 }, // あ/ah
          { v: "24b_mouth_i", open: 0.34, form:  0.88 }, // い/ee
        ];
        const vPos = t * 5.2;
        const idx = Math.floor(vPos) % script.length;
        const cur = script[idx];
        const sylPulse = 0.62 + 0.38 * Math.sin((vPos - Math.floor(vPos)) * Math.PI);
        mMouthOpen = cur.open * sylPulse * env;
        mMouthForm = cur.form * 0.72 * env;
        this.talkViseme = env > 0.14 ? cur.v : null;
        mAngleY = Math.sin(t * 5.2) * 4.5 * env;
        mAngleZ = Math.sin(t * 3.1) * 4.0 * env;
      } else if (this.motion.type === "breeze") {
        mWindBoost = Math.sin(u * Math.PI) * 2.2;
        mAngleZ = -Math.sin(u * Math.PI) * 4.5;
      } else if (this.motion.type === "hop") {
        // Anticipation squat -> jump arc -> soft landing
        if (u < 0.2) {
          hopY = Math.sin((u / 0.2) * Math.PI) * 18;
          mAngleY = -6 * Math.sin((u / 0.2) * Math.PI);
        } else if (u < 0.78) {
          const ju = (u - 0.2) / 0.58;
          hopY = -Math.sin(ju * Math.PI) * 92;
          mAngleY = Math.sin(ju * Math.PI) * 9;
          mAngleZ = Math.sin(ju * Math.PI) * 5;
        } else {
          const lu = (u - 0.78) / 0.22;
          hopY = Math.sin(lu * Math.PI) * 12;
        }
      }

      if (u >= 1.0) this.motion = null;
    }

    // Head-pat bonus: happy eyes close, blush rises, gentle head sway.
    // Keeps the current expression's mouth intact when in an active expression (e.g. tsun / surprised / wink),
    // and only adds a gentle smile curl in neutral ("normal") mode!
    let patBlush = 0, patEyeClose = 0, patBlend = 0;
    if (this.headPatTimer > 0) {
      this.headPatTimer = Math.max(0, this.headPatTimer - dt);
      const pe = smoothstep(0, 0.25, this.headPatTimer) * smoothstep(1.4, 1.05, this.headPatTimer);
      patBlush = 0.65 * pe;
      patEyeClose = 0.90 * pe;
      patBlend = pe;
      mAngleZ += Math.sin(this.time * 9) * 3.5 * pe;
    }

    this.hopOffsetY = hopY;

    // Compose final live parameters (supports Mouse Tracking, Auto-Sway Demo, OR Live Webcam VTuber Tracking!)
    const p = this.live;
    const cam = this.webcamInput && this.webcamInput.detected ? this.webcamInput : null;

    // Gentle auto-sway showcase mode (figure-8 head & body sway so user can admire physics hands-free!)
    let swayX = 0, swayY = 0, swayZ = 0, swayBodyX = 0, swayBodyZ = 0;
    if (this.toggles.autoSway && !cam) {
      swayX = Math.sin(this.time * 1.45) * 16.5;
      swayY = Math.sin(this.time * 0.95) * 7.5;
      swayZ = Math.sin(this.time * 1.45 + 0.6) * 8.5;
      swayBodyX = Math.sin(this.time * 1.45 - 0.3) * 6.5;
      swayBodyZ = Math.sin(this.time * 1.45 + 0.2) * 4.5;
    }

    p.angleX = this.manualOverride.angleX
      ? this.manual.angleX
      : cam
        ? clamp(cam.angleX + mAngleX, -30, 30)
        : clamp(this.smoothMouseX * 22 + idleX + swayX + mAngleX, -30, 30);
    p.angleY = this.manualOverride.angleY
      ? this.manual.angleY
      : cam
        ? clamp(cam.angleY + mAngleY, -30, 30)
        : clamp(-this.smoothMouseY * 18 + idleY + swayY + mAngleY, -30, 30);
    p.angleZ = this.manualOverride.angleZ
      ? this.manual.angleZ
      : cam
        ? clamp(cam.angleZ + mAngleZ, -25, 25)
        : clamp(this.smoothMouseX * 6.5 + idleZ + swayZ + mAngleZ, -25, 25);

    p.bodyX = this.manualOverride.bodyX
      ? this.manual.bodyX
      : cam
        ? clamp(cam.angleX * 0.32 + mBodyX, -15, 15)
        : clamp(this.smoothMouseX * 7.5 + idleX * 0.4 + swayBodyX + mBodyX, -15, 15);
    p.bodyZ = this.manualOverride.bodyZ
      ? this.manual.bodyZ
      : cam
        ? clamp(cam.angleZ * 0.40 + mBodyZ, -12, 12)
        : clamp(this.smoothMouseX * 3.2 + idleZ * 0.35 + swayBodyZ + mBodyZ, -12, 12);

    p.gazeX = this.manualOverride.gazeX
      ? this.manual.gazeX
      : cam
        ? clamp(cam.gazeX, -1, 1)
        : clamp(this.smoothMouseX * 0.95 + (this.toggles.autoSway ? Math.sin(this.time * 1.45) * 0.55 : 0), -1, 1);
    p.gazeY = this.manualOverride.gazeY
      ? this.manual.gazeY
      : cam
        ? clamp(cam.gazeY, -1, 1)
        : clamp(-this.smoothMouseY * 0.85, -1, 1);

    const baseEyeL = this.manualOverride.eyeOpenL
      ? this.manual.eyeOpenL
      : (cam ? cam.eyeOpenL : this.exprCurrent.eyeOpenL);
    const baseEyeR = this.manualOverride.eyeOpenR
      ? this.manual.eyeOpenR
      : (cam ? cam.eyeOpenR : this.exprCurrent.eyeOpenR);
    const applyBlink =
      this.toggles.autoBlink &&
      !cam &&
      !this.manualOverride.eyeOpenL &&
      !this.manualOverride.eyeOpenR &&
      this.activeExpr !== "sleep";
    p.eyeOpenL = clamp(baseEyeL * (applyBlink ? blinkMult : 1.0) * (1 - patEyeClose), 0, 1.15);
    p.eyeOpenR = clamp(baseEyeR * (applyBlink ? blinkMult : 1.0) * (1 - patEyeClose), 0, 1.15);

    const blinkBrowDip = applyBlink ? -0.065 * (1.0 - clamp(blinkMult, 0, 1)) : 0.0;
    const baseBrowL = this.manualOverride.browL ? this.manual.browL : (cam ? cam.browL : this.exprCurrent.browL);
    const baseBrowR = this.manualOverride.browR ? this.manual.browR : (cam ? cam.browR : this.exprCurrent.browR);
    p.browL = clamp(baseBrowL + blinkBrowDip, -1, 1);
    p.browR = clamp(baseBrowR + blinkBrowDip, -1, 1);

    const micMouth = this.toggles.mic ? this.micLevel : 0;
    const baseMouthOpen = this.manualOverride.mouthOpen
      ? this.manual.mouthOpen
      : (cam ? cam.mouthOpen : this.exprCurrent.mouthOpen);
    p.mouthOpen = clamp(Math.max(baseMouthOpen, mMouthOpen, micMouth), 0, 1);

    const baseMouthForm = this.manualOverride.mouthForm
      ? this.manual.mouthForm
      : (cam ? cam.mouthForm : this.exprCurrent.mouthForm);
    const patSmileBoost = !cam && this.activeExpr === "normal" ? 0.55 * patBlend : 0.0;
    // Subtle vowel modulation when speaking through live microphone
    const micVowelMod = micMouth > 0.12 ? Math.sin(this.time * 9.5) * 0.35 * micMouth : 0.0;
    p.mouthForm = clamp(baseMouthForm + mMouthForm + patSmileBoost + micVowelMod, -1, 1);

    const baseBlush = this.manualOverride.blush ? this.manual.blush : this.exprCurrent.blush;
    p.blush = clamp(Math.max(baseBlush, patBlush), 0, 1);

    p.breath = breathVal;

    // Physics simulation step (#09 2-stage chained root -> tip pendulums for organic S-wave motion)
    const physMult = this.toggles.physics ? this.physicsStrength : 0;
    const hairMult = physMult * this.hairSway;
    const windBase = (this.toggles.wind ? 1.0 : 0.14) + mWindBoost;
    const wind1 = Math.sin(this.time * 2.4) * 0.7 + Math.sin(this.time * 4.1 + 0.8) * 0.35;
    const wind2 = Math.sin(this.time * 1.9 + 1.4) * 0.8 + Math.sin(this.time * 3.7) * 0.3;

    const headVelX = (p.angleX - this.prevHeadX) / Math.max(dt, 0.008);
    const headVelY = (p.angleY - this.prevHeadY) / Math.max(dt, 0.008);
    const hopVelY = (hopY - this.prevHopY) / Math.max(dt, 0.008);
    this.prevHeadX = p.angleX;
    this.prevHeadY = p.angleY;
    this.prevHopY = hopY;

    const s = this.springs;
    const sideLRoot = s.sideL.step(-p.angleZ * 0.52 - p.bodyZ * 0.35 - headVelX * 0.08 + wind1 * 7.5 * windBase, dt, hairMult);
    const sideRRoot = s.sideR.step(-p.angleZ * 0.52 - p.bodyZ * 0.35 - headVelX * 0.08 + wind2 * 7.5 * windBase, dt, hairMult);
    const hairBackRoot = s.hairBack.step(-p.angleZ * 0.4 - headVelX * 0.07 + wind2 * 6.0 * windBase, dt, hairMult);
    const braidRoot = s.braid.step(-p.bodyZ * 0.9 - p.angleZ * 0.35 - headVelX * 0.08 + wind1 * 12.0 * windBase, dt, hairMult);
    const ribbonsRoot = s.ribbons.step(-p.angleZ * 0.7 - headVelX * 0.12 + wind2 * 14.5 * windBase, dt, hairMult);
    const tasselRoot = s.tassel.step(-p.bodyZ * 1.15 - headVelX * 0.08 - hopVelY * 0.015 + wind1 * 6.5 * windBase, dt, physMult);

    this.phys = {
      ahoge: s.ahoge.step(-p.angleZ * 0.55 - headVelX * 0.09 + wind1 * 6.5 * windBase - hopVelY * 0.025, dt, hairMult),
      bangs: s.bangs.step(-p.angleZ * 0.35 - headVelX * 0.06 + wind1 * 4.2 * windBase, dt, hairMult),
      sideL: sideLRoot,
      sideLTip: s.sideLTip.step(sideLRoot * 1.15 - s.sideL.vel * 0.07 + wind2 * 3.5 * windBase, dt, hairMult),
      sideR: sideRRoot,
      sideRTip: s.sideRTip.step(sideRRoot * 1.15 - s.sideR.vel * 0.07 + wind1 * 3.5 * windBase, dt, hairMult),
      hairBack: hairBackRoot,
      hairBackTip: s.hairBackTip.step(hairBackRoot * 1.15 - s.hairBack.vel * 0.06, dt, hairMult),
      braid: braidRoot,
      braidTip: s.braidTip.step(braidRoot * 1.22 - s.braid.vel * 0.09 + wind2 * 5.0 * windBase, dt, hairMult),
      ribbons: ribbonsRoot,
      ribbonsTip: s.ribbonsTip.step(ribbonsRoot * 1.25 - s.ribbons.vel * 0.09 + wind1 * 5.5 * windBase, dt, hairMult),
      earring: s.earring.step(-p.angleZ * 1.15 - headVelX * 0.16 + wind1 * 6.0 * windBase, dt, physMult),
      tassel: tasselRoot,
      tasselTip: s.tasselTip.step(tasselRoot * 1.18 - s.tassel.vel * 0.06, dt, physMult),
      skirt: s.skirt.step(-p.bodyZ * 0.7 - p.bodyX * 0.25 + wind2 * 8.5 * windBase, dt, physMult),
    };

    const bustMult = physMult * this.bustStrength;
    const dynBustX = s.bustX.step(-p.bodyZ * 0.045 - headVelX * 0.004, dt, bustMult);
    const dynBustY = s.bustY.step(-hopVelY * 0.0022 - (breathVal - 0.5) * 0.22 - headVelY * 0.002, dt, bustMult);

    p.chestX = this.manualOverride.chestX ? this.manual.chestX : clamp(dynBustX, -1, 1);
    p.chestY = this.manualOverride.chestY ? this.manual.chestY : clamp(dynBustY, -1, 1);
  }

  /**
   * Core hierarchical 2.5D Body + Head coordinate transform
   */
  _applyBodyTransform(x, y, out) {
    const p = this.live;
    const [bpx, bpy] = this.anchors.bodyPivot;
    const [wpx, wpy] = this.anchors.waistPivot;

    // Height influence: feet stay planted (except during hop), upper body sways more
    const upperFactor = smoothstep(bpy, wpy - 280, y);

    // Body rotation Z around waist/lower body
    let [nx, ny] = rot2D(x, y, bpx, bpy, p.bodyZ * 0.52 * DEG * upperFactor);
    nx += p.bodyX * 1.55 * upperFactor;
    ny += this.hopOffsetY;
    // Breathing subtle vertical lift on upper torso/head
    ny -= p.breath * 5.2 * upperFactor;

    out[0] = nx;
    out[1] = ny;
  }

  _applyHeadTransform(x, y, depthZ, out, perspectiveScale = 1.0) {
    const p = this.live;
    const [hpx, hpy] = this.anchors.headPivot;
    const faceBox = this.anchors.faceBox;
    const fcx = (faceBox[0] + faceBox[2]) * 0.5;
    const fcy = (faceBox[1] + faceBox[3]) * 0.5;
    const fw = Math.max(120, faceBox[2] - faceBox[0]);

    const ax = p.angleX / 30; // -1..1
    const ay = p.angleY / 30; // -1..1
    const az = p.angleZ * DEG;

    // 1. Clean 2.5D horizontal foreshortening (ZERO vertical squash/stretch!)
    let lx = x - fcx;
    let ly = y - fcy;

    const normX = clamp(lx / (fw * 0.65), -1.6, 1.6);
    const perspX = 1.0 - ax * normX * 0.088 * perspectiveScale - Math.abs(ax) * 0.03 * perspectiveScale;
    lx *= perspX;

    // Subtle spherical cheek curve on horizontal turn only
    ly += ax * normX * normX * 3.8 * perspectiveScale;

    let hx = fcx + lx;
    let hy = fcy + ly;

    // 2. Horizontal 2.5D depth parallax + UNIFIED vertical head pitch
    //    (entire head — back hair, face, bangs, headband/beret, eyes, mouth — pitches UP/DOWN together
    //     as ONE solid unit with only tiny ±1px facial depth, ZERO hair-pulling/stretching lag!)
    hx += ax * depthZ * 18.5;
    hy -= ay * (9.5 + (depthZ - 0.42) * 3.5);

    // 3. Rotate around neck/collar pivot (#05 Rotation Deformer)
    [hx, hy] = rot2D(hx, hy, hpx, hpy, az);

    // 4. Inherit full body transform + tiny extra breathing bob on head
    this._applyBodyTransform(hx, hy, out);
    out[1] -= p.breath * 2.0;
  }

  render(renderer, camOffset, camScale) {
    renderer.beginFrame(this.canvasSize, camOffset, camScale);

    const p = this.live;
    const ph = this.phys;
    const an = this.anchors;

    const soloId = this.soloLayerId;
    const isLayerVisible = (id) => (soloId ? id === soloId : !!this.layerEnabled[id]);
    const drawnMeshes = this.toggles.showWireframe ? [] : null;

    const drawIfEnabled = (id, opacity = 1.0, deformer = null, mulColor = null, scrColor = null) => {
      if (!isLayerVisible(id)) return;
      const effOpacity = soloId === id ? 1.0 : opacity;
      if (effOpacity <= 0.005) return;
      const mesh = this.meshes[id];
      if (!mesh) return;
      if (deformer) mesh.updateVertices(deformer);
      renderer.drawMesh(mesh, effOpacity, 0.004, mulColor, scrColor);
      if (drawnMeshes) drawnMeshes.push(mesh);
    };

    const isV4 = this.manifest.rigType === "v4_casual";
    const scaleK = this.canvasSize[0] / 1536.0; // scales offsets cleanly for 2048px half-body v4!

    // #16 Dynamic Live2D Multiply & Screen Colors
    const turnAbs = Math.min(1, Math.abs(p.angleX) / 25);
    const backHairMul = [1.0 - 0.032 - turnAbs * 0.02, 1.0 - 0.036 - turnAbs * 0.02, 1.0 - 0.028 - turnAbs * 0.015];
    const blushWarm = clamp((p.blush - 0.2) * 1.1, 0, 1);
    const faceMul = blushWarm > 0.01
      ? [1.0, 1.0 - blushWarm * 0.028, 1.0 - blushWarm * 0.030]
      : null;
    const happyGlint = clamp(Math.max(0, p.mouthForm - 0.25) * 0.05 + (this.activeExpr === "surprised" ? 0.035 : 0), 0, 0.06);
    const irisScr = [0.032 + happyGlint * 0.8, 0.044 + happyGlint, 0.016 + happyGlint * 0.4];

    // #10 Dynamic Neck-Torso Glue helper: upper bare neck flexes gently with head tilt while collar stays anchored!
    const [hpx, hpy] = an.headPivot;
    const applyNeckGlue = (x, y) => {
      const neckTopZone = smoothstep(hpy + 28 * scaleK, hpy - 72 * scaleK, y);
      const neckColZone = smoothstep(120 * scaleK, 55 * scaleK, Math.abs(x - hpx));
      const glueW = neckTopZone * neckColZone * 0.36;
      if (glueW <= 0.001) return [x, y];
      const [rx, ry] = rot2D(x, y, hpx, hpy + 28 * scaleK, p.angleZ * DEG * glueW);
      return [rx + (p.angleX / 30) * 6.0 * scaleK * glueW, ry];
    };

    // #09 2-Stage S-Wave chained pendulum helper (root governs mid-strand, tip whips cleanly behind!)
    const sWave = (root, tip, v, rootPow = 1.65, tipPow = 2.75) =>
      root * Math.pow(v, rootPow) + (tip - root) * Math.pow(v, tipPow) * 0.82;

    if (isV4) {
      // === V4 CASUAL HALF-BODY RIG (beret, glasses, lily, low bun, plaid shawl, cat ID lanyard!) ===
      // 1. Back hair + left braid (tightly coupled to head + 2-stage S-wave + subtle depth Multiply!)
      drawIfEnabled("02_hair_back", 1.0, (x, y, u, v, out) => {
        const dx = sWave(ph.hairBack, ph.hairBackTip, v, 2.0, 2.9) * 1.25 * scaleK;
        const dy = Math.abs(ph.hairBack) * 0.1 * Math.pow(v, 2.2) * scaleK;
        this._applyHeadTransform(x + dx, y + dy, 0.18, out, 0.96);
      }, backHairMul);
      // 2. Low curled hair bun on viewer's right
      drawIfEnabled("01_hair_bun", 1.0, (x, y, u, v, out) => {
        const dx = sWave(ph.braid, ph.braidTip, v, 1.1, 2.1) * 0.85 * scaleK;
        const dy = Math.abs(ph.braid) * 0.1 * v * scaleK;
        this._applyHeadTransform(x + dx, y + dy, -0.14, out, 0.92);
      }, backHairMul);
      // 3. White lily sitting cleanly over the hair bun (behind ribbon bow!)
      drawIfEnabled("03_lily_flower", 1.0, (x, y, u, v, out) => {
        const sway = v * 0.45;
        const sx = x + ph.ribbons * 0.65 * sway * scaleK;
        this._applyHeadTransform(sx, y, -0.05, out, 0.94);
      });
      // Shared V4 bust/breathing deformer so sweater, shawl & cat ID lanyard move together seamlessly!
      const applyV4BustDeform = (x, y) => {
        const [bcx, bcy] = an.bustCenter;
        const dx = x - bcx;
        const dy = y - bcy;
        const dist2 = (dx * dx) / (280 * 280) + (dy * dy) / (210 * 210);
        const bustWeight = Math.exp(-dist2 * 1.45);
        const tx = x + p.chestX * 18.0 * bustWeight + dx * p.breath * 0.014 * bustWeight;
        const ty = y + p.chestY * 18.0 * bustWeight - p.breath * 6.0 * bustWeight;
        return [tx, ty];
      };
      // 4. White cable-knit sweater, turtleneck, gold collar necklace & belted skirt (bust deformer + neck Glue!)
      drawIfEnabled("04_torso_sweater_skirt", 1.0, (x, y, u, v, out) => {
        const [gx, gy] = applyNeckGlue(x, y);
        const [tx, ty] = applyV4BustDeform(gx, gy);
        this._applyBodyTransform(tx, ty, out);
      });
      // 5. Draped brown plaid shawl + cat/X pins (gentle shoulder drape sway)
      drawIfEnabled("05_plaid_shawl", 1.0, (x, y, u, v, out) => {
        const sway = v * v;
        const ripple = Math.sin(this.time * 2.1 + u * 3.0) * 3.5 * (this.toggles.wind ? 2.0 : 0.5);
        const sx = x + (ph.skirt * 1.6 + ripple) * sway;
        this._applyBodyTransform(sx, y - p.breath * 3.0 * (1.0 - v * 0.5), out);
      });
      // 6. Gold lanyard chain & cute cat ID badge (welded to collar + bust ride + 2-stage pendulum!)
      drawIfEnabled("06_cat_id_lanyard", 1.0, (x, y, u, v, out) => {
        const meta = this.partMeta["06_cat_id_lanyard"];
        const px = meta.bbox[0] + meta.bbox[2] * 0.5;
        const py = meta.bbox[1] + meta.bbox[3] * 0.04;
        const swingFactor = smoothstep(0.05, 0.45, v);
        const ang = (sWave(ph.tassel, ph.tasselTip, v, 1.0, 2.2) * 0.65 + p.chestX * 4.5) * DEG * swingFactor;
        const [rx, ry] = rot2D(x, y, px, py, ang);
        const [tx, ty] = applyV4BustDeform(rx, ry);
        this._applyBodyTransform(tx, ty, out);
      });
    } else {
      // === FULL-BODY V3 RIG (style_a & v2_b) ===
      // --- 1. SIDE BRAID (back-most, 2-stage S-wave chained pendulum + subtle depth Multiply!) ---
      drawIfEnabled("01_side_braid", 1.0, (x, y, u, v, out) => {
        const sway = v * v;
        const wave = Math.sin(this.time * 2.2 - v * 3.0) * 4.0 * (this.toggles.wind ? 2.2 : 0.7) * this.hairSway;
        const sx = x + sWave(ph.braid, ph.braidTip, v, 1.6, 2.7) * 3.6 + wave * sway;
        const sy = y + Math.abs(ph.braid) * 0.4 * sway;
        this._applyBodyTransform(sx, sy, out);
      }, backHairMul);

      // --- 2. BACK HAIR (tightly coupled to crown/side hair + 2-stage S-wave + subtle depth Multiply!) ---
      drawIfEnabled("02_hair_back", 1.0, (x, y, u, v, out) => {
        const sx = x + sWave(ph.hairBack, ph.hairBackTip, v, 2.1, 3.0) * 1.25;
        const sy = y + Math.abs(ph.hairBack) * 0.1 * Math.pow(v, 2.3);
        this._applyHeadTransform(sx, sy, 0.28, out, 0.96);
      }, backHairMul);

      // --- 4. LEGS & BACK SKIRT RUFFLES (grounded feet, subtle skirt hem breeze) ---
      drawIfEnabled("04_legs_skirt_back", 1.0, (x, y, u, v, out) => {
        const ruffleZone = smoothstep(0.75, 0.3, v) * smoothstep(0.0, 0.25, v);
        const sideFactor = Math.abs(u - 0.5) * 2.0;
        const breeze = (ph.skirt * 2.2 + Math.sin(this.time * 2.4 + u * 4.0) * 3.5 * (this.toggles.wind ? 2.0 : 0.5)) * ruffleZone * sideFactor;
        this._applyBodyTransform(x + breeze, y, out);
      });

      // --- 5. SKIRT FRONT (independent breeze & hop bounce) ---
      drawIfEnabled("05_skirt_front", 1.0, (x, y, u, v, out) => {
        const sway = v * v;
        const ripple = Math.sin(this.time * 2.6 + u * 4.5) * 4.0 * (this.toggles.wind ? 2.2 : 0.55);
        const sx = x + (ph.skirt * 2.3 + ripple) * sway;
        const sy = y - Math.min(0, this.hopOffsetY) * 0.05 * sway;
        this._applyBodyTransform(sx, sy, out);
      });

      // Shared bust/breathing deformer so torso & collar tassel stay 0.00px welded at the brooch ring!
      const applyV3BustDeform = (x, y) => {
        const [bcx, bcy] = an.bustCenter;
        const dx = x - bcx;
        const dy = y - bcy;
        const dist2 = (dx * dx) / (175 * 175) + (dy * dy) / (115 * 115);
        const bustWeight = Math.exp(-dist2 * 1.45);
        const tx = x + p.chestX * 14.0 * bustWeight + dx * p.breath * 0.012 * bustWeight;
        const ty = y + p.chestY * 14.0 * bustWeight - p.breath * 4.0 * bustWeight;
        return [tx, ty];
      };

      // --- 6. TORSO & ARMS (localized elastic Chest X/Y + breathing + #10 dynamic neck Glue!) ---
      drawIfEnabled("06_torso_and_arms", 1.0, (x, y, u, v, out) => {
        const [gx, gy] = applyNeckGlue(x, y);
        const [tx, ty] = applyV3BustDeform(gx, gy);
        this._applyBodyTransform(tx, ty, out);
      });

      // --- 7. COLLAR TASSEL (welded 0.0px to brooch ring + 2-stage S-wave pendulum sway & hop bounce!) ---
      drawIfEnabled("07_collar_tassel", 1.0, (x, y, u, v, out) => {
        const meta = this.partMeta["07_collar_tassel"];
        const ringX = meta.bbox[0] + meta.bbox[2] * 0.5;
        const ringY = meta.bbox[1] + meta.bbox[3] * 0.10;
        const swingFactor = smoothstep(0.08, 1.0, v);
        const swingRad = (sWave(ph.tassel, ph.tasselTip, v, 1.0, 2.1) * 0.85 + p.chestX * 8.5) * DEG * swingFactor;
        const [rx, ry] = rot2D(x, y, ringX, ringY, swingRad);
        const hopLagY = -this.hopOffsetY * 0.04 * swingFactor;
        const [tx, ty] = applyV3BustDeform(rx, ry + hopLagY);
        this._applyBodyTransform(tx, ty, out);
      });
    }

    // --- 9. FACE SKIN (16x16 Warp Deformer + subtle blush warmth Multiply Color!) ---
    drawIfEnabled("09_face_skin", 1.0, (x, y, u, v, out) => {
      this._applyHeadTransform(x, y, 0.22, out, 1.0);
    }, faceMul);

    // --- 10. HEAVY BLUSH OVERLAY (driven by 頬 slider!) ---
    drawIfEnabled("10_blush_heavy", clamp(p.blush, 0, 1), (x, y, u, v, out) => {
      this._applyHeadTransform(x, y, 0.42, out, 1.0);
    });

    // --- 11–18. EYES (TRUE Live2D Cubism Blink: upper lid sweeps cleanly down onto closed-eye arc, ZERO white slit!) ---
    const renderEye = (side, openParam, center, whiteId, irisId, lashId, closedId) => {
      const [ecx, ecy] = center;
      const whiteMeta = this.partMeta[whiteId];
      const closedMeta = this.partMeta[closedId];
      // Anchor blink compression right on the closed-eye arc line (lower ~72% of eye) so upper lid sweeps down naturally!
      const anchorY = closedMeta
        ? clamp(closedMeta.centroid[1], ecy - 2, whiteMeta ? whiteMeta.bbox[1] + whiteMeta.bbox[3] - 4 : ecy + 14)
        : ecy + 6;

      // Natural Live2D eyelid-follows-downward-gaze: upper lid lowers gently (~12-14%) when looking down
      // so the upper eyelash stays gracefully rested on top of the iris (ZERO unnatural upper white sclera!)
      const lookDown = clamp(-p.gazeY, 0, 1);
      const gazeLidDrop = lookDown * (isV4 ? 0.14 : 0.08);
      const effOpen = clamp(openParam * (1.0 - gazeLidDrop), 0.0, 1.18);

      // Smooth non-linear eye opening curve; sclera shrinks slightly faster near close so it tucks cleanly under upper lashes
      const openScale = effOpen;
      const whiteScale = clamp(Math.pow(clamp(effOpen, 0, 1), 1.12) * (effOpen > 1 ? effOpen : 1), 0.02, 1.18);
      const lashScale = clamp(effOpen, 0.06, 1.18);

      // Keep sclera + iris 100% vibrant opaque until closed lash sweeps cleanly over it (zero pale-grey ghost frame!)
      const whiteVis = smoothstep(0.13, 0.19, effOpen);
      const lashVis = smoothstep(0.08, 0.16, effOpen);
      const closedVis = 1.0 - smoothstep(0.13, 0.21, effOpen);

      // Shared anchorY vertical squash — upper lid sweeps down smoothly onto anchorY while lower lid barely shifts!
      const eyeWhiteDeform = (x, y, u, v, out) => {
        const dy = y - anchorY;
        // Upper half compresses fully toward anchorY; lower rim compresses gently so sclera stays tucked inside lashes
        const k = dy < 0 ? whiteScale : lerp(0.55, 1.0, clamp(whiteScale, 0, 1));
        this._applyHeadTransform(x, anchorY + dy * k, 0.54, out, 1.0);
      };

      const whiteMesh = this.meshes[whiteId];
      const irisMesh = this.meshes[irisId];

      // Soloing an iris directly draws it unclipped at full opacity so solo never looks blank!
      if (soloId === irisId && irisMesh) {
        const gx = p.gazeX * (isV4 ? 12.5 : 13.5) * scaleK;
        const gy = p.gazeY >= 0
          ? -p.gazeY * 8.5 * scaleK
          : -p.gazeY * (isV4 ? 3.8 : 5.2) * scaleK;
        irisMesh.updateVertices((x, y, u, v, out) => {
          this._applyHeadTransform(x + gx, y + gy, 0.56, out, 1.0);
        });
        renderer.drawMesh(irisMesh, 1.0, 0.004, null, irisScr);
      } else if (isLayerVisible(whiteId) && whiteMesh && (soloId === whiteId || whiteVis > 0.01)) {
        whiteMesh.updateVertices(eyeWhiteDeform);
        renderer.drawMesh(whiteMesh, soloId === whiteId ? 1.0 : whiteVis);

        if (isLayerVisible(irisId) && irisMesh) {
          // #11 Clip iris cleanly inside the closing sclera silhouette!
          renderer.beginStencilMask(1);
          renderer.drawMesh(whiteMesh, 1.0, 0.15);
          renderer.useStencilMask(1);

          const gx = p.gazeX * (isV4 ? 12.5 : 13.5) * scaleK;
          // Asymmetric vertical iris travel: crisp upward look (natural lower sclera OK),
          // gentle downward travel so top edge of iris NEVER separates below the upper eyelash!
          const gy = p.gazeY >= 0
            ? -p.gazeY * 8.5 * scaleK
            : -p.gazeY * (isV4 ? 3.8 : 5.2) * scaleK;
          // Iris keeps natural roundness while moving down slightly with upper lid as eye closes
          const irisSquash = clamp(0.75 + 0.25 * openScale, 0.72, 1.05);
          const lidFollowY = (1.0 - clamp(openParam, 0, 1)) * 4.5 * scaleK;
          irisMesh.updateVertices((x, y, u, v, out) => {
            const ix = x + gx;
            const iy = ecy + (y - ecy) * irisSquash + gy + lidFollowY;
            this._applyHeadTransform(ix, iy, 0.56, out, 1.0);
          });
          // #16 Luminous Screen Color glint on iris for living anime eye sparkle!
          renderer.drawMesh(irisMesh, whiteVis, 0.004, null, irisScr);
          renderer.endStencilMask();
        }
      }

      // Eyelashes track the EXACT same anchorY & compression so upper lash stays 0.0px glued to upper sclera edge!
      drawIfEnabled(lashId, lashVis, (x, y, u, v, out) => {
        const dy = y - anchorY;
        const k = dy < 0 ? lashScale : lerp(0.45, 1.0, clamp(lashScale, 0, 1));
        this._applyHeadTransform(x, anchorY + dy * k, 0.58, out, 1.0);
      });

      // Closed eye arc lives right at anchorY and smoothly takes over as lashes finish closing!
      drawIfEnabled(closedId, closedVis, (x, y, u, v, out) => {
        // Subtle vertical squash near handoff so closed arc opens/closes organically with zero snap
        const closedLift = (1.0 - closedVis) * -2.5 * scaleK;
        this._applyHeadTransform(x, y + closedLift, 0.58, out, 1.0);
      });
    };

    renderEye("L", p.eyeOpenL, an.eyeL, "11_eye_white_L", "13_iris_L", "15_eye_lash_L", "17_eye_closed_L");
    renderEye("R", p.eyeOpenR, an.eyeR, "12_eye_white_R", "14_iris_R", "16_eye_lash_R", "18_eye_closed_R");

    // --- 19–20. EYEBROWS (independent height + expressive tilt for Tsun / Shy / Surprised!) ---
    const renderBrow = (id, val, sideSign) => {
      const meta = this.partMeta[id];
      if (!meta) return;
      const cx = meta.centroid[0];
      const cy = meta.centroid[1];
      drawIfEnabled(id, 1.0, (x, y, u, v, out) => {
        // val > 0 = raised/surprised; val < 0 = furrowed/tsundere
        const dy = -val * 12.0;
        const tiltRad = val * 11.0 * DEG * sideSign;
        const [rx, ry] = rot2D(x, y + dy, cx, cy + dy, tiltRad);
        this._applyHeadTransform(rx, ry, 0.54, out, 1.0);
      });
    };
    renderBrow("19_eyebrow_L", p.browL, -1);
    renderBrow("20_eyebrow_R", p.browR, 1);

    // --- 21–24g. 10-MOUTH BROADCAST VISEME SYSTEM (Strictly single-active layer — ZERO double-mouth ghosting!) ---
    const [mcx, mcy] = an.mouth;
    const open = p.mouthOpen;
    const form = p.mouthForm; // -1 pout/O .. +1 happy smile
    const camTrack = this.webcamInput && this.webcamInput.detected ? this.webcamInput : null;
    const hasMesh = (id) => !!this.meshes[id];

    let activeMouth = "21_mouth_neutral";
    if (this.forcedMouth && this.forcedMouth !== "auto" && hasMesh(this.forcedMouth)) {
      activeMouth = this.forcedMouth;
    } else if (camTrack && camTrack.tongueOut > 0.42 && hasMesh("24g_mouth_tongue")) {
      activeMouth = "24g_mouth_tongue";
    } else if (camTrack && camTrack.mouthPucker > 0.42 && open < 0.50 && hasMesh("24c_mouth_u")) {
      activeMouth = "24c_mouth_u";
    } else if (camTrack && camTrack.mouthStretch > 0.52 && open >= 0.14 && open < 0.52 && hasMesh("24b_mouth_i")) {
      activeMouth = "24b_mouth_i";
    } else if (this.talkViseme && hasMesh(this.talkViseme)) {
      activeMouth = this.talkViseme;
    } else if (this.toggles.mic && this.micLevel > 0.14 && this.micViseme && hasMesh(this.micViseme)) {
      activeMouth = this.micViseme;
    } else if (open >= 0.56) {
      // Wide open zone: O vs A (or wide happy I if mouthForm is extreme smile & moderately open)
      if (form < -0.35) {
        activeMouth = "23_mouth_open_o";
      } else if (form > 0.78 && open < 0.72 && hasMesh("24b_mouth_i")) {
        activeMouth = "24b_mouth_i";
      } else {
        activeMouth = "22_mouth_open_a";
      }
    } else if (open >= 0.16) {
      // Mid-open conversational zone: U (rounded) / I (wide smile) / E (natural conversational oval)
      if (form < -0.42 && hasMesh("24c_mouth_u")) {
        activeMouth = "24c_mouth_u";
      } else if (form > 0.50 && hasMesh("24b_mouth_i")) {
        activeMouth = "24b_mouth_i";
      } else if (hasMesh("24d_mouth_e")) {
        activeMouth = "24d_mouth_e";
      } else {
        activeMouth = form < -0.35 ? "23_mouth_open_o" : "22_mouth_open_a";
      }
    } else {
      // Closed zone: Pout vs Neutral closed smile
      activeMouth = form < -0.40 ? "24_mouth_pout" : "21_mouth_neutral";
    }

    const mouthDeform = (scaleY, smileWarp, scaleX = 1.0) => (x, y, u, v, out) => {
      const dx = (x - mcx) * scaleX;
      const dy = (y - mcy) * scaleY;
      const cornerLift = -smileWarp * (dx * dx) * 0.0014;
      this._applyHeadTransform(mcx + dx, mcy + dy + cornerLift, 0.62, out, 1.0);
    };

    const isForced = this.forcedMouth && this.forcedMouth !== "auto";
    const openScaleX = isForced ? 1.0 : 1.0 + Math.max(0, form) * 0.08 - Math.max(0, -form) * 0.08;
    const mW = (id) => (activeMouth === id ? 1.0 : 0.0);

    drawIfEnabled("21_mouth_neutral", mW("21_mouth_neutral"), mouthDeform(1.0 + open * 0.2, isForced ? 0 : (form - 0.25) * 1.8, 1.0));
    drawIfEnabled("22_mouth_open_a", mW("22_mouth_open_a"), mouthDeform(isForced ? 1.06 : 0.72 + open * 0.44, isForced ? 0 : Math.max(0, form) * 1.0, openScaleX));
    drawIfEnabled("23_mouth_open_o", mW("23_mouth_open_o"), mouthDeform(isForced ? 1.02 : 0.72 + open * 0.38, 0, clamp(openScaleX, 0.88, 1.04)));
    drawIfEnabled("24_mouth_pout", mW("24_mouth_pout"), mouthDeform(1.0, isForced ? 0 : Math.min(0, form) * 0.9, 1.0));
    drawIfEnabled("24b_mouth_i", mW("24b_mouth_i"), mouthDeform(isForced ? 1.0 : 0.90 + open * 0.28, 0, isForced ? 1.0 : 1.04));
    drawIfEnabled("24c_mouth_u", mW("24c_mouth_u"), mouthDeform(isForced ? 1.0 : 0.88 + open * 0.32, 0, 1.0));
    drawIfEnabled("24d_mouth_e", mW("24d_mouth_e"), mouthDeform(isForced ? 0.78 : 0.66 + open * 0.34, 0, isForced ? 1.08 : 1.06));
    drawIfEnabled("24f_mouth_cat", mW("24f_mouth_cat"), mouthDeform(1.0, 0, 1.0));
    drawIfEnabled("24g_mouth_tongue", mW("24g_mouth_tongue"), mouthDeform(1.0, 0, 1.0));

    // --- 27. FRONT BANGS (roots stay tightly locked with side hair while lower tips sway naturally!) ---
    drawIfEnabled("27_hair_bangs", 1.0, (x, y, u, v, out) => {
      const sway = Math.pow(v, 2.2);
      const sx = x + ph.bangs * 1.35 * sway;
      this._applyHeadTransform(sx, y, 0.52, out, 1.0);
    });

    // --- 28. WHITE BEADED HEADBAND ---
    drawIfEnabled("28_headband", 1.0, (x, y, u, v, out) => {
      this._applyHeadTransform(x, y, 0.62, out, 1.0);
    });

    // --- 25–26. FACE-FRAMING SIDE HAIR (2-stage S-wave physics + tightly coupled depthZ with back hair!) ---
    drawIfEnabled("25_hair_side_L", 1.0, (x, y, u, v, out) => {
      const sx = x + sWave(ph.sideL, ph.sideLTip, v, 1.9, 2.8) * 1.65;
      const sy = y + Math.abs(ph.sideL) * 0.12 * Math.pow(v, 2.2);
      this._applyHeadTransform(sx, sy, 0.44, out, 1.0);
    });
    drawIfEnabled("26_hair_side_R", 1.0, (x, y, u, v, out) => {
      const sx = x + sWave(ph.sideR, ph.sideRTip, v, 1.9, 2.8) * 1.65;
      const sy = y + Math.abs(ph.sideR) * 0.12 * Math.pow(v, 2.2);
      this._applyHeadTransform(sx, sy, 0.44, out, 1.0);
    });

    // --- 8. EARRING (IN FRONT OF right side hair so earring is never clipped by hair!) ---
    drawIfEnabled("08_earring", 1.0, (x, y, u, v, out) => {
      const meta = this.partMeta["08_earring"];
      const px = meta.bbox[0] + meta.bbox[2] * 0.5;
      const py = meta.bbox[1] + meta.bbox[3] * 0.08;
      const [rx, ry] = rot2D(x, y, px, py, ph.earring * 0.85 * DEG);
      this._applyHeadTransform(rx, ry, 0.60, out, 0.96);
    });

    if (isV4) {
      // --- 28. OVAL HALF-RIM GLASSES (sits slightly forward of eyes on 2.5D head sphere!) ---
      drawIfEnabled("28_glasses", 1.0, (x, y, u, v, out) => {
        this._applyHeadTransform(x, y, 0.66, out, 1.0);
      });
      // --- 29. QUILTED BROWN BERET (locked tightly onto crown!) ---
      drawIfEnabled("29_beret", 1.0, (x, y, u, v, out) => {
        this._applyHeadTransform(x, y, 0.64, out, 1.0);
      });
      // --- 30. DARK-BROWN & LIME RIBBON BOW + GOLD CHAIN & TAILS (2-stage S-wave!) ---
      drawIfEnabled("30_ribbon_bow", 1.0, (x, y, u, v, out) => {
        const sway = Math.pow(v, 1.7);
        const flutter = Math.sin(this.time * 2.8 - v * 3.5 + u * 2.0) * 6.5 * (this.toggles.wind ? 2.0 : 0.65) * this.hairSway;
        const sx = x + sWave(ph.ribbons, ph.ribbonsTip, v, 1.5, 2.5) * 2.4 + flutter * sway;
        const sy = y + Math.sin(this.time * 2.2 - v * 2.2) * 2.0 * sway;
        this._applyHeadTransform(sx, sy, 0.68, out, 0.96);
      });
    } else {
      // --- 29. HEART AHOGE (anchored at bottom stem, super bouncy spring!) ---
      drawIfEnabled("29_ahoge", 1.0, (x, y, u, v, out) => {
        const meta = this.partMeta["29_ahoge"];
        const px = meta.bbox[0] + meta.bbox[2] * 0.48;
        const py = meta.bbox[1] + meta.bbox[3] * 0.95;
        const bend = (1.0 - v); // top of heart bends most!
        const [rx, ry] = rot2D(x, y, px, py, ph.ahoge * 1.2 * DEG * bend);
        this._applyHeadTransform(rx, ry, 0.58, out, 0.92);
      });

      // --- 3. LILY RIBBONS (green/holiday bow & silk ribbons with 2-stage S-wave whip!) ---
      drawIfEnabled("03_lily_ribbons", 1.0, (x, y, u, v, out) => {
        const sway = Math.pow(v, 1.65);
        const flutter = Math.sin(this.time * 2.9 - v * 3.8 + u * 2.0) * 6.0 * (this.toggles.wind ? 2.0 : 0.65) * this.hairSway;
        const sx = x + sWave(ph.ribbons, ph.ribbonsTip, v, 1.5, 2.5) * 2.8 + flutter * sway;
        const sy = y + Math.sin(this.time * 2.3 - v * 2.5) * 2.2 * sway;
        this._applyHeadTransform(sx, sy, 0.66, out, 0.94);
      });

      // --- 29b. COZY SANTA HAT (crown & fur brim locked cleanly onto head; drooping right pom-pom bounces softly!) ---
      drawIfEnabled("29_santa_hat", 1.0, (x, y, u, v, out) => {
        const pomZone = smoothstep(0.66, 0.96, u) * smoothstep(0.32, 0.85, v);
        const sx = x + ph.ribbons * 0.65 * pomZone;
        const sy = y + (-this.hopOffsetY * 0.055 + ph.ahoge * 0.25 + Math.sin(this.time * 2.8) * 1.1 * this.hairSway) * pomZone;
        this._applyHeadTransform(sx, sy, 0.68, out, 1.0);
      });

      // --- 30. WHITE LILY HAIR ORNAMENT (top layer!) ---
      drawIfEnabled("30_lilies", 1.0, (x, y, u, v, out) => {
        const sway = v * 0.35;
        const sx = x + ph.ribbons * 0.32 * sway;
        this._applyHeadTransform(sx, y, 0.72, out, 1.0);
      });
    }

    // Optional Live2D Triangle ArtMesh Wireframe Overlay (#03 visualization)
    if (drawnMeshes && drawnMeshes.length > 0) {
      renderer.drawWireframes(drawnMeshes, [0.56, 0.92, 0.50, 0.32]);
    }
  }

  /**
   * Returns live deformed bone/pivot coordinates in canvas pixel space for Bone Overlay visualization
   */
  getDebugSkeleton() {
    const an = this.anchors;
    const bodyPt = (pt) => {
      const o = [0, 0];
      this._applyBodyTransform(pt[0], pt[1], o);
      return o;
    };
    const headPt = (pt, dz = 0.45) => {
      const o = [0, 0];
      this._applyHeadTransform(pt[0], pt[1], dz, o, 1.0);
      return o;
    };

    const bodyRoot = bodyPt(an.bodyPivot);
    const waist = bodyPt(an.waistPivot);
    const bust = bodyPt(an.bustCenter);
    const neck = headPt(an.headPivot, 0.15);
    const fcx = (an.faceBox[0] + an.faceBox[2]) * 0.5;
    const fcy = (an.faceBox[1] + an.faceBox[3]) * 0.5;
    const headCenter = headPt([fcx, fcy], 0.30);
    const crown = headPt([fcx, an.faceBox[1] - 40], 0.45);
    const eyeL = headPt(an.eyeL, 0.56);
    const eyeR = headPt(an.eyeR, 0.56);
    const mouth = headPt(an.mouth, 0.62);

    const joints = [
      { id: "BodyPivot", pos: bodyRoot, kind: "root" },
      { id: "Waist", pos: waist, kind: "body" },
      { id: "Bust", pos: bust, kind: "body" },
      { id: "HeadPivot", pos: neck, kind: "head" },
      { id: "FaceCenter", pos: headCenter, kind: "head" },
      { id: "Crown", pos: crown, kind: "head" },
      { id: "EyeL", pos: eyeL, kind: "feat" },
      { id: "EyeR", pos: eyeR, kind: "feat" },
      { id: "Mouth", pos: mouth, kind: "feat" },
    ];
    const bones = [
      [bodyRoot, waist],
      [waist, bust],
      [bust, neck],
      [neck, headCenter],
      [headCenter, crown],
      [headCenter, eyeL],
      [headCenter, eyeR],
      [headCenter, mouth],
    ];

    // Add live accessory/hair physics anchor tips if present
    const addPartBone = (partId, parentPos, topFrac = 0.1, botFrac = 0.9, isHead = true) => {
      const m = this.partMeta[partId];
      if (!m || !this.layerEnabled[partId]) return;
      const cx = m.bbox[0] + m.bbox[2] * 0.5;
      const topY = m.bbox[1] + m.bbox[3] * topFrac;
      const botY = m.bbox[1] + m.bbox[3] * botFrac;
      const pTop = isHead ? headPt([cx, topY], 0.48) : bodyPt([cx, topY]);
      const pBot = isHead ? headPt([cx + (this.phys ? this.phys.sideL * 1.2 : 0), botY], 0.48) : bodyPt([cx, botY]);
      bones.push([parentPos, pTop], [pTop, pBot]);
      joints.push({ id: partId, pos: pTop, kind: "phys" }, { id: `${partId}_tip`, pos: pBot, kind: "tip" });
    };
    addPartBone("08_earring", headCenter, 0.08, 0.92, true);
    if (this.partMeta["07_collar_tassel"]) addPartBone("07_collar_tassel", bust, 0.10, 0.92, false);
    if (this.partMeta["06_cat_id_lanyard"]) addPartBone("06_cat_id_lanyard", bust, 0.06, 0.92, false);

    return { joints, bones };
  }
}
