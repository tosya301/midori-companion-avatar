// The lower eyelid's static skin belongs behind the eye contents. Keeping this
// legacy protection copy above the iris cuts a wedge out of downward gaze.
// The eye aperture still clips the iris, and the lower lashes stay in front.
export function installGazeLowerLidRepair(svg) {
 const source=svg.querySelector('#v3-right-lower-source');
 const skin=source?.querySelector('[data-source-path="2588"]');
 const iris=svg.querySelector('#mg4-iris-right');
 const root=svg.querySelector('#mg4-rotation');
 const canonical=svg.querySelector('#mg4-original')?.children[2579];
 if(!skin||!canonical||!iris||iris.parentNode!==root||
    skin.getAttribute('fill')!=='url(#mg4-refined-right-inner)'||
    skin.getAttribute('d')!==canonical.getAttribute('d')||
    canonical.getAttribute('fill')!==skin.getAttribute('fill')) {
  throw Error('Lower eyelid repair: unexpected right eye skin layer');
 }
 const slot=svg.ownerDocument.createComment('right lower eyelid skin slot');
 skin.before(slot);
 iris.before(skin);
 let disposed=false;
 return {dispose(){if(disposed)return;slot.replaceWith(skin);disposed=true;}};
}
