import {installEyeArtReferences} from './eye-art-references.mjs';
import {installCrownLineRepair} from './crown-line-repair.mjs';
import {installFringePaint} from './fringe-paint.mjs';
import {installFringeOutlineRepair} from './fringe-outline-repair.mjs';
import {installFringeDiagonalRepair} from './fringe-diagonal-repair.mjs';
import {installGreenEdgeClear} from './green-edge-clear.mjs';
import {installBrowColorRepair} from './brow-color-repair.mjs';
import {installShoulderColorRepair} from './shoulder-color-repair.mjs';
import {MouthRig} from './assets/companion-mouth.mjs?v=expressions-r15-7';
import {ExpressionRig} from './assets/companion-expressions.mjs?v=expressions-r15-7';
import {installNewExpressionController} from './new-expression-controller.mjs?v=expressions-r15-7';
import {installMotion} from './motion-rig.mjs?v=expressions-r15-7';
import {installGaze} from './gaze-rig.mjs?v=expressions-r15-7';
import {installGazeRightRimRepair} from './gaze-right-rim-patch.mjs?v=expressions-r15-7';
import {installGazeLowerLidRepair} from './gaze-lower-lid-repair.mjs';
import {installGazeLeftIrisRepair} from './gaze-left-iris-repair.mjs?v=expressions-r15-7';
import {installFillSeamRepair} from './fill-seam-repair.mjs?v=expressions-r15-7';
import {installSocketSeamRepair} from './socket-seam-repair.mjs?v=expressions-r15-7';
import {installHairContourRepair} from './hair-contour-repair.mjs?v=expressions-r15-7';
import {installLeftFrameRepair} from './left-frame-repair.mjs?v=expressions-r15-7';
import {installFaceSeamRepair} from './face-seam-repair.mjs';
import {installBrowHairRepair} from './brow-hair-repair.mjs';
import {installPrecisionRepair} from './precision-repair.mjs?v=expressions-r15-7';
import {installExpressionAccents} from './expression-accents.mjs?v=expressions-r15-7';
import {createAttention} from './attention.mjs?v=expressions-r15-7';
import {installClickFeedback} from './click-feedback.mjs?v=expressions-r15-7';

