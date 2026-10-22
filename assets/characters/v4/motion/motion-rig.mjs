import {installSecondaryMotion} from './secondary-motion.mjs';
import {createAmbientMotion} from './ambient-motion.mjs?v=expressions-r15-7';
import DATA from './head-data.mjs?v=expressions-r15-7';
import NECK from './neck-data.mjs?v=expressions-r15-7';
import {installPitchWarper} from './pitch-warper.mjs?v=expressions-r15-7';
import {projectPitch,PITCH_DEGREES} from './pitch-projection.mjs?v=expressions-r15-7';
import {installLocalUnderpaint} from './local-underpaint.mjs?v=expressions-r15-7';
import {installBodyUnderpaint} from './body-underpaint.mjs?v=expressions-r15-7';
import {installSharedSeamUnderpaint} from './shared-seam-underpaint.mjs?v=expressions-r15-7';
const NS='http://www.w3.org/2000/svg';
const setChanged=(node,key,value)=>{if(node.getAttribute(key)!==value)node.setAttribute(key,value);};
const HEAD_FOLLOW_SPEED=1.3;
const NUM=/[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const bodyWeight=y=>{const v=clamp((y-865)/15);return .9*v+.1*v*v*(3-2*v)};
const matrixText=m=>'matrix('+m.map(n=>Number(n.toFixed(9))).join(' ')+')';
const curve=t=>(1-Math.cos(Math.PI*clamp(t)))/2;
export function breathAt(time){const phase=((time%5.2)+5.2)%5.2;return phase<2?curve(phase/2):1-curve((phase-2)/3.2)}
// One coherent ribcage/torso pose, anchored near the waist. Mild expansion
// raises the shoulders more than the belt instead of floating the whole body.
export function bodyBreathPose(amount=0){
 const a=clamp(amount,0,1.1),sx=1+.012*a,sy=1+.003*a,cx=1025,cy=1640,lift=-2.5*a;
 return {amount:a,scaleX:sx,scaleY:sy,lift,anchor:[cx,cy],matrix:[sx,0,0,sy,cx*(1-sx),cy*(1-sy)+lift]};
}
const atPitch=(x,y,p)=>{if(!p)return [x,y];const end=projectPitch(x,y,p<0?-1:1),w=Math.abs(p);return [x+(end[0]-x)*w,y+(end[1]-y)*w]};
export function installMotion(svg){
 const original=svg.querySelector('#mg4-original'),root=svg.querySelector('#mg4-rotation');
 if(!original||!root)throw Error('Head rig: source structure missing');
 const children=[...original.children],fixed=new Set(DATA.bodyPathIndices),neckIndices=new Set(DATA.transitionPathIndices),transitions=[],restore=[],wrappers=[];
 for(const index of DATA.headAttachedHairIndices||[]){const node=children[index];node.setAttribute('data-head-attached-hair',index);restore.push(()=>node.removeAttribute('data-head-attached-hair'))}
 for(const i of [580,1748,1749])fixed.delete(i);
 const wasPaused=svg.animationsPaused();svg.pauseAnimations();
 for(const id of ['mg4-translation','mg4-rotation']){
  const g=svg.querySelector('#'+id),transform=g.getAttribute('transform'),animations=[...g.querySelectorAll(':scope > animateTransform')];
  restore.push(()=>{if(transform===null)g.removeAttribute('transform');else g.setAttribute('transform',transform);for(const a of [...animations].reverse())g.prepend(a)});
  for(const a of animations)a.remove();g.removeAttribute('transform');
 }
 const underpaint=installLocalUnderpaint(svg);
 const bodyUnderpaint=installBodyUnderpaint(svg,children);restore.push(()=>bodyUnderpaint.dispose());
 const sharedSeams=installSharedSeamUnderpaint(svg);restore.push(()=>sharedSeams.dispose());
 const secondary=installSecondaryMotion(svg,children);
 bodyUnderpaint.repairSources();
 const pitchRig=installPitchWarper(svg,{headNodes:children.filter((n,i)=>!fixed.has(i)&&!neckIndices.has(i)),excludedNodes:[...children.filter((n,i)=>fixed.has(i)||neckIndices.has(i)),bodyUnderpaint.group,bodyUnderpaint.surface,bodyUnderpaint.defs,sharedSeams.body],project:projectPitch,deformer:secondary});
 let group=null;
 for(let i=0;i<children.length;i++){
  if(fixed.has(i)){if(!group){group=document.createElementNS(NS,'g');group.dataset.fixedBody='';original.insertBefore(group,children[i]);wrappers.push(group)}group.append(children[i]);}else group=null;
 }
 // The traced fills were adjacent, not layered. Once the long forelock moves,
 // garment folds must stay behind it instead of clipping its green/gray tip.
 original.append(bodyUnderpaint.surface);
 const forelock=document.createElementNS(NS,'g');forelock.dataset.headForelock='';original.append(forelock);
 const forelockSlots=[];
 for(const index of [63,79,300,389,390,580,873,875,876,878,880,938,1238,1748,1749]){const node=children[index],slot=svg.ownerDocument.createComment('forelock source slot');node.before(slot);forelockSlots.push({node,slot});forelock.append(node)}
 restore.push(()=>{for(const{node,slot}of forelockSlots){slot.replaceWith(node)}forelock.remove()});
 for(const row of NECK){
  const node=children[row.index],d=node.getAttribute('d');if(node.localName!=='path'||!d)throw Error('Unexpected neck path '+row.index);
  node.setAttribute('data-neck-transition',row.index);restore.push(()=>node.removeAttribute('data-neck-transition'));
  const values=row.d.match(NUM).map(Number),parts=row.d.split(NUM),weights=row.explicitWeights?row.weights:row.weights.map((w,i)=>w>0&&w<1?bodyWeight(values[2*i+1]):w),up=[],down=[];
  for(let i=0;i<values.length;i+=2){for(const [a,dest] of [[-1,up],[1,down]]){const q=projectPitch(values[i],values[i+1],a);dest.push(q[0]-values[i],q[1]-values[i+1])}}
  transitions.push({node,d,values,parts,weights,up,down});
 }
 const gradients=DATA.transitionGradients.map(row=>{const node=svg.querySelector('#'+row.id),p=['x1','y1','x2','y2'].map(k=>Number(node.getAttribute(k)));return {node,p}});
 for(const id of ['mg4-socket-mask','rfs-cutout']){
  const mask=svg.querySelector('#'+id);if(!mask)continue;
  for(const n of [mask,...mask.querySelectorAll('rect')]){
   if(n!==mask&&!['white','#fff','#ffffff'].includes(n.getAttribute('fill')))continue;
   for(const [k,v]of Object.entries({x:-250,y:-250,width:2500,height:2700})){const old=n.getAttribute(k);restore.push(()=>old===null?n.removeAttribute(k):n.setAttribute(k,old));n.setAttribute(k,v)}
  }
 }
 const ambient=createAmbientMotion(),swayRoot=svg.querySelector('#mg4-translation');
 let aim={x:0,y:0},state={},lastGeometry='';const features={head:true,gaze:true,breath:true,sway:false,turn:false};
 function apply(x,y,strength,breathAmount,paint=false,headScale=1){
  x*=headScale;y*=headScale;
  const angle=x*Math.min(1.8,1.45*strength)*Math.PI/180,tx=x*1.2*strength,pitch=y*(.8+.2*y*y)*Math.min(1,strength);
  const a=Math.cos(angle),b=Math.sin(angle),cx=957,cy=868,e=cx*(1-a)+cy*b+tx,f=cy*(1-a)-cx*b;
  const H=[a,b,-b,a,e,f],I=[a,-b,b,a,-a*e-b*f,b*e-a*f];
  const breathing=bodyBreathPose(breathAmount),D=breathing.matrix;
  // Cancel head rotation first, then apply the same world-space body pose to
  // all original body runs. Their user-space paint fields follow with them.
  const B=[I[0]*D[0],I[1]*D[0],I[2]*D[3],I[3]*D[3],I[0]*D[4]+I[2]*D[5]+I[4],I[1]*D[4]+I[3]*D[5]+I[5]];
  setChanged(root,'transform',matrixText(H));underpaint.setOpacity(paint?1:0);const body=matrixText(B);for(const g of wrappers)setChanged(g,'transform',body);bodyUnderpaint.setTransform(body);sharedSeams.setBodyTransform(body);
  pitchRig.apply(pitch);
  const signature=[...H,pitch,breathAmount].map(n=>n.toFixed(7)).join(',');
  if(signature!==lastGeometry){
   lastGeometry=signature;
   for(const row of transitions){let d=row.parts[0];const delta=pitch<0?row.up:row.down,amount=Math.abs(pitch);
    for(let i=0;i<row.values.length;i+=2){const px=row.values[i],py=row.values[i+1],w=row.weights[i/2];
     const hx=px+delta[i]*amount,hy=py+delta[i+1]*amount;
     const bx=B[0]*px+B[2]*py+B[4],by=B[1]*px+B[3]*py+B[5];
     d+=Number((hx+(bx-hx)*w).toFixed(4))+row.parts[i+1]+Number((hy+(by-hy)*w).toFixed(4))+row.parts[i+2];
    }row.node.setAttribute('d',d)
   }
   for(const {node,p}of gradients)for(let i=0;i<4;i+=2){const px=p[i],py=p[i+1],w=bodyWeight(py),h=atPitch(px,py,pitch);node.setAttribute('x'+(i/2+1),h[0]+w*(B[0]*px+B[2]*py+B[4]-h[0]));node.setAttribute('y'+(i/2+1),h[1]+w*(B[1]*px+B[3]*py+B[5]-h[1]))}
  }
  return {H,I,B,angle,tx,pitch,breathing};
 }
 function update(time,dt,{gazeX=0,gazeY=0,strength=1,still=false,instant=false,mode='idle',engaged=0}={}){
  const smoothing=1-Math.exp(-clamp(dt,0,.1)*2.8*HEAD_FOLLOW_SPEED);
  if(still||!features.head)aim={x:0,y:0};else if(instant)aim={x:gazeX,y:gazeY};else{aim.x+=(gazeX-aim.x)*smoothing;aim.y+=(gazeY-aim.y)*(1-Math.exp(-clamp(dt,0,.1)*2.2*HEAD_FOLLOW_SPEED))}
  if(gazeX===0&&Math.abs(aim.x)<.0001)aim.x=0;
  if(gazeY===0&&Math.abs(aim.y)<.0001)aim.y=0;
  const sway=ambient.update(time,dt,{mode,engaged,enabled:features.sway,strength,still});
  setChanged(swayRoot,'transform',matrixText(sway.matrix));
  const local=secondary.update(time,dt,{x:aim.x*sway.profile.head,y:aim.y*sway.profile.head,enabled:features.head,still:still||instant,strength});
  const breathAmount=still||!features.breath?0:Math.min(1.1,Math.max(0,strength))*breathAt(time)*sway.profile.breath,m=apply(aim.x,aim.y,strength,breathAmount,!still&&features.head,sway.profile.head);
  const landmarks=Object.fromEntries(Object.entries({forehead:[958,460],eye:[1049,625],nose:[958,720],mouth:[958,803],chin:[958,855]}).map(([name,p])=>[name,atPitch(...p,m.pitch)]));
  state={time,sway,secondary:local,tilt:m.angle*180/Math.PI,nod:0,pitch:m.pitch,pitchDegrees:m.pitch*PITCH_DEGREES,headX:m.tx,gazeX,gazeY,headAim:{...aim},breath:m.breathing.lift,breathing:m.breathing,breathPhase:breathAt(time),turn:0,method:'svg-depth-pitch',headMatrix:m.H,bodyInverse:m.I,bodyMatrix:m.B,bodyRuns:wrappers.length,neckPaths:transitions.length,landmarks,projection:pitchRig.stats,weights:{headX:aim.x,headY:aim.y}};return state;
 }
 update(0,0,{still:true});
 return {features,update,setSecondaryPose:value=>secondary.setOverride(value),beforeUpdate:options=>pitchRig.beforeUpdate(options),accentGeometry:pitchRig.accentGeometry,getState:()=>structuredClone(state),setFeatures(next){features.sway=Boolean(next.sway);for(const key of ['head','gaze','breath'])if(key in next)features[key]=Boolean(next[key]);features.turn=false},neutral(){secondary.reset();ambient.reset();swayRoot.removeAttribute('transform');aim={x:0,y:0};pitchRig.beforeUpdate();apply(0,0,1,0)},dispose(){pitchRig.dispose();secondary.dispose();underpaint.dispose();for(const row of transitions)row.node.setAttribute('d',row.d);for(const {node,p}of gradients)['x1','y1','x2','y2'].forEach((k,i)=>node.setAttribute(k,p[i]));for(const g of wrappers){g.before(...g.children);g.remove()}for(const fn of restore.reverse())fn();if(!wasPaused)svg.unpauseAnimations()}};
}
