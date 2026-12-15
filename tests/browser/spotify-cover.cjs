// Use two bundled fixtures as substitute covers. No desktop player or CDN access.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { withAudioServer } = require('./audio-fixtures.cjs');
const fs = require('node:fs');
const path = require('node:path');
const image = name => fs.readFileSync(path.resolve(__dirname, '../../assets/companion/' + name + '.webp'));

withAudioServer(async ({base}) => {
  const browser = await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args:['--enable-unsafe-swiftshader','--disable-background-networking']});
  try {
    const p = await browser.newPage({viewport:{width:1500,height:890},serviceWorkers:'block'});
    p.setDefaultTimeout(12000);
    const errors=[], requests=[];
    let id='a', enabled=true, unblock;
    const pending = new Promise(resolve=>{unblock=resolve;});
    const status=()=>({enabled:true,supported:true,follow:true,state:'playing',lyrics_online:true,cover_online:enabled});
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',async r=>{
      const req=r.request(), url=new URL(req.url()), route=url.pathname;
      if(url.origin!==base||req.method()!=='GET'||['/api/lyric-proxy','/api/spotify/progress'].includes(route)){
        errors.push(route); return r.abort();
      }
      const json = v=>r.fulfill({json:v});
      if(route==='/api/capabilities')return json({ok:true,chat:{configured:false},tts:{panel:'sim'},spotify_desktop:status()});
      if(route==='/api/spotify/now-playing')return json({ok:true,spotify:status(),
        track:{id,type:'track',title:'测试 '+id,album:'相册',artist:'歌手',hasCover:enabled,artworkUrl:'',durationMs:90000},
        playback:{isPlaying:true,state:'playing',positionMs:1400,sampledAtMs:Date.now()}});
      if(route==='/api/spotify/lyrics')return json({ok:true,status:'not-found'});
      if(route==='/api/spotify/cover'){
        const key=req.headers()['x-midori-track'];
        requests.push(key);
        if(req.headers()['x-midori-action']!=='public-ui')errors.push('missing UI header');
        if(key==='b')await pending;
        return r.fulfill({contentType:'image/webp',body:image(key==='c'?'black':'green')}).catch(()=>{});
      }
      return r.continue();
    });
    const wake=()=>p.evaluate(detail=>window.dispatchEvent(new CustomEvent('midori:spotify-status',{detail})),status());
    const ready=async key=>{
      await p.waitForFunction(key=>{
        const snap=window.__midoriSpotifyLyricsDebug?.snapshot();
        const frame=document.querySelector('#spotifyLyricsFrame');
        const im=frame?.contentDocument?.querySelector('[data-monet-portrait-image]');
        return snap?.mode?.mode==='monet' && snap.state?.track?.id===key &&
          snap.state.lyrics.status==='not-found' && snap.state.track.artworkUrl.startsWith('blob:') &&
          im?.naturalWidth>0 && im.src===snap.state.track.artworkUrl && +getComputedStyle(im).opacity>.95 &&
          im.getBoundingClientRect().left>innerWidth/2;
      },key);
      return p.evaluate(()=>window.__midoriSpotifyLyricsDebug.snapshot().state.track.artworkUrl);
    };
    await p.goto(base+'/?lyricsMode=folia:monet&theme=night',{waitUntil:'domcontentloaded'});
    const first=await ready('a');
    id='b';
    const delayed=p.waitForRequest(req=>req.url().endsWith('/api/spotify/cover')&&req.headers()['x-midori-track']==='b');
    await wake(); await delayed;
    id='c'; await wake();
    const last=await ready('c');
    unblock();
    assert.notEqual(first,last);
    await p.waitForTimeout(600);
    assert.equal(await ready('c'),last);
    enabled=false;await wake();
    await p.waitForFunction(()=>!window.__midoriSpotifyLyricsDebug.snapshot()?.state?.track.artworkUrl);
    assert.deepEqual(requests,['a','b','c']);
    assert.deepEqual(errors,[]);
    console.log('PASS Monet no timed lyrics, decoded cover, rapid changes, stale image, opt out, no legacy probes');
  } finally {await browser.close();}
}).catch(e=>{console.error(e);process.exitCode=1;});
