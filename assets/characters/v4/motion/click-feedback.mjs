// Bottom-anchored rebound: preserve the approved speed, amplitude and easing.
// Composite the root SVG as one surface; no extra full-rig frames or RAF loop.
export const PET_MS=461.538/1.15;
const TIMES=[0,.38,.7,1],XS=[1,1.0066,.9978,1],YS=[1,.989,1.0033,1];
const ease=p=>{let lo=0,hi=1;for(let i=0;i<18;i++){const t=(lo+hi)/2,u=1-t,x=3*u*u*t*.42+3*u*t*t*.58+t*t*t;if(x<p)lo=t;else hi=t;}const t=(lo+hi)/2;return 3*(1-t)*t*t+t*t*t;};
export function feedbackMatrix(progress){
 let i=1;while(progress>TIMES[i]&&i<3)i++;
 const w=ease(Math.max(0,Math.min(1,(progress-TIMES[i-1])/(TIMES[i]-TIMES[i-1]))));
 const x=XS[i-1]+(XS[i]-XS[i-1])*w,y=YS[i-1]+(YS[i]-YS[i-1])*w;
 return [x,0,0,y,958*(1-x),1945*(1-y)];
}
export function installClickFeedback(svg){
 const layer=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g'),inner=svg.querySelector('#mg4-translation');
 layer.setAttribute('data-click-feedback','');inner.before(layer);layer.append(inner);
 const composite=typeof svg.animate==='function'&&!!svg.style;
 const oldStyle=composite?['transform-origin','transform-box','will-change'].map(k=>[k,svg.style.getPropertyValue(k),svg.style.getPropertyPriority(k)]):[];
 if(composite){svg.style.setProperty('transform-origin','0px 0px');svg.style.setProperty('transform-box','border-box');svg.style.setProperty('will-change','transform');}
 let started=null,last=0,sequence=0,animation=null,paused=false,frozen=false,view='';
 function stop(){animation?.cancel();animation=null;started=null;paused=false;layer.removeAttribute('transform');}
 function keyframes(){
  const box=svg.viewBox.baseVal,w=svg.clientWidth,h=svg.clientHeight,par=svg.preserveAspectRatio.baseVal;
  const sx=w/box.width,sy=h/box.height,scale=par.meetOrSlice===2?Math.max(sx,sy):Math.min(sx,sy);
  const align=par.align||6,none=align===1,ax=none?0:((align-2)%3)/2,ay=none?0:Math.floor((align-2)/3)/2;
  const x=(958-box.x)*(none?sx:scale)+(none?0:(w-box.width*scale)*ax);
  const y=(1945-box.y)*(none?sy:scale)+(none?0:(h-box.height*scale)*ay);
  return TIMES.map((offset,i)=>({offset,easing:'cubic-bezier(.42,0,.58,1)',transform:`matrix(${XS[i]},0,0,${YS[i]},${x*(1-XS[i])},${y*(1-YS[i])})`}));
 }
 function syncPause(){
  if(!animation)return;
  if(animation.playState==='finished'){stop();return;}
  const pause=frozen||svg.ownerDocument.hidden;
  if(pause&&!paused){animation.pause();paused=true;}
  else if(!pause&&paused){animation.play();paused=false;}
 }
 svg.ownerDocument.addEventListener('visibilitychange',syncPause);
 function trigger(time){
  // A running bounce is never restarted or queued by rapid taps.
  if(started!==null&&(!composite?time-started<PET_MS:animation?.playState!=='finished'))return;
  stop();started=time;sequence++;view=svg.getAttribute('viewBox');
  if(composite){animation=svg.animate(keyframes(),{duration:PET_MS,fill:'none'});syncPause();}
 }
 function update(time,{still=false,freeze=false}={}){
  if(time<last||still)stop();last=time;frozen=freeze;
  if(animation){
   // A changed viewport changes the source-space anchor. End at identity rather
   // than carry a portrait pivot into a face crop or a resized desktop window.
   if(view!==svg.getAttribute('viewBox'))stop();
   else syncPause();
   if(animation?.playState==='finished')stop();
  }else if(started!==null&&time-started>=PET_MS)stop();
  const progress=started===null?0:Math.max(0,Math.min(1,animation?Number(animation.currentTime||0)/PET_MS:(time-started)/PET_MS));
  const matrix=started===null?[1,0,0,1,0,0]:feedbackMatrix(progress);
  if(!composite)layer.setAttribute('transform','matrix('+matrix.join(' ')+')');
  return {active:started!==null,started,sequence,progress,matrix,driver:composite?'browser-transform':'host'};
 }
 const resize=composite&&typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(animation)stop();}):null;
 resize?.observe(svg);
 return {trigger,update,reset:stop,dispose(){stop();resize?.disconnect();svg.ownerDocument.removeEventListener('visibilitychange',syncPause);for(const[k,v,p]of oldStyle){if(v)svg.style.setProperty(k,v,p);else svg.style.removeProperty(k);}layer.replaceWith(inner)}};
}
