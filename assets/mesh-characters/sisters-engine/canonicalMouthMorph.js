// One interpolated canonical mouth, including the adjoining lip color. The
// renderer owns the resulting texture; this helper never draws two mouth poses.
const smooth = value => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
const coordinateCounts = { M: 2, C: 6, Z: 0 };

function coordinates(commands, values, visit) {
  let offset = 0;
  for (const command of commands) {
    const count = coordinateCounts[command];
    if (count === undefined) throw new Error(`Unsupported canonical mouth command: ${command}`);
    visit(command, values.slice(offset, offset + count)); offset += count;
  }
  if (offset !== values.length) throw new Error('Canonical mouth coordinate count does not match commands');
}

function cubicAt(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}
function extrema(p0, p1, p2, p3) {
  const a = -p0 + 3 * p1 - 3 * p2 + p3, b = 2 * (p0 - 2 * p1 + p2), c = p1 - p0;
  if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
  const d = b * b - 4 * a * c;
  if (d < 0) return [];
  const root = Math.sqrt(d);
  return [(-b + root) / (2 * a), (-b - root) / (2 * a)];
}

/** Actual curve bounds, required by SVG's objectBoundingBox gradients. */
export function canonicalPathBounds(commands, values) {
  let x = 0, y = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const include = (px, py) => { minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py); };
  coordinates(commands, values, (command, points) => {
    if (command === 'M') { [x, y] = points; include(x, y); }
    if (command === 'C') {
      const [x1, y1, x2, y2, x3, y3] = points;
      for (const t of [...extrema(x, x1, x2, x3), ...extrema(y, y1, y2, y3)]) {
        if (t > 0 && t < 1) include(cubicAt(x, x1, x2, x3, t), cubicAt(y, y1, y2, y3, t));
      }
      include(x3, y3); x = x3; y = y3;
    }
  });
  return [minX, minY, maxX - minX, maxY - minY];
}

export function canonicalMouthWeights(data, weights) {
  const names = Object.keys(data.poses), normalized = {};
  let sum = 0;
  for (const [id, value] of Object.entries(weights ?? {})) {
    if (Number.isFinite(value) && value > 0 && !Object.hasOwn(data.poses, id)) throw new Error(`Unknown canonical mouth pose: ${id}`);
  }
  for (const id of names) { const value = weights?.[id]; normalized[id] = Number.isFinite(value) ? Math.max(0, value) : 0; sum += normalized[id]; }
  if (sum === 0) { normalized.natural = 1; return normalized; }
  for (const id of names) normalized[id] /= sum;
  return normalized;
}

/** Convex coordinates retain one cavity and the matching external lip edge. */
export function blendCanonicalMouth(data, weights) {
  const entries = Object.entries(canonicalMouthWeights(data, weights)).filter(([, weight]) => weight > 0);
  return data.paths.map((style, i) => {
    const values = new Array(data.poses[entries[0][0]].paths[i].values.length).fill(0);
    let opacity = 0;
    for (const [id, weight] of entries) {
      const pose = data.poses[id].paths[i];
      for (let j = 0; j < values.length; j++) values[j] += pose.values[j] * weight;
      opacity += pose.opacity * weight;
    }
    return { ...style, values, opacity };
  });
}

/** Exact integer-area coverage, averaging color in premultiplied alpha space.
 * @param {ArrayLike<number>} source
 * @param {number} width
 * @param {number} height
 * @param {number} factor
 * @param {Uint8ClampedArray | null} destination
 */
export function areaAverageRgba(source, width, height, factor, destination = null) {
  if (!Number.isInteger(factor) || factor < 1 || !Number.isInteger(width) || !Number.isInteger(height)
    || width <= 0 || height <= 0 || width % factor || height % factor || source.length !== width * height * 4) {
    throw new Error('Invalid canonical mouth area-average dimensions');
  }
  const outWidth = width / factor, outHeight = height / factor, samples = factor * factor;
  const output = destination ?? new Uint8ClampedArray(outWidth * outHeight * 4);
  if (output.length !== outWidth * outHeight * 4) throw new Error('Invalid canonical mouth area-average destination');
  for (let y = 0; y < outHeight; y++) for (let x = 0; x < outWidth; x++) {
    let red = 0, green = 0, blue = 0, alpha = 0;
    for (let dy = 0; dy < factor; dy++) for (let dx = 0; dx < factor; dx++) {
      const i = ((y * factor + dy) * width + x * factor + dx) * 4, a = source[i + 3];
      alpha += a; red += source[i] * a; green += source[i + 1] * a; blue += source[i + 2] * a;
    }
    const i = (y * outWidth + x) * 4, coverage = Math.round(alpha / samples);
    output[i] = coverage ? Math.round(red / alpha) : 0;
    output[i + 1] = coverage ? Math.round(green / alpha) : 0;
    output[i + 2] = coverage ? Math.round(blue / alpha) : 0;
    output[i + 3] = coverage;
  }
  return output;
}

