// Local hair/ribbon response driven by the host's normalized head pose.
// No DOM, clocks, timers, or RAF: geometry and scheduling belong to the caller.
// Accept a complete 12 fps host interval; long gaps still rebase below.
const MAX_STEP = .1;
const MAX_GAP = .25;
const VELOCITY_SECONDS = .06;
const finite = value => Number.isFinite(value) ? value : 0;
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const input = value => Math.abs(finite(value)) < 1e-5 ? 0 : clamp(finite(value), 1);
const PROFILES = {
  front: { hz: 2, damping: .68, bias: [3, .7], inertia: [7, 1.25], limit: [14, 3] },
  back: { hz: 2.6, damping: .76, bias: [1.5, .35], inertia: [3, .65], limit: [7, 1.5] },
  ribbon: { hz: 1.5, damping: .62, bias: [2, .45], inertia: [9, 1.8], limit: [18, 3] },
};

export function createSecondaryDynamics() {
  const rows = Object.entries(PROFILES).map(([name, profile]) => {
    const omega = 2 * Math.PI * profile.hz;
    return { name, ...profile, omega, decay: profile.damping * omega,
      oscillation: omega * Math.sqrt(1 - profile.damping ** 2),
      axes: [0, 1].map(() => ({ position: 0, velocity: 0, target: 0 })) };
  });
  let lastTime = null, previous = [0, 0], inputVelocity = [0, 0];
  const snapshot = () => {
    const result = {};
    for (const row of rows) result[row.name] = { x: row.axes[0].position, y: row.axes[1].position };
    result.active = rows.some(row => row.axes.some(axis => axis.position !== 0));
    return result;
  };
  function reset() {
    lastTime = null; previous = [0, 0]; inputVelocity = [0, 0];
    for (const row of rows) for (const axis of row.axes) Object.assign(axis, { position: 0, velocity: 0, target: 0 });
    return snapshot();
  }
  // Artwork may be replaced while this spring is moving. Transfer the full
  // integrator state, including momentum and input history, on the host clock.
  function captureState() {
    return { lastTime, previous: [...previous], inputVelocity: [...inputVelocity],
      axes: rows.map(row => row.axes.map(axis => ({ ...axis }))) };
  }
  function restoreState(state) {
    const pair = values => Array.isArray(values) && values.length === 2 && values.every(Number.isFinite);
    if (!state || !(state.lastTime === null || Number.isFinite(state.lastTime)) || !pair(state.previous) || !pair(state.inputVelocity)
      || !Array.isArray(state.axes) || state.axes.length !== rows.length || state.axes.some(axes => !Array.isArray(axes) || axes.length !== 2
        || axes.some(axis => !['position', 'velocity', 'target'].every(key => Number.isFinite(axis?.[key]))))) {
      throw new Error('Invalid secondary motion state');
    }
    lastTime = state.lastTime; previous = [...state.previous]; inputVelocity = [...state.inputVelocity];
    rows.forEach((row, r) => row.axes.forEach((axis, i) => {
      const saved = state.axes[r][i];
      Object.assign(axis, { position: saved.position, velocity: saved.velocity, target: saved.target });
    }));
    return snapshot();
  }
  function targets(values, strength) {
    return rows.map(row => values.map((value, i) =>
      clamp((row.bias[i] * value - row.inertia[i] * inputVelocity[i]) * strength, row.limit[i])));
  }
  function prime(now, values, strength) {
    lastTime = now; previous = values; inputVelocity = [0, 0];
    const next = targets(values, strength);
    rows.forEach((row, r) => row.axes.forEach((axis, i) => { axis.target = next[r][i]; }));
  }
  function update(time, dt, { x = 0, y = 0, enabled = true, still = false, strength = 1 } = {}) {
    strength = Math.max(0, Math.min(1.6, finite(strength)));
    if (!enabled || still || strength === 0) return reset();
    const now = Number.isFinite(time) ? time : lastTime ?? 0, values = [input(x), input(y)];
    if (lastTime === null || now < lastTime) {
      reset(); prime(now, values, strength); return snapshot();
    }
    const elapsed = now - lastTime, step = Math.min(MAX_STEP, elapsed, Math.max(0, finite(dt)));
    // Reading/rendering a pose again at the same host timestamp is a no-op,
    // including the derivative history needed by the next advancing frame.
    if (elapsed === 0) return snapshot();
    if (elapsed > MAX_GAP || step === 0) {
      // Rebase changed input across pauses; never turn a hidden interval into
      // a pointer-velocity impulse on resume.
      prime(now, values, strength); return snapshot();
    }
    const velocityMix = -Math.expm1(-step / VELOCITY_SECONDS);
    for (let i = 0; i < 2; i++) {
      // This form stays finite for tiny positive time steps as well as avoiding
      // an inflated derivative when a delayed host frame is capped at 100 ms.
      inputVelocity[i] = inputVelocity[i] * (1 - velocityMix) + (values[i] - previous[i]) * (velocityMix / elapsed);
      if (values[i] === previous[i] && Math.abs(inputVelocity[i]) < 1e-4) inputVelocity[i] = 0;
    }
    previous = values; lastTime = now;
    const next = targets(values, strength);
    rows.forEach((row, r) => {
      const decay = Math.exp(-row.decay * step), cosine = Math.cos(row.oscillation * step);
      const sine = Math.sin(row.oscillation * step) / row.oscillation;
      row.axes.forEach((axis, i) => {
        // Exact damped-spring evolution over one bounded host step. Averaging
        // the old/new drive avoids adding a frame of phase lead at low rates.
        const target = next[r][i], midpoint = (axis.target + target) / 2;
        const offset = axis.position - midpoint, velocity = axis.velocity;
        axis.position = midpoint + decay * (offset * cosine + (velocity + row.decay * offset) * sine);
        axis.velocity = decay * (velocity * cosine - (row.decay * velocity + row.omega ** 2 * offset) * sine);
        const bounded = clamp(axis.position, row.limit[i]);
        if (bounded !== axis.position) {
          axis.position = bounded;
          if (axis.velocity * bounded > 0) axis.velocity = 0;
        }
        // Exact rest (including a held, nonzero bias) prevents endless tiny
        // geometry writes. The input dead zone lets host return noise settle.
        if (Math.abs(target - axis.target) < 1e-5 && Math.abs(axis.position - target) < .001 && Math.abs(axis.velocity) < .01) {
          axis.position = target; axis.velocity = 0;
        }
        axis.target = target;
      });
    });
    return snapshot();
  }
  return { update, reset, captureState, restoreState };
}
