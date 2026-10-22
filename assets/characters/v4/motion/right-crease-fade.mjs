// True upper-lid creases, separate from the spectacle rim and lash remnants.
// Install before expression accents / pitch collect the SVG paths. The host's
// existing eye weights own the fade; this module has no clock or geometry loop.
import {liftRightUpperFrame,refineRightNativeFrame} from './right-frame-refinement.mjs?v=expressions-r15-7';
const NS = 'http://www.w3.org/2000/svg';
const SOURCES = ['2556', '2557'];
const NUMBER = /[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;

function splitMixedFrame(svg, closedSourceSvg) {
  const metadata = closedSourceSvg?.querySelector('#mg4-upper-fold-cleanup-data');
  if (!metadata) throw new Error('Right crease fade needs the reference fold boundaries');
  const fold = JSON.parse(metadata.textContent);
  const opened = fold.open?.match(/[MCZ][^MCZ]*/g), closed = fold.closed?.match(/[MCZ][^MCZ]*/g);
  // Source 2599 joins a small returning crease to the long inner spectacle arc.
  // The approved closed reference already specifies their exact shared seam.
  // Reverse only that seam to obtain a closed outline for the upper branch.
  // The fixed frame is refined separately below; the crease ink stays original.
  if (opened?.length !== 25 || closed?.length !== 25
    || opened.slice(3,21).some((part,i) => part !== closed[i+3])) {
    throw new Error('Right crease/frame split no longer matches the reference');
  }
  const end = opened[20].match(NUMBER).map(Number).slice(-2);
  const bridge = closed[21].match(NUMBER).map(Number);
  if (bridge.length !== 6) throw new Error('Invalid right crease/frame seam');
  const reversed = `C${bridge[2]},${bridge[3]} ${bridge[0]},${bridge[1]} ${end[0]},${end[1]} `;
  const branch = opened.slice(0,3).join('') + reversed + opened.slice(21,24).join('') + 'Z';
  const copies = [...svg.querySelectorAll('path')].filter(node => node.getAttribute('d') === fold.open);
  const source = copies.find(node => node.closest('#mg4-original'));
  if (!source || copies.length !== fold.count) throw new Error('Missing mixed right crease/frame copies');
  return {source, branch, frame: refineRightNativeFrame(fold.closed), copies, open: fold.open};
}

export function installRightCreaseFade(svg, {closedSourceSvg = svg} = {}) {
  if (!svg?.querySelectorAll) throw new TypeError('Right crease fade needs a live SVG');
  if (svg.querySelector('[data-right-crease-fade]')) throw new Error('Right crease fade already installed');
  const original = svg.querySelector('#mg4-original');
  const frame = svg.querySelector('#mg4-upper-rim-right');
  const skin = svg.querySelector('#mg4-smile-lid-shadow-right');
  if (!original || !frame || !skin || frame.parentElement !== skin.parentElement) {
    throw new Error('Right crease fade needs the original artwork and separate right eye paint');
  }
  const siblings = [...frame.parentElement.children];
  if (siblings.indexOf(frame) <= siblings.indexOf(skin)) throw new Error('Right crease paint order is incompatible');
  const all = [...svg.querySelectorAll('path')];
  // The original is a defs group rendered by <use>. Its two foreground copies
  // fill the socket/cap cutouts. Hide only paint copies of these exact strokes:
  // never the black protection paths in masks, nor paths sharing another id.
  const rows = SOURCES.map(source => {
    const tagged = all.filter(node => node.getAttribute('data-source-path') === source
      && !node.closest('mask,clipPath,defs'));
    const reference = tagged[0];
    if (!reference) throw new Error('Missing right crease source ' + source);
    const d = reference.getAttribute('d'), fill = reference.getAttribute('fill');
    if (!d || !fill || tagged.some(node => node.getAttribute('d') !== d || node.getAttribute('fill') !== fill)) {
      throw new Error('Right crease source copies disagree: ' + source);
    }
    const paint = all.filter(node => node.getAttribute('d') === d && node.getAttribute('fill') === fill
      && !node.closest('mask,clipPath') && (original.contains(node) || !node.closest('defs')));
    const sourceNode = paint.find(node => original.contains(node));
    if (!sourceNode) throw new Error('Missing original right crease ' + source);
    return {source, sourceNode, paint};
  });
  const mixed = splitMixedFrame(svg, closedSourceSvg);
  const originalRimD=frame.getAttribute('d'), refinedRimD=liftRightUpperFrame(originalRimD);
  const layer = svg.ownerDocument.createElementNS(NS, 'g');
  layer.setAttribute('id', 'mg4-right-crease-fade');
  layer.setAttribute('data-right-crease-fade', 'open-weight');
  layer.setAttribute('pointer-events', 'none');
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('opacity', '1');
  const saved = [];
  for (const row of rows) {
    const path = row.sourceNode.cloneNode(true);
    path.setAttribute('id', 'mg4-right-crease-' + row.source);
    path.setAttribute('data-right-crease-source', row.source);
    layer.append(path);
    for (const node of row.paint) saved.push({node, display: node.getAttribute('display')});
  }
  const branch = mixed.source.cloneNode(true);
  branch.setAttribute('id', 'mg4-right-crease-2599-branch');
  branch.setAttribute('data-right-crease-source', '2599-branch');
  branch.setAttribute('d', mixed.branch);
  layer.append(branch);
  // A sibling after the skin coverage avoids multiplying this opacity by the
  // old smile*closure skin weight or its moving lash protection mask. Neither
  // crease overlaps the static hair here, so no moving hair/lash mask is reused.
  frame.parentElement.insertBefore(layer, frame);
  for (const {node} of saved) node.setAttribute('display', 'none');
  for (const node of mixed.copies) node.setAttribute('d', mixed.frame);
  frame.setAttribute('d',refinedRimD);
  let open = 1, disposed = false;
  function apply(value) {
    if (disposed) return getState();
    const weight = typeof value === 'number' ? value : value?.right?.open ?? value?.open;
    if (!Number.isFinite(weight)) throw new TypeError('Right crease openness must be finite');
    open = Math.max(0, Math.min(1, weight));
    // The legacy adapter still restores its source-driven fold geometry before
    // this call. Override just the known mixed source in paint AND protection:
    // its frame remains full-strength; its separated crease fades once above
    // the skin. All other mask copies and lash handoff weights remain untouched.
    for (const node of mixed.copies) node.setAttribute('d', mixed.frame);
    // Openness already has the eye controller's easing. Applying a second
    // easing curve would make the fold and lid stop matching during a blink.
    layer.setAttribute('opacity', String(open));
    return getState();
  }
  function getState() {
    return {open, opacity: open, sources: [...SOURCES,'2599-branch'], hiddenPaintCopies: saved.length, frameCopies: mixed.copies.length, disposed};
  }
  function uninstall() {
    if (disposed) return;
    for (const {node, display} of saved) {
      if (display === null) node.removeAttribute('display');
      else node.setAttribute('display', display);
    }
    for (const node of mixed.copies) node.setAttribute('d', mixed.open);
    frame.setAttribute('d',originalRimD);
    layer.remove();
    disposed = true;
  }
  return {layer, apply, getState, uninstall, dispose: uninstall};
}
