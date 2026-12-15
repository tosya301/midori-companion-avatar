const clamp = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// Separate PNG locks only. These springs never assign motion to face/clothing
// vertices, and are independent of the classic model's reference physics.
export function hairProgress(x, y, definition, protectedRects = []) {
  let weight = smooth((y - definition.rootY) / (definition.tipY - definition.rootY));
  // Cheek locks have their own measured eye/glasses boundary. The older large
  // protection rectangles deliberately include those previously static locks.
  const inherited = definition.protectedRectsOverride ?? protectedRects;
  const feather = definition.protectionFeather ?? 28;
  for (const [px, py, width, height] of [...inherited, ...(definition.protectedRects ?? [])]) {
    const distance = Math.hypot(Math.max(px - x, 0, x - px - width), Math.max(py - y, 0, y - py - height));
    weight *= smooth(distance / feather);
  }
  for (const seam of definition.seams ?? []) {
    let distance = Infinity;
    for (let i = 1; i < seam.points.length; i++) {
      const [ax, ay] = seam.points[i - 1], [bx, by] = seam.points[i];
      const dx = bx - ax, dy = by - ay;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
      distance = Math.min(distance, Math.hypot(x - ax - dx * t, y - ay - dy * t));
    }
    weight *= smooth((distance - seam.core) / seam.feather);
  }
  return weight;
}

// Base-excited damped modes: world-space mass position follows the transformed
// attachment. Equivalent to u'' + 2*zeta*omega*u' + omega²*u = -base''.
// A small world-space drag adds air resistance. Unlike a speed-to-offset target,
// this preserves momentum through reversals and reacts immediately to a moving base.
export function createHairDynamics(definitions, measureBase = (_def, pose) => clamp(pose.angleX, -30, 30)) {
  const states = definitions.map(def => ({ def, initialized: false, base: [0, 0, 0], anchor: 0, x: [0, 0, 0], v: [0, 0, 0], nodes: [[0, 0], [0, 0], [0, 0], [0, 0]] }));
  const output = Object.fromEntries(states.map(state => [state.def.name, state.nodes]));
  let time = 0;
  return {
    step(pose, seconds, gain = 1) {
      const dt = clamp(seconds, 0, .1);
      gain = clamp(gain, 0, 2);
      const steps = Math.ceil(dt * 240), h = steps ? dt / steps : 0;
      const windGain = pose.hairWind === undefined ? 1 : clamp(pose.hairWind, 0, 1);
      for (const state of states) {
        const { def, x, v, nodes } = state;
        const base = [0, 1, 2].map(index => measureBase(def, pose, index));
        state.anchor = measureBase(def, pose, -1);
        if (!state.initialized || !gain) {
          state.initialized = true; state.base = [...base];
          x.splice(0, 3, ...base); v.fill(0);
          for (const node of nodes) node.fill(0);
        }
        if (!gain || !dt) continue;
        const start = state.base;
        const baseVelocity = base.map((value, index) => (value - start[index]) / dt);
        for (let step = 0; step < steps; step++) {
          const t = time + (step + 1) * h;
          const wind = (Math.sin(t * 1.25 + def.phase) * .72 + Math.sin(t * 2.13 + def.phase * .7) * .28) * def.wind * windGain;
          for (let i = 0; i < 3; i++) {
            // Stiffer near the root, softer at the tip. All three modes receive
            // the real base motion, not three cascaded copies of a delayed signal.
            const attachment = start[i] + (base[i] - start[i]) * (step + 1) / steps;
            const omega = def.frequency * [1.8, 1.35, 1][i];
            const damping = def.damping ?? .62;
            const airDrag = def.airDrag ?? .4;
            const acceleration = (attachment + wind - x[i]) * omega * omega
              - 2 * damping * omega * (v[i] - baseVelocity[i]) - airDrag * v[i];
            v[i] += acceleration * h;
            x[i] += v[i] * h;
            const displacement = x[i] - attachment;
            if (Math.abs(displacement) > def.maxX) {
              x[i] = attachment + clamp(displacement, -def.maxX, def.maxX);
              // The support limit is not a spring: discard outward energy.
              if ((v[i] - baseVelocity[i]) * displacement > 0) v[i] = baseVelocity[i];
            }
          }
        }
        state.base = base;
        for (let i = 0; i < 3; i++) {
          const amount = (i + 1) / 3;
          const offset = x[i] - base[i];
          nodes[i + 1][0] = clamp(offset * gain, -def.maxX, def.maxX) * amount;
          // Small-angle arc shortening is quadratic and smooth through zero.
          const length = Math.max(1, (def.tipY - def.rootY) * amount);
          nodes[i + 1][1] = -Math.min(def.maxY, nodes[i + 1][0] ** 2 / (2 * length));
        }
      }
      time += dt;
      return output;
    },
    snapshot() {
      return Object.fromEntries(states.map(state => [state.def.name, { anchorX: state.anchor, modeTargets: [...state.base], nodes: state.nodes.map(node => [...node]) }]));
    },
  };
}

export function hairOffset(progress, nodes, out) {
  const f = clamp(progress, 0, 1) * 3, index = Math.min(2, Math.floor(f)), amount = f - index;
  out[0] = nodes[index][0] + (nodes[index + 1][0] - nodes[index][0]) * amount;
  out[1] = nodes[index][1] + (nodes[index + 1][1] - nodes[index][1]) * amount;
  return out;
}
