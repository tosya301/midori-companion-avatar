import { createAttention } from './attention.mjs';
import { normalizeMotion, resolveVisualPreview } from './expression-controls.mjs';
import { createPresenceState } from './presence-state.mjs';
import { createFrameCadence } from './frame-cadence.mjs';
import { createCheekPointer } from './cheek-pointer.mjs';
import { createMeshSpeech } from './mesh-speech.mjs';
import { driveLips } from './renderer/articulation/paint.mjs';
import { articulationAt, previewSpeech } from './renderer/articulation/track.mjs';

const IDLE_FPS = 30, INTERACTION_FPS = 60;
const clamp = value => Math.max(-1, Math.min(1, value));

// Alpha follows the live mesh. A failed read must never reuse a previous hit.
function createHitTest(canvas, unavailable, currentFrame) {
  const gl = canvas.getContext('webgl2'), pixel = new Uint8Array(4);
  let cachedFrame, cachedX, cachedY, cachedHit;
  return (x, y, hoverOnly = false) => {
    if (unavailable() || !gl || !Number.isFinite(x) || !Number.isFinite(y) ||
        canvas.width <= 0 || canvas.height <= 0) return false;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height || x < box.left || y < box.top || x >= box.right || y >= box.bottom) return false;
    const px = Math.min(canvas.width - 1, Math.floor((x - box.left) * canvas.width / box.width));
    const py = Math.min(canvas.height - 1, Math.floor((box.bottom - y) * canvas.height / box.height));
    // Local pointer and screen events can ask about the same pixel twice.
    // Never reuse an answer for a click, or after a new pose was drawn.
    const frame = currentFrame();
    if (hoverOnly && frame === cachedFrame && px === cachedX && py === cachedY) return cachedHit;
    pixel[3] = 0;
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    cachedFrame = frame;
    cachedX = px;
    cachedY = py;
    cachedHit = pixel[3] >= 16;
    return cachedHit;
  };
}

