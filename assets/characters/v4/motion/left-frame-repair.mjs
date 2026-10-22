// The original outer frame shares a filled path with the left upper lashes.
// Keep its original painted contour fixed while the eyelid deforms below it.
// Install after the expression rig and before accents/pitch register geometry.
const NS='http://www.w3.org/2000/svg';
export function installLeftFrameRepair(svg){
 const source=[...svg.querySelector('#mg4-original').children].find(p=>p.getAttribute('d')?.startsWith('M866.037,593.239'));
 const anchor=svg.querySelector('#mg4-upper-rim-right');
 if(!source||!anchor)throw Error('Left frame repair: source/frame anchor missing');
 const d=source.getAttribute('d');
 const start=d.indexOf('C791.853,611.162'),end=d.indexOf('C795.11,607.685');
 if(start<0||end<=start)throw Error('Left frame repair: original outer contour changed');
 const path=svg.ownerDocument.createElementNS(NS,'path');
 for(const[name,value]of Object.entries({id:'mg4-upper-rim-left-outer','data-left-frame-repair':'outer','data-role':'fixed-spectacle-frame','data-reference-source':'2534',fill:source.getAttribute('fill'),d:'M795.503,609.324 '+d.slice(start,end)+'L795.503,609.324 Z'}))path.setAttribute(name,value);
 anchor.after(path);
 return {path,dispose(){path.remove();}};
}
