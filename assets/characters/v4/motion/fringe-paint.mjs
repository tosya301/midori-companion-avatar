import {FRINGE_PAINT, FRINGE_GRADIENTS} from './fringe-paint-data.mjs';

import {installFringeDetails, validateFringeDetails} from './fringe-details.mjs';

const NS = 'http://www.w3.org/2000/svg';
const installed = new WeakMap();

// After gaze/face/seam repairs, before accents and motion capture. The lower
// strand has original, static-eye and foreground copies plus four black masks.
export function installFringePaint(svg) {
  if (installed.has(svg)) return installed.get(svg);
  const original = svg.querySelector('#mg4-original');
  validateFringeDetails(svg);
  if(svg.querySelector('#mg4-fringe-paint-defs'))throw Error('Fringe paint: existing paint definitions');
  const defs = svg.ownerDocument.createElementNS(NS, 'defs');
  defs.id='mg4-fringe-paint-defs';
  const paths = [...svg.querySelectorAll('path')];
  const saved = [];
  for (const spec of FRINGE_PAINT) {
    const source = original?.children[spec.index];
    const copies = paths.filter(path => path.getAttribute('d') === spec.d);
    const masks = copies.filter(node => node.closest('mask'));
    const visible = copies.filter(node => !node.closest('mask'));
    if (!defs || source?.getAttribute('d') !== spec.d ||
        source.getAttribute('fill') !== spec.fill || !visible.includes(source) ||
        copies.length !== spec.copies || masks.length !== spec.masks ||
        masks.some(node => node.getAttribute('fill') !== 'black') ||
        visible.some(node => node.getAttribute('fill') !== spec.fill ||
          (node.hasAttribute('stroke') && ![spec.fill,'none'].includes(node.getAttribute('stroke'))))) {
      throw new Error(`Fringe paint: source ${spec.source} no longer matches`);
    }
    saved.push(...visible.map(node => ({spec, node, stroke:node.getAttribute('stroke')})));
  }
  if (FRINGE_GRADIENTS.some(spec => svg.querySelector(`[id="${spec.id}"]`))) {
    throw new Error('Fringe paint: unexpected existing gradient');
  }
  svg.append(defs);
  const gradients = FRINGE_GRADIENTS.map(spec => {
    const gradient = svg.ownerDocument.createElementNS(NS, 'linearGradient');
    gradient.id = spec.id;
    for (const [key, value] of Object.entries(spec.attributes)) gradient.setAttribute(key, value);
    for (const [offset, color] of spec.stops) {
      const stop = svg.ownerDocument.createElementNS(NS, 'stop');
      stop.setAttribute('offset', offset);
      stop.setAttribute('stop-color', color);
      gradient.append(stop);
    }
    defs.append(gradient);
    return gradient;
  });
  for (const {spec, node, stroke} of saved) {
    const fill = `url(#${spec.gradient})`;
    node.setAttribute('fill', fill);
    if (stroke === spec.fill) node.setAttribute('stroke', fill);
    node.setAttribute('data-fringe-color-repair', spec.source);
  }
  const details=installFringeDetails(svg,defs);
  let disposed = false;
  const api = {count:saved.length, dispose() {
    if (disposed) return;
    for (const {spec, node, stroke} of saved) {
      node.setAttribute('fill', spec.fill);
      if (stroke === null) node.removeAttribute('stroke');
      else node.setAttribute('stroke', stroke);
      node.removeAttribute('data-fringe-color-repair');
    }
    details.dispose();
    gradients.forEach(node => node.remove());
    defs.remove();
    installed.delete(svg);
    disposed = true;
  }};
  installed.set(svg, api);
  return api;
}
