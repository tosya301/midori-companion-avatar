// A real loopback server restart, local synthetic adapters, and a simulated
// Spotify player. The real project, its .local directory and the OS vault are never used.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const http = require('node:http');
const root = path.resolve(__dirname, '../..');
const out = process.env.MIDORI_TEST_OUTPUT;
const launch = String.raw`
from pathlib import Path
from unittest.mock import patch
from server import make_server, Config
from spotify_desktop import SpotifyDesktop
import sys
sim = SpotifyDesktop(lambda action, auth: 'paused', sample=lambda: {'state':'closed'})
with patch('server.SpotifyDesktop', return_value=sim):
    runtime = make_server(sys.argv[1], int(sys.argv[2]), Config())
runtime.runtime.root = Path.cwd()
print(runtime.server_port, flush=True)
runtime.serve_forever()
`;
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-memory-'));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--disable-background-networking','--enable-unsafe-swiftshader'] });
  const api = [], errors = [], voice = [], adapter = http.createServer(async (req,res)=>{
    const chunks=[]; for await (const c of req) chunks.push(c);
    const body=JSON.parse(Buffer.concat(chunks));
    if (req.url === '/tts') {
      voice.push(body.text);
      res.writeHead(200, {'Content-Type':'audio/wav'});
      res.end(fs.readFileSync(path.join(root,'audio/test-voice-human-01.wav')));
    } else {
      api.push(body.text);
      res.writeHead(200, {'Content-Type':'application/json'});
      res.end(JSON.stringify({text:'隔离回复'}));
    }
  });
  adapter.listen(0,'127.0.0.1');
  await once(adapter, 'listening');
  const local = 'http://127.0.0.1:' + adapter.address().port;
  let server, base, port=0;
  async function restart() {
    if(server){ server.kill(); await once(server,'exit'); }
    server=spawn(process.env.PYTHON || 'python3',['-B','-c',launch,tmp,String(port)],
      {cwd:root,env:{PATH:process.env.PATH},stdio:['ignore','pipe','inherit']});
    const [buf]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
    port=Number(buf.toString().trim()); assert(port>0);
    base='http://127.0.0.1:'+port;
  }
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  context.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9500);});
  await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const shot=async (p,name,selector='#controlCard')=>{
    if(!out)return;
    fs.mkdirSync(out,{recursive:true});
    await p.locator(selector).screenshot({path:path.join(out,name+'.png')});
  };
  const checked=(p,selector,on)=>p.waitForFunction(([s,v])=>document.querySelector(s)?.getAttribute('aria-checked')===String(v),[selector,on]);
  const tab=(p,name)=>p.click('#deckNav [data-page='+name+']');
  const memoryFile=path.join(tmp,'.local','connections-v1.json');
  const config=()=>JSON.parse(fs.readFileSync(memoryFile,'utf8'));
  try {
    await restart();
    let p=await context.newPage();
    await p.goto(base+'/?design=a');
    await p.waitForSelector('#firstRunGuide[data-step=portrait]');
    await p.waitForFunction(()=>window.midoriAvatar.getState().id==='white-stage');
    assert(!fs.existsSync(memoryFile));
    await shot(p,'step-1');
    await p.click('[data-first-next]');
    await p.waitForSelector('#firstRunGuide[data-step=options]');
    await shot(p,'step-2');
    await p.click('#openConnectionsBtn');
    await checked(p,'[data-remember]',false);
    await p.click('[data-remember]');
    await checked(p,'[data-remember]',true);
    await p.click('[data-quick]');
    await p.selectOption('#agentKind','http');
    await p.fill('#agentUrl',local+'/chat');
    await p.click('[data-bind]');
    await p.waitForSelector('[data-disconnect]');
    await p.click('[data-spotify-toggle]');
    await p.waitForSelector('[data-spotify-online]');
    await p.click('[data-spotify-online]');
    await checked(p,'[data-spotify-online]',true);
    await p.click('[data-spotify-cover]');
    await checked(p,'[data-spotify-cover]',true);
    await p.click('[data-spotify-toggle]');
    await shot(p,'saved','#connectionsDialog');
    await p.click('#connectionsDialog [data-close]');
    await p.click('[data-first-next]');
    await p.waitForSelector('#firstRunGuide[data-step=sound]');
    await shot(p,'step-3');
    await p.click('[data-first-next]');
    await p.selectOption('#replyProvider','local');
    await p.fill('#voiceUrl',local+'/tts');
    const saved=p.waitForResponse(r=>r.url()===base+'/api/preferences'&&r.request().postDataJSON().action==='voice');
    await p.click('[data-voice-apply]');
    assert((await saved).ok());
    assert.deepEqual(config().music,{enabled:true,lyrics_online:true,cover_online:true});
    assert.equal(config().voice.url,local+'/tts');
    assert.equal(config().agent.url,local+'/chat');
    await p.fill('#volumeSlider','59');
    const state=await p.evaluate(()=>JSON.stringify([sessionStorage,localStorage]));
    assert(!state.includes(local));
    assert(!api.length&&!voice.length);
    await p.close();
    await restart();
    p=await context.newPage();
    await p.goto(base+'/?design=b');
    await checked(p,'[data-read-toggle]',true);
    assert(await p.locator('#firstRunGuide').isHidden());
    assert.equal(await p.locator('#replyProvider').inputValue(),'local');
    assert.equal(await p.locator('#volumeSlider').inputValue(),'59');
    await tab(p,'options');
    await p.click('#openConnectionsBtn');
    await checked(p,'[data-remember]',true);
    await checked(p,'[data-spotify-online]',true);
    await checked(p,'[data-spotify-cover]',true);
    await p.waitForSelector('[data-disconnect]');
    await p.click('#connectionsDialog [data-close]');
    assert(!api.length&&!voice.length);
    await p.fill('#midoriInput','隔离消息');
    await p.press('#midoriInput','Enter');
    await p.waitForResponse(r=>r.url().endsWith('/api/voice/render')&&r.ok());
    assert.deepEqual(api,['隔离消息']); assert.deepEqual(voice,['隔离回复']);
    await tab(p,'sound');
    const muted=p.waitForResponse(r=>r.url()===base+'/api/preferences'&&r.request().postDataJSON().action==='voice');
    await p.click('[data-read-toggle]');
    assert((await muted).ok()); assert.equal(config().voice.enabled,false);
    await p.close();
    await restart();
    p=await context.newPage();
    await p.goto(base+'/?design=a#voice');
    await p.waitForFunction(()=>document.querySelector('#replyProvider')?.value==='local');
    await checked(p,'[data-read-toggle]',false);
    await tab(p,'options');
    await p.click('#firstRunRestart');
    await p.click('[data-first-skip]');
    await p.click('[data-first-close]');
    assert(await p.locator('#firstRunGuide').isHidden());
    await p.click('#openConnectionsBtn');
    await checked(p,'[data-remember]',true);
    p.once('dialog',d=>d.accept());
    await p.click('[data-remember]');
    await checked(p,'[data-remember]',false);
    assert(!fs.existsSync(memoryFile));
    await p.close();
    await restart();
    const caps=await (await fetch(base+'/api/capabilities')).json();
    assert(!caps.memory.enabled&&!caps.spotify_control&&!caps.chat.configured);
    const mobile=await browser.newPage({viewport:{width:390,height:780},serviceWorkers:'block'});
    await mobile.goto(base+'/?design=b');
    await mobile.waitForSelector('#firstRunGuide[data-step=portrait]');
    await shot(mobile,'first-b-mobile');
    await mobile.click('[data-first-close]');
    await mobile.reload();
    await mobile.waitForSelector('#deckNav');
    assert(!await mobile.locator('#firstRunGuide').isVisible());
    await mobile.close();
    assert.deepEqual(errors,[]);
    console.log('PASS A/B, 3 restarts, opt in, local Agent + voice, read off, Spotify + lyric consent, volume, forget, first run, skip and restart');
  } finally {
    await browser.close(); if(server)server.kill(); adapter.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
