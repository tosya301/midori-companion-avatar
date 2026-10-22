// Remove only the iris-border part of the legacy mixed lash path while gaze is
// active. Call after installGaze. Keep the caller's existing gaze amplitudes.
const NS = 'http://www.w3.org/2000/svg';
let serial = 0;
const numeric = /[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
function rimFragment(d) {
  const commands = d.match(/[MCZ][^MCZ]*/g);
  if (!commands || commands.length !== 12 || commands[0][0] !== 'M' || commands[11][0] !== 'Z' || commands.slice(1, 11).some(c => c[0] !== 'C')) {
    throw new Error('Right iris rim repair: unexpected mixed-lash topology');
  }
  const start = commands[4].match(numeric).slice(-2).join(' ');
  return `M ${start} ${commands.slice(5, 9).join(' ')} L ${start} Z`;
}
export function installGazeRightRimRepair(svg, gaze) {
  const target = svg.querySelector('#mg4-lash-right-2551');
  if (!target || !svg.querySelector('#mg4-clip-right') || !gaze?.setGaze) throw new Error('Right iris rim repair: missing gaze/eye components');
  rimFragment(target.getAttribute('d'));
  const previousMask = target.getAttribute('mask');
  if (previousMask) throw new Error('Right iris rim repair: target already has a mask');
  const make = (tag, attrs = {}) => {
    const node = svg.ownerDocument.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };
  const id = `mg4-gaze-right-rim-${++serial}`;
  const defs = make('defs', { 'data-gaze-right-rim-repair': '' });
  const mask = make('mask', { id, maskUnits: 'userSpaceOnUse', x: 990, y: 550, width: 160, height: 180, style: 'mask-type:luminance' });
  mask.append(make('rect', { x: 990, y: 550, width: 160, height: 180, fill: 'white' }));
  // Aperture clipping prevents altering the approved closed-eye outline.
  const clip = make('g', { 'clip-path': 'url(#mg4-clip-right)' });
  const cut = make('path', { fill: 'black', opacity: 0, d: rimFragment(target.getAttribute('d')) });
  clip.append(cut); mask.append(clip); defs.append(mask); svg.prepend(defs);
  const previousSet = gaze.setGaze;
  const previousDispose = gaze.dispose;
  let disposed = false,lastSource=null,lastFragment=null;
  const setChanged=(node,name,value)=>{if(node.getAttribute(name)!==value)node.setAttribute(name,value);};
  const update = () => {
    const { x, y } = gaze.state;
    const t = Math.min(1, Math.hypot(x, y) / .2);
    const opacity = t * t * (3 - 2 * t);
    // Keep dormant geometry canonical too, so returning to center cannot retain
    // a stale mask from an earlier eyelid expression.
    const source=target.getAttribute('d');
    if(source!==lastSource){lastSource=source;lastFragment=rimFragment(source);}
    setChanged(cut,'d',lastFragment);
    setChanged(cut,'opacity',String(opacity));
    if (opacity === 0) {if(target.hasAttribute('mask'))target.removeAttribute('mask');}
    else {
      setChanged(target,'mask',`url(#${id})`);
    }
  };
  function setGaze(x, y) { const value = previousSet.call(gaze, x, y); if (!disposed) update(); return value; }
  function removeRepair() {
    if (disposed) return;
    target.removeAttribute('mask'); defs.remove();
    if (gaze.setGaze === setGaze) gaze.setGaze = previousSet;
    if (gaze.dispose === dispose) gaze.dispose = previousDispose;
    disposed = true;
  }
  function dispose() { removeRepair(); return previousDispose.call(gaze); }
  gaze.setGaze = setGaze; gaze.dispose = dispose;
  update();
  return { dispose: removeRepair };
}
