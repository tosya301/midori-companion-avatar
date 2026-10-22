// Whole-character motion lives above R13's head/body compensation.
// One host clock owns phases and transitions; this module creates no timers.
const finite=(v,f=0)=>Number.isFinite(v)?v:f;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,finite(v)));
const PROFILES={
 idle:{head:1,breath:1,sway:1,rate:1},
 listening:{head:.72,breath:.9,sway:.48,rate:.94},
 thinking:{head:.8,breath:.9,sway:.68,rate:.94},
 speaking:{head:.82,breath:1,sway:.72,rate:1},
 sleepy:{head:.52,breath:.82,sway:.64,rate:.76},
};
export const SWAY_PERIOD=5.8;
export const SWAY_DEGREES=.55;
export function createAmbientMotion(){
 let last=null,phase=0,gain=0,profile={...PROFILES.idle};
 function reset(){last=null;phase=0;gain=0;profile={...PROFILES.idle}}
 function update(time,dt,{mode='idle',engaged=0,enabled=false,strength=1,still=false}={}){
  mode=Object.hasOwn(PROFILES,mode)?mode:'idle';
  time=finite(time);if(last!==null&&time<last)reset();
  const elapsed=last===null?0:Math.max(0,Math.min(time-last,finite(dt),.1));last=time;
  const target=PROFILES[mode]||PROFILES.idle,k=1-Math.exp(-elapsed*3);
  for(const key of Object.keys(profile))profile[key]+=(target[key]-profile[key])*k;
  const desired=enabled&&!still?profile.sway*(1-.42*clamp(engaged))*clamp(strength,0,1.25):0;
  gain+=(desired-gain)*(1-Math.exp(-elapsed*3.5));
  if(still){gain=0;}else if(!enabled&&gain<.0001)gain=0;
  phase=(phase+elapsed*profile.rate*2*Math.PI/SWAY_PERIOD)%(Math.PI*2);
  const degrees=still?0:SWAY_DEGREES*gain*Math.sin(phase),radians=degrees*Math.PI/180;
  // Lower-body anchor keeps the base steady; no old upward floating translation.
  const a=Math.cos(radians),b=Math.sin(radians),cx=958,cy=1945;
  const matrix=[a,b,-b,a,cx*(1-a)+cy*b,cy*(1-a)-cx*b];
  return {enabled,mode,phase,degrees,gain,periodSeconds:SWAY_PERIOD,anchor:[cx,cy],matrix,profile:{...profile}};
 }
 return {update,reset};
}
