// Narrow, editable paint ribbons follow the local light strokes in the PNG.
// No blur filter; each tapered contour is projected with the head geometry.
const NS='http://www.w3.org/2000/svg';
const rows=[
 {id:'left-edge',color:'rgb(199,181,174)',opacity:.9,d:'M849.1 473.8 C848.2 477.6 847.5 483.5 847.5 489.5 C847.8 493.1 848.4 496.8 848.9 499.1 C849.6 494.9 850.4 489.7 851.0 485.0 C851.2 480.8 850.7 476.3 849.1 473.8 Z'},
 {id:'left-inner',color:'rgb(197,177,169)',opacity:.7,d:'M859.4 477.1 C859.4 481.4 859.8 486.7 860.7 491.3 C861.0 494.6 861.4 496.6 861.8 498.5 C862.0 494.6 863.0 488.0 862.6 483.6 C862.0 480.9 861.1 478.3 859.4 477.1 Z'},
 {id:'left-fine',color:'rgb(204,184,176)',opacity:.38,d:'M867.1 505.3 C867.2 514.0 867.4 523.8 868.7 533.0 C869.1 531.1 869.3 530.0 869.1 527.3 C868.3 519.1 868.3 510.6 867.1 505.3 Z'},
 {id:'right-edge',color:'rgb(207,185,178)',opacity:.85,d:'M884.7 472.0 C883.3 478.9 883.8 486.1 884.6 491.5 C885.3 495.2 886.0 499.0 886.4 502.8 C887.1 498.9 887.5 493.8 887.2 489.0 C886.5 482.2 886.4 476.8 884.7 472.0 Z'},
 {id:'right-glint',color:'rgb(226,205,194)',opacity:.74,d:'M905.4 526.7 C904.7 529.1 902.1 533.6 899.7 537.3 C901.8 535.4 904.8 531.1 906.3 528.4 C906.4 527.5 906.0 526.9 905.4 526.7 Z'}
];
export function validateFringeDetails(svg){
 if(!svg.querySelector('#mg4-rotation')||rows.some(row=>svg.querySelector('[id="mg4-fringe-detail-'+row.id+'"]')))throw Error('Fringe details: unexpected root or gradient');
}
export function installFringeDetails(svg,defs){
 const parent=svg.querySelector('#mg4-rotation'),saved=[];
 for(const row of rows){
  const g=svg.ownerDocument.createElementNS(NS,'linearGradient');g.id='mg4-fringe-detail-'+row.id;
  for(const[k,v]of Object.entries({x1:0,y1:0,x2:0,y2:1,gradientUnits:'objectBoundingBox'}))g.setAttribute(k,v);
  for(const[o,alpha]of [[0,0],[.2,row.opacity],[.55,row.opacity],[1,0]]){const s=svg.ownerDocument.createElementNS(NS,'stop');s.setAttribute('offset',o);s.setAttribute('stop-color',row.color);s.setAttribute('stop-opacity',alpha);g.append(s)}defs.append(g);
  const p=svg.ownerDocument.createElementNS(NS,'path');p.setAttribute('d',row.d);p.setAttribute('fill','url(#'+g.id+')');p.setAttribute('data-fringe-paint-detail',row.id);parent.append(p);saved.push(g,p);
 }
 return {count:rows.length,dispose(){saved.forEach(n=>n.remove())}};
}
