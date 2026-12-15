// Isolated, click-through artwork. No pointer capture or synthetic events.
function createMitten(){
 const wrap=document.getElementById('mitten'),layer=document.getElementById('sugar'),pen=layer.getContext('2d')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let enabled=false,inside=false,dpr=1,prevX=0,prevY=0,pressedAt=0,cooldown=0,pending=0,timer=0,last=0,residue=0
 const tokens=[]
 let dirtyBox=null
 // A modal and its backdrop paint above every document z-index. Keep both
 // cursor layers above them, without taking focus or intercepting clicks.
 let nativeModal=false
 function syncModal(){
  if(!wrap.showPopover){
   nativeModal=enabled&&!!document.querySelector('dialog[open]')
   if(nativeModal)erase()
   return
  }
  const modal=enabled&&document.querySelector('dialog:modal')
  for(const el of [layer,wrap]){
   if(!modal)el.removeAttribute('popover')
   else if(!el.matches(':popover-open')){
    el.popover='manual'
    el.showPopover()
   }
  }
 }
 const dialogs=new MutationObserver(syncModal)
 function wipe(){
  if(!dirtyBox)return
  const {left,top,right,bottom}=dirtyBox
  pen.clearRect(left-7,top-7,right-left+14,bottom-top+14);dirtyBox=null
 }
 function erase(){
  wrap.hidden=true;inside=false
  document.documentElement.classList.remove('with-mitten')
  clearTimeout(timer);wrap.classList.remove('near','pushed')
  if(pending)cancelAnimationFrame(pending)
  pending=0;residue=0;tokens.length=0
  wipe();layer.hidden=true
 }
 function fit(){
  dpr=Math.min(2,devicePixelRatio||1);layer.width=Math.ceil(innerWidth*dpr);layer.height=Math.ceil(innerHeight*dpr)
  pen.setTransform(dpr,0,0,dpr,0,0)
 }
 function paint(now){
  pending=0
  wipe()
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(let i=tokens.length-1;i>=0;--i){
   const p=tokens[i],age=Math.max(0,now-p.birth)*.001,f=age/p.life
   if(f>=1){tokens.splice(i,1);continue}
   const x=p.x+p.dx*age+Math.sin(p.wave+age*7)*age*4,y=p.y+p.dy*age+47*age*age
   const r=p.radius*(1-.25*f)
   pen.globalAlpha=p.alpha*Math.pow(1-f,.8)
   pen.fillStyle='rgba(109,151,185,.34)';pen.beginPath();pen.arc(x,y+.2,r+.52,0,Math.PI*2);pen.fill()
   pen.fillStyle='#fff';pen.beginPath();pen.arc(x,y,r,0,Math.PI*2);pen.fill()
   left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)
  }
  pen.globalAlpha=1
  if(tokens.length){dirtyBox={left,top,right,bottom};pending=requestAnimationFrame(paint)}
  else layer.hidden=true
 }
 function speck(x,y,now){
  if(reduced.matches)return
  const r=Math.random
  if(tokens.length>=76)tokens.shift()
  tokens.push({x:x-7+r()*22,y:y+28+r()*5,dx:(r()-.5)*17,dy:5+17*r(),life:.46+r()*.36,birth:now,wave:6.283*r(),radius:1.27+r()*1.62,alpha:.76+r()*.24})
  if(!pending){layer.hidden=false;pending=requestAnimationFrame(paint)}
 }
 function move(e){
  if(!enabled||nativeModal)return
  if(e.pointerType==='touch'||e.target.shadowRoot?.querySelector('dialog[open]')||e.target.closest?.('input,textarea,#midoriReply,[contenteditable=true],select,option,[role=slider],iframe')){
   if(inside)erase()
   return
  }
  const x=e.clientX,y=e.clientY,now=performance.now(),dx=x-prevX,dy=y-prevY,dist=Math.hypot(dx,dy)
  wrap.style.transform='translate3d('+(x-14)+'px,'+(y-12)+'px,0)'
  wrap.classList.toggle('near',!!e.target.closest?.('a[href],button,[role=button],summary'))
  if(!inside){
   inside=true;wrap.hidden=false;document.documentElement.classList.add('with-mitten')
  }
  if(last===0||now-last>135||dist>Math.max(215,innerWidth*.25)){
   residue=0
   for(let i=0;i<3;++i)speck(x,y,now)
  }else if(dist>0){
   const count=Math.min(8,Math.floor((dist+residue)/9.3))
   residue=(residue+dist)%9.3
   for(let j=1;j<=count;j++){
    const t=j/count,xx=prevX+dx*t,yy=prevY+dy*t
    speck(xx,yy,now)
    if(Math.random()<.17)speck(xx,yy,now)
   }
   if(!count&&now-cooldown>36){speck(x,y,now);cooldown=now}
  }
  last=now;prevX=x;prevY=y
 }
 function push(e){
  if(!enabled||e.button!==0)return
  move(e)
  if(!inside)return
  pressedAt=performance.now();clearTimeout(timer)
  wrap.classList.add('pushed')
 }
 function release(){
  if(!inside)return
  clearTimeout(timer)
  timer=setTimeout(()=>wrap.classList.remove('pushed'),Math.max(0,80-(performance.now()-pressedAt)))
 }
 function restore(){
  if(enabled&&inside)erase()
 }
 window.addEventListener('pointermove',move,{capture:true,passive:true})
 window.addEventListener('pointerdown',push,{capture:true,passive:true})
 window.addEventListener('pointerup',release,{capture:true,passive:true})
 window.addEventListener('pointercancel',restore,{passive:true})
 window.addEventListener('contextmenu',restore)
 window.addEventListener('blur',restore)
 document.addEventListener('visibilitychange',restore)
 document.documentElement.addEventListener('pointerleave',restore)
 window.addEventListener('resize',()=>{if(enabled)fit()})
 reduced.addEventListener('change',restore)
 return xmas=>{
  if(enabled===xmas)return
  enabled=xmas;last=0;erase()
  if(enabled){
   fit()
   dialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
  }else dialogs.disconnect()
  syncModal()
 }
}
const dressCursor=createMitten()


export { dressCursor }
