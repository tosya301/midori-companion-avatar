// The three portraits end at a crop, above the natural support point.
// Use one continuous world rotation after local head, torso and breath motion.
// With the pivot below the crop, even the very last row travels horizontally.
export function portraitSway(ambientRoll) {
  const degrees = Math.max(-.7, Math.min(.7, ambientRoll || 0));
  // Match the 20% reduction of the full-length V4 controller.
  const angle = degrees * .8 * Math.PI / 180;
  return { angle, sin: Math.sin(angle), cosDelta: Math.cos(angle) - 1 };
}

export function applyPortraitSway(point, sway, centerX, height) {
  if (!sway.angle) return point;
  const x = point[0] - centerX;
  const y = point[1] - 1.2 * height;
  // Keep the horizontal cut flush with the viewport. Only the vertical
  // displacement eases out in the last 6%, to avoid a transparent wedge.
  const t = Math.max(0, Math.min(1, (height - point[1]) / (.06 * height)));
  point[0] += x * sway.cosDelta - y * sway.sin;
  point[1] += (x * sway.sin + y * sway.cosDelta) * t * t * (3 - 2 * t);
  return point;
}
