import {createDesktopStage} from '../../assets/characters/v4/motion/desktop-stage.mjs';
import {normalizeMotion,resolveVisualPreview} from './expression-controls.mjs';
import {createPresenceState} from './presence-state.mjs';
import {createFrameCadence} from './frame-cadence.mjs';

// Audio analysers only write samples here. SVG geometry is written by the
// single render loop, before the head projection, including mouth restoration.
export function createSpeechSample({now=()=>performance.now(),poseNames=['rest','small','half','open','round','closedSmile','smileReference','sleepySmall']}={}) {
  let level=0,pose=null,at=-Infinity;
  return {
    poseNames:[...poseNames],
    setLevel(value){level=Math.max(0,Math.min(1,Number(value)||0));pose=null;at=now();},
    setPose(value){if(!poseNames.includes(value))throw new Error('Unknown speech pose: '+value);pose=value;level=0;at=now();},
    stop(){level=0;pose=null;at=-Infinity;},
    read(){return pose||now()-at<=250?{level,pose}:{level:0,pose:null};},
    dispose(){level=0;pose=null;at=-Infinity;},
  };
}

export function createMotionPlayer(options) {
  const stage=createDesktopStage(options),presence=createPresenceState(),audio=createSpeechSample({poseNames:stage.controller.mouth.poseNames});
  const media=matchMedia('(prefers-reduced-motion: reduce)'),cadence=createFrameCadence();
  let motion=normalizeMotion(),preview=null;
  let runtime={},voice=null,intent={},playing=false,disposed=false,hostHidden=false,frame=0,time=0,snapshot=null,interactiveUntil=12000;
  let renderCount=0,targetFps=30;
  const hidden=()=>document.hidden||hostHidden;
  const wake=()=>{interactiveUntil=time+12000;};
  const runtimeKey=value=>JSON.stringify([value?.replying,value?.speechPending,value?.speechPlaying,value?.presentation?.phase,value?.voiceChat?.phase]);
  function render(delta=0) {
    const measured=options.readAudio?.();
    if(measured){playing=Boolean(measured.playing);if(playing)audio.setLevel(measured.level);else audio.stop();}
    const current=presence.update(runtime,time,{playing,voice});
    const visual=resolveVisualPreview(preview,{intent,presence:current,audio:playing?audio.read():{level:0,pose:null}});
    snapshot=stage.render({time,delta,...visual,motion,reduced:media.matches});
    snapshot.preview=visual.preview;
    snapshot.speech.source=visual.preview==='speaking'?'silent-preview':'desktop-audio';
    snapshot.scheduler={renderCount:++renderCount,targetFps,hidden:hidden()};
    options.svg.dataset.presence=visual.behavior;
    options.svg.dataset.motionRevision='r15.7';
  }
  function tick(now) {
    if(disposed||hidden()){frame=0;cadence.reset();return;}
    // Slow ambient motion uses 12 fps after settling. Pointer input, speech,
    // expression transitions and short automatic blinks retain 30 fps.
    const active=time<interactiveUntil||playing||preview||runtime.replying||runtime.speechPlaying
      ||stage.needsFullRate?.(time+100);
    targetFps=active?30:12;
    const delta=cadence.tick(now,targetFps);
    if(delta!==null){time+=delta;render(delta);}
    frame=requestAnimationFrame(tick);
  }
  function visibility(){
    cancelAnimationFrame(frame);frame=0;cadence.reset();stage.leave();
    if(!hidden()&&!disposed){render();frame=requestAnimationFrame(tick);}
  }
  const motionChange=()=>{wake();if(!hidden())render();};
  document.addEventListener('visibilitychange',visibility);media.addEventListener('change',motionChange);
  try{render();frame=requestAnimationFrame(tick);}catch(error){document.removeEventListener('visibilitychange',visibility);media.removeEventListener('change',motionChange);audio.stop();stage.dispose();throw error;}
  return {
    mouth:audio,
    setHidden(value){const next=Boolean(value);if(next===hostHidden)return;hostHidden=next;visibility();},
    apply(next){if(JSON.stringify(intent)!==JSON.stringify(next))wake();intent={...next};},
    setSpeaking(active){wake();playing=Boolean(active);if(!playing)audio.stop();},
    setRuntime(next){if(runtimeKey(runtime)!==runtimeKey(next))wake();runtime=next||{};},
    setMotion(next){const value=normalizeMotion(next);if(JSON.stringify(motion)!==JSON.stringify(value))wake();motion=value;},
    setPreview(next){if(JSON.stringify(preview)!==JSON.stringify(next||null))wake();preview=next||null;},
    setVoice(next){if(JSON.stringify(voice)!==JSON.stringify(next))wake();voice=next||null;},
    point(x,y){if(!hidden()&&!media.matches){wake();stage.point(x,y);}},leave(){wake();stage.leave();},pet(){if(!hidden()&&!media.matches){wake();stage.pet();}},
    getState:()=>({...snapshot,scheduler:{renderCount,targetFps,hidden:hidden()}}),
    dispose(){disposed=true;cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',visibility);media.removeEventListener('change',motionChange);audio.stop();stage.dispose();},
  };
}
