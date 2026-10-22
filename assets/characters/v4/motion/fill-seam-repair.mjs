import DATA from './seam-data.mjs?v=expressions-r15-7';

/** Bridge antialias coverage gaps between adjacent traced fills.
 * Only verified interior source contours get a same-paint under-stroke.
 * Install after gaze/expression cloning, before motion groups the source.
 * No new paths, filters, animation work, or source asset changes.
 */
export function installFillSeamRepair(svg,{width=1.4}={}){
 const original=svg.querySelector('#mg4-original'),children=[...original.children];
 if(children.length<DATA.sourceChildCount)throw Error('Seam repair requires original source order');
 const keys=['stroke','stroke-width','stroke-linejoin','paint-order'],rows=[];
 for(const index of DATA.indices){
  const node=children[index];
  if(node?.localName!=='path'||node.hasAttribute('stroke')||node.getAttribute('fill')==='none')continue;
  rows.push({node,paint:node.getAttribute('fill')||'#000',old:keys.map(k=>node.getAttribute(k))});
 }
 let current=-1;
 function setWidth(value){
  const next=Math.max(0,Math.min(1.4,Number(value)||0));if(next===current)return;current=next;
  for(const {node,paint,old}of rows){
   if(!next){keys.forEach((k,i)=>old[i]===null?node.removeAttribute(k):node.setAttribute(k,old[i]));node.removeAttribute('data-fill-seam-repair')}
   else{node.setAttribute('stroke',paint);node.setAttribute('stroke-width',next);node.setAttribute('stroke-linejoin','round');node.setAttribute('paint-order','stroke fill');node.setAttribute('data-fill-seam-repair','')}
  }
 }
 setWidth(width);
 return {setWidth,get width(){return current},count:rows.length,dispose(){setWidth(0)}};
}
