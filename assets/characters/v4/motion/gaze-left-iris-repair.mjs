// The left aperture's open upper edge sits below the native lash and exposes
// the pale socket backing as a long white sliver. Correct that clipping edge,
// retaining the existing iris artwork and every highlight.
// Install immediately after the expression controller, before gaze, accents
// and motion capture geometry. The controller interpolates this open template
// into the unchanged closed/smile templates; no frame hook or timer is needed.
const NUMBER=/[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g;
const installed=new WeakMap();
export const LEFT_IRIS_APERTURE_LIFT=3;

export function installGazeLeftIrisRepair(svg,controller){
 if(installed.has(svg))throw Error('Left iris aperture repair already installed');
 const rig=controller?.rig;
 const row=rig?.rows?.left?.find(row=>row.id==='mg4-aperture-left');
 const element=svg?.querySelector('#mg4-aperture-left');
 if(!row||row.element!==element||typeof rig.applyEyes!=='function')throw Error('Left iris aperture repair requires the expression controller');
 const values=row.open.match(NUMBER).map(Number);
 // Keep both end anchors (795,622) and (895,625) and the outer-corner controls
 // untouched. Only the central two cubic segments rise into existing lashes.
 const anchors=[[16,829,610],[18,845,612],[20,864,612],[22,883,616]];
 if(!/^M[^A-Za-z]*C/.test(row.open)||values.length!==62||anchors.some(([i,x,y])=>values[i]!==x||values[i+1]!==y)){
  throw Error('Left iris aperture repair: unexpected canonical aperture');
 }
 const originalOpen=row.open,originalGeometry=row.geometry[0];
 const repaired=values.slice();for(const [i]of anchors)repaired[i+1]-=LEFT_IRIS_APERTURE_LIFT;
 let index=0;row.open=row.open.replace(NUMBER,()=>String(repaired[index++]));
 row.geometry[0]=repaired;
 delete rig.lastApplied.left;
 rig.applyEyes(rig.lastEyes);
 let disposed=false;
 const api={dispose(){
  if(disposed)return;
  row.open=originalOpen;row.geometry[0]=originalGeometry;
  delete rig.lastApplied.left;
  if(!rig.disposed)rig.applyEyes(rig.lastEyes);
  installed.delete(svg);disposed=true;
 }};
 installed.set(svg,api);
 return api;
}
