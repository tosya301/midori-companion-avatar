function themeSeededRandom(seed) {
  return function nextRandom() {
    let value = seed += 0x6d2b79f5;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

// Distant points sit on whole device pixels. Only the brighter stars animate,
// so a quiet sky never needs a full-screen paint loop.
function paintStars(layer, width, height, dpr) {
  const random = themeSeededRandom(0x4d49444f);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  const count = Math.min(1800, Math.max(130, Math.round(width * height / 2150)));
  const fragment = document.createDocumentFragment();
  fragment.append(canvas);
  const palette = ['#e8f5ff', '#ccdcff', '#a9c7ff', '#f6fbff', '#fff1ce', '#bcfff2'];
  for (let i = 0; i < count; i++) {
    const x = random(), y = random();
    const color = palette[Math.floor(random() * palette.length)];
    const magnitude = random() ** 3;
    const px = Math.round(x * canvas.width), py = Math.round(y * canvas.height);
    if (magnitude < .81) {
      const size = Math.max(1, Math.round((.68 + magnitude * 1.2) * dpr));
      ctx.fillStyle = color;
      ctx.globalAlpha = .18 + magnitude * .73;
      ctx.fillRect(px, py, size, size);
      continue;
    }
    const star = document.createElement('i');
    star.className = 'night-star';
    if (magnitude > .92) star.classList.add('is-focus');
    star.style.left = px / dpr + 'px';
    star.style.top = py / dpr + 'px';
    star.style.color = color;
    star.style.animationDuration = (3 + random() * 5).toFixed(2) + 's';
    star.style.animationDelay = (-random() * 9).toFixed(2) + 's';
    fragment.append(star);
  }
  layer.replaceChildren(fragment);
}

// Keep the existing cadence, travel distance and speed independent of the stroke.
const METEOR_RATE = .70;
const METEOR_LENGTH = .935;
const METEOR_SPEED = 1.10;

// Paint once on the physical pixel grid. The path is a quadratic Bézier
// with its control point directly above the midpoint, so x determines t.
// Measure across the curve's normal to keep the same weight at every angle.
function drawMeteor(x, y, run, drop, bend, color) {
  const dpr = Math.min(devicePixelRatio, 3);
  const pad = Math.ceil(5 * dpr);
  const left = Math.floor((x - run) * dpr) - pad;
  const top = Math.floor(y * dpr) - pad;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(x * dpr) + pad - left;
  canvas.height = Math.ceil((y + drop) * dpr) + pad - top;
  canvas.className = 'shooting-star';
  canvas.style.left = left / dpr + 'px';
  canvas.style.top = top / dpr + 'px';
  canvas.style.width = canvas.width / dpr + 'px';
  canvas.style.height = canvas.height / dpr + 'px';

  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  const [r, g, b] = color;
  for (let col = 0; col < canvas.width; col++) {
    const dx = x - (left + col + .5) / dpr;
    const t = Math.min(1, Math.max(0, dx / run));
    const center = y + drop * t - 2 * bend * t * (1 - t);
    const slope = (drop + 2 * bend * (2 * t - 1)) / run;
    const normal = Math.hypot(1, slope);
    const row = center * dpr - top - .5;
    const reach = pad * normal;
    const end = Math.min(canvas.height, Math.ceil(row + reach));
    // Carry 8-bit rounding error down this column to keep the stroke centre smooth.
    let alphaError = 0;
    for (let j = Math.max(0, Math.floor(row - reach)); j < end; j++) {
      const dy = (j - row) / dpr;
      const distance2 = dx < 0 || dx > run ? (dx - run * t) ** 2 + dy ** 2 : (dy / normal) ** 2;
      // A fine, continuous core with a faint fringe. No clipped polygon
      // edge or rotated bitmap, even on a single-density screen.
      const alpha = .68 * Math.exp(-distance2 / .78) + .12 * Math.exp(-distance2 / 3.6);
      const offset = (j * canvas.width + col) * 4;
      pixels.data[offset] = r;
      pixels.data[offset + 1] = g;
      pixels.data[offset + 2] = b;
      const coverage = 255 * alpha + alphaError;
      pixels.data[offset + 3] = coverage;
      alphaError = coverage - pixels.data[offset + 3];
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

function flyMeteor(field) {
  const w = field.clientWidth, h = field.clientHeight;
  if (!w || !h) return;
  const between = (lo, hi) => lo + Math.random() * (hi - lo);
  const narrow = w < h;
  // Keep the bright part of each flight visible on either side of the moon.
  const start = narrow ? between(.65, .96)
    : Math.random() < .5 ? between(.3, .43) : between(.88, .99);
  const run = Math.min(w * (narrow ? between(.43, .59) : between(.24, .35)), h * .78) * METEOR_LENGTH;
  const drop = run * between(.31, .62);
  const y = (narrow ? between(.035, .1) : between(.04, .48)) * h;
  const duration = between(920, 1360) * METEOR_LENGTH / METEOR_SPEED;
  const tint = Math.random();
  const color = tint < .09 ? [245, 229, 178] : tint < .15 ? [164, 212, 204] : [237, 245, 243];
  const bend = Math.min(between(16, 28), run * .05);
  const meteor = drawMeteor(start * w, y, run, drop, bend, color);
  meteor.style.setProperty('--flight', duration + 'ms');
  meteor.addEventListener('animationend', () => meteor.remove(), { once: true });
  field.append(meteor);
}

export function setupNightSky(field, preview) {
  const layer = document.createElement('div');
  layer.className = 'night-stars';
  field.append(layer);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const visible = () => root.dataset.theme === 'night' && !document.hidden
    && !['transparent', 'chromakey'].includes(root.dataset.bg);
  let timer, lastSize;
  function resize() {
    if (!visible()) return;
    const width = field.clientWidth, height = field.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    const size = [width, height, dpr].join('/');
    if (size === lastSize || !width || !height) return;
    lastSize = size;
    paintStars(layer, width, height, dpr);
  }
  function launch() {
    if (!visible() || motion.matches) return;
    flyMeteor(field);
    timer = setTimeout(launch, (5200 + Math.random() * 4800) / METEOR_RATE);
  }
  function sync() {
    clearTimeout(timer);
    field.querySelector('.shooting-star')?.remove();
    if (!visible()) return;
    resize();
    if (motion.matches) return;
    timer = setTimeout(launch, preview ? 180 : (2400 + Math.random() * 2600) / METEOR_RATE);
    preview = false;
  }
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  return sync;
}
