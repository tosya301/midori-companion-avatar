/**
 * Native SVG pitch, operating on editable path geometry exactly once.
 * Install AFTER expression, gaze, rim-repair and native motion setup.
 * Every frame: beforeUpdate(); controller/gaze/motion updates; apply(amount).
 * project(x,y,amount) returns [x,y] (or {x,y}); amount is clamped to [-1,1].
 * Projection at intermediate amounts interpolates the cached ±1 endpoints.
 * The caller must separately fuse projection into excluded neck geometry.
 */
const NS='http://www.w3.org/2000/svg';
const TOKEN=/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g;
const NUMBER=/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g;
const arities={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,Z:0};
const clip=v=>Math.max(-1,Math.min(1,Number(v)||0));
// Preserve the existing 0.001-unit rounding while avoiding floating-point
// decimal conversion for every animated coordinate. The tables are bounded.
const whole=Array.from({length:4097},(_,i)=>String(i));
const fraction=Array.from({length:1000},(_,i)=>i?'.'+String(i).padStart(3,'0').replace(/0+$/,''):'');
const fmt=v=>{
 const rounded=Math.round(v*1e3),n=Math.abs(rounded),integer=Math.floor(n/1000);
 if(integer>4096||!Number.isFinite(n))return String(rounded/1e3);
 return (rounded<0?'-':'')+whole[integer]+fraction[n-integer*1000];
};
const fmtMatrix=v=>String(Math.round(v*1e5)/1e5);

