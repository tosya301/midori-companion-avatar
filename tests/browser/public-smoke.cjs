const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..');
const {withAudioServer}=require('./audio-fixtures.cjs');
const OUT=process.env.MIDORI_TEST_OUTPUT||path.join(ROOT,'test-results/public-smoke');
fs.mkdirSync(OUT,{recursive:true});
withAudioServer(async({base:BASE, post, playSample})=>{
  const report={url:BASE,checks:[],modes:[],lyrics:[],pageErrors:[],networkFailures:[],externalRequests:[]};
  const health=await fetch(BASE+'/health');assert(health.ok);report.health=await health.json();
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:1000}});p.setDefaultTimeout(25000);
    p.on('pageerror',e=>report.pageErrors.push(e.message));
    p.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ERR_ABORTED'))report.networkFailures.push({url:r.url(),error:r.failure()?.errorText});});
    const unexpectedLyricRequests=[];
    p.on('request',r=>{
      const url=new URL(r.url());
      if(url.origin!==BASE&&/^https?:$/.test(url.protocol))report.externalRequests.push(r.url());
      if(url.origin===BASE&&['/api/spotify/progress','/api/lyric-proxy'].includes(url.pathname)){
        unexpectedLyricRequests.push(r.method()+' '+url.pathname);
      }
    });
    await p.goto(BASE+'/',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>document.querySelector('#bridgeStatus').textContent.includes('online'));
    assert.equal(await p.title(),`Midori Companion Avatar ${require('../../package.json').version}`);
    await p.waitForFunction(()=>window.midoriAvatar?.getState().id==='white-stage' && window.midoriAvatar.getState().scheduler?.renderCount>1);
    await p.screenshot({path:path.join(OUT,'desktop-light.png')});
    assert.equal(await p.locator('.status-row').innerText(),'Online');
    assert.equal(await p.locator('#panelToggleBtn').getAttribute('aria-expanded'),'true');
    report.checks.push('companion opens with winter art, open console and online SSE indicator');
    await p.click('#portraitPicker [data-portrait=green]');
    await p.waitForFunction(()=>midoriAvatar.getState().id==='green'&&midoriAvatar.getState().scheduler?.renderCount>1);
    await p.click('#deckNav [data-page=options]');
    await p.click('#controlCard [data-view=full]');
    await p.click('#deckNav [data-page=sound]');
    assert.equal(await p.locator('#sampleSelect, #samplePlayBtn, #publicOnboarding, #localAuditionOpen').count(),0);
    assert.equal(await p.locator('#unlockBtn:visible, #playBtn:visible, #pauseBtn:visible, #stopBtn:visible').count(),0);
    await playSample(p,'tone');
    const samples=await p.evaluate(async()=>{
      const samples=[];
      for(let i=0;i<18;i++){samples.push({time:document.querySelector('#audio').currentTime,meter:document.querySelector('#meterFill').style.width,mouth:window.midoriAvatar.getState().parameters.mouthOpen});await new Promise(r=>setTimeout(r,70));}
      return samples;
    });
    assert(samples.some(s=>parseFloat(s.meter)>5),'actual analyser RMS response');
    assert(samples.some(s=>s.mouth>.02),'V4 mesh mouth opens during WAV playback');
    report.audioSamples=samples;
    await p.click('#stopBtn');
    assert(await p.locator('#audio').evaluate(e=>e.paused));
    report.checks.push('uploaded test WAV advances playback, RMS and mouth response, stop control');

    for(const id of ['human-01','human-02','human-03']){
      await playSample(p,id);
      const duration=await p.locator('#audio').evaluate(e=>e.duration);assert(duration>0&&Number.isFinite(duration));
      await p.click('#stopBtn');await p.waitForTimeout(150);
    }
    report.checks.push('three test voice uploads play through HTTP and SSE with finite durations');

    const messageId=randomUUID(),text='公开接口实测：这是一条最终回复，不是模型生成测试。';
    const first=await post('/api/message',{text,request_id:messageId});
    await p.waitForFunction(t=>document.querySelector('#midoriReply').textContent.includes(t),text);
    const repeat=await post('/api/message',{text,request_id:messageId});
    assert.equal(first.event_id,repeat.event_id,'retry returns same event');
    report.checks.push('Agent final message appears through real HTTP → SSE; same request id deduplicated');

    const data=fs.readFileSync(path.join(ROOT,'audio/demo-tone.wav')).toString('base64');
    const upload=await post('/api/audio',{audio_base64:data,format:'wav',text:'原创测试音：实际文件上传',request_id:randomUUID()});
    await p.waitForFunction(url=>document.querySelector('#audio').src.includes(url)&&!document.querySelector('#audio').paused,upload.audio_url);
    await p.waitForFunction(()=>document.querySelector('#audio').currentTime>0.1);
    assert((await fetch(BASE+upload.audio_url)).ok,'published audio readable');
    await post('/api/audio',{audio_base64:data,format:'wav',text:'第二条排队测试音',request_id:randomUUID()});
    await post('/api/stop',{request_id:randomUUID()});
    await p.waitForFunction(()=>document.querySelector('#audio').paused&&document.querySelector('#generationStatus').textContent.includes('已清空'));
    await p.waitForTimeout(4500);
    assert(await p.locator('#audio').evaluate(e=>e.paused),'stopped queued audio must not restart');
    report.checks.push('uploaded WAV delivered and played; stop clears playing+queued speech, no late restart');

    // Newly opened tabs must not replay prior events or restore another tab's conversation.
    const fresh=await browser.newPage({viewport:{width:1280,height:900}});
    await fresh.goto(BASE+'/',{waitUntil:'domcontentloaded'});
    await fresh.waitForFunction(()=>document.querySelector('#bridgeStatus').textContent.includes('online'));
    await fresh.click('#deckNav [data-page=sound]');
    await fresh.waitForTimeout(700);
    assert.equal(await fresh.locator('#unlockBtn:visible, #playBtn:visible, #pauseBtn:visible, #stopBtn:visible').count(),0);
    assert(await fresh.locator('#audio').evaluate(e=>e.paused));
    assert(!(await fresh.locator('#midoriReply').textContent()).includes(text));
    await fresh.close();report.checks.push('new tab does not replay historical SSE/audio');

    await p.fill('#midoriInput','未配置聊天时的边界测试');await p.locator('#midoriInput').press('Enter');
    await p.waitForFunction(()=>document.querySelector('#midoriInputDock').dataset.busy==='false'&&/未|配置|连接|adapter|AGENT/i.test(document.querySelector('#midoriReply').textContent));
    const chat=await p.locator('#midoriReply').textContent();
    assert.match(chat,/未|配置|连接|adapter|AGENT/i);
    assert(!(await p.locator('#midoriInput').evaluate(e=>e.readOnly)));
    report.checks.push('unconfigured chat fails honestly and unlocks input');

    await p.click('#freezeBtn');
    for(const mode of ['white','black','swim','lil','lil-maid','lil-casual','green']){
      await p.click('#swayBtn');
      await p.waitForFunction(()=>document.querySelector('#swayBtn').getAttribute('aria-busy')==='false');
      assert.equal(await p.locator('#avatar').getAttribute('data-sway-mode'),mode);
      assert(await p.locator('#avatarSwayFrame canvas').evaluate(canvas=>canvas.width>0&&canvas.height>0),`loaded animated artwork: ${mode}`);
      assert(await p.evaluate(()=>window.midoriAvatar.getState().frozen),'freeze persists across animated portraits');
      report.modes.push(mode);
    }
    report.checks.push('all seven animated portraits load in sequence while gaze is frozen');
    await p.focus('#swayBtn');await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');
    await p.waitForFunction(()=>document.body.classList.contains('gachikoi-active'));
    await p.waitForTimeout(500);
    await p.screenshot({path:path.join(OUT,'green-gachi.png')});
    report.greenGachi=await p.locator('#avatarSwayFrame canvas').boundingBox();
    assert(report.greenGachi?.width>0&&report.greenGachi.height>0);
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>!document.body.classList.contains('gachikoi-active'));
    await p.click('#modeToggleBtn');await p.waitForTimeout(1400);
    assert.equal(await p.locator('html').getAttribute('data-theme'),'night');
    await p.screenshot({path:path.join(OUT,'desktop-night.png')});
    await p.setViewportSize({width:390,height:844});await p.waitForTimeout(600);
    await p.screenshot({path:path.join(OUT,'narrow-night.png')});
    report.checks.push('V4 Gachi entry/exit and day/night/narrow rendered without runtime errors');

    await p.setViewportSize({width:1440,height:1000});
    // Let the pending resize (which closes popovers) reach the page before opening one.
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const groups = await p.locator('.shortcut-family').evaluateAll(nodes => nodes.map(g=>g.dataset.family).sort());
    assert.deepEqual(groups,['mail','music','social','video']);
    assert.equal(await p.locator('.shortcut-family .family-option').count(),9);
    // Publish before selecting context so the first poll cannot race an idle
    // response, and the local audition prompt correctly sees connected music.
    const lyrics={request_id:randomUUID(),track:{id:'public-test-original',title:'Original Test Lines',artist:'Demo',album:'Offline test',durationMs:60000,artworkUrl:''},playback:{isPlaying:true,state:'playing',positionMs:3500,sampledAtMs:Date.now()},lyrics:{status:'ready',source:'original-demo',lines:Array.from({length:12},(_,i)=>({timeMs:i*4000,text:`原创验证文字 ${i+1}`}))}};
    await post('/api/lyrics/state',lyrics);
    const music=p.locator('[data-family="music"]');
    await music.locator('.family-expander').press('Enter');
    await p.waitForFunction(()=>document.querySelector('[data-family="music"]').dataset.familyOpen==='true');
    await p.locator('.family-option[data-app="applemusic"]').press('Enter');
    await p.waitForFunction(()=>{const g=document.querySelector('[data-family="music"]');return g.dataset.familyCurrent==='applemusic'&&g.dataset.familyOpen==='false'});
    assert.equal(await music.getAttribute('data-family-current'),'applemusic');
    assert.equal(await music.locator('.site-icon-target').getAttribute('href'),'https://music.apple.com/');
    await music.locator('.family-expander').press('Enter');
    await p.waitForFunction(()=>document.querySelector('[data-family="music"]').dataset.familyOpen==='true');
    await p.locator('.family-option[data-app="spotify"]').press('Enter');
    await p.waitForFunction(()=>{const g=document.querySelector('[data-family="music"]');return g.dataset.familyCurrent==='spotify'&&g.dataset.familyOpen==='false'});
    // Use the semantic button: a cached bounding box can miss a drifting icon.
    await music.locator('.site-icon-context').press('Enter');
    await p.waitForFunction(()=>document.querySelector('#midoriInputDock').dataset.context==='spotify');
    assert.equal(await p.locator('#midoriInputDock').getAttribute('data-context'),'spotify');
    report.checks.push('floating music family swaps website target; label selects isolated Spotify context');


    await p.evaluate(()=>window.__midoriSpotifyLyricsDebug.wake());
    await p.waitForFunction(()=>document.querySelector('#spotifyLyricsLayer').dataset.active==='true');
    // The menu must remain usable with the clock in its normal location.
    const modes=await p.evaluate(()=>window.__midoriSpotifyLyricsDebug.modes);
    assert.equal(modes.length,20);
    assert.equal(await p.locator('.spotify-lyrics-menu-mode').count(),20);
    assert.equal(modes.some(m => ['pixel','tilt','claddagh'].includes(m.mode)),false);
    assert.deepEqual(modes.filter(m => Number.isInteger(m.autoSlot)).map(m => m.autoSlot),[0,1,2,4,5,6,7,8,10,11,13,14,15,16]);
    assert.deepEqual(modes.filter(m=>m.stage084).map(m=>m.mode),['tune','nebbia','lumiere','metaphor']);
    for(const item of modes){
      const key=`${item.engine}:${item.mode}`;
      await p.locator('#spotifyLyricsMenuToggle').click();
      await p.locator(`[data-mode-key="${key}"]`).click();
      await p.waitForFunction(k=>window.__midoriSpotifyLyricsDebug.snapshot().frameReady&&window.__midoriSpotifyLyricsDebug.snapshot().frameKey.includes(k),key);
      await p.waitForTimeout(550);
      const child=p.frames().find(f=>f.url().includes('/lyrics-stage/'));
      assert(child,`iframe for ${key}`);
      if(item.stage084){
        await child.waitForSelector('#stage[data-effect="'+item.mode+'"] canvas',{state:'visible'});
        assert(await child.locator('#stage[data-paused="false"]').count(),key+' receives playback clock');
        const viewport = p.viewportSize();
        for (const selector of ['#spotifyLyricsLayer','#spotifyLyricsFrame']) {
          const element = p.locator(selector);
          assert.deepEqual(await element.boundingBox(), {x:0,y:0,...viewport}, key+' covers viewport at '+selector);
          assert.equal(await element.evaluate(el=>getComputedStyle(el).maskImage),'none',key+' has no edge fade');
        }
        assert.deepEqual(await child.locator('#stage').boundingBox(), {x:0,y:0,...viewport}, key+' fills stage');
      }
      const content=await child.evaluate(()=>({elements:document.body.querySelectorAll('*').length,canvas:document.querySelectorAll('canvas').length,text:document.body.textContent.slice(0,180)}));
      assert(content.elements>2,`rendered content for ${key}`);
      report.lyrics.push({key,...content});
      if(item.stage084||['original:luminous','folium:aurora','folia:monet','folia:cappella','folia:tempera'].includes(key))await p.screenshot({path:path.join(OUT,`lyrics-${item.engine}-${item.mode}.png`)});
    }
    report.checks.push('real published original lyrics state + all 20 mode selections/iframe readiness');
    await post('/api/lyrics/state',{...lyrics,request_id:randomUUID(),playback:{...lyrics.playback,isPlaying:false,state:'paused'}});
    await p.evaluate(()=>window.__midoriSpotifyLyricsDebug.wake());
    await p.waitForFunction(()=>document.querySelector('#spotifyLyricsLayer').dataset.active==='false');
    report.checks.push('paused published clock hides lyric stage');
    assert.deepEqual(unexpectedLyricRequests,[],'Folia must use the published clock and lyrics without extra queries');

    const source=await fetch(BASE+'/source/folia-source.zip');assert(source.ok,'AGPL corresponding source link served');
    assert.equal(Buffer.from(await source.arrayBuffer()).subarray(0,2).toString(),'PK');
    await p.goto(BASE+'/help.html');assert.match(await p.locator('body').textContent(),/AGPL-3.0/);
    report.checks.push('help page and downloadable corresponding Folia source available');
    assert.deepEqual(report.pageErrors,[]);
    report.status='PASS';
  }finally{
    fs.writeFileSync(path.join(OUT,'verification.json'),JSON.stringify(report,null,2));
    await browser.close();
  }
  console.log(JSON.stringify({status:report.status,checks:report.checks,avatarModes:report.modes.length,lyricModes:report.lyrics.length,pageErrors:report.pageErrors,networkFailures:report.networkFailures}));
}).catch(e=>{console.error(e);process.exitCode=1});
