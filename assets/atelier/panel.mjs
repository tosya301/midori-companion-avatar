import { initFirstRun } from './first-run.mjs'
import {liveWhite,PARAM_DEFS,PHYSICS_DEFS} from './new-white.mjs'

const $=(s,el=document)=>el.querySelector(s), all=(s,el=document)=>[...el.querySelectorAll(s)]
const card=$('#controlCard'), api=window.midoriAvatar
const gallery=document.documentElement.dataset.proposal==='b'
const faces={normal:'自然',tsun:'傲娇',jito:'半眯',shy:'害羞',wink:'眨眼',surprised:'惊讶',sleep:'晚安'}
const actions={nod:'点头',tilt:'歪头',pat:'摸头',hop:'轻跳',breeze:'吹风',talk:'试口型'}
const modes={tracking:'视线跟随',autoBlink:'自动眨眼',breath:'呼吸',physics:'物理摆动',autoSway:'自然摇晃',wind:'微风',snow:'飘雪'}
const tabs={portrait:'立绘',motion:'动态',sound:'声音',options:'设置'}
const shapes={auto:'自动','21_mouth_neutral':'闭口','22_mouth_open_a':'A','24b_mouth_i':'I','24c_mouth_u':'U','24d_mouth_e':'E','23_mouth_open_o':'O','24_mouth_pout':'嘟嘴','24f_mouth_cat':'猫嘴','24g_mouth_tongue':'吐舌'}
const icons={
 portrait:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM9 10v1m6-1v1m-6 3q3 3 6 0',
 motion:'M3 13q4-8 8-2t10-1M3 18q4-8 8-2t10-1M3 8q4-8 8-2t10-1',
 sound:'M3 10v4m4.5-8v12M12 3v18m4.5-14v10m4.5-7v4',
 options:'M4 7h4m5 0h7M4 17h8m5 0h3M8 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m4 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
 nod:'M16 11a6.5 6.5 0 1 0-13 0 6.5 6.5 0 1 0 13 0M7 11v1m5-1v1m-4 2h3M20 6v9m-2.5-2.5L20 15l2.5-2.5',
 tilt:'M18 13a7 7 0 1 0-14 0 7 7 0 1 0 14 0M9 11l-.4 1m5.4.5-.4 1m-5 1.2 2.8 1M13 2.5q5.5 1 7.5 6.5l.7-4M20.5 9l-3.6-.9',
 pat:'M5 13V8a1.6 1.6 0 0 1 3.2 0v3-6a1.6 1.6 0 1 1 3.2 0v6-7.4a1.6 1.6 0 1 1 3.2 0v7.7-5a1.6 1.6 0 1 1 3.2 0v8l1.6-2a1.65 1.65 0 0 1 2.5 2.1L19 18.3C15.5 24 5 23 5 13Z',
 hop:'M5 15l7-9 7 9m-7-8v10M4 19q8 3 16 0M3 7v3m18-3v3',
 breeze:'M3 8h10a3 3 0 1 0-3-3m-6 7h14a3 3 0 1 0-3-3M3 16h9a3 3 0 1 1-3 3',
 talk:'M21 11.5c0 4.4-4 8-9 8-1.6 0-2.9-.3-4.3-.9L3 20l1.5-4.2A7.7 7.7 0 0 1 3 11.5c0-4.4 4-8 9-8s9 3.6 9 8ZM8.5 10v3m3.5-5v7m3.5-5v3',
 down:'m6 9 6 6 6-6',back:'M4 5v6h6M4 11a8 8 0 1 1 2 7',tick:'m5 12 4.5 4.5L19 7'
}
const icon=id=>'<svg aria-hidden="true" class="glyph" viewBox="0 0 24 24"><path d="'+icons[id]+'"/></svg>'
const button=(prop,id,body,extra='')=>'<button type="button" data-'+prop+'="'+id+'" '+extra+'>'+body+'</button>'
const list=(table,render)=>Object.entries(table).map(([id,label])=>render(id,label)).join('')
const image=key=>'<img data-thumb="'+key+'" alt="" draggable="false">'
const slot=s=>'<i data-dock="'+s+'"></i>'
const row=(label,end='')=>'<div class="bar"><h3>'+label+'</h3>'+end+'</div>'
const range=(d,manual)=>'<div class="adjust"><label for="set-'+d.key+'">'+d.label+'</label><input type="range" id="set-'+d.key+'" data-'+(manual?'param':'physics')+'="'+d.key+'" min="'+d.min+'" max="'+d.max+'" step="'+d.step+'" value="'+d.def+'"><output for="set-'+d.key+'"></output>'+button('release',d.key,icon('back'),'aria-label="还原'+d.label+'" title="还原'+d.label+'"')+'</div>'
const shelf=document.createElement('div')
shelf.id='deck'
const classic=button('wear','classic','旧版','title="切换到原版奶白"')
const picker='<div id="portraitPicker" '+(gallery?'hidden':'')+'>'+slot('.portrait-section .portrait-list')+'</div>'
const title=gallery?'<button type="button" title="切换立绘" id="pickerButton" aria-expanded="false" aria-controls="portraitPicker"><img alt="">'+slot('#portraitName')+icon('down')+'</button>':slot('#portraitName')
const positionReset=button('center','origin',icon('back')+'归位','hidden title="恢复奶白的位置，也可以双击身体"')
const dresses=list({day:'常服',xmas:'圣诞装'},(id,label)=>button('wear',id,(gallery?'':image(id))+label+(gallery?'':icon('tick'))))
const mood=list(faces,(id,label)=>gallery&&id==='normal'?'':button('mood',id,(gallery?image('-'+id):'')+'<span>'+label+'</span>'))
const motion=list(actions,(id,label)=>button('play',id,icon(id)+'<span>'+label+'</span>'))
const toggles=list(modes,(id,label)=>button('toggle',id,label+'<span></span>','role="switch" aria-checked="false"'))
const preview='<label class="mouth-picker">口型预览<select id="shape">'+list(shapes,(id,label)=>'<option value="'+id+'">'+label+'</option>')+'</select></label>'
shelf.innerHTML=
 '<div class="deck-top">'+title+'<span class="deck-space"></span>'+positionReset+slot('#collapsePanelBtn')+'</div>'+
 (gallery?picker:'')+
 '<div class="deck-scroll">'+
  '<section data-sheet="portrait" aria-label="立绘">'+
  (gallery?'':picker)+
   '<div class="clothes" data-white>'+ (gallery?'':row('换装',classic))+
    '<div class="dress-grid">'+(gallery?classic:'')+dresses+'</div></div>'+
   '<div data-studio>'+row('表情',gallery?button('mood','normal',icon('back')+'自然'):'')+'<div class="face-grid">'+mood+'</div></div>'+
   '<div data-studio>'+row('动作')+'<div class="move-grid">'+motion+'</div></div>'+
   '<div data-classic hidden>'+row('表情',slot('#glassesBtn'))+slot('.expression-list')+slot('.wardrobe-actions')+slot('#portraitHint')+'</div>'+
  '</section>'+
  '<section data-sheet="motion" aria-label="动态" hidden>'+
   '<div data-studio>'+row('自动互动',button('reset','all',icon('back')+'重置'))+'<div class="toggles">'+toggles+'</div></div>'+
   slot('#mouthControls')+
   '<div data-studio>'+row('摆动幅度')+PHYSICS_DEFS.map(d=>range(d,false)).join('')+'</div>'+
   '<details id="tuning" data-studio><summary>精细调节</summary>'+preview+PARAM_DEFS.map(d=>range(d,true)).join('')+'</details>'+
   '<div data-classic hidden>'+row('互动')+slot('.motion-control')+'</div>'+
   '</section>'+
  '<section data-sheet="sound" aria-label="声音" hidden>'+
   slot('#livePanel')+slot('.meter-block')+slot('#generationStatus')+slot('.controls')+
   slot('.history-shortcut')+slot('.recent-block')+
  '</section>'+
  '<section data-sheet="options" aria-label="设置" hidden>'+
   '<div>'+row('显示模式')+slot('.views')+'</div><div class="shelf-shortcuts">'+slot('#openConnectionsBtn')+slot('#musicBtn')+'</div>'+slot('#publicDebug')+
  '</section>'+
 '</div>'+
 '<nav id="deckNav" aria-label="控制台栏目">'+list(tabs,(id,label)=>button('page',id,icon(id)+label,'aria-pressed="'+(id==='portrait')+'"'))+'</nav>'
