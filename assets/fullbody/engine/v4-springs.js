import { createSecondaryDynamics } from './secondary-dynamics.js';

// Both V4 views use the same unshifted hair coordinates. The cheek locks
// keep their own shorter, independent chains. The lily stays on the head.
const regions = [
  ['hair-front-left', 'front', 1],
  ['hair-outer-left', 'back', 1],
  ['hair-back-left', 'back', 1],
  ['hair-back-right', 'back', 1],
  ['hair-curl-right', 'back', 1],
  ['ribbon-tail', 'ribbon', 1],
  ['bow-chain', 'back', .44],
];

function smooth(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function hairWeight(name, x, progress) {
  if (name === 'hair-back-left') return progress * (1 - smooth((x - 835) / 80));
  if (name === 'hair-back-right') return progress * smooth((x - 1008) / 102);
  return progress;
}

export function createPortraitSprings() {
  const springs = createSecondaryDynamics();
  let pose = springs.reset();
  return {
    advance({elapsed, options, ambient, motionStrength, hidden, paused}, dt) {
      // Aim already carries the current presence profile. Convert positive-up
      // pitch to source Y and apply strength only once, as in the SVG rig.
      if (hidden || paused) return;
      pose = springs.update(elapsed, dt, {
        x: ambient.headX, y: -ambient.headY, strength: motionStrength / 100,
        enabled: options.hair && options.headFollow && options.follow,
      });
    },
    apply(nodes) {
      // Mesh progress already includes seam pins. Replace the projected lag
      // with local displacement and leave the pinned root at zero.
      for (const [name, group, gain] of regions) {
        const chain = nodes[name];
        if (!chain) continue;
        const p = pose[group];
        for (let i = 1; i < chain.length; i++) {
          const t = gain * i / (chain.length - 1);
          chain[i][0] = t * p.x;
          chain[i][1] = t * p.y;
        }
      }
    },
  };
}
