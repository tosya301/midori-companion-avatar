import {projectPitch} from './pitch-projection.mjs';
const NS='http://www.w3.org/2000/svg',XLINK='http://www.w3.org/1999/xlink';
const TOKEN=/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g;
let serial=0;
// Pitch interpolates canonical and ±1 endpoint control points. Their combined
// hull bounds every intermediate cubic; no DOM layout or connected SVG needed.
function projectedBounds(d){
 const tokens=String(d||'').match(TOKEN)||[];
 if(tokens.some(t=>/^[a-zA-Z]$/.test(t)&&!['M','L','C','Z'].includes(t)))return null;
 const values=tokens.filter(t=>! /^[a-zA-Z]$/.test(t)).map(Number);
 if(!values.length||values.length%2||values.some(v=>!Number.isFinite(v)))return null;
 const b={left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
 for(let i=0;i<values.length;i+=2)for(const amount of [0,-1,1]){
  const [x,y]=projectPitch(values[i],values[i+1],amount);
  b.left=Math.min(b.left,x);b.right=Math.max(b.right,x);b.top=Math.min(b.top,y);b.bottom=Math.max(b.bottom,y);
 }
 return b;
}
const overlap=(a,b)=>!a||a.right>=b.left&&a.left<=b.right&&a.bottom>=b.top&&a.top<=b.bottom;
const restoreReference=({node,href,xlink})=>{if(href===null)node.removeAttribute('href');else node.setAttribute('href',href);if(xlink===null)node.removeAttributeNS(XLINK,'href');else node.setAttributeNS(XLINK,'xlink:href',xlink);};
const noop=()=>({setManualPose(){},afterGeometry(){},dispose(){}});
export function installEyeArtReferences(svg,eyeShapes,closedSourceSvg){
 const original=svg.querySelector('#mg4-original');
 if(!original||[...original.attributes].some(a=>a.name!=='id'))return noop();
 const metadata=closedSourceSvg?.querySelector('#mg4-upper-fold-cleanup-data');
 const fold=metadata?JSON.parse(metadata.textContent):null;
 const morphs=new Set(fold?[fold,...(fold.morphs||[])].flatMap(row=>[row.open,row.closed]):[]);
 const eyes=[];
 for(const side of ['left','right']){
  const consumers=[...svg.querySelectorAll(`#mg4-iris-${side} use`)].filter(n=>(n.getAttribute('href')??n.getAttributeNS(XLINK,'href'))==='#mg4-original');
  const aperture=eyeShapes?.[side]?.find(row=>row.id===`mg4-aperture-${side}`);
  const bounds=['open','closed','smile'].map(k=>projectedBounds(aperture?.[k]));
  if(consumers.length!==2||bounds.some(b=>!b))return noop();
  // 24 horizontal / 24 vertical units cover both sides of the comparison:
  // local hair (<=18/3), both accent fields, mixed-aperture projection, stroke and rounding.
  const region={left:Math.min(...bounds.map(b=>b.left))-24,right:Math.max(...bounds.map(b=>b.right))+24,
   top:Math.min(...bounds.map(b=>b.top))-24,bottom:Math.max(...bounds.map(b=>b.bottom))+24};
  eyes.push({side,consumers,region,nodes:[]});
 }
 function collect(node){
  // Body runs cancel the head matrix. Their worst-case top is below y=848,
  // well below either moving eye aperture; don't flatten that parent transform.
  if(node.hasAttribute('data-fixed-body'))return;
  if(node.hasAttribute('data-head-forelock')&&[...node.attributes].every(a=>a.name==='data-head-forelock')){
   for(const child of node.children)collect(child);return;
  }
  // Unknown groups retain transforms, inherited paint and any changing child
  // geometry as a complete live reference. Unsupported paths are kept too.
  const b=node.localName==='path'&&!node.hasAttribute('data-neck-transition')&&!morphs.has(node.getAttribute('d'))&&!['transform','filter','style'].some(a=>node.hasAttribute(a))?projectedBounds(node.getAttribute('d')):null;
  for(const eye of eyes)if(overlap(b,eye.region))eye.nodes.push(node);
 }
 for(const node of original.children)collect(node);
 const id=`mg4-eye-art-${++serial}`,doc=svg.ownerDocument,defs=doc.createElementNS(NS,'defs');
 defs.setAttribute('data-eye-art-owned','');
 const owned=[],previous=[];
 for(const {side,nodes,consumers}of eyes){
  const group=doc.createElementNS(NS,'g');group.id=`${id}-${side}`;defs.append(group);
  for(const node of nodes){
   if(!node.id){owned.push({node,id:node.getAttribute('id')});node.id=`${id}-source-${owned.length}`;}
   const use=doc.createElementNS(NS,'use');use.setAttribute('href','#'+node.id);group.append(use);
  }
  for(const node of consumers){
   previous.push({node,href:node.getAttribute('href'),xlink:node.getAttributeNS(XLINK,'href'),optimized:'#'+group.id});
   node.setAttribute('href','#'+group.id);if(node.hasAttributeNS(XLINK,'href'))node.setAttributeNS(XLINK,'xlink:href','#'+group.id);
  }
 }
 svg.prepend(defs);let disposed=false,manual=false,pendingRestore=false;
 return {counts:eyes.map(e=>e.nodes.length),setManualPose(value){
  // Lab overrides allow arbitrary displacements. Enter full-source mode now;
  // after clearing an override, keep it until the natural geometry is painted.
  if(disposed)return;
  if(value){pendingRestore=false;if(!manual){manual=true;for(const row of previous)restoreReference(row);}}
  else if(manual)pendingRestore=true;
 },afterGeometry(){
  if(disposed||!pendingRestore)return;
  pendingRestore=false;manual=false;
  for(const {node,xlink,optimized}of previous){node.setAttribute('href',optimized);if(xlink!==null)node.setAttributeNS(XLINK,'xlink:href',optimized);}
 },dispose(){
  if(disposed)return;disposed=true;
  for(const row of previous)restoreReference(row);
  defs.remove();for(const {node,id:old}of owned){if(old===null)node.removeAttribute('id');else node.setAttribute('id',old);}
 }};
}
