// Each wardrobe has a different skin patch and registration. Geometry,
// pigments and motion belong to the two original V4 / ML3 drawings only.
import { masters } from './curves.mjs';
export const forms = [
  'a',
  'i',
  'u',
  'e',
  'o',
  'jaU',
  'yu',
  'eh',
  'er',
  'mbp',
  'fv',
  'tdnl',
  'sz',
  'sh',
  'kg',
  'n',
  'rest',
];
export const placements = {
  v4: ['v4', 56.6, 20.5, 1],
  determined: ['v4', 56.6, 28.5, 1],
  'milky-white': ['v4', 60.6, 26.84, 1],
  'milky-black': ['v4', 71.81, 31.62, 1.18667],
  swimsuit: ['v4', 37.3, 15.6, 0.66],
  lil: ['ml3', 87, 50, 1],
  'lil-casual': ['ml3', 53.6, 32.1, 0.59],
  'lil-maid': ['ml3', 56.8, 33.9, 0.625],
};
const clamp = (x) => Math.max(0, Math.min(1, x));
const gradients = {
  'mt-mouth-depth': [
    [0, '#6c423c'],
    [0.36, '#81473f'],
    [1, '#a9675a'],
  ],
  'mt-tongue-tone': [
    [0, '#cf8579'],
    [0.6, '#dd9788'],
    [1, '#e4a495'],
  ],
  'mlt-mouth-depth': [
    [0, '#854951'],
    [0.32, '#ac5f67'],
    [0.74, '#cf858c'],
    [1, '#d99799'],
  ],
  'mlt-tongue-tone': [
    [0, '#eaa0a4'],
    [0.55, '#ecaaaa'],
    [1, '#efb7b2'],
  ],
};
// Perceptual targets in original drawing units. Lip rounding, mouth width and
// jaw excursion are independent. Tongue tip and teeth use their own contours.
// [roundness, width, height, tooth span, tooth depth, tongue lift, upper arch, lip offset]
// a/i/e keep the established tooth scale. Other targets use a fraction
// of the opening and a depth below the upper edge, in drawing units.
const recipes = {
  v4: {
    a: [0, 68, 24.7, 1, 1, 0, 0, 0],
    i: [0, 79, 10.8, 1.3, 1.26, 0, 1.8, -0.6],
    u: [1, 19, 15, 0, 0, 0, 0, 2.5],
    e: [0.05, 73, 17.8, 1.08, 0.97, 0, 0.72, -0.3],
    o: [1, 27, 27, 0, 0, 0, 0, 0],
    jaU: [0.57, 36, 10.5, 0, 0, 0, 0, 2],
    yu: [0.96, 23, 12, 0, 0, 0, 0.35, 2.8],
    eh: [0.32, 51, 20, 0.63, 2.2, -0.8, 0.4, 1.2],
    er: [0.62, 41, 16, 0, 0, 4, 0.6, 1.4],
    mbp: [0, 66, 0, 0, 0, 0, 0, 0.7],
    fv: [0.04, 55, 9.7, 0.7, 3.29, -1, 1, 1.5],
    tdnl: [0.06, 59, 14, 0.62, 2.4, 4.1, 0.7, 0.7],
    sz: [0, 71, 7.6, 0.74, 3.07, -1.8, 0.5, 0.75],
    sh: [0.64, 36, 9.7, 0.64, 2.39, -1, 0.25, 1.2],
    kg: [0.23, 46, 14, 0.59, 1.86, -2.8, 0.2, 0.95],
    n: [0.23, 47, 4.7, 0, 0, 1, 0.9, 1.9],
  },
  ml3: {
    a: [0, 74, 43, 1, 1, 0, 0, 0],
    i: [0, 80, 16, 1.1, 1, 0, 0, 0],
    u: [1, 22, 21, 0, 0, 0, 0, 2.8],
    e: [0.04, 79, 27, 1.24, 1.04, 0, 1, 0],
    o: [1, 32, 35, 0, 0, 0, 0, 1],
    jaU: [0.48, 40, 15, 0, 0, 0, 0, 2],
    yu: [1, 26, 13, 0, 0, 0, 0.4, 3],
    eh: [0.32, 56, 30, 0.415, 1.68, -2, 0.1, 0.4],
    er: [0.66, 43, 21, 0, 0, 5, 0.4, 1.4],
    mbp: [0, 72, 0, 0, 0, 0, 0, 1],
    fv: [0.1, 54, 13.5, 0.535, 3.03, -3, 0.5, 1],
    tdnl: [0.12, 62, 19, 0.47, 1.66, 4.4, 0.4, 0.2],
    sz: [0, 70, 10, 0.585, 2.73, -4, 0.3, 0],
    sh: [0.65, 43, 13, 0.46, 1.92, -2, 0, 1],
    kg: [0.2, 55, 23, 0.39, 1.48, -5, 0, 1],
    n: [0.24, 51, 8, 0, 0, 1.5, 0.9, 1.5],
  },
};
function channel(layer, values) {
  const path = new Path2D();
  path.moveTo(values[0], values[1]);
  for (let i = 2; i < values.length; i += 6) path.bezierCurveTo(...values.slice(i, i + 6));
  path.closePath();
  return path;
}
function extents(xy) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let i = 2; i < xy.length; i += 6)
    for (let t = 0; t <= 16; t++) {
      const a = t / 16,
        b = 1 - a,
        coord = (j) =>
          b ** 3 * xy[i + j - 2] +
          3 * a * b * b * xy[i + j] +
          3 * b * a * a * xy[i + j + 2] +
          a ** 3 * xy[i + j + 4];
      const x = coord(0),
        y = coord(1);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  return { cx: (x0 + x1) / 2, y0, y1, w: x1 - x0, h: y1 - y0 };
}
const lerp = (x, y, t) => x + (y - x) * t;
function derive(family, form) {
  const { layers, paths } = masters[family];
  if (form === 'rest') return paths.rest;
  const [r, w, h, teeth, depth, lift, arch, dy] = recipes[family][form];
  const chibi = family === 'ml3',
    closed = form === 'mbp';
  const source = closed ? paths.rest : chibi && form === 'i' ? paths.spread : paths.open;
  const points = source.map(([, a], i) => a.map((x, j) => lerp(x, paths.round[i][1][j], r)));
  const box = extents(points[layers.findIndex((x) => x.key === 'cavity')]);
  const fitX = w / box.w,
    fitY = closed ? 0.83 : h / box.h;
  const result = layers.map(({ key }, i) => {
    const values = points[i],
      isInner = key === 'inner_depth',
      isTooth = key === 'teeth',
      isTongue = key === 'tongue';
    let alpha = source[i][0];
    if (!closed && isTooth) alpha = teeth ? 1 : 0;
    const mapped = [];
    for (let j = 0; j < values.length; j += 2) {
      let x = (values[j] - box.cx) * fitX,
        y = (values[j + 1] - box.y0) * fitY;
      if (closed) {
        y += chibi ? 1.6 : 0.45;
      } else {
        if (isTooth) {
          const normalY = values[j + 1] - box.y0;
          x *= teeth || 1; // Retract behind the lip without collapsing to a point.
          y = normalY * depth + 0.15;
        }
        // Move the tip, never lift the underside of the tongue off the lower lip.
        const tip = isTongue && (lift <= 0 || j <= (chibi ? 8 : 14) || j >= values.length - 4);
        if (tip) y -= lift * (1 - Math.min(1, Math.abs(x) / (w * 0.65)) ** 2);
        // Preserve the ML3 contour even in a very narrow consonant.
        if (chibi && isInner && fitY < 0.76) y += (1 - fitY) * (0.9 - (1.8 * y) / h);
        // The lip follows the closed line at the corners, without a second edge.
        if (key === 'upper_lip' || isTooth || isInner || key === 'cavity' || key === 'left_corner')
          y += arch * (1 - Math.min(1, (2 * x) / w) ** 2) * Math.max(0, 1 - y / h);
        if (key === 'lip_shadow' && !chibi && h < 14) y += 0.5;
        if (form === 'fv' && (key === 'cavity' || isInner || key === 'lip_shadow'))
          y -= 1.65 * clamp(y / h) * (1 - Math.min(1, (2 * x) / w) ** 2);
        if (form === 'er' && tip) y -= 0.85 * Math.sin((x / w) * Math.PI * 2);
      }
      mapped.push(x, y + dy);
    }
    return [alpha, mapped];
  });
  const idx = layers.findIndex((l) => l.key === 'teeth');
  if (teeth && form !== 'a' && form !== 'i' && form !== 'e') {
    // Use the original broad, tapered incisor silhouette. Scaling the whole
    // round pose first used to shrink these into isolated white notches.
    const original = paths.open[idx][1];
    const bounds = extents(original);
    const edge = result[layers.findIndex((l) => l.key === (chibi ? 'inner_depth' : 'cavity'))][1];
    const tooth = result[idx][1];
    for (let j = 0; j < original.length; j += 2) {
      const x = (original[j] - bounds.cx) * ((w * teeth) / bounds.w);
      const fraction = (original[j + 1] - original[1]) / (bounds.y1 - original[1]);
      tooth[j] = x;
      tooth[j + 1] = edgeAt(edge, x, chibi) + (j === 2 || j === 4 ? -2 : fraction * (depth + 0.22) - 0.22);
    }
  }
  return result;
}

