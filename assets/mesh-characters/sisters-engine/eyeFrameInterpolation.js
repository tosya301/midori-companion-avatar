// Opt-in native eyes interpolate one material and its visibility field. The
// iris stays a single sample; legacy or separately positioned pupil frames
// must continue using their existing nearest-frame path.
export function createEyeFrameSampler(frames, capability) {
  if (!capability) return null;
  if (capability.type !== 'linear-premultiplied'
    || !Number.isFinite(capability.maxStep) || capability.maxStep <= 0 || capability.maxStep > 1) {
    throw new Error('Invalid native eye interpolation capability');
  }
  const families = new Map();
  for (const frame of frames) {
    if (!frame.layer?.nativeGaze || !Number.isFinite(frame.openness)
      || frame.openness < 0 || frame.openness > 1 || !Number.isFinite(frame.smile ?? 0)) {
      throw new Error('Interpolated eyes require native gaze and finite frame coordinates');
    }
    const smile = frame.smile ?? 0;
    if (!families.has(smile)) families.set(smile, []);
    families.get(smile).push(frame);
  }
  if (!families.size) throw new Error('Interpolated eye frames are missing');
  for (const family of families.values()) {
    family.sort((a, b) => a.openness - b.openness);
    const first = family[0];
    if (first.openness !== 0 || family.at(-1).openness !== 1) {
      throw new Error('Interpolated eye family must include closed and open endpoints');
    }
    for (let i = 0; i < family.length; i++) {
      const frame = family[i];
      const native = frame.layer.nativeGaze;
      if (frame.eye !== first.eye || frame.rect.length !== 4
        || frame.rect.some((value, index) => value !== first.rect[index])
        || native.iris !== first.layer.nativeGaze.iris
        || native.background !== first.layer.nativeGaze.background) {
        throw new Error('Interpolated eye frames must share their rect and single iris/background');
      }
      if (i && (frame.openness <= family[i - 1].openness
        || frame.openness - family[i - 1].openness > capability.maxStep + 1e-9)) {
        throw new Error('Interpolated eye frames exceed their declared maximum step');
      }
    }
  }
  return (openness, smile = 0) => {
    const open = Math.max(0, Math.min(1, Number.isFinite(openness) ? openness : 0));
    // Never dissolve different eyelash families. Their existing controller
    // handover reopens the current family to its shared full-open endpoint.
    let family, distance = Infinity;
    for (const [value, candidate] of families) {
      const current = Math.abs(value - smile);
      if (current < distance) { family = candidate; distance = current; }
    }
    let low = 0, high = family.length - 1;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (family[middle].openness < open) low = middle + 1;
      else high = middle;
    }
    const upper = family[low];
    if (!low || upper.openness === open) return { lower: upper, upper, amount: 0, openness: open };
    const lower = family[low - 1];
    return { lower, upper, amount: (open - lower.openness) / (upper.openness - lower.openness), openness: open };
  };
}
