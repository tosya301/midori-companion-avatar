import { c as createAvatar } from './index-FguNceyA.js';
import { c as createController } from './controller-CIqNBzZR.js';
import { withLilEyes } from '../lil-blink.js';
export { a as DEFAULT_OPTIONS, D as DEFAULT_POSE, E as EXPRESSION_POSES } from './controller-CIqNBzZR.js';

export const createCompanionController = withLilEyes(createController);

export async function createMilkyCompanion(canvas, options) {
  const avatar = await createAvatar(canvas, { ...options, manual: true });
  avatar.setAutoIdle(false);
  avatar.setAutoMotion(false);
  avatar.setTalkGain(0);
  avatar.stopLipSync();
  const controller = createCompanionController(options.characterController);
  let disposed = false;
  function getState() { return { ...controller.snapshot(), hair: avatar.getHairState?.() }; }

  function render(seconds = 0) {
    if (disposed) return controller.snapshot();
    const state = controller.snapshot();
    const pose = controller.advance(seconds);
    avatar.setSwayGain(state.options.hair ? Math.min(1, state.motionStrength / 100) : 0);
    avatar.setParameters(pose);
    avatar.advance(state.paused || state.hidden ? 0 : Math.max(0, Math.min(.1, Number.isFinite(seconds) ? seconds : 0)));
    return controller.snapshot();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    controller.dispose();
    avatar.destroy();
  }
  render();
  return { controller, render, getState, dispose };
}
