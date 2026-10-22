import CLOTH from './garment-reconstruction-data.mjs';
import SHOULDER from './shoulder-layer-repair-data.mjs';
/** Complete body-owned shoulder and garment paint below the forelock. The
 * traced SVG has no clothing beneath the hair; the reconstructed shoulder
 * continues its own contour while head and local hair motion reveal it.
 */
export function installBodyUnderpaint(svg,sourceChildren){
 const sourceRestores=[];let sourcesRepaired=false;
 function repairSources(){
  if(sourcesRepaired)return;
  // Keep the source whitelist check intact, then let pitch cache the corrected
  // canonical edge. This never overwrites projected geometry during a frame.
  const rows=SHOULDER.sourceRepairs.map(row=>({row,node:sourceChildren[row.index]}));
  for(const {row,node}of rows)if(node?.getAttribute('d')!==row.originalD)throw Error('Shoulder source changed: '+row.index);
  for(const {row,node}of rows){sourceRestores.push(()=>node.setAttribute('d',row.originalD));node.setAttribute('d',row.d)}
  sourcesRepaired=true;
 }
 const NS='http://www.w3.org/2000/svg',make=(tag,attrs)=>{const n=svg.ownerDocument.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n};
 const defs=make('defs',{'data-body-underpaint-defs':''}),clip=make('clipPath',{id:'mg-body-forelock-backing-clip',clipPathUnits:'userSpaceOnUse'});
 clip.append(make('rect',{x:640,y:995,width:220,height:315}));defs.append(clip);
 const paint=make('linearGradient',{id:'mg-body-forelock-backing-paint',gradientUnits:'userSpaceOnUse',x1:0,y1:1000,x2:0,y2:1160});
 paint.append(make('stop',{offset:0,'stop-color':'#beaa94'}),make('stop',{offset:1,'stop-color':'#907267'}));defs.append(paint);svg.prepend(defs);
 const group=make('g',{'data-body-underpaint':'','pointer-events':'none','aria-hidden':'true'});
 // Only the legacy lower-forelock matte uses the old rectangular crop. The
 // shoulder itself follows its curved silhouette above y995, and shares the
 // body's inverse-head/breath transform rather than either hair field.
 const matte=make('g',{'clip-path':'url(#mg-body-forelock-backing-clip)'});group.append(matte);
 for(const index of [389,300,875,876,878,880,938,1238]){
  const node=sourceChildren[index];matte.append(make('path',{d:node.getAttribute('d'),fill:'url(#mg-body-forelock-backing-paint)',stroke:'url(#mg-body-forelock-backing-paint)','stroke-width':1.4,'stroke-linejoin':'round'}));
 }
 const shoulder=make('g',{'data-reconstructed-shoulder':''});
 for(const row of SHOULDER.surface)shoulder.append(make('path',{d:row.d,fill:row.fill,stroke:row.fill,'stroke-width':.3,'stroke-linejoin':'round'}));
 const ink=make('linearGradient',{id:'mg-body-shoulder-ink',gradientUnits:'userSpaceOnUse',x1:714,y1:977,x2:801,y2:959});
 ink.append(make('stop',{offset:0,'stop-color':'rgb(10,5,5)'}),make('stop',{offset:.78,'stop-color':'rgb(70,45,35)'}),make('stop',{offset:1,'stop-color':'rgb(143,110,101)'}));defs.append(ink);
 shoulder.append(make('path',{d:SHOULDER.outline,fill:'none',stroke:'url(#mg-body-shoulder-ink)','stroke-width':1.5,'stroke-linecap':'butt','stroke-linejoin':'round'}));group.append(shoulder);
 const surface=make('g',{'data-reconstructed-cloth':'','pointer-events':'none','aria-hidden':'true'});
 for(const [index,row]of CLOTH.entries()){
  const replacement=SHOULDER.clothOverrides.find(entry=>entry.index===index&&entry.originalD===row.d);
  const node=make('path',{d:replacement?.d??row.d,fill:row.fill,stroke:row.fill,'stroke-width':.25,'stroke-linejoin':'round'});
  // The fallback base belongs behind existing fabric. Above the original
  // paint, its buffered edge shows through as pale seams around old cutouts.
  if(index===0){node.setAttribute('data-reconstructed-cloth-base','');group.append(node)}
  else surface.append(node);
 }
 svg.querySelector('#mg4-rotation').prepend(group);
 return {group,surface,defs,repairSources,setTransform(value){group.setAttribute('transform',value);surface.setAttribute('transform',value)},dispose(){for(const restore of sourceRestores)restore();group.remove();surface.remove();defs.remove()}};
}
