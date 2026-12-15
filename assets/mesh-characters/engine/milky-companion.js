import { c as createMeshAvatar, p as parseRig } from './createMeshAvatar.js';
import { SWIMSUIT_MOTION, swimsuitMotionOptions } from './head-body-config.js';
import { c as createCompanionController } from './controller-CIqNBzZR.js';
export { a as DEFAULT_OPTIONS, D as DEFAULT_POSE, E as EXPRESSION_POSES,
  c as createCompanionController } from './controller-CIqNBzZR.js';

// Keep the original controller and host-owned cadence, visibility and recovery.
export async function createMilkyCompanion(canvas, options) {
  const avatar = await createMeshAvatar(canvas, {
    ...options, ...swimsuitMotionOptions(options.modelId, parseRig(options.rig)), manual: true,
  });
  avatar.setAutoIdle(false); avatar.setAutoMotion(false);
  avatar.setTalkGain(0); avatar.stopLipSync();
  const controller = createCompanionController(options.characterController);
  let torsoX = 0, torsoY = 0;
  let applied = { bodyAngleX: 0, bodyAngleZ: 0, shoulderLift: 0 };
  let disposed = false;
  function render(seconds = 0, swayScale = 1) {
    if (disposed) return controller.snapshot();
    const state = controller.snapshot(), pose = controller.advance(seconds);
    avatar.setSwayGain(state.options.hair ? Math.min(1, state.motionStrength / 100) : 0);
    const dt = Math.max(0, Math.min(.1, Number.isFinite(seconds) ? seconds : 0));
    if (state.hidden || state.paused || !state.options.headFollow || !state.motionStrength) {
      torsoX = torsoY = 0;
    } else {
      // The controller already applies the strength slider to the head pose.
      // Following that actual pose also keeps abrupt reversals continuous.
      const blend = -Math.expm1(-dt / SWIMSUIT_MOTION.torso.lagSeconds);
      torsoX += (pose.angleX / 7 - torsoX) * blend;
      torsoY += (pose.angleY / 4 - torsoY) * blend;
    }
    applied = { ambientRoll: pose.ambientRoll * swayScale, bodyAngleX: Math.max(-10, Math.min(10, torsoX * 7)),
      bodyAngleZ: torsoX * SWIMSUIT_MOTION.torso.bankDegrees, shoulderLift: torsoY };
    avatar.setParameters({ ...pose, ...applied });
    avatar.advance(state.paused || state.hidden ? 0 : dt);
    const current = controller.snapshot();
    return { ...current, parameters: { ...current.parameters, ...applied } };
  }
  render(0);
  return { controller, render,
    getState() {
      const current = controller.snapshot();
      return { ...current, parameters: { ...current.parameters, ...applied }, hair: avatar.getHairState?.() };
    },
    dispose() {
      if (disposed) return;
      disposed = true; controller.dispose(); avatar.destroy();
    },
  };
}
