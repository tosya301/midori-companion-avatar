import DATA from './secondary-motion-data.mjs';
import {installForelockDetailRepair} from './forelock-detail-repair.mjs';
import BACKING from './secondary-backing-data.mjs';
import {installRibbonLayerRepair} from './ribbon-layer-repair.mjs';
import {createSecondaryDynamics} from './secondary-dynamics.mjs';

const NS='http://www.w3.org/2000/svg';
const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
const slot={front:0,rearLeft:1,rearRight:1,ribbonTails:2};
function weight(region,x,y){
 if(region==='front')return smooth(y,810,1265);
 if(region==='ribbonTails')return smooth(y,580,986);
 const root=smooth(y,810,985);
 return region==='rearLeft'?root*(1-smooth(x,835,915)):root*smooth(x,1008,1110);
}

/** Local geometry is composed in the pitch output pass. It never becomes a
 * canonical expression/pitch input, and creates no independent render loop. */
export function installSecondaryMotion(svg,sourceChildren){
 if(sourceChildren.length<DATA.sourceChildCount||svg.querySelector('[data-secondary-backing]'))throw Error('Secondary motion: unexpected source');
 const fields=new WeakMap(),sourceFields=new Map(),owned=[],attributeRestores=[];let override=null;
 const register=(node,region)=>{fields.set(node,region);const old=node.getAttribute('data-secondary-region');attributeRestores.push(()=>old===null?node.removeAttribute('data-secondary-region'):node.setAttribute('data-secondary-region',old));node.setAttribute('data-secondary-region',region)};
 // Validate the complete small whitelist before making any DOM changes.
 for(const[index,signature]of Object.entries(DATA.signatures)){
  const n=sourceChildren[Number(index)];
  if(n?.localName!=='path'||n.getAttribute('d')!==signature.d||n.getAttribute('fill')!==signature.fill)throw Error('Secondary motion source changed: '+index);
 }
 const forelockRepair=installForelockDetailRepair(sourceChildren);
 const ribbonRepair=installRibbonLayerRepair(svg,sourceChildren);
 // Rear paint is behind the front lock and ribbon at shared traced edges.
 for(const region of ['rearLeft','rearRight','front','ribbonTails'])for(const index of DATA.regions[region]){
  const n=sourceChildren[index];register(n,region);sourceFields.set(index,region);
 }
 for(const[index,region]of Object.entries(ribbonRepair.sourceRegions)){register(sourceChildren[Number(index)],region);sourceFields.set(Number(index),region);}
 for(const{node,region}of ribbonRepair.nodes)register(node,region);
 for(const n of svg.querySelectorAll('[data-seam-source]')){const region=sourceFields.get(Number(n.getAttribute('data-seam-source')));if(region)register(n,region);}
 const make=(tag,attrs={})=>{const n=svg.ownerDocument.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n};
 const root=svg.querySelector('#mg4-rotation'),defs=make('defs',{'data-secondary-defs':''}),backing=make('g',{'data-secondary-backing':'',opacity:0,'pointer-events':'none','aria-hidden':'true'});
 // Source colours are preclipped to the reconstructed hidden surfaces. Keeping
 // the fills as ordinary editable paths avoids animated compound clip hit tests.
 for(const row of BACKING){if(row.region==='rearRight'||[63,79,874,1750,1753,1754].includes(row.sourceIndex))continue;const n=make('path',{d:row.d,fill:row.fill,'data-secondary-underpaint':row.sourceIndex});register(n,row.region);backing.append(n);}
 svg.prepend(defs);root.prepend(backing);owned.push(defs,backing);
 for(const node of svg.querySelectorAll('[data-underpaint-region]')){
  const id=node.getAttribute('data-underpaint-region');
  if(id==='left-hair'||id==='rear-hair-collar-left')register(node,'rearLeft');
  if(id==='right-hair'||id==='rear-hair-collar-right')register(node,'rearRight');
 }
 const dynamics=createSecondaryDynamics(),channels=new Float64Array(6);
 let active=false,key='0',disposed=false,backingVisible=false;
 const setBacking=value=>{if(value!==backingVisible){backing.setAttribute('opacity',value?'1':'0');backingVisible=value}};
 function reset(){dynamics.reset();channels.fill(0);active=false;key='0';setBacking(false)}
 function prepare(node,values){
  const field=fields.get(node);
  if(!field)return null;
  const weights=new Float64Array(values.length/2*3);let affected=false;
  for(let i=0;i<values.length;i+=2){const region=field;if(!region)continue;const w=weight(region,values[i],values[i+1]);weights[i/2*3+slot[region]]=w;if(w>0)affected=true;}
  return affected?weights:null;
 }
 function offset(region,x,y){const w=weight(region,x,y),i=slot[region]*2;return [w*channels[i],w*channels[i+1]]}
 return {
  setOverride(value){override=value},prepare,get channels(){return channels},get key(){return key},get active(){return active},
  update(time,dt,options){
   const state=override?structuredClone(override):dynamics.update(time,dt,options);let i=0;
   for(const name of ['front','back','ribbon'])for(const axis of ['x','y'])channels[i++]=Math.round(state[name][axis]*1000)/1000;
   active=channels.some(v=>v!==0);key=active?Array.from(channels).join(','):'0';setBacking(active);return state;
  },
  gradientDelta(id,x,y){
   if(id!=='grad2263'||!active)return null;
   const p=offset('rearLeft',x,y),r=offset('rearLeft',x+1,y),l=offset('rearLeft',x-1,y),b=offset('rearLeft',x,y+1),t=offset('rearLeft',x,y-1);
   const a=(r[0]-l[0])/2,bb=(r[1]-l[1])/2,c=(b[0]-t[0])/2,d=(b[1]-t[1])/2;
   return [a,bb,c,d,p[0]-a*x-c*y,p[1]-bb*x-d*y];
  },
  reset,dispose(){if(disposed)return;reset();for(const n of owned)n.remove();for(const restore of attributeRestores.reverse())restore();ribbonRepair.dispose();forelockRepair.dispose();disposed=true;}
 };
}