// Both masters start their upper opening on curve six. The V4 contour has
// a second segment to the right of its central dip. The x values increase
// along the segment, so its y at the tooth can be found by bisection.
function edgeAt(edge, x, chibi) {
  const i = !chibi && x > edge[36] ? 36 : 30;
  const coord = (j, t) => {
    const u = 1 - t;
    return (
      u * u * u * edge[j] +
      3 * u * u * t * edge[j + 2] +
      3 * u * t * t * edge[j + 4] +
      t * t * t * edge[j + 6]
    );
  };
  let lo = 0,
    hi = 1;
  for (let k = 0; k < 13; k++) {
    const t = (lo + hi) / 2;
    if (coord(i, t) < x) lo = t;
    else hi = t;
  }
  return coord(i + 1, (lo + hi) / 2);
}

// Interpolate exposure relative to the upper lip. Linear interpolation in
// canvas coordinates detaches the teeth when the resting smile curves up.
function dentalRig(family, layers, targets) {
  const chibi = family === 'ml3';
  const edgeIndex = layers.findIndex((l) => l.key === (chibi ? 'inner_depth' : 'cavity'));
  const index = layers.findIndex((l) => l.key === 'teeth');
  const profiles = {};
  for (const [form, shape] of Object.entries(targets)) {
    const [alpha, points] = shape[index];
    const edge = shape[edgeIndex][1];
    profiles[form] = points.map((v, j) => {
      if (j % 2 === 0) return v;
      if (!alpha) return j === 3 || j === 5 ? -2 : -0.25;
      return v - edgeAt(edge, points[j - 1], chibi);
    });
  }
  return { profiles, edgeIndex };
}
const shapes = Object.fromEntries(
  ['v4', 'ml3'].map((f) => [f, Object.fromEntries(forms.map((form) => [form, derive(f, form)]))])
);
const dentition = Object.fromEntries(
  Object.entries(shapes).map(([family, targets]) => [
    family,
    dentalRig(family, masters[family].layers, targets),
  ])
);
export function resolveArt(model) {
  const place = placements[model];
  if (!place) throw Error('Unknown speech rig ' + model);
  const [family, x, y, scale] = place;
  return { family, x, y, scale, shapes: shapes[family], layers: masters[family].layers };
}
export function makePainter(model, skin, width, height, factor = 3) {
  const { family, x, y, scale, layers, shapes: targets } = resolveArt(model);
  const canvas = document.createElement('canvas');
  canvas.width = width * factor;
  canvas.height = height * factor;
  const ctx = canvas.getContext('2d');
  let previous = '';
  function paint({ shape, amount = 1, from = shape, mix = 1 }) {
    if (!Object.hasOwn(targets, shape)) shape = 'rest';
    if (!Object.hasOwn(targets, from)) from = shape;
    const level = Math.round(clamp(amount) * 64) / 64,
      t = Math.round(clamp(mix) * 32) / 32;
    const key = shape + '|' + from + '|' + level + '|' + t;
    if (key === previous) return false;
    previous = key;
    ctx.setTransform(factor, 0, 0, factor, 0, 0);
    ctx.globalCompositeOperation = 'copy';
    ctx.globalAlpha = 1;
    ctx.drawImage(skin, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    let clip, edge;
    const { profiles, edgeIndex } = dentition[family];
    layers.forEach((layer, i) => {
      const [ra, rest] = targets.rest[i],
        [aa, origin] = targets[from][i],
        [ba, target] = targets[shape][i];
      const opacity = lerp(ra, lerp(aa, ba, t), level);
      if (opacity < 0.002) return;
      const values = rest.map((v, j) => lerp(v, lerp(origin[j], target[j], t), level));
      if (i === edgeIndex) edge = values;
      if (layer.key === 'teeth' && (level < 1 || (from !== shape && t > 0 && t < 1))) {
        for (let j = 1; j < values.length; j += 2) {
          const offset = lerp(profiles[from][j], profiles[shape][j], t);
          values[j] = edgeAt(edge, values[j - 1], family === 'ml3') + lerp(profiles.rest[j], offset, level);
        }
      }
      const path = channel(layer, values);
      if (layer.key === 'cavity' || (family === 'ml3' && layer.key === 'inner_depth')) clip = path;
      ctx.save();
      if (layer.clip) ctx.clip(clip);
      const stops = gradients[layer.fill.slice(5, -1)];
      if (stops) {
        const { y0, y1 } = extents(values);
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        for (const [n, c] of stops) g.addColorStop(n, c);
        ctx.fillStyle = g;
      } else ctx.fillStyle = layer.fill;
      ctx.globalAlpha = opacity;
      if (family === 'ml3' && layer.key === 'cavity') {
        ctx.strokeStyle = layer.fill;
        ctx.lineWidth = 0.4;
        ctx.lineJoin = 'round';
        ctx.stroke(path);
      }
      ctx.fill(path);
      ctx.restore();
    });
    return true;
  }
  return { paint, canvas };
}

// No secondary animation clock. The current host pose belongs to its canvas.
// All textures are allocated, drawn and released by the character's renderer.
const poses = new WeakMap();
export function driveLips(canvas, art) {
  if (art && forms.includes(art.shape)) poses.set(canvas, art);
  else poses.delete(canvas);
}
export async function addLipLayer(renderer, model, rect, make) {
  const dir = model === 'v4' || model === 'determined' ? 'fullbody/model' : 'mesh-characters/' + model;
  const file = model.startsWith('milky-')
    ? 'mouth-morph/clean.png'
    : (model === 'determined' ? 'determined-v22' : 'mouth-frames') + '/phonetic-skin.png';
  const skin = new Image();
  skin.src = new URL('../../../../assets/' + dir + '/built/' + file, import.meta.url).href;
  await skin.decode();
  // Reuse the artist's exact closed pose during a voiced pause. The
  // determined bank has an open resting face, so keep its closed curve.
  const closed = model === 'determined' ? null : new Image();
  if (closed) {
    const filename = model.startsWith('milky-')
      ? 'mouth-morph/native.png'
      : 'mouth-frames/' +
        (model === 'v4' ? 'mouth_a_00.png' : model === 'swimsuit' ? 'mouth-a-0.png' : 'a-00.png');
    closed.src = new URL('../../../../assets/' + dir + '/built/' + filename, import.meta.url).href;
    await closed.decode();
  }
  let closedLast = false;
  const item = make(skin),
    gl = renderer.gl;
  item.layer.visible = false;
  const pencil = makePainter(model, skin, rect[2], rect[3], 2);
  return (enabled = true) => {
    const art = enabled && poses.get(renderer.canvas);
    item.layer.visible = !!art;
    if (!art) return null;
    const isClosed = !!closed && art.shape === 'rest';
    if (isClosed ? !closedLast : pencil.paint(art) || closedLast) {
      closedLast = isClosed;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, item.layer.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, isClosed ? closed : pencil.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    return item;
  };
}
