// Local right-frame adjustment only. Preserve paint and the lower/outer joints.
const NUMBER = /[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
const smooth = x => { const t=Math.max(0,Math.min(1,x)); return t*t*(3-2*t); };
export function liftRightUpperFrame(d) {
  let x, index=0;
  return d.replace(NUMBER, value => {
    const n=Number(value);
    if (index++%2===0) { x=n; return value; }
    const u=Math.max(0,Math.min(1,(x-984)/138.5));
    const lift=1.5*Math.sin(Math.PI*u)**2*smooth((620-n)/16);
    return lift<1e-10 ? value : String(Number((n-lift).toFixed(6)));
  });
}
export function refineRightNativeFrame(d) {
  const parts=d.match(/[MCZ][^MCZ]*/g);
  if(parts?.length!==25 || !parts[3].startsWith('C1037.54,593.088')
    || !parts[10].startsWith('C1043.2,593.731')) throw Error('Right frame contour changed');
  // The inner arc used to continue into two short, downward eyelid spurs.
  // Rejoin just this overlapped end as a narrow filled contour. The existing
  // outer stroke overlaps x1042.6..1045.6, keeping the join continuous.
  const clean=parts.slice(0,3).join('')
    +'C1033,594.01 1039.4,593.60 1045.6,593.44 '
    +'C1045.6,593.44 1045.6,594.59 1045.6,594.59 '
    +'C1044.47,594.71 1043.15,594.87 1042.11,595.151 '
    +parts.slice(11).join('');
  return liftRightUpperFrame(clean);
}