for(const dock of all('[data-dock]',shelf)){
 const el=$(dock.dataset.dock,card)
 if(el)dock.replaceWith(el)
 else dock.remove()
}
card.prepend(shelf)

function tintRange(input){
 const v=(input.valueAsNumber - Number(input.min))/(Number(input.max)-Number(input.min))
 input.style.setProperty('--range-fill',v*100+'%')
}
const portraitWhite=$('#portraitPicker [data-portrait=white] img')
const originalWhiteImage=portraitWhite.src
const pressed=(button,on)=>button.setAttribute('aria-pressed',String(on))
const pickerButton=$('#pickerButton'),shape=$('#shape')
function togglePicker(open){
 if(!gallery)return
 $('#portraitPicker').hidden=!open
 pickerButton.setAttribute('aria-expanded',String(open))
}
function syncRange(input){
 const {param,physics}=input.dataset,rig=liveWhite.rig,key=param||physics
 const active=param?!!rig.manualOverride[param]:rig[key]!==1
 input.value=param?active?rig.manual[param]:rig.exprCurrent[param]??input.defaultValue:rig[key]
 const digits=Math.abs(input.valueAsNumber)%1?2:0
 tintRange(input)
 input.nextElementSibling.value=param&&!active?'自动':input.valueAsNumber.toFixed(digits)
 input.parentElement.querySelector('button').disabled=!active
}
let id='',styleImages=null
function sync(){
 const state=api.getState(),actor=state.id==='white-stage'&&liveWhite
 const white=actor||state.id==='white'
 if(id!==state.id){
  id=state.id
  togglePicker(false)
  $('.deck-scroll').scrollTop=0
  for(const group of all('[data-studio]',shelf))group.hidden=!actor
  for(const group of all('[data-classic]',shelf))group.hidden=!!actor
  for(const group of all('[data-white]',shelf))group.hidden=!white
  $('#tuning').open=false
 }
 if(actor)styleImages=actor.thumbnails
 if(white&&styleImages)for(const img of all('[data-thumb]',shelf)){
   const name=img.dataset.thumb,key=name.startsWith('-')?actor?.style+name.slice(1):name
   if(styleImages[key]&&img.getAttribute('src')!==styleImages[key])img.src=styleImages[key]
 }
 tintRange($('#motionStrength'))
 const face=actor?actor.thumbnails[actor.style+'Icon']:originalWhiteImage
 if(portraitWhite.src!==face)portraitWhite.src=face
 if(gallery){
  const src=$('#portraitPicker [aria-pressed=true] img')?.src
  if(src&&$('img',pickerButton).src!==src)$('img',pickerButton).src=src
 }
 for(const btn of all('[data-wear]',shelf))pressed(btn,btn.dataset.wear===(actor?actor.style:'classic'))
 $('[data-center]',shelf).hidden=!actor?.displaced
 if(!actor)return
 for(const btn of all('[data-mood]',shelf))pressed(btn,btn.dataset.mood===actor.rig.activeExpr)
 for(const btn of all('[data-toggle]',shelf)){
  const k=btn.dataset.toggle
  if(k==='snow'){
   btn.hidden=actor.style!=='xmas'||!!document.documentElement.dataset.bg
   btn.title='背景和输入框上方飘雪'
  }
  btn.setAttribute('aria-checked',String(k==='tracking'?!state.frozen:k==='snow'?actor.snow():actor.rig.toggles[k]))
 }
 shape.value=actor.manual
 all('input[data-param],input[data-physics]',shelf).forEach(syncRange)
}
function leaveTuning(){
 liveWhite?.mouth('auto')
 shape.value='auto'
}
function page(name){
 leaveTuning()
 for(const btn of all('[data-page]',shelf))pressed(btn,btn.dataset.page===name)
 for(const group of all('[data-sheet]',shelf))group.hidden=group.dataset.sheet!==name
 $('.deck-scroll').scrollTop=0
 togglePicker(false)
}
let pulse
async function chooseStyle(next){
 if(next==='classic'){
  if(id!=='white')await api.select('white')
 }else{
  if(id!=='white-stage')await api.select('white-stage')
  liveWhite?.wear(next)
 }
}
shelf.addEventListener('click',e=>{
 const btn=e.target.closest('button')
 if(!btn)return
 const d=btn.dataset,actor=liveWhite
 if(btn.id==='previewSpeech')leaveTuning()
 if(btn===pickerButton)togglePicker($('#portraitPicker').hidden)
 if(d.portrait)togglePicker(false)
 if(d.page)page(d.page)
 if(d.wear)chooseStyle(d.wear).catch(()=>{ sync() })
 if(!actor)return
 if(d.center)actor.center()
 if(d.mood)api.setExpression(d.mood)
 if(d.play){
  actor.play(d.play)
  clearTimeout(pulse)
  for(const el of all('[data-play]',shelf))el.classList.toggle('playing',btn===el)
  pulse=setTimeout(()=>btn.classList.remove('playing'),650)
 }
 if(d.toggle){
  const key=d.toggle
  if(key==='tracking')$('#freezeBtn').click()
  else if(key==='snow')actor.snow(!actor.snow())
  else actor.rig.toggles[key]=!actor.rig.toggles[key]
  sync()
 }
 if(d.reset){
  actor.reset()
  if(api.getState().frozen)$('#freezeBtn').click()
 }
 if(d.release){
  const field=$('#set-'+d.release)
  if(field.dataset.param)delete actor.rig.manualOverride[d.release]
  else actor.rig[d.release]=Number(field.defaultValue)
  syncRange(field)
 }
})
shelf.addEventListener('input',e=>{
 const field=e.target,actor=liveWhite
 if(field.id==='motionStrength')tintRange(field)
 if(!actor)return
 if(field===shape)actor.mouth(field.value)
 if(field.dataset.param||field.dataset.physics){
  if(field.dataset.param)actor.rig.setManualParam(field.dataset.param,field.valueAsNumber)
  else actor.rig[field.dataset.physics]=field.valueAsNumber
  syncRange(field)
 }
})
$('#tuning').addEventListener('toggle',e=>{if(!e.target.open)leaveTuning()})
new MutationObserver(()=>{
 if(card.inert){togglePicker(false);leaveTuning()}
}).observe(card,{attributes:true,attributeFilter:['inert']})
if(gallery){
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#portraitPicker,#pickerButton'))togglePicker(false)})
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('#portraitPicker').hidden){
   e.stopPropagation();togglePicker(false);pickerButton.focus()
  }
 },true)
}
window.addEventListener('midori:avatar-change',sync)
window.addEventListener('midori:studio',sync)
$('#freezeBtn').addEventListener('click',sync)
sync()

initFirstRun()
