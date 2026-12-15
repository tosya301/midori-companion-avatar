// The desktop receives screen-relative attention targets; its face controller owns head and eyes.
// Use an independent, critically damped response for the heavier upper torso.
export function createShoulderFollow(modelId) {
  const white = modelId === 'milky-white';
  const rate = white ? 5.45 : 5.95;
  let targetX = 0, targetY = 0;
  const x = { value: 0, velocity: 0 }, y = { value: 0, velocity: 0 };
  function advance(axis, target, dt) {
    const delta = axis.value - target, velocity = axis.velocity + rate * delta;
    const decay = Math.exp(-rate * dt);
    axis.value = target + (delta + velocity * dt) * decay;
    axis.velocity = (axis.velocity - rate * velocity * dt) * decay;
    if (Math.abs(axis.value-target)<.00002 && Math.abs(axis.velocity)<.0001) {
      axis.value=target; axis.velocity=0;
    }
  }
  return {
    point(horizontal, vertical) {
      targetX = Math.max(-1, Math.min(1, horizontal || 0));
      targetY = Math.max(-1, Math.min(1, vertical || 0));
    },
    sample(state, dt) {
      const enabled = !state.hidden && !state.paused && state.options.headFollow && state.options.sway && state.motionStrength > 0;
      if (!enabled) {
        x.value = y.value = x.velocity = y.velocity = 0;
      } else {
        advance(x, targetX, dt); advance(y, targetY, dt);
      }
      const gain = state.motionStrength / 100;
      // Retain the authored high-strength limit while keeping the 100–160% slider responsive.
      const strength = gain <= 1 ? gain : 1 + (gain-1)*(.35/.6);
      return { bodyAngleX: x.value * strength * (white ? 6.7 : 7.4), bodyAngleZ: x.value * strength * (white ? 1.45 : 1.8),
        shoulderLift: y.value * strength };
    },
  };
}