// The renderer supplies one clock, host click deadlines and measured speech.
// No pointer handlers, preview synthesis, viewport changes or RAF live here.
export function createDesktopStage({svg,mouthData,expressionData,closedSourceSvg}) {
  const style=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','style');
  style.textContent='.mg4-animated{display:inline!important}.mg4-fallback{display:none!important}';svg.append(style);
  const controller=installNewExpressionController({svg,mouthData,expressionData,closedSourceSvg,MouthRig,ExpressionRig});
  const leftIris=installGazeLeftIrisRepair(svg,controller);
  const gaze=installGaze(svg,{maxX:8,maxY:4,maxDownY:7});installGazeRightRimRepair(svg,gaze);
  const lowerLid=installGazeLowerLidRepair(svg);
  const shoulderColor=installShoulderColorRepair(svg);
  const seams=installFillSeamRepair(svg),socket=installSocketSeamRepair(svg),hair=installHairContourRepair(svg);
  const leftFrame=installLeftFrameRepair(svg),precision=installPrecisionRepair(svg),faceSeams=installFaceSeamRepair(svg);
  const browHair=installBrowHairRepair(svg);
 const browColor=installBrowColorRepair(svg);
  const greenEdge=installGreenEdgeClear(svg);
  const fringePaint=installFringePaint(svg);
  const fringeOutline=installFringeOutlineRepair(svg);
  const fringeDiagonal=installFringeDiagonalRepair(svg);
  const crownLines=installCrownLineRepair(svg);
  const accents=installExpressionAccents(svg);controller.setAccentsRig(accents);
  const motion=installMotion(svg),attention=createAttention(),tap=installClickFeedback(svg);
  accents.setGeometryAccess(motion.accentGeometry);
  const eyeArt=installEyeArtReferences(svg,expressionData.eyes,closedSourceSvg);
  let clock=0,selected='neutral',actionId=null,actionKind=null,lastAction=null,speaking=false,snapshot=null,tapEnabled=true;
  function render({time,delta=0,wallTime=Date.now(),intent={},behavior='idle',conversational=false,reduced=false,audio=null,motion:motionOptions={}}={}) {
    clock=time;
    const enabled=key=>typeof motionOptions?.[key]==='boolean'?motionOptions[key]:true;
    const strength=typeof motionOptions?.strength==='number'&&Number.isFinite(motionOptions.strength)
      ?Math.max(0,Math.min(160,Math.round(motionOptions.strength)))/100:1;
    let expression=intent.expression||'neutral';
    if(conversational && ['sleepy','softSmile'].includes(expression))expression='neutral';
    if(expression==='neutral'&&behavior==='thinking')expression='thoughtful';
    const mode=behavior==='idle'&&expression==='sleepy'?'sleepy':behavior;
    const action=['wink','surprise'].includes(intent.action)&&intent.actionUntil>wallTime?intent.action:null;
    const interrupted=!action&&lastAction&&wallTime<lastAction.until;
    let catchUp=false;
    motion.beforeUpdate({deferAccents:true});
    controller.setActionReturnTo(expression);
    controller.update(time);
    if(action&&(intent.actionId!==actionId||action!==actionKind)) {
      // A new explicit action interrupts the prior one. Clearing a surprise
      // also clears its cooldown, so a new ID can deliberately play again.
      if(lastAction||controller.getState().reaction==='surprise')controller.setExpression(expression,{time,duration:reduced?0:420});
      const duration=action==='surprise'?900:1320;
      const started=Number.isFinite(intent.actionStarted)?intent.actionStarted:intent.actionUntil-duration;
      const at=time-Math.min(duration,Math.max(0,wallTime-started));
      if(action==='wink')controller.playWink({side:intent.side,time:at,returnTo:expression,duration:198});
      else controller.playSurprise({time:at,returnTo:expression});
      actionId=intent.actionId;actionKind=action;catchUp=true;
    } else if(!action && (interrupted||selected!==expression || controller.getState().expression!==expression)) {
      controller.setExpression(expression,{time,duration:reduced?0:420});
    }
    lastAction=action?{until:intent.actionUntil}:null;
    selected=expression;
    // Audio owns the mouth. Idle mouth variants resume only while their host
    // deadline is still valid; hover never replaces their full 12-second turn.
    const mouthChanged=controller.setMouthOverride(!conversational&&!action?(intent.mouthOverride??null):null,{time,duration:reduced?0:240});
    const active=mode==='speaking';
    if(active!==speaking){speaking=active;controller.setSpeaking(active,{time,duration:reduced?0:240});}
    // Steady frames already updated above. Only a new backdated wink or
    // mouth intent needs a second evaluation at this exact host time.
    if(catchUp||mouthChanged)controller.update(time);
    if(speaking) {
      if(audio?.pose&&controller.mouth.poseNames.includes(audio.pose))controller.mouth.setPose(audio.pose,{duration:0});
      else controller.mouth.setLevel(audio?.level??0);
    }
    const look=attention.update(time/1000,Math.min(delta/1000,.1),{mode});
    const x=reduced?0:look.x,y=reduced?0:look.y;
    const gazeScale=enabled('gaze')?Math.min(1,strength):0;
    gaze?.setGaze(x*gazeScale,y*gazeScale);
    motion.setFeatures({head:!reduced&&enabled('head'),gaze:!reduced&&enabled('gaze'),breath:!reduced&&enabled('breath'),sway:!reduced&&enabled('sway')});
    const movement=motion.update(time/1000,Math.min(delta/1000,.1),{gazeX:x,gazeY:y,mode,strength,still:reduced,engaged:look.engaged});
    eyeArt.afterGeometry();
    tapEnabled=!reduced&&enabled('tap');
    const feedback=tap.update(time,{still:!tapEnabled});
    snapshot={time,behavior:mode,expression:controller.getState(),attention:look,motion:movement,tap:feedback,
      speech:{active:speaking,level:speaking?(audio?.level??0):0,source:'desktop-audio'},intent:{...intent}};
    return snapshot;
  }
  return {svg,controller,render,setSecondaryPose(value){eyeArt.setManualPose(value);motion.setSecondaryPose(value)},getState:()=>snapshot,needsFullRate:at=>controller.needsFullRate(at)||Boolean(snapshot?.tap?.active),
    point(x,y){attention.point(x,y,clock/1000);},leave(){attention.leave(clock/1000);},pet(){if(tapEnabled)tap.trigger(clock);},
    dispose(){eyeArt.dispose();tap.dispose();gaze?.dispose();motion.dispose();controller.dispose();crownLines.dispose();fringeDiagonal.dispose();fringeOutline.dispose();fringePaint.dispose();greenEdge.dispose();browColor.dispose();browHair.dispose();faceSeams.dispose();precision.dispose();leftFrame.dispose();leftIris.dispose();hair.dispose();socket.dispose();seams.dispose();shoulderColor.dispose();lowerLid.dispose();style.remove();}
  };
}