// The player owns one clock and one set of input listeners per mounted model.
// Adapters supply art-specific expression mapping, grip coordinates and framing.
export function createMeshPlayback({ canvas, readAudio, pet, visemes, view, resolveFace, cheekAim,
    portraitFollow = false, animateExpressions = false, composeState }) {
  const { controller, cheeks } = pet;
  if (typeof controller?.setMotionStrength !== 'function') {
    pet.dispose();
    throw new Error('Mesh 引擎缺少动作幅度接口，请更新完整引擎资源。');
  }
  const presence = createPresenceState();
  const speech = createMeshSpeech(controller, visemes);
  const attention = createAttention({ portrait: portraitFollow });
  const cheek = cheeks && createCheekPointer(canvas, cheeks);
  const cadence = createFrameCadence(INTERACTION_FPS);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = normalizeMotion(), runtime = {}, voice = null, intent = {}, preview = null;
  let hostHidden = false, disposed = false, dragging = false, playing = false, hovered = false;
  let frame = 0, time = 0, snapshot, selected, action, lastAim, lastPresence;
  let lastMouthOverride, renderCount = 0, level = 0;
  let mouthInput = null, sounding = null;
  function clearMouth() {
    sounding = null;
    driveLips(canvas, null);
    speech.silence();
  }
  let pointPending = false, tapPending = false, cheekUntil = 0, expressionUntil = 0;
  const hidden = () => disposed || document.hidden || hostHidden;
  const interactive = () => !hidden() && !dragging && !reduced.matches && motion.strength > 0;
  const canTap = () => interactive() && motion.tap;
  let glasses = false;
  const hitTest = createHitTest(canvas, hidden, () => snapshot);

  function cancelCheek() {
    cheekUntil = 0;
    cheek?.cancel();
  }
  function leave() {
    lastAim = null;
    pointPending = false;
    attention.leave(time / 1000);
    controller.leave();
  }
  function point(x, y) {
    if (!interactive() || !(motion.head || motion.gaze) || !Number.isFinite(x) || !Number.isFinite(y)) return;
    x = clamp(x); y = clamp(y);
    // A stationary pointer may be polled repeatedly for transparent hit testing.
    if (lastAim && Math.abs(lastAim.x - x) < .0001 && Math.abs(lastAim.y - y) < .0001) return;
    lastAim = { x, y };
    pointPending = true;
    attention.point(x, y, time / 1000);
  }
  function applyMotion() {
    const enabled = !reduced.matches;
    const head = enabled && motion.head, gaze = enabled && motion.gaze;
    if (!canTap()) {
      tapPending = false;
      if (cheek?.grip || cheekUntil || cheeks?.isMoving()) cancelCheek();
    }
    if (!motion.strength || !(head || gaze)) leave();
    // The host behavior scheduler owns natural expressions.
    controller.setOptions({ natural: false, idle: enabled, sway: enabled && motion.sway,
      breath: enabled && motion.breath, follow: head || gaze, headFollow: head,
      gazeFollow: gaze, tap: enabled && motion.tap, hair: enabled });
    controller.setMotionStrength(enabled ? motion.strength : 0);
  }
  function updateFace(visual, grip) {
    const face = resolveFace(visual, preview, grip, time < cheekUntil);
    if (!face.reacting) cheekUntil = 0;
    if (face.expression && face.expression !== selected) {
      selected = face.expression;
      controller.setExpression(selected);
      expressionUntil = time + 720;
    }
    if (face.mouthOverride !== undefined && face.mouthOverride !== lastMouthOverride) {
      controller.setMouthOverride?.(face.mouthOverride);
      lastMouthOverride = face.mouthOverride;
    }
    const next = visual.intent || {};
    const wink = !face.reacting && next.action === 'wink' ? next.actionId : null;
    if (wink != null && wink !== action && !hidden()) {
      controller.playWink(next.side === 'right' ? 'right' : 'left');
    }
    action = wink;
    const mode = face.reacting ? 'thinking' : visual.behavior;
    const current = mode === 'thinking' || mode === 'listening' ? mode : 'idle';
    if (current !== lastPresence) {
      controller.setPresence(current);
      lastPresence = current;
    }
    return face;
  }
  function render(delta = 0) {
    if (readAudio) {
      const sample = readAudio();
      playing = sample.playing;
      level = sample.level;
      speech.mouth.setLevel(level);
    }
    renderCount++;
    const current = presence.update(runtime, time, { playing, voice });
    const startedAt = mouthInput?.previewSince;
    const demo = preview || (Number.isFinite(startedAt)
      ? { key: 'speaking', behavior: 'speaking', intent, startedAt, until: null } : null);
    const visual = resolveVisualPreview(demo, { intent, presence: current, audio: speech.read(playing) });
    const grip = cheek?.grip;
    const face = updateFace(visual, grip);
    if (grip) attention.point(...cheekAim(grip), time / 1000);
    const sleepy = visual.behavior === 'idle' && visual.intent?.expression === 'sleepy';
    const mode = grip ? 'idle' : sleepy ? 'sleepy' : visual.behavior;
    const look = attention.update(time / 1000, Math.min(delta / 1000, .05), { mode });
    if (!hidden()) {
      const x = reduced.matches ? 0 : look.x, y = reduced.matches ? 0 : -look.y;
      controller.point(x, y);
      pet.setTorsoAim?.(dragging ? 0 : x, dragging ? 0 : y);
    }
    // Only this mesh clock can write a mouth pose. A quiet part of a
    // spoken phrase still owns its lips, even over an active lyric clock.
    const available = !face.reacting && !hidden() && !grip;
    const speaking = available && visual.behavior === 'speaking';
    const song = available && !visual.conversational && !visual.preview && !playing && mouthInput?.song();
    sounding = song ? articulationAt(song)
      : speaking && playing ? mouthInput?.voice(visual.audio?.level || 0)
      : speaking && visual.preview ? previewSpeech(Date.now() - (demo.mouthStartedAt ?? demo.startedAt)) : null;
    driveLips(canvas, sounding);
    speech.write(speaking || !!song, sounding || (speaking ? visual.audio : undefined));
    const following = portraitFollow && (motion.head || motion.gaze);
    const swayScale = following ? 1 - .72 * look.engaged : 1;
    const pose = pet.render(delta / 1000, swayScale);
    snapshot = { ...pose, swayScale, attention: look, preview: visual.preview, speaking };
    pointPending = tapPending = false;
  }
  function targetFps() {
    if (reduced.matches) return IDLE_FPS;
    if (sounding || controller.needsEyeFrames?.()) return INTERACTION_FPS;
    // Pending input promotes the first frame. After that the actual animation
    // owns the rate, including the return to centre and cheek spring release.
    if (!dragging && motion.strength > 0) {
      if ((motion.head || motion.gaze) && (pointPending || snapshot.attention.phase !== 'idle')) return INTERACTION_FPS;
      if (motion.tap && (tapPending || snapshot.tap?.active || cheek?.grip || cheeks?.isMoving() || time < cheekUntil)) return INTERACTION_FPS;
    }
    if (animateExpressions && (time < expressionUntil || playing || snapshot.speaking || snapshot.winking)) return INTERACTION_FPS;
    return IDLE_FPS;
  }
  function tick(now) {
    if (hidden()) { frame = 0; cadence.reset(); return; }
    const delta = cadence.tick(now, targetFps());
    if (delta !== null) { time += delta; render(delta); }
    frame = requestAnimationFrame(tick);
  }
  function visibility() {
    cancelAnimationFrame(frame);
    frame = 0;
    cadence.reset();
    if (hidden()) {
      cancelCheek();
      tapPending = false;
      clearMouth();
      leave();
      controller.setHidden(true);
    } else {
      controller.setHidden(false);
      render();
      frame = requestAnimationFrame(tick);
    }
  }
  function motionChange() {
    applyMotion();
    if (!hidden()) render();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', visibility);
    reduced.removeEventListener('change', motionChange);
    cancelCheek();
    clearMouth();
    mouthInput = null;
    pet.dispose();
  }
  function getState() {
    const live = controller.snapshot();
    const state = { ...snapshot, ...live, ...view.identity, hovered, attention: snapshot.attention,
      scheduler: { renderCount, targetFps: targetFps(), hidden: hidden() },
      speech: { level, source: snapshot.preview === 'speaking' ? 'silent-preview' : 'web-audio' },
      articulation: sounding ? { shape: sounding.shape, amount: sounding.amount, timing: sounding.timing,
        from: sounding.from, mix: sounding.mix } : null };
    if (cheeks) state.cheeks = cheeks.snapshot();
    if (pet.setGlasses) state.accessories = { glasses };
    return composeState ? composeState(state, snapshot) : state;
  }

  try {
    document.addEventListener('visibilitychange', visibility);
    reduced.addEventListener('change', motionChange);
    applyMotion();
    controller.setHidden(hidden());
    render();
    if (!hidden()) frame = requestAnimationFrame(tick);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    mouth: speech.mouth, ...view.layout, getState, hitTest, point, leave, dispose,
    ...(pet.setGlasses && {
      setAccessories(next) {
        const worn = next?.glasses === true;
        if (disposed || glasses === worn) return;
        pet.setGlasses(worn);
        glasses = worn;
        snapshot = { ...snapshot, accessories: { glasses } };
      },
    }),
    ...(cheek && {
      beginCheek(x, y) {
        if (!canTap()) return null;
        const side = cheek.begin(x, y);
        if (side) { cheekUntil = time + 630; render(); }
        return side;
      },
      moveCheek: cheek.move,
      endCheek() {
        if (!cheek.grip) return;
        cheek.end();
        if (!hidden()) render();
      },
      cancelCheek,
      cheekPoint: side => hidden() ? null : cheek.cheekPoint(side),
    }),
    apply(next) { intent = { ...next }; },
    setRuntime(next) { runtime = next || {}; },
    setMouthInput(input) { mouthInput = input; },
    setMotion(next) {
      const value = normalizeMotion(next);
      if (Object.keys(value).every(key => value[key] === motion[key])) return;
      motion = value;
      applyMotion();
    },
    setPreview(next) { preview = next || null; },
    setVoice(next) { voice = next || null; },
    setSpeaking(active) {
      if (!active && playing) clearMouth();
      playing = Boolean(active);
    },
    setDragging(active) {
      dragging = Boolean(active);
      controller.setDragging(dragging);
      if (dragging) { cancelCheek(); leave(); tapPending = false; }
    },
    setHidden(active) {
      if (hostHidden === Boolean(active)) return;
      hostHidden = Boolean(active);
      visibility();
    },
    hover(active) { hovered = Boolean(active); controller.hover?.(hovered); },
    pet() { if (canTap()) { tapPending = true; controller.pet(); } },
  };
}
