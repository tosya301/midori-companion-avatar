// The three Lil outfits share the same vertex math. Their rigs still own
// attachment weights, eyebrow curves, hair sampling and the body pivot.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function createLilDeformer({ deformBase, hairAt, browAt, pivotX, pivotY, motion, clothLag }) {
  const point = [0, 0], strand = [0, 0], brow = [0, 0];
  return function deformLayer(layer, pose, physics, hair, rotation) {
    if (layer.layer.visible === false) return;
    const { rest, pos } = layer.mesh;
    const fixed = layer.owner === 'fixed', body = layer.owner === 'body';
    const base = motion ? { ...pose, breath: 0 } : pose;
    const smile = clamp(pose.expressionSoftSmile, 0, 1);
    const thought = clamp(pose.expressionThoughtful, 0, 1);
    const breath = motion && body ? clamp(pose.breath, 0, 1.1) : 0;
    const scaleX = clamp(pose.tapScaleX ?? 1, .98, 1.02);
    const scaleY = clamp(pose.tapScaleY ?? 1, .98, 1.02);
    const scale = motion && (scaleX !== 1 || scaleY !== 1);
    const follow = body && clothLag, lag = follow ? clothLag() : 0;
    const cos = rotation[0], sin = rotation[1], curve = hair[layer.name];
    if (!curve) strand.fill(0);
    if (!layer.angryBrow) brow.fill(0);
    for (let index = 0; index < layer.W.length; index++) {
      const w = layer.W[index], i = index * 2;
      const x = rest[i], y = rest[i + 1];
      if (curve) hairAt(w.hairProgress, curve, strand);
      if (fixed) {
        point[0] = x;
        point[1] = y;
      } else {
        const lift = w.softSmileDy * smile + w.thoughtfulDy * thought;
        if (layer.angryBrow) browAt(x, layer.angryBrow, pose.expressionAngry, brow);
        deformBase(x + brow[0], y + lift + brow[1], w, base, physics, point);
        if (breath) {
          point[0] += w.torsoDx * breath;
          point[1] += w.torsoDy * breath;
        }
        if (w.pin) {
          point[0] += (x - point[0]) * w.pin;
          point[1] += (y - point[1]) * w.pin;
        }
      }
      const dx = point[0] - pivotX, dy = point[1] - pivotY;
      // Preserve the original Float32 rounding between rotation and rebound.
      pos[i] = pivotX + dx * cos - dy * sin + strand[0];
      pos[i + 1] = pivotY + dx * sin + dy * cos + strand[1];
      if (scale) {
        pos[i] = pivotX + (pos[i] - pivotX) * scaleX;
        pos[i + 1] = pivotY + (pos[i + 1] - pivotY) * scaleY;
      }
      if (follow) {
        pos[i] += lag * w.clothFollow;
        pos[i] += (x - pos[i]) * w.groundPin;
        pos[i + 1] += (y - pos[i + 1]) * w.groundPin;
      }
    }
  };
}