function path2d(commands, values) {
  const path = new Path2D();
  coordinates(commands, values, (command, points) => {
    if (command === 'M') path.moveTo(...points);
    else if (command === 'C') path.bezierCurveTo(...points);
    else path.closePath();
  });
  return path;
}
function stopColor(stop) {
  const opacity = stop.opacity ?? 1;
  if (opacity === 1) return stop.color;
  const hex = /^#([\da-f]{6})$/i.exec(stop.color);
  if (hex) { const value = parseInt(hex[1], 16); return `rgba(${value >> 16},${value >> 8 & 255},${value & 255},${opacity})`; }
  throw new Error('Non-opaque canonical gradient stop must use six-digit hex');
}
function fillStyle(context, path, gradients) {
  const match = /^url\(#([^)]*)\)$/.exec(path.fill);
  if (!match) return path.fill;
  const spec = gradients[match[1]], [x, y, w, h] = canonicalPathBounds(path.commands, path.values);
  const gradient = context.createLinearGradient(x + w * spec.x1, y + h * spec.y1, x + w * spec.x2, y + h * spec.y2);
  for (const stop of spec.stops) gradient.addColorStop(stop.offset, stopColor(stop));
  return gradient;
}
function validate(data) {
  if (data.version !== 1 || data.paths?.length !== 9 || !data.poses?.natural) throw new Error('Invalid canonical mouth morph dataset');
  if (!Array.isArray(data.rect) || data.rect.length !== 4 || !data.rect.every(Number.isFinite)
    || !Number.isInteger(data.rect[2]) || !Number.isInteger(data.rect[3]) || data.rect[2] <= 0 || data.rect[3] <= 0) throw new Error('Invalid canonical mouth patch rectangle');
  const { scale, dx, dy } = data.transform ?? {};
  if (![scale, dx, dy].every(Number.isFinite) || scale <= 0) throw new Error('Invalid canonical mouth placement');
  for (const [id, pose] of Object.entries(data.poses)) {
    if (pose.paths?.length !== 9) throw new Error(`Incomplete canonical mouth pose: ${id}`);
    pose.paths.forEach((path, i) => {
      if (!Array.isArray(path.values) || !path.values.every(Number.isFinite) || !Number.isFinite(path.opacity) || path.opacity < 0 || path.opacity > 1) throw new Error(`Invalid canonical mouth values: ${id}`);
      coordinates(data.paths[i].commands, path.values, () => {});
    });
  }
  for (const style of data.paths) {
    const match = /^url\(#([^)]*)\)$/.exec(style.fill);
    if (match) {
      const spec = data.gradients?.[match[1]];
      if (!spec || ![spec.x1, spec.y1, spec.x2, spec.y2].every(Number.isFinite) || !Array.isArray(spec.stops) || !spec.stops.length) throw new Error(`Missing canonical mouth gradient: ${match[1]}`);
      for (const stop of spec.stops) if (!Number.isFinite(stop.offset) || stop.offset < 0 || stop.offset > 1 || typeof stop.color !== 'string') throw new Error('Invalid canonical mouth gradient stop');
    }
  }
}
function surface(width, height, willReadFrequently = false) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently });
  if (!context) throw new Error('Canonical mouth morph requires a 2D canvas');
  return { canvas, context };
}

/** loadImage resolves native/clean paths relative to this dataset. */
export async function createCanonicalMouthMorph(data, loadImage) {
  validate(data);
  const [native, clean] = await Promise.all([loadImage(data.native), loadImage(data.clean)]);
  const [x, y, width, height] = data.rect, resolution = data.renderScale ?? 4;
  if (!Number.isInteger(resolution) || resolution < 1 || resolution > 8) throw new Error('Invalid canonical mouth render scale');
  for (const image of [native, clean]) if (image.width !== width || image.height !== height) throw new Error('Canonical mouth underpaint dimensions differ from patch');
  const output = surface(width, height), target = surface(width, height), art = surface(width * resolution, height * resolution, true);
  const coverage = surface(width, height), coveragePixels = coverage.context.createImageData(width, height);
  const { scale, dx, dy } = data.transform;
  let previous = null;
  function render(weights) {
    const normalized = canonicalMouthWeights(data, weights);
    if (previous && Object.keys(normalized).every(id => Math.abs(normalized[id] - previous[id]) < 1e-12)) return false;
    const restWeight = Object.entries(normalized).reduce((sum, [id, weight]) =>
      sum + ((id === 'natural' || data.poses[id].nativeRest === true) ? weight : 0), 0);
    const bridge = smooth((1 - restWeight) / (data.lowOpenBridgeEnd ?? .0625));
    const ctx = output.context;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'copy'; ctx.globalAlpha = 1;
    if (bridge === 0) ctx.drawImage(native, 0, 0);
    else {
      const paths = blendCanonicalMouth(data, normalized), geometry = paths.map(path => path2d(path.commands, path.values));
      const draw = art.context;
      draw.setTransform(1, 0, 0, 1, 0, 0); draw.clearRect(0, 0, art.canvas.width, art.canvas.height);
      draw.setTransform(resolution * scale, 0, 0, resolution * scale, resolution * (dx - x), resolution * (dy - y));
      paths.forEach((path, i) => {
        if (path.opacity <= 0) return;
        draw.save(); draw.globalAlpha = path.opacity;
        if (path.clip) draw.clip(geometry[2]);
        draw.fillStyle = fillStyle(draw, path, data.gradients);
        draw.fill(geometry[i]); draw.restore();
      });
      const sampled = draw.getImageData(0, 0, art.canvas.width, art.canvas.height);
      areaAverageRgba(sampled.data, art.canvas.width, art.canvas.height, resolution, coveragePixels.data);
      coverage.context.putImageData(coveragePixels, 0, 0);
      const backing = target.context;
      backing.globalCompositeOperation = 'copy'; backing.globalAlpha = 1; backing.drawImage(clean, 0, 0);
      backing.globalCompositeOperation = 'source-over';
      backing.drawImage(coverage.canvas, 0, 0);
      // Add premultiplied contributions, keeping the patch's feather alpha.
      // Source-over would increase edge alpha and expose a rectangular skin seam.
      ctx.globalAlpha = bridge; ctx.drawImage(target.canvas, 0, 0);
      if (bridge < 1) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - bridge; ctx.drawImage(native, 0, 0); }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; previous = normalized;
    return true;
  }
  return { canvas: output.canvas, render };
}
