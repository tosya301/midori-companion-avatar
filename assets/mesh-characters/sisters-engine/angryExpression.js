const clamp = (value, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(value) ? value : 0));
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
const validRect = rect => Array.isArray(rect) && rect.length === 4 && rect.every(Number.isFinite) && rect[2] > 0 && rect[3] > 0;

/** Authoring stays optional: older semantic projects keep their original render path. */
export function validateAngryManifest(manifest) {
  if (manifest?.version !== 1 || !manifest.cleanHead?.file || !validRect(manifest.cleanHead.rect)
    || !Array.isArray(manifest.brows) || manifest.brows.length !== 2) throw new Error('Incomplete angry expression manifest');
  const sides = new Set();
  for (const brow of manifest.brows) {
    if (![0, 1].includes(brow.eye) || sides.has(brow.eye) || !brow.file || !validRect(brow.rect)
      || ![brow.outerX, brow.innerX, brow.innerDown, brow.outerUp, brow.innerShift].every(Number.isFinite)
      || brow.innerX === brow.outerX) throw new Error('Invalid angry brow definition');
    sides.add(brow.eye);
  }
  const eyes = manifest.eyes ?? [];
  if (!Array.isArray(eyes)) throw new Error('Invalid angry eyelid definitions');
  sides.clear();
  for (const eye of eyes) {
    if (![0, 1].includes(eye.eye) || sides.has(eye.eye) || !eye.mask || !eye.protect || !validRect(eye.rect)
      || ![eye.outerX, eye.innerX, eye.innerDown, eye.outerUp].every(Number.isFinite) || eye.innerX === eye.outerX
      || !Array.isArray(eye.verticalBand) || eye.verticalBand.length !== 4 || !eye.verticalBand.every(Number.isFinite)
      || eye.verticalBand.some((value, i, band) => i > 0 && value <= band[i - 1])) throw new Error('Invalid angry eyelid definition');
    sides.add(eye.eye);
  }
  return manifest;
}

/** Repositions extracted original eyebrow pixels, without touching underlying hair or skin. */
export function angryBrowOffset(x, definition, amount, out = [0, 0]) {
  const intensity = clamp(amount);
  const inner = clamp((x - definition.outerX) / (definition.innerX - definition.outerX));
  out[0] = definition.innerShift * inner * intensity || 0;
  out[1] = (definition.innerDown * inner - definition.outerUp * (1 - inner)) * intensity || 0;
  return out;
}

/** Native closed/smile drawings remain intact, with no angular deformation at closure. */
export function angryLidAmount(amount, openness, smile = 0) {
  return clamp(amount) * smooth((clamp(openness) - .22) / .48) * (1 - clamp(smile));
}

/** Two filtered textures cannot reconstruct one raster exactly at a shared edge.
 * Fade the authored replacement surface in continuously before full brow motion. */
export function angrySurfaceFade(amount) {
  return smooth(clamp(amount) / .05);
}
