import {WebGL2Live2DRenderer,DeformableMesh} from './webgl_engine.js';
import {Live2DRig,PARAM_DEFS,PHYSICS_DEFS,EXPRESSIONS} from './live2d_rig.js';
import {articulationAt,previewSpeech} from '../../src/avatar/renderer/articulation/track.mjs';
import {winter} from './winter.js';
import {dressCursor} from './mitten.js';
export {PARAM_DEFS,PHYSICS_DEFS};
const doc=document.documentElement;
const local=file=>new URL(file,import.meta.url);
const dirs=['style_a','style_a_xmas'];
const parts=['manifest','meshes','canvasSize','anchors','partMeta','layerEnabled'];
const lips={a:'22_mouth_open_a',i:'24b_mouth_i',u:'24c_mouth_u',e:'24d_mouth_e',o:'23_mouth_open_o',rest:'21_mouth_neutral'};
const match={jaU:'u',yu:'u',eh:'e',er:'e',n:'rest',mbp:'rest',fv:'i',tdnl:'i',sz:'i',sh:'u',kg:'e'};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const thumbnails={};
let decoded=null,keep=null;
export let liveWhite=null;
function load(){
 if(!decoded)decoded=Promise.all(dirs.map(async dir=>{
  const manifest=await (await fetch(local(dir+'/rig.json'))).json();
  const layers=await Promise.all(manifest.parts.map(async p=>{
    const image=new Image();image.src=local(dir+'/'+p.texture);await image.decode();return [p,image];
  }));
  return {manifest,layers};
 })).catch(e=>{decoded=null;throw e});
 return decoded;
}
function studioRig(renderer,source){
 const meshes={};
 for(const [p,img] of source.layers){
  const grid=/face_skin/.test(p.id)?16:/hair|braid|ribbon|torso|skirt|legs|santa_hat/.test(p.id)?14:8;
  meshes[p.id]=new DeformableMesh(renderer.gl,renderer.createTexture(img),p.bbox,grid,grid)
 }
 return new Live2DRig(source.manifest,meshes)
}
function thumbs(renderer,models,canvas){
 if(thumbnails.day)return;
 for(const [key,rig] of Object.entries(models)){
  const render=(expr,zoom,center)=>{
   rig.setExpression(expr,true);rig.update(.01);rig.render(renderer,[-10*zoom,(1024-center)*zoom],zoom);
   return canvas.toDataURL('image/png');
  };
  thumbnails[key]=render('normal',.145,582);
  thumbnails[key+'Icon']=render('normal',.31,411);
  for(const k of Object.keys(EXPRESSIONS))thumbnails[key+k]=render(k,.42,479);
  rig.setExpression('normal',true)
 }
}
export async function createWhite({audio,mouthInput,bounds,readEnergy}){
 const data=await load(),element=document.createElement('div'),canvas=document.createElement('canvas');
 element.id='avatarSwayFrame';element.className='avatar-frame avatar-sway-frame is-active n-actor';element.dataset.characterId='white-stage';element.dataset.renderer='studio';
 element.setAttribute('aria-hidden','true');canvas.className='avatar-render-surface';
 const bin=document.createElement('div');
 bin.style.cssText='position:fixed;left:-3000px;top:0;width:174px;height:174px;pointer-events:none;visibility:hidden';
 canvas.style.cssText='display:block;width:100%;height:100%;';bin.append(canvas);document.body.append(bin);
 let renderer,models,rig;
 try{
  renderer=new WebGL2Live2DRenderer(canvas);
  models={day:studioRig(renderer,data[0]),xmas:studioRig(renderer,data[1])};
  thumbs(renderer,models,canvas);
  rig=new Live2DRig(models.xmas.manifest,models.xmas.meshes);
  bin.style.width=Math.round(bounds.width)+'px';bin.style.height=Math.round(bounds.height*1.13)+'px';
  rig.update(.016);rig.render(renderer,[0,0],canvas.clientHeight/2160);element.dataset.boundsSrc=canvas.toDataURL('image/png');
 }finally{bin.remove()}
 // Extra room for the complete rig. The presentation frame, zoom anchor and
 // chat boundary keep their exact layout dimensions.
 canvas.style.cssText='display:block;position:absolute;left:50%;transform:translateX(-50%);bottom:0;width:144%;height:calc(100% + max(14dvh,50dvh - 320px));max-width:none';
 element.append(canvas);
 const defaults={...rig.toggles},ctrl=new AbortController();
 let last=0,frame,manual='auto',started=false,frozen=false,disposed=false,style=keep?.style||'xmas',sample=null,renderCount=0,top,scale;
 const theme=()=>doc.dataset.theme==='night';
 const updateEffects=()=>{if(started){winter.layout({outfit:style,night:theme()});dressCursor(style==='xmas'&&!doc.dataset.bg)}};
 const notify=()=>window.dispatchEvent(new CustomEvent('midori:studio'));
 function wear(next){
  if(!models[next])return;
  style=next;for(const k of parts)rig[k]=models[style][k];
  updateEffects();if(started)notify()
 }
 wear(style);
 if(keep){
  rig.setExpression(keep.expr,true);Object.assign(rig.toggles,keep.toggles);
  for(const d of PHYSICS_DEFS)rig[d.key]=keep[d.key];
  for(const [k,v] of Object.entries(keep.overrides))rig.setManualParam(k,v)
 }
 // Keep the authored 1536 × 2048 rig at the original portrait scale. Position
 // is in model pixels, so outfit changes and resizing preserve the framing.
 const position={x:keep?.position?.x||0,y:keep?.position?.y||0};
 let dragging=false;
 function project(){
  const w=element.clientWidth,h=element.clientHeight;
  scale=Math.min(h/1275,w/910);
  top=canvas.clientHeight+(position.y-1150)*scale;
 }
 function paint(){
  rig.render(renderer,[(position.x-10)*scale,top+1024*scale-canvas.clientHeight*.5],scale);
 }
 function center(){
  position.x=position.y=0;
  project();paint();notify();
 }
 function draw(dt){
   project();
   if(!scale)return;
   rig.update(dt);
   const preview=Number.isFinite(mouthInput.previewSince),speech=mouthInput.streamPlaying?.()||(!audio.paused&&!audio.ended);
   const song=(!speech&&!preview)&&mouthInput.song();
   sample=preview?previewSpeech(Date.now()-mouthInput.previewSince):speech?mouthInput.voice(readEnergy()):song?articulationAt(song):null;
   const shape=sample?.shape;
   const auto=shape?lips[match[shape]||shape]||lips.rest:'auto';
   rig.forcedMouth=manual!=='auto'?manual:auto;
   paint();renderCount++;
 }

 function tick(ts){
   if(!started||disposed||document.hidden)return;
   if(ts-last>=1000/45||!last){draw(last?clamp((ts-last)*.001,0,.05):.016);winter.draw(ts);last=ts}
   frame=requestAnimationFrame(tick)
 }
 function resume(){cancelAnimationFrame(frame);last=0;if(!document.hidden)frame=requestAnimationFrame(tick)}
 // Account for Gachi magnification and the current pan on every press.
 function locate(x,y){
  const box=canvas.getBoundingClientRect();
  if(!scale||!box.width||!box.height)return null;
  const u=(x-box.left)/box.width,v=(y-box.top)/box.height;
  if(u<0||u>=1||v<0||v>=1)return null;
  return {u,v,x:(u-.5)*canvas.clientWidth/scale+778-position.x,y:(v*canvas.clientHeight-top)/scale};
 }
 function inHead(p){
  if(!p)return false;
  const [x0,y0,x1,y1]=rig.anchors.faceBox;
  const cap=rig.partMeta[style==='xmas'?'29_santa_hat':'29_ahoge'].bbox;
  return p.x>=x0-150 && p.x<=Math.max(x1+150,cap[0]+cap[2]+15) &&
    p.y>=Math.min(y0-180,cap[1]-24) && p.y<=y1+32;
 }
 // The WebGL drawing buffer is transient. Redraw the current pose without
 // advancing the rig, then sample only the pixel under a real press.
 const pixel=new Uint8Array(4);
 function painted(p){
  const gl=renderer.gl;
  if(!p||gl.isContextLost())return false;
  paint();
  gl.readPixels(Math.floor(p.u*canvas.width),canvas.height-1-Math.floor(p.v*canvas.height),
    1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  return pixel[3]>64;
 }
 function hit(x,y,hover=false){
  const p=locate(x,y);
  if(!p)return false;
  if(!hover)return painted(p);
  return ((p.x-777)/288)**2+((p.y-362)/323)**2<=1 ||
    (p.y>665&&p.y<2040&&Math.abs(p.x-784)<254);
 }
 function bindInteraction(){
  const options={signal:ctrl.signal};
  let press=null,previous=null,lastDrag=0;
  // Use the canvas itself: its parent is a click-through zoom wrapper.
  // A drag can begin on any opaque part, including the hat above the host.
  canvas.addEventListener('pointerdown',e=>{
   if(press||!e.isPrimary||e.button!==0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
   project();
   const p=locate(e.clientX,e.clientY);
   if(!painted(p))return;
   const rect=canvas.getBoundingClientRect();
   const sx=scale*rect.width/canvas.clientWidth,sy=scale*rect.height/canvas.clientHeight;
   const room=element.closest('.avatar-shell').getBoundingClientRect().width/2;
   const maxX=clamp(Math.min(room/sx-308,rect.width*.5/sx-435),65,286);
   press={id:e.pointerId,x:e.clientX,y:e.clientY,start:{...position},head:inHead(p),
     threshold:e.pointerType==='touch'?8:4,sx,sy,maxX,style};
   canvas.setPointerCapture(e.pointerId);
   e.preventDefault();
   if(matchMedia('(max-width:820px)').matches)e.stopPropagation();
  },options);
  function move(e){
   if(!press||press.id!==e.pointerId)return;
   const dx=e.clientX-press.x,dy=e.clientY-press.y;
   if(!dragging&&Math.hypot(dx,dy)<=press.threshold)return;
   if(!dragging){dragging=true;canvas.classList.add('is-panning')}
   position.x=clamp(press.start.x+dx/press.sx,-press.maxX,press.maxX);
   // Drag up to the shoes, down to the shoulders. Only the renderer moves;
   // the outer crop remains pinned to the top of the composer.
   position.y=clamp(press.start.y+dy/press.sy,1150-rig.canvasSize[1]-12,375);
  }
  function release(){
   const id=press?.id;
   press=null;
   if(dragging){
    dragging=false;lastDrag=performance.now();previous=null;
    canvas.classList.remove('is-panning');project();paint();notify();
   }
   if(id!==undefined&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  }
  canvas.addEventListener('pointermove',move,options);
  canvas.addEventListener('pointerup',e=>{
   if(press?.id!==e.pointerId)return;
   move(e);
   const pat=!dragging&&press.style===style&&press.head&&inHead(locate(e.clientX,e.clientY));
   release();
   if(!pat)return;
   if(previous&&e.timeStamp-previous.time<420&&Math.hypot(previous.x-e.clientX,previous.y-e.clientY)<18)return;
   previous={time:e.timeStamp,x:e.clientX,y:e.clientY};
   rig.triggerHeadPat();
  },options);
  canvas.addEventListener('dblclick',e=>{
   const p=locate(e.clientX,e.clientY);
   if(!painted(p))return;
   if(inHead(p)||performance.now()-lastDrag<350){e.stopPropagation();return}
   if(position.x||position.y){e.stopPropagation();center()}
  },options);
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{
   if(press?.id===e.pointerId)release();
  },options);
  window.addEventListener('blur',release,options);
  window.addEventListener('resize',release,options);
  ctrl.signal.addEventListener('abort',()=>{if(press&&canvas.hasPointerCapture(press.id))canvas.releasePointerCapture(press.id)},{once:true});
 }

 const setExpression=k=>{manual='auto';rig.setExpression(k==='auto'?'normal':k)};
 const getState=()=>({renderer:'studio',outfit:style,position:{...position},dragging,manual:rig.activeExpr!=='normal',expression:rig.activeExpr,articulation:sample,started,accessories:{},motion:{strength:100},scheduler:{renderCount}});
 const publicControls={
  rig,thumbnails,get style(){return style},get displaced(){return !!(position.x||position.y)},get manual(){return manual},
  center,wear,expression(k){setExpression(k);notify()},
  play(k){manual='auto';if(k==='pat')rig.triggerHeadPat();else rig.triggerMotion(k);notify()},
  mouth(id){if(id==='auto'||(/mouth/.test(id)&&rig.meshes[id]))manual=id},
  snow(value){if(typeof value==='boolean'){winter.enabled=value;updateEffects()}return winter.enabled},
  reset(){Object.assign(rig.toggles,defaults);rig.resetAll();setExpression('normal');notify()}
 };
 const observer=new MutationObserver(()=>{updateEffects();notify()});
 return {element,start(){
  started=true;liveWhite=publicControls;updateEffects();draw(.01);resume();
  document.addEventListener('visibilitychange',resume,{signal:ctrl.signal});
  window.addEventListener('resize',updateEffects,{signal:ctrl.signal});
  observer.observe(doc,{attributes:true,attributeFilter:['data-theme']});
  bindInteraction();
 },getState,setExpression,hit,cheekPoint(){return null},setFrozen(v){frozen=v;if(v)rig.mouseX=rig.mouseY=0},
 pointCursor(c){if(!frozen&&!dragging){rig.mouseX=clamp((c.x/innerWidth-.5)*1.8,-1,1);rig.mouseY=clamp((c.y/innerHeight-.5)*1.55,-1,1)}},
 leave(){rig.mouseX=rig.mouseY=0},activity(){},setRuntime(){},setMotion(){},dispose(){
   if(disposed)return;disposed=true;ctrl.abort();cancelAnimationFrame(frame);observer.disconnect();
   if(liveWhite===publicControls){
    keep={style,position:{...position},toggles:{...rig.toggles},expr:rig.activeExpr,overrides:Object.fromEntries(Object.keys(rig.manualOverride).filter(k=>rig.manualOverride[k]).map(k=>[k,rig.manual[k]]))};
    for(const d of PHYSICS_DEFS)keep[d.key]=rig[d.key];
    liveWhite=null;dressCursor(false);winter.layout({outfit:'off',night:theme()})
   }
   for(const model of Object.values(models))for(const m of Object.values(model.meshes))m.destroy();
   renderer.gl.getExtension('WEBGL_lose_context')?.loseContext()
 }}
}
