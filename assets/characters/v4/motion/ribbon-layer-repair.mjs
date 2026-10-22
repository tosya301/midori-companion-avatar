import DATA from './ribbon-reconstruction-data.mjs';

const NS='http://www.w3.org/2000/svg';
const RIBBON=[94,426,432,433,471,514,598,1035,1036,1043,1044,1045,1103,1111,1112,1113,1114,1143,1912,1977];

/** Reconstruct a continuous hidden curl instead of stretching old traced edge
 * cells into the ribbon's former footprint. Installs after source validation.
 * The caller must omit the old BACKING rows owned by rearRight. */
export function installRibbonLayerRepair(svg,sourceChildren){
 const root=svg.querySelector('#mg4-rotation');
 if(!root||svg.querySelector('[data-ribbon-layer-repair]'))throw Error('Ribbon layer repair: unexpected source');
 for(const [index,row]of Object.entries(DATA.sources)){
  const n=sourceChildren[Number(index)];
  if(n?.getAttribute('d')!==row.d||n.getAttribute('fill')!==row.fill)throw Error('Ribbon layer repair: source changed '+index);
 }
 const make=(tag,attrs={})=>{const n=svg.ownerDocument.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n};
 const behind=make('g',{'data-ribbon-layer-repair':'hidden-hair','pointer-events':'none','aria-hidden':'true'});

 const foreground=make('g',{'data-ribbon-foreground':'','pointer-events':'none','aria-hidden':'true'});
 const nodes=[],restore=[],slots=[];
 const add=(node,region)=>{nodes.push({node,region});node.setAttribute('data-ribbon-region',region);return node};
 const paints=make('defs',{'data-ribbon-paints':''});svg.prepend(paints);
 for(const row of DATA.paint){let fill=row.fill;if(row.colors&&row.colors[0]!==row.colors[1]){const id='mg-repaired-'+row.id,g=make('linearGradient',{id,x1:'0%',y1:'0%',x2:'100%',y2:'0%'});for(const[o,c]of [[0,row.colors[0]],[.25,row.colors[0]],[.8,row.colors[1]],[1,row.colors[1]]])g.append(make('stop',{offset:o,'stop-color':c}));paints.append(g);fill='url(#'+id+')';}behind.append(add(make('path',{d:row.d,fill,'data-ribbon-hidden-surface':row.id}),'rearRight'));}
 // The small light fragment1071 is the left end of this covered flower petal.
 // Its connector follows the head only; it must not inherit the rear curl sway.
 const petal=make('path',{'data-ribbon-covered-petal':'1071',fill:'rgb(225,220,225)',d:'M1234.15 792.56 C1246.5 796.6 1262.4 791.8 1279.1 780.2 L1285.4 780.6 L1288.2 786.8 C1276.7 797.6 1259.2 803.8 1246.12 800.893 C1240.8 800.2 1236.6 797.7 1234.15 792.56 Z'});
 root.prepend(behind);root.append(petal,foreground);
 const replace=(index,d)=>{const n=sourceChildren[index],old=n.getAttribute('d');restore.push(()=>n.setAttribute('d',old));n.setAttribute('d',d);return n};
 replace(94,DATA.cleanOutline94);
 for(const[index,d]of Object.entries(DATA.cleanSources))replace(Number(index),d);
 // The brown triangle below the green tip belongs to the occluded curl.
 // Its replacement is already part of the rear surface, not the moving ribbon.
 for(const index of [100,1035,1036,1906])replace(index,'M0 0 Z');
 for(const seam of svg.querySelectorAll('[data-seam-source="94"],[data-seam-source="598"]')){
  const d=seam.getAttribute('d');restore.push(()=>seam.setAttribute('d',d));
  seam.setAttribute('d',seam.getAttribute('data-seam-source')==='598'?DATA.upperSeam598:'M0 0 Z');
 }
 replace(1034,DATA.replacement1034);
 replace(1052,DATA.replacement1052);
 const outline=(index,d)=>{const from=sourceChildren[index],n=make('path',{d,fill:from.getAttribute('fill'),'data-ribbon-split-outline':index});for(const k of ['stroke','stroke-width','stroke-linejoin','paint-order'])if(from.hasAttribute(k))n.setAttribute(k,from.getAttribute(k));return add(n,'ribbonTails')};
 const split=new Map([[1034,outline(1034,DATA.outline1034)],[1052,outline(1052,DATA.outline1052)]]);
 const move=n=>{const slot=svg.ownerDocument.createComment('ribbon source slot');n.before(slot);slots.push({node:n,slot});foreground.append(n);};
 for(const seam of svg.querySelectorAll('[data-shared-seam-underpaint="head"] [data-seam-source="94"],[data-shared-seam-underpaint="head"] [data-seam-source="598"]')){move(seam);add(seam,'ribbonTails');}
 for(const i of [...RIBBON,...split.keys()].sort((a,b)=>a-b)){
  if(split.has(i))foreground.append(split.get(i));
  else{move(sourceChildren[i]);add(sourceChildren[i],'ribbonTails');}
 }
 const sourceRegions=Object.fromEntries(RIBBON.map(i=>[i,'ribbonTails']));sourceRegions[100]='rearRight';sourceRegions[1034]='rearRight';sourceRegions[1906]='rearRight';
 let disposed=false;
 return {nodes,sourceRegions,foreground,hiddenHair:behind,dispose(){if(disposed)return;disposed=true;for(const{node,slot}of slots)slot.replaceWith(node);for(const fn of restore.reverse())fn();for(const{node}of nodes)node.removeAttribute('data-ribbon-region');behind.remove();paints.remove();petal.remove();foreground.remove();}};
}
