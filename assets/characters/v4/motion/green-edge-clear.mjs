import rows from './green-edge-clear-data.mjs';
const NS='http://www.w3.org/2000/svg';
export function installGreenEdgeClear(svg){
 const source=[...svg.querySelector('#mg4-original').children],r=rows[0];
 const repairs=rows.map(row=>{
  const dot=source[row.index];
  if(dot?.getAttribute('d')!==row.d||dot.getAttribute('fill')!==row.old)throw Error('Green edge dot source changed: '+row.source);
  const copies=[...svg.querySelectorAll('path')].filter(n=>n.getAttribute('d')===row.d&&n.getAttribute('fill')===row.old);
  if(copies.length!==1)throw Error('Unexpected green edge dot copies: '+row.source);
  return{dot,row,oldStroke:dot.getAttribute('stroke')};
 });
 for(const{dot,row,oldStroke}of repairs){
  dot.setAttribute('fill',row.fill);
  // The lower dot touches the outline: its former pale seam stroke must not expand the brown contour.
  if(row.omitUnderstroke)dot.setAttribute('stroke','none');else if(oldStroke===row.old)dot.setAttribute('stroke',row.fill);dot.setAttribute('data-green-edge-dot-fill',String(row.source));
 }
 // A fine matching-brown touch-up only over the upper interruption.
 // All surrounding green/olive paint and the lower original edge stay intact.
 const line=svg.ownerDocument.createElementNS(NS,'path');
 line.setAttribute('d','M831.46,297.10 C828.30,304.80 824.10,316.80 820.02,329.54');
 line.setAttribute('fill','none');line.setAttribute('stroke',r.fill);
 line.setAttribute('stroke-width','1.15');line.setAttribute('stroke-linecap','round');
 line.setAttribute('data-green-edge-upper-touchup','');svg.querySelector('#mg4-rotation').append(line);
 // Trim only the tiny left-facing brown protrusion using the neighboring green.
 // This small solid contour follows the head with the existing touch-up.
 const trim=svg.ownerDocument.createElementNS(NS,'path');
 trim.setAttribute('d','M818.51,324.40 C816.80,329.20 815.15,335.70 813.75,340.10 C813.35,341.50 812.811,342.72 812.432,344.12 L810.80,344.12 L816.10,324.40 Z');
 trim.setAttribute('fill','rgb(208,223,95)');trim.setAttribute('data-green-edge-contour-trim','');
 svg.querySelector('#mg4-rotation').append(trim);
 let disposed=false;return{count:repairs.length,dispose(){
  if(disposed)return;trim.remove();line.remove();
  for(const{dot,row,oldStroke}of repairs){dot.setAttribute('fill',row.old);if(oldStroke===null)dot.removeAttribute('stroke');else dot.setAttribute('stroke',oldStroke);dot.removeAttribute('data-green-edge-dot-fill')}
  disposed=true;
 }};
}
