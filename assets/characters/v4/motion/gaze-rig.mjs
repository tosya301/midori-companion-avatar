import DATA from './gaze-data.mjs?v=expressions-r15-7';

const NS = 'http://www.w3.org/2000/svg';
const installed = new WeakMap();
let serial = 0;
const clamp = v => Number.isFinite(Number(v)) ? Math.max(-1, Math.min(1, Number(v))) : 0;

/**
 * A small, native-path gaze rig for the accepted Milky Green V4 SVG.
 * Install after expression setup, before reorganizing the original artwork.
 * The caller owns timing and pointer smoothing; this module starts no RAF.
 * Coordinates: [-1, 1], positive x = viewer right, positive y = down.
 * Existing mg4-clip-* apertures remain the sole eyelid clipping authority.
 * setGaze(0,0) restores the untouched original use, exactly.
 */
export function installGaze(svg, { maxX = DATA.range.x, maxY = DATA.range.y, maxDownY } = {}) {
  if (installed.has(svg)) return installed.get(svg);
  if (!svg?.querySelector) throw new TypeError('installGaze requires an inline SVG element');
  const original = svg.querySelector('#mg4-original');
  if (!original) throw new Error('Gaze rig: missing mg4-original');
  const eyeRows = ['left', 'right'].map(side => {
    const host = svg.querySelector(`#mg4-iris-${side}`);
    const aperture = svg.querySelector(`#mg4-clip-${side}`);
    if (!host || !aperture) throw new Error(`Gaze rig: missing ${side} eye aperture`);
    return { side, host, nativeChildren: [...host.children] };
  });
  const id = `mg4-gaze-${++serial}`;
  const doc = svg.ownerDocument;
  const element = (tag, attrs = {}) => {
    const n = doc.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, String(value));
    return n;
  };
  const defs = element('defs', { id: `${id}-defs`, 'data-gaze-owned': '' });
  svg.prepend(defs);
  // The approved expression setup appends one isolated brow/hair color repair.
  // Existing source indices stay unchanged; only recognized trailing additions
  // are accepted, so unrelated regrouping still fails explicitly.
  const extra=[...original.children].slice(DATA.sourceChildCount);
  if (original.children.length < DATA.sourceChildCount || extra.some(n=>n.id!=='mg4-brow-hair-color-fix-left')) {
    defs.remove();
    throw new Error('Gaze rig must be installed before original artwork regrouping');
  }
  const movingIndices = new Set(Object.values(DATA.eyes).flatMap(eye => eye.paths.map(p => p.sourceIndex)));
  const backgroundId = `${id}-static-eye-art`;
  const background = element('g', { id: backgroundId });
  for (const index of DATA.fixedCandidateIndices) {
    if (movingIndices.has(index)) continue;
    const copy = original.children[index].cloneNode(true);
    copy.removeAttribute('id');
    for (const child of copy.querySelectorAll('[id]')) child.removeAttribute('id');
    for (const child of copy.querySelectorAll('animate,animateTransform')) child.remove();
    background.append(copy);
  }
  defs.append(background);
  const rows = [];
  for (const { side, host, nativeChildren } of eyeRows) {
    const data = DATA.eyes[side];
    const footprintId = `${id}-${side}-iris-footprint`;
    const blockId = `${id}-${side}-foreground`;
    const scleraId = `${id}-${side}-sclera`;
    const gradient = element('linearGradient', { id: scleraId, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 615, x2: 0, y2: 643 });
    for (const [offset, color] of [[0, '#c2c2c7'], [.45, '#e2dce0'], [1, side === 'left' ? '#f7ecec' : '#f8eded']]) {
      gradient.append(element('stop', { offset, 'stop-color': color }));
    }
    const footprint = element('clipPath', { id: footprintId, clipPathUnits: 'userSpaceOnUse' });
    for (const p of data.paths) footprint.append(element('path', { d: p.d }));
    const foregroundClip = element('clipPath', { id: blockId, clipPathUnits: 'userSpaceOnUse' });
    for (const p of data.blockers) foregroundClip.append(element('path', { d: p.d }));
    defs.append(gradient, footprint, foregroundClip);
    const native = element('g', { 'data-gaze-native': side });
    for (const child of nativeChildren) native.append(child);
    const gaze = element('g', { 'data-gaze-reconstruction': side, display: 'none' });
    gaze.append(element('rect', { x: 760, y: 570, width: 390, height: 120, fill: `url(#${scleraId})`, 'clip-path': `url(#${footprintId})` }));
    gaze.append(element('use', { href: `#${backgroundId}` }));
    const iris = element('g', { 'data-gaze-moving-iris': side });
    for (const p of [...data.completion, ...data.paths]) iris.append(element('path', { d: p.d, fill: p.fill }));
    gaze.append(iris, element('use', { href: '#mg4-original', 'clip-path': `url(#${blockId})` }));
    host.append(native, gaze);
    rows.push({ host, nativeChildren, native, gaze, iris });
  }
  // Preserve the established horizontal/upward ranges. The desktop may opt
  // into a longer downward travel without changing normalized gaze or lids.
  const horizontalRange = Math.max(0, Math.min(10, Number(maxX) || 0));
  const upwardRange = Math.max(0, Math.min(5, Number(maxY) || 0));
  const downwardRange = maxDownY === undefined ? upwardRange
    : Math.max(0, Math.min(7, Number(maxDownY) || 0));
  const setChanged=(node,name,value)=>{if(node.getAttribute(name)!==value)node.setAttribute(name,value);};
  let disposed = false;
  let currentX = 0, currentY = 0;
  const api = {
    version: DATA.version,
    setGaze(x = 0, y = 0) {
      if (disposed) return;
      currentX = clamp(x); currentY = clamp(y);
      const magnitude = Math.hypot(currentX, currentY);
      const atRest = magnitude < 1e-5;
      const fadeT = Math.min(1, magnitude / .2);
      const opacity = fadeT * fadeT * (3 - 2 * fadeT);
      const dx = currentX * horizontalRange;
      const dy = currentY * (currentY > 0 ? downwardRange : upwardRange);
      for (const { native, gaze, iris } of rows) {
        setChanged(native,'display', opacity < 1 ? 'inline' : 'none');
        setChanged(gaze,'display', atRest ? 'none' : 'inline');
        setChanged(gaze,'opacity', opacity.toFixed(6));
        setChanged(iris,'transform', `translate(${dx.toFixed(4)} ${dy.toFixed(4)})`);
      }
      setChanged(svg,'data-gaze-x',currentX.toFixed(4));
      setChanged(svg,'data-gaze-y',currentY.toFixed(4));
    },
    get state() { return { x: currentX, y: currentY }; },
    dispose() {
      if (disposed) return;
      for (const { host, nativeChildren, native, gaze } of rows) {
        for (const child of nativeChildren) host.insertBefore(child, native);
        native.remove(); gaze.remove();
      }
      defs.remove();
      delete svg.dataset.gazeX; delete svg.dataset.gazeY;
      installed.delete(svg);
      disposed = true;
    },
  };
  installed.set(svg, api);
  api.setGaze(0, 0);
  return api;
}
