import { createMeshAvatarImpl } from './createMeshAvatar.js';
import { createShoulderFollow } from './shoulder-follow.js';
import { sisterMotionOptions } from './head-body-config.js';
import { cheekExpression } from './white-cheek-mesh.js';
import { p as parseRig } from './index-D76tvo62.js';
import { c as createCompanionController } from './controller-ChHez3ne.js';
export { a as DEFAULT_OPTIONS, D as DEFAULT_POSE, E as EXPRESSION_POSES,
  c as createCompanionController } from './controller-ChHez3ne.js';

// Keep the established controller and host-owned cadence/lifecycle. Only the
// rendered surface changes: head pointer ownership and regional body breath.
export async function createMilkyCompanion(canvas, options) {
  const avatar = await createMeshAvatarImpl(canvas, {
    ...options, ...sisterMotionOptions(options.modelId, parseRig(options.rig)), manual: true,
  });
  avatar.setAutoIdle(false); avatar.setAutoMotion(false);
  avatar.setTalkGain(0); avatar.stopLipSync();
  const controller = createCompanionController({ ...options.characterController,
    canonicalMouthMorph: avatar.supportsMouthMorph === true });
  const shoulders = createShoulderFollow(options.modelId);
  let applied = { bodyAngleX: 0, bodyAngleZ: 0, shoulderLift: 0 };
  let disposed = false;
  function render(seconds = 0, swayScale = 1) {
    if (disposed) return controller.snapshot();
    const state = controller.snapshot(), pose = controller.advance(seconds);
    avatar.setSwayGain(state.options.hair ? Math.min(1, state.motionStrength / 100) : 0);
    const dt = Math.max(0, Math.min(.1, Number.isFinite(seconds) ? seconds : 0));
    const elapsed = state.paused || state.hidden ? 0 : dt;
    applied = { ...shoulders.sample(state, dt), ambientRoll: pose.ambientRoll * swayScale };
    if (avatar.cheeks?.isMoving()) {
      avatar.cheeks.step(elapsed);
      applied = {...applied, ...cheekExpression(pose, controller.snapshot(), avatar.cheeks.snapshot())};
    }
    avatar.setParameters({ ...pose, ...applied });
    avatar.advance(elapsed);
    const result = controller.snapshot();
    return { ...result, parameters: { ...result.parameters, ...applied } };
  }
  render(0);
  return { controller, render, cheeks: avatar.cheeks, setTorsoAim: (x, y) => shoulders.point(x, y),
    getState: () => { const snapshot = controller.snapshot(); return {
      ...snapshot, parameters: {...snapshot.parameters, ...applied}, hair: avatar.getHairState?.(),
    }; },
    dispose() {
      if (disposed) return;
      disposed = true; controller.dispose(); avatar.destroy();
    },
  };
}
