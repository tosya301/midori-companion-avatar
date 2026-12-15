import { portraitSway, applyPortraitSway } from '../portrait-sway.js';
// A world-space transform at the waist parents the shoulders, neck and skull.
// Sample this field at the original source coordinate for every patch and attachment.
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
const smooth = t => { const u=clamp(t,0,1);return u*u*(3-2*u); };
const radians=Math.PI/180;
export function spineWeights(x,y,anatomy) {
  const waist=anatomy.breath.anchor[1], neckY=anatomy.head.pivot[1], shoulderY=anatomy.breath.shoulderY;
  const spine=1-smooth((y-shoulderY-24)/(waist+225-shoulderY-24));
  const lateral=clamp((x-anatomy.head.pivot[0])/640,-1.4,1.4);
  // Above the collar all face/head vertices inherit exactly the same affine motion.
  // Across the chest the silhouette turns less than its forward-facing central surface.
  const chest=smooth((y-neckY+24)/(shoulderY-neckY+24))*(1-anatomy.faceGuard(x,y));
  const breathCarry=1-smooth((y-shoulderY)/(anatomy.breath.chestY-shoulderY));
  return {spine,breathCarry,depth:1-.24*chest*Math.min(1,lateral*lateral),lateral};
}
// Pointer tracking turns the upper body around the waist. Idle motion is
// a separate parent transform, with no spine weighting below the shoulders.
export function spineFrame(pose) {
  const roll = clamp(pose.bodyAngleZ || 0, -3, 3) * radians;
  const yaw=clamp(pose.bodyAngleX||0,-10,10);
  return {roll, sway: portraitSway(pose.ambientRoll), cos:Math.cos(roll),sin:Math.sin(roll),yawOffset:yaw*2.35,
    breathLift:2.15*clamp(pose.breath||0,0,1.1),foreshorten:1-Math.cos(yaw*radians),lift:clamp(pose.shoulderLift||0,-1.4,1.4)*7};
}
export function applySpine(x,y,w,anatomy,frame,out) {
  const [cx,cy]=anatomy.breath.anchor;
  const dx=x-cx,dy=y-cy;
  const rotatedX=dx*(frame.cos-1)-dy*frame.sin;
  const rotatedY=dx*frame.sin+dy*(frame.cos-1);
  out[0]=x+w.spine*(rotatedX+frame.yawOffset*w.depth-dx*frame.foreshorten);
  out[1]=y+w.spine*(rotatedY-frame.lift)-w.breathCarry*frame.breathLift;
  return applyPortraitSway(out, frame.sway, cx, anatomy.imageHeight);
}
