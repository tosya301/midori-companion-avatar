// Close only the antialiased joins through the fringe at each eye socket. The visible original
// artwork is masked OUT of the socket while rfs-foreground is clipped IN; their
// independent edge coverage otherwise leaves a pale arc through the fringe.
// A 1-unit white mask stroke restores 0.5 SVG units of original artwork just
// inside the shared upper edge. The left inner continuation is restricted to
// the green fringe silhouette, so it cannot reveal the original iris during a
// blink. No visible paint or complete outline is added.
// Install before expression accents and pitch so both collect these canonical
// M/L/C paths and apply exactly the same local field/projection as the socket.
const NS='http://www.w3.org/2000/svg';
export const SOCKET_SEAM_WIDTH=1;
const FRINGE_CLIP='mg4-socket-left-fringe-seam-clip';

function upperArc(d){
 const commands=d?.match(/[MCZLHV][^MCZLHV]*/g);
 if(!commands||!/^M/.test(commands[0])||!/^C/.test(commands[1]||'')||!/^C/.test(commands[2]||'')){
  throw Error('Socket seam repair requires the canonical two-curve upper socket');
 }
 return commands.slice(0,3).join(' ');
}

function leftInnerEdge(d){
 const commands=d?.match(/[MCZLHV][^MCZLHV]*/g);
 if(!/^L/.test(commands?.[3]||'')||!/^C/.test(commands?.[4]||''))throw Error('Socket seam repair: unexpected left inner edge');
 const start=commands[2].match(/[-+]?(?:\d*\.\d+|\d+)/g).slice(-2).join(' ');
 return `M${start} ${commands[3]} ${commands[4]}`;
}

export function installSocketSeamRepair(svg){
 const mask=svg?.querySelector('#mg4-socket-mask'),clip=svg?.querySelector('#rfs-sockets');
 if(!mask||!clip)throw Error('Socket seam repair: missing E9 socket mask or clip');
 if(mask.querySelector('[data-socket-seam-repair]'))throw Error('Socket seam repair already installed');
 const holes=[...mask.children].filter(n=>n.localName==='path'&&n.getAttribute('fill')==='black');
 const sockets=[...clip.children].filter(n=>n.localName==='path');
 if(holes.length!==2||sockets.length!==2)throw Error('Socket seam repair: unexpected socket count');
 const arcs=holes.map((hole,i)=>{
  if(hole.getAttribute('d')!==sockets[i].getAttribute('d'))throw Error('Socket seam repair must install before socket projection');
  return upperArc(hole.getAttribute('d'));
 });
 const side=leftInnerEdge(holes[0].getAttribute('d'));
 const fringe=svg.querySelector('#rfs-foreground [data-source-path="2480"]'),defs=svg.querySelector('defs');
 if(!defs||!fringe||!fringe.getAttribute('d')?.startsWith('M904.672,604.117'))throw Error('Socket seam repair: missing canonical green fringe');
 if(svg.querySelector(`#${FRINGE_CLIP}`))throw Error('Socket fringe seam clip already installed');
 // Use the exact existing hair silhouette, rather than a rectangular eye-area
 // allowance. The final part of the socket curve lies beyond this silhouette
 // and must remain masked out even when the eye is fully closed.
 const fringeClip=svg.ownerDocument.createElementNS(NS,'clipPath');
 fringeClip.setAttribute('id',FRINGE_CLIP);fringeClip.setAttribute('clipPathUnits','userSpaceOnUse');
 const fringeShape=svg.ownerDocument.createElementNS(NS,'path');
 fringeShape.setAttribute('d',fringe.getAttribute('d'));fringeShape.setAttribute('data-socket-seam-fringe','');
 fringeClip.append(fringeShape);defs.append(fringeClip);
 const makeStroke=(d,part,clipPath)=>{
  const path=svg.ownerDocument.createElementNS(NS,'path');
  for(const [key,value]of Object.entries({d,fill:'none',stroke:'white','stroke-width':SOCKET_SEAM_WIDTH,
   'stroke-linecap':'butt','stroke-linejoin':'round','data-socket-seam-repair':part}))path.setAttribute(key,String(value));
  if(clipPath)path.setAttribute('clip-path',`url(#${clipPath})`);
  // Existing expression-driven corner cutouts retain ownership of their region.
  const corner=mask.querySelector('#mg4-corner-source-hide');
  if(corner)mask.insertBefore(path,corner);else mask.append(path);
  return path;
 };
 const paths=arcs.map((d,i)=>makeStroke(d,i?'right':'left'));
 paths.push(makeStroke(side,'left-fringe',FRINGE_CLIP));
 let disposed=false;
 return {dispose(){if(disposed)return;for(const path of paths)path.remove();fringeClip.remove();disposed=true;}};
}