function normalizePath(d){
 const tokens=d.match(TOKEN)||[],parts=[],values=[];let i=0,cmd=null,x=0,y=0,sx=0,sy=0,last='';
 function emit(c,nums){parts.push(c);for(let j=0;j<nums.length;j++){values.push(nums[j]);parts.push(j%2===0?',':' ')}last=c;}
 while(i<tokens.length){
  if(/^[a-zA-Z]$/.test(tokens[i]))cmd=tokens[i++];
  if(!cmd)throw Error('Pitch: path command missing');
  const upper=cmd.toUpperCase(),relative=cmd!==upper;
  if(!(upper in arities)||upper==='A')throw Error('Pitch: unsupported path command '+cmd);
  if(upper==='Z'){emit('Z',[]);x=sx;y=sy;cmd=null;continue;}
  const count=arities[upper],nums=tokens.slice(i,i+count).map(Number);i+=count;
  if(nums.length!==count||nums.some(v=>!Number.isFinite(v)))throw Error('Pitch: malformed '+cmd+' path');
  if(upper==='H'){x=nums[0]+(relative?x:0);emit('L',[x,y]);continue;}
  if(upper==='V'){y=nums[0]+(relative?y:0);emit('L',[x,y]);continue;}
  if(relative)for(let j=0;j<nums.length;j+=2){nums[j]+=x;nums[j+1]+=y;}
  // Current model uses only M/C/L/H/V/Z. S/T/Q are rejected rather than
  // treating reflection controls as invariant under a nonlinear projection.
  if(['S','T','Q'].includes(upper))throw Error('Pitch: normalize '+upper+' to C before installation');
  emit(upper,nums);x=nums.at(-2);y=nums.at(-1);
  if(upper==='M'){sx=x;sy=y;cmd=relative?'l':'L';}
 }
 // Build a numeric-template with exactly one separator per coordinate.
 let cursor=0,out='';for(const part of parts){if(part===','||part===' '){out+=String(values[cursor++])+part;}else out+=part;}
 const template=out.split(NUMBER);if(template.length!==values.length+1)throw Error('Pitch: internal path template mismatch');
 return {values:new Float64Array(values),parts:template,normalized:out};
}
function shapePath(node){
 const n=k=>Number(node.getAttribute(k)||0),tag=node.localName;
 if(tag==='rect'){
  const x=n('x'),y=n('y'),w=n('width'),h=n('height'),rx=n('rx'),ry=n('ry');
  if(rx||ry)throw Error('Pitch: rounded rect needs explicit cubic conversion');
  return `M${x} ${y} H${x+w} V${y+h} H${x} Z`;
 }
 const cx=n('cx'),cy=n('cy'),rx=tag==='circle'?n('r'):n('rx'),ry=tag==='circle'?n('r'):n('ry'),k=.5522847498307936;
 return `M${cx+rx},${cy} C${cx+rx},${cy+k*ry} ${cx+k*rx},${cy+ry} ${cx},${cy+ry} C${cx-k*rx},${cy+ry} ${cx-rx},${cy+k*ry} ${cx-rx},${cy} C${cx-rx},${cy-k*ry} ${cx-k*rx},${cy-ry} ${cx},${cy-ry} C${cx+k*rx},${cy-ry} ${cx+rx},${cy-k*ry} ${cx+rx},${cy} Z`;
}
function xy(result){const x=Array.isArray(result)||ArrayBuffer.isView(result)?result[0]:result?.x,y=Array.isArray(result)||ArrayBuffer.isView(result)?result[1]:result?.y;if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Pitch: project returned a nonfinite point');return [x,y];}

export function installPitchWarper(svg,{headNodes=[],excludedNodes=[],project,deformer=null}={}){
 if(!svg?.querySelectorAll||typeof project!=='function')throw TypeError('Pitch: SVG and project function required');
 const document=svg.ownerDocument,heads=new Set(headNodes),excluded=new Set(excludedNodes),original=svg.querySelector('#mg4-original');
 const rows=[],converted=[],maskRestores=[],dynamicRows=[];
 const rowByNode=new Map(),geometryCache=new Map();let frameGeometry=new Map(),installing=true;let disposed=false,lastAmount=0;
 const stats={paths:0,staticPaths:0,dynamicPaths:0,movingIrisPaths:0,coordinates:0,convertedShapes:0,expandedMasks:0,projectedGradients:0,cacheRebuilds:0,sharedGeometryHits:0,formattedGeometry:0,frames:0,method:'native-svg-endpoint-projection'};
 function under(node,set){for(let n=node;n&&n!==svg;n=n.parentElement)if(set.has(n))return true;return false;}
 function include(node){return !under(node,excluded)&&(!original?.contains(node)||under(node,heads));}
 function remember(node,name,value){const old=node.getAttribute(name);maskRestores.push(()=>old===null?node.removeAttribute(name):node.setAttribute(name,old));node.setAttribute(name,value);}
 // Mask regions are not geometry. Keep a generous fixed user-space envelope.
 // White mask backing must also cover the projected shapes without itself warping.
 for(const mask of svg.querySelectorAll('mask[maskUnits="userSpaceOnUse"]')){
  if(under(mask,excluded))continue;
  const x=Number(mask.getAttribute('x')),y=Number(mask.getAttribute('y')),w=Number(mask.getAttribute('width')),h=Number(mask.getAttribute('height'));
  if([x,y,w,h].every(Number.isFinite)&&w>0&&h>0){
   for(const [name,value]of Object.entries({x:x-64,y:y-64,width:w+128,height:h+128}))remember(mask,name,value);
   stats.expandedMasks++;
   for(const rect of mask.querySelectorAll('rect'))if(['white','#fff','#ffffff'].includes((rect.getAttribute('fill')||'').toLowerCase())){
    const rx=Number(rect.getAttribute('x')||0),ry=Number(rect.getAttribute('y')||0),rw=Number(rect.getAttribute('width')),rh=Number(rect.getAttribute('height'));
    if([rx,ry,rw,rh].every(Number.isFinite))for(const[name,value]of Object.entries({x:rx-64,y:ry-64,width:rw+128,height:rh+128}))remember(rect,name,value);
   }
  }
 }
 for(const node of [...svg.querySelectorAll('rect,ellipse,circle')]){
  if(!include(node))continue;
  if(node.localName==='rect'&&node.closest('mask')&&['white','#fff','#ffffff'].includes((node.getAttribute('fill')||'').toLowerCase()))continue;
  const replacement=document.createElementNS(NS,'path');
  for(const attr of [...node.attributes])if(!['x','y','width','height','rx','ry','cx','cy','r'].includes(attr.name))replacement.setAttribute(attr.name,attr.value);
  replacement.setAttribute('d',shapePath(node));node.replaceWith(replacement);converted.push({original:node,replacement});stats.convertedShapes++;
 }
 const all=[...svg.querySelectorAll('path')].filter(include);
 function cache(row,canonical){
  let geometry=geometryCache.get(canonical)||frameGeometry.get(canonical);
  if(!geometry){
   const parsed=normalizePath(canonical),values=parsed.values,plus=new Float64Array(values.length),minus=new Float64Array(values.length);
   for(let i=0;i<values.length;i+=2){const x=values[i],y=values[i+1],p=xy(project(x,y,1)),m=xy(project(x,y,-1));plus[i]=p[0]-x;plus[i+1]=p[1]-y;minus[i]=m[0]-x;minus[i+1]=m[1]-y;}
   geometry={canonical,values,parts:parsed.parts,plus,minus,lastAmount:null,output:null};
   (installing?geometryCache:frameGeometry).set(canonical,geometry);stats.cacheRebuilds++;
  }else stats.sharedGeometryHits++;
  row.canonical=canonical;row.geometry=geometry;row.values=geometry.values;row.parts=geometry.parts;
  row.lastOutput=null;row.irisKey='';row.lastAmount=null;row.lastDeformationKey=null;row.chunks=null;
  row.local=deformer?.prepare(row.node,row.values)||null;
  if(row.iris){row.plus=new Float64Array(row.values.length);row.minus=new Float64Array(row.values.length);}
 }
 for(const node of all){
  const d=node.getAttribute('d');if(!d)continue;
  const iris=node.closest('[data-gaze-moving-iris]');
  // Only canonical-read/write participants require restoration before controllers.
  // Anonymous fold copies are assigned canonical d unconditionally by the
  // expression controller; apply detects their write and shares its new cache.
  const dynamic=node.hasAttribute('data-expression-accent')||/^(?:mg4-(?:aperture|lash|lower-lash|reference|mouth)-|mt-)/.test(node.id||'')||!!node.closest('[data-reference-wink-role],[data-gaze-right-rim-repair]');
  const accentOnly=node.hasAttribute('data-expression-accent')&&!/^(?:mg4-(?:aperture|lash|lower-lash|reference|mouth)-|mt-)/.test(node.id||'')&&!node.closest('[data-reference-wink-role],[data-gaze-right-rim-repair]');
  const row={node,iris,dynamic,accentOnly,canonical:d,initial:d,lastOutput:null};cache(row,d);rows.push(row);rowByNode.set(node,row);
  stats.paths++;stats.coordinates+=row.values.length/2;if(dynamic){stats.dynamicPaths++;dynamicRows.push(row)}else stats.staticPaths++;if(iris)stats.movingIrisPaths++;
 }
 installing=false;
 // User-space paint fields follow the same local projective differential.
 // Restrict to known head paints; body/neck gradients remain motion-owned.
 const gradientIds=new Set(['mg4-fringe-paint-right','grad113','grad495','grad1052','grad2263','mg4-refined-left-outer','mg4-refined-right-outer','mg4-refined-left-inner','mg4-refined-right-inner']);
 const gradients=[];
 function projectionAffine(cx,cy,amount){
  const p=xy(project(cx,cy,amount)),r=xy(project(cx+1,cy,amount)),l=xy(project(cx-1,cy,amount)),b=xy(project(cx,cy+1,amount)),t=xy(project(cx,cy-1,amount));
  const a=(r[0]-l[0])/2,bb=(r[1]-l[1])/2,c=(b[0]-t[0])/2,d=(b[1]-t[1])/2;
  return [a-1,bb,c,d-1,p[0]-a*cx-c*cy,p[1]-bb*cx-d*cy];
 }
 for(const node of svg.querySelectorAll('[gradientUnits="userSpaceOnUse"]')){
  if(!gradientIds.has(node.id)&&!/^mg4-gaze-.*-(left|right)-sclera$/.test(node.id||''))continue;
  const n=k=>Number(node.getAttribute(k)||0),radial=node.localName.toLowerCase()==='radialgradient';
  let cx=radial?n('cx'):(n('x1')+n('x2'))/2,cy=radial?n('cy'):(n('y1')+n('y2'))/2;
  if(/-left-sclera$/.test(node.id))cx=843;if(/-right-sclera$/.test(node.id))cx=1064;
  gradients.push({node,original:node.getAttribute('gradientTransform'),cx,cy,plus:projectionAffine(cx,cy,1),minus:projectionAffine(cx,cy,-1),lastAmount:null});stats.projectedGradients++;
 }
 function irisTranslation(group){
  const transform=group.getAttribute('transform')||'',match=/^\s*translate\(\s*([-+\d.eE]+)(?:[\s,]+([-+\d.eE]+))?\s*\)\s*$/.exec(transform);
  if(!transform)return [0,0];if(!match)throw Error('Pitch: moving iris transform must be a translation');return [Number(match[1]),Number(match[2]||0)];
 }
 function restoreRows(include){
  if(disposed)return;
  for(const row of dynamicRows)if(include(row)&&row.lastOutput!==null){
   // Preserve an intentional canonical update made outside the host render loop.
   const current=row.node.getAttribute('d');
   if(current!==row.lastOutput&&current!==row.canonical)cache(row,current);
   // At neutral pitch the displayed path is already canonical. Rewriting it
   // still invalidates SVG geometry even when the string is unchanged.
   if(current!==row.canonical)row.node.setAttribute('d',row.canonical);
   row.lastOutput=null;
  }
 }
 function beforeUpdate({deferAccents=false}={}){
  frameGeometry=new Map();
  restoreRows(row=>!deferAccents||!row.accentOnly);
 }
 // Accent-only paths need no DOM round trip. Keep their canonical geometry in
 // the projection cache, while controller-owned paths retain the DOM contract.
 const accentGeometry={
  read(node){
   const row=rowByNode.get(node),current=node.getAttribute('d');
   if(!row?.accentOnly)return current;
   if(current!==row.lastOutput&&current!==row.canonical)cache(row,current);
   return row.canonical;
  },
  write(node,d){
   const row=rowByNode.get(node);
   if(!row?.accentOnly){if(node.getAttribute('d')!==d)node.setAttribute('d',d);return;}
   if(row.canonical!==d){const displayed=row.node.getAttribute('d');cache(row,d);row.lastOutput=displayed;}
  },
 };
 function apply(amount=0){
  if(disposed)return;amount=clip(amount);lastAmount=amount;
  for(const row of rows){
   const current=row.node.getAttribute('d');
   if(current!==row.canonical&&current!==row.lastOutput)cache(row,current);
   const localActive=!!row.local&&deformer.active,localKey=localActive?deformer.key:'0';
   if(amount===0&&!localActive){if(current!==row.canonical)row.node.setAttribute('d',row.canonical);row.lastOutput=row.canonical;continue;}
   if(row.iris){
    const [tx,ty]=irisTranslation(row.iris),key=tx+','+ty;
    if(key!==row.irisKey){
     for(let i=0;i<row.values.length;i+=2){const x=row.values[i]+tx,y=row.values[i+1]+ty,p=xy(project(x,y,1)),m=xy(project(x,y,-1));row.plus[i]=p[0]-x;row.plus[i+1]=p[1]-y;row.minus[i]=m[0]-x;row.minus[i+1]=m[1]-y;}
     row.irisKey=key;row.lastAmount=null;
    }
   }
   const storage=row.iris||row.local?row:row.geometry;
   if(storage.lastAmount!==amount||storage.lastDeformationKey!==localKey||!storage.output){
    const projected=row.iris?row:row.geometry,delta=amount>0?projected.plus:projected.minus,w=Math.abs(amount),values=row.values,parts=row.parts;
    const chunks=storage.chunks||(storage.chunks=Array.from({length:values.length*2+1},(_,i)=>i%2===0?parts[i/2]:''));
    if(localActive){
     const weights=row.local,c=deformer.channels;
     for(let i=0;i<values.length;i+=2){const k=i/2*3,front=weights[k],back=weights[k+1],ribbon=weights[k+2];
      chunks[2*i+1]=fmt(values[i]+w*delta[i]+front*c[0]+back*c[2]+ribbon*c[4]);
      chunks[2*i+3]=fmt(values[i+1]+w*delta[i+1]+front*c[1]+back*c[3]+ribbon*c[5]);
     }
    }else for(let i=0;i<values.length;i++)chunks[2*i+1]=fmt(values[i]+w*delta[i]);
    const d=chunks.join('');
    storage.output=d;storage.lastAmount=amount;storage.lastDeformationKey=localKey;stats.formattedGeometry++;
   }
   const d=storage.output;if(d!==current)row.node.setAttribute('d',d);row.lastOutput=d;
  }
  for(const row of gradients){
   const localDelta=deformer?.gradientDelta(row.node.id,row.cx,row.cy),localKey=localDelta?deformer.key:'0';
   if(row.lastAmount===amount&&row.lastDeformationKey===localKey)continue;
   if(amount===0&&!localDelta){if(row.original===null)row.node.removeAttribute('gradientTransform');else row.node.setAttribute('gradientTransform',row.original);}
   else{const delta=amount>0?row.plus:row.minus,w=Math.abs(amount),identity=[1,0,0,1,0,0],m=identity.map((v,i)=>fmtMatrix(v+w*delta[i]+(localDelta?.[i]||0)));row.node.setAttribute('gradientTransform','matrix('+m.join(' ')+')'+(row.original?' '+row.original:''));}
   row.lastAmount=amount;row.lastDeformationKey=localKey;
  }
  stats.frames++;
 }
 function dispose(){
  if(disposed)return;
  // Preserve latest canonical expressions, rather than reverting the character
  // to the expression that happened to be active at installation.
  for(const row of rows){const current=row.node.getAttribute('d');if(current!==row.lastOutput&&current!==row.canonical)row.canonical=current;row.node.setAttribute('d',row.canonical);}
  for(const row of gradients){if(row.original===null)row.node.removeAttribute('gradientTransform');else row.node.setAttribute('gradientTransform',row.original);}
  for(const {original:node,replacement}of converted.reverse())replacement.replaceWith(node);
  for(const restore of maskRestores.reverse())restore();disposed=true;
 }
 return {beforeUpdate,accentGeometry,apply,dispose,stats,get amount(){return lastAmount;}};
}
