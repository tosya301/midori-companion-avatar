// Music status is a synthetic fixture. Audio is the actual bundled recording.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {withAudioServer}=require('./audio-fixtures.cjs');
const OUT=process.env.MIDORI_QA_OUT||'/tmp/midori-audition-prompt-qa';
const KEY='midori.public.music-audition-dismissed.v1';
fs.mkdirSync(OUT,{recursive:true});
withAudioServer(async({base:BASE, playSample})=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||chromium.executablePath(),args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const report={checks:[],errors:[],posts:[],fixture:'Synthetic music state; real bundled audio playback; no Agent/account calls'};
 const offline={ok:true,connection:'offline',track:null,lyrics:{lines:[]}};
 const connected={ok:true,connection:'connected',track:null,playback:{isPlaying:false},lyrics:{lines:[]}};
 async function setup(initial=offline){
  const ctx=await b.newContext({viewport:{width:1440,height:1100}}),p=await ctx.newPage();
  let state=initial;
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('request',r=>{if(r.method()==='POST')report.posts.push(r.url())});
  await p.route('**/api/spotify/lyrics-state',r=>r.fulfill({json:state}));
  await p.route('https://lrclib.net/**',r=>r.abort());
  await p.goto(BASE);
  await p.waitForFunction(()=>window.midoriAvatar?.getState().id==='white-stage' && window.midoriAvatar.getState().scheduler?.renderCount>1);
  await p.click('#deckNav [data-page=options]');
  await p.click('#controlCard [data-view="full"]');
  return {ctx,p,setState:s=>state=s};
 }
 const key=p=>p.evaluate(k=>localStorage.getItem(k),KEY);
 const label=p=>p.locator('[data-site="spotify"] .site-icon-context').press('Enter');
 const opened=p=>p.waitForFunction(()=>document.querySelector('#localAuditionDialog').open);
 const closed=async p=>{await p.waitForTimeout(300);assert.equal(await p.locator('#localAuditionDialog').evaluate(e=>e.open),false)};
 const manual=async p=>{
  assert.equal(await p.locator('#localAuditionOpen').count(),0);
  if(await p.locator('#panelToggleBtn').getAttribute('aria-expanded')!=='true')await p.click('#panelToggleBtn');
  await p.click('#deckNav [data-page=options]');
  await p.click('#musicBtn');await opened(p);
 };
 try{
  let t=await setup(),p=t.p;
  // Completing speech setup does not dismiss music onboarding.
  await p.evaluate(()=>localStorage.setItem('midori.public.agent-speech-played.v1','1'));await p.reload();
  await label(p);await opened(p);assert.equal(await key(p),null);
  await p.locator('#localAuditionDialog').screenshot({path:path.join(OUT,'prompt.png')});
  await p.click('#auditionCancel');await label(p);await opened(p);assert.equal(await key(p),null);
  await p.click('#auditionDismiss');assert.equal(await key(p),'1');await closed(p);
  await p.reload();await label(p);await closed(p);
  await p.locator('[data-site="gmail"] .site-icon-context').press('Enter');
  await manual(p);assert.equal(await p.locator('#midoriInputDock').getAttribute('data-context'),'gmail');
  await p.setViewportSize({width:390,height:844});
  const rect=await p.locator('#localAuditionDialog').boundingBox();assert(rect.x>=0&&rect.x+rect.width<=391);
  await p.locator('#localAuditionDialog').screenshot({path:path.join(OUT,'prompt-narrow.png')});
  await p.click('#auditionCancel');await t.ctx.close();
  report.checks.push('voice flag independent; cancel offers again; explicit dismissal survives reload; music button entry and narrow layout work');

  t=await setup();p=t.p;await label(p);await opened(p);await p.click('#auditionStart');
  await p.waitForFunction(k=>localStorage.getItem(k)==='1'&&document.querySelector('#localAuditionAudio').currentTime>.2,KEY);
  assert.equal(await p.evaluate(()=>localStorage.getItem('midori.public.agent-speech-played.v1')),null);
  await p.locator('#midoriInput').press('Backspace');
  assert.equal(await p.locator('#midoriInputDock').getAttribute('data-context'),'');
  const cursor=await p.locator('#localAuditionAudio').evaluate(e=>e.currentTime);
  await p.locator('[data-site="gmail"] .site-icon-context').press('Enter');
  assert.equal(await p.locator('#midoriInputDock').getAttribute('data-context'),'gmail');
  await p.waitForFunction(t=>document.querySelector('#localAuditionAudio').currentTime>t+.4,cursor);
  assert.equal(await p.locator('#spotifyLyricsLayer').getAttribute('data-active'),'true');
  await p.locator('.audition-bar').screenshot({path:path.join(OUT,'playing.png')});
  await p.locator('#auditionVolume').fill('23');
  await p.click('#auditionPause');
  await p.waitForFunction(()=>document.querySelector('#spotifyLyricsLayer').dataset.active==='false');
  await p.locator('#midoriInput').press('Backspace');
  await p.click('#auditionPause');
  await p.waitForFunction(()=>document.querySelector('#spotifyLyricsLayer').dataset.active==='true');
  await p.locator('#auditionSeek').fill('35');
  await p.waitForFunction(()=>document.querySelector('#localAuditionAudio').currentTime>35
    &&document.querySelector('#spotifyLyricsLayer').dataset.active==='true');
  await p.click('#auditionStop');await label(p);await closed(p);await p.reload();await label(p);await closed(p);
  assert.equal(await p.locator('#localAuditionAudio').evaluate(e=>e.volume),.23);
  assert.equal(await p.locator('#spotifyLyricsLayer').getAttribute('data-active'),'false');
  await manual(p);await p.click('#auditionStart');await p.waitForFunction(()=>document.querySelector('#localAuditionAudio').currentTime>.2);
  await p.click('#deckNav [data-page=sound]');
  await playSample(p,'tone');
  await p.locator('.audition-bar').waitFor({state:'hidden'});
  assert.equal(await p.locator('#localAuditionAudio').evaluate(e=>e.paused),true);
  await t.ctx.close();
  report.checks.push('real playback survives chat changes; pause, resume and seeking; remembers volume and dismissal; manual replay yields to uploaded test audio');

  t=await setup();p=t.p;await label(p);await opened(p);
  await p.evaluate(()=>{HTMLMediaElement.prototype.play=function(){return Promise.reject(new DOMException('Fixture autoplay rejection','NotAllowedError'))}});
  await p.click('#auditionStart');await p.waitForFunction(()=>!document.querySelector('#auditionDialogError').hidden);
  assert.equal(await key(p),null);await t.ctx.close();report.checks.push('rejected audio does not dismiss music prompt');

  t=await setup(connected);p=t.p;await label(p);
  await p.waitForFunction(k=>localStorage.getItem(k)==='1',KEY);await closed(p);
  await manual(p);await p.click('#auditionCancel');t.setState(offline);await p.reload();await label(p);await closed(p);
  await t.ctx.close();report.checks.push('connected paused service suppresses forever across offline/reload; manual entry bypasses connected status');

  t=await setup();p=t.p;await label(p);await opened(p);t.setState(connected);
  await p.evaluate(()=>window.__midoriSpotifyLyricsDebug.wake());
  await p.waitForFunction(k=>localStorage.getItem(k)==='1',KEY);await closed(p);
  await manual(p);await p.evaluate(()=>window.__midoriSpotifyLyricsDebug.wake());
  await p.waitForTimeout(400);assert.equal(await p.locator('#localAuditionDialog').evaluate(e=>e.open),true);
  await p.click('#auditionCancel');await p.locator('#musicBtn').screenshot({path:path.join(OUT,'music-entry.png')});
  await t.ctx.close();report.checks.push('later connected poll closes auto prompt but never closes explicitly opened manual prompt');

  t=await setup({...connected,track:{id:'demo',title:'Demo',artist:'Studio',durationMs:125000},
   playback:{isPlaying:true,positionMs:1000,sampledAtMs:Date.now()}});p=t.p;
  await label(p);
  await p.waitForFunction(()=>document.querySelector('#spotifyLyricsLayer').dataset.active==='true');
  await p.locator('[data-site="gmail"] .site-icon-context').press('Enter');
  await p.click('#musicBtn');await opened(p);await p.click('#auditionStart');
  await p.waitForFunction(()=>document.querySelector('#localAuditionAudio').currentTime>.2);
  assert.equal(await p.locator('#midoriInputDock').getAttribute('data-context'),'gmail');
  await p.click('#auditionStop');
  await p.waitForFunction(()=>document.querySelector('#spotifyLyricsLayer').dataset.active==='true'
    &&document.querySelector('#spotifyLyricsLayer').dataset.track==='demo');
  t.setState(connected);
  const polled=p.waitForResponse(r=>r.url().endsWith('/api/spotify/lyrics-state'));
  await p.evaluate(()=>window.__midoriSpotifyLyricsDebug.wake());
  await polled;
  assert.equal(await p.locator('#spotifyLyricsLayer').getAttribute('data-active'),'true');
  t.setState({...connected,track:{id:'next',title:'Next',artist:'Studio',durationMs:125000},
   playback:{isPlaying:true,positionMs:1000,sampledAtMs:Date.now()}});
  await p.waitForFunction(()=>document.querySelector('#spotifyLyricsLayer').dataset.track==='next');
  await t.ctx.close();report.checks.push('home music button keeps chat context; stopping audition restores remote playback and keeps polling across song changes');
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.posts,[]);report.ok=true;
 }finally{await b.close();fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2))}
 console.log(JSON.stringify(report,null,2));
}).catch(e=>{console.error(e);process.exitCode=1});
