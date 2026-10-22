import DATA from './shared-seam-data.mjs?v=expressions-r15-7';

/** Back only exact shared interior arcs. External silhouette segments and
 * boundaries between independently moving head/body surfaces are omitted.
 * Source children remain untouched, so all expression/gaze indices stay valid.
 */
export function installSharedSeamUnderpaint(svg){
 const root=svg.querySelector('#mg4-rotation'),NS='http://www.w3.org/2000/svg';
 const make=(tag,attrs)=>{const n=svg.ownerDocument.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n};
 const head=make('g',{'data-shared-seam-underpaint':'head','pointer-events':'none','aria-hidden':'true'}),body=make('g',{'data-shared-seam-underpaint':'body','pointer-events':'none','aria-hidden':'true'});
 const sources=[...svg.querySelector('#mg4-original').children],frontDetails=new Set([580,1748,1749]);
 for(const row of DATA.groups){const source=row.sourceIndices.find(i=>sources[i].getAttribute('fill')===row.fill);const owner=row.owner==='head'||frontDetails.has(source)?head:body;owner.append(make('path',{d:row.d,fill:'none',stroke:row.fill,'stroke-width':1.8,'stroke-linecap':'butt','stroke-linejoin':'round','data-seam-source':source??''}));}
 root.prepend(body,head);
 return {head,body,setBodyTransform(value){body.setAttribute('transform',value)},dispose(){head.remove();body.remove()}};
}
