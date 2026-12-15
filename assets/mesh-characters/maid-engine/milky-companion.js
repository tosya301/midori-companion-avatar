import { c as createAvatar } from './index-BxGnisoN.js';
import { c as createController } from './controller-aAn0NzPJ.js';
import { withLilEyes } from '../lil-blink.js';
export { a as DEFAULT_OPTIONS, D as DEFAULT_POSE, E as EXPRESSION_POSES } from './controller-aAn0NzPJ.js';

export const createCompanionController = withLilEyes(createController);

export async function createMilkyCompanion(canvas, options) {
  const avatar = await createAvatar(canvas, { ...options, manual: true });
  avatar.setAutoIdle(false);
  avatar.setAutoMotion(false);
  avatar.setTalkGain(0);
  avatar.stopLipSync();
  const controller = createCompanionController(options.characterController);
  let disposed = false;
  let glasses = false;
  const withGlasses = pose => ({ ...pose, accessoryGlasses: Number(glasses) });
  function getState() {
    const state = controller.snapshot();
    return { ...state, parameters: withGlasses(state.parameters), accessories: { glasses }, hair: avatar.getHairState?.() };
  }
  function setGlasses(enabled) {
    if (disposed) return;
    glasses = !!enabled;
    avatar.setParameters(withGlasses(controller.snapshot().parameters));
    avatar.advance(0);
  }

  function render(seconds = 0) {
    if (disposed) return getState();
    const state = controller.snapshot();
    const pose = controller.advance(seconds);
    avatar.setSwayGain(state.options.hair ? Math.min(1, state.motionStrength / 100) : 0);
    avatar.setParameters(withGlasses(pose));
    avatar.advance(state.paused || state.hidden ? 0 : Math.max(0, Math.min(.1, Number.isFinite(seconds) ? seconds : 0)));
    return getState();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    controller.dispose();
    avatar.destroy();
  }
  render();
  return { controller, render, getState, setGlasses, dispose };
}
