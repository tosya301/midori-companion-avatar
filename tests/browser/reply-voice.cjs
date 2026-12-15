// Isolated local chat and voice fixtures. No desktop profile or online credentials.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const root = process.env.MIDORI_BROWSER_ROOT || path.resolve(__dirname, '../..');
const audio = fs.readFileSync(path.join(root, 'audio/test-voice-human-01.wav'));
const calls = [], chats = [];
let waiting;
const fixture = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = JSON.parse(Buffer.concat(chunks));
  if (req.url === '/chat') {
    chats.push(body.text);
    if (body.text === '取消' || body.text === '断流') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('event: assistant.delta\ndata: {"content":"不完整"}\n\n');
      if (body.text === '断流') return res.end();
      waiting = () => res.end('event: assistant.completed\ndata: {"content":"不完整"}\n\n');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ text: '公开回复 ' + body.text, session_id: 'test' }));
  }
  assert.equal(req.url, '/tts');
  assert.equal(req.headers.authorization, undefined);
  calls.push(body.text);
  if (body.text.includes('延迟')) await new Promise(resolve => { waiting = resolve; });
  res.writeHead(200, { 'Content-Type': 'audio/wav' });
  res.end(audio);
});
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const service = spawn(process.env.PYTHON || 'python3', ['-B', 'server.py', '--port', '0'], {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'], env: { PATH: process.env.PATH, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: randomBytes(32).toString('hex') },
  });
  try {
    const [line] = await once(service.stdout, 'data', { signal: AbortSignal.timeout(6000) });
    const base = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    fixture.listen(0, '127.0.0.1');
    await once(fixture, 'listening');
    const url = 'http://127.0.0.1:' + fixture.address().port;
    const page = await b.newPage({ viewport: { width: 1366, height: 850 } });
    const errors = [], callsToVoice = [];
    page.setDefaultTimeout(8500);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.origin !== base) return r.abort();
      if (u.pathname.startsWith('/api/voice/')) callsToVoice.push(u.pathname.split('/').at(-1));
      return r.continue();
    });
    const d = page.locator('#livePanel'), input = page.locator('#midoriInput');
    const dialog = page.locator('#connectionsDialog'), deck = page.locator('#deckNav');
    const pick = async k => d.locator('#replyProvider').selectOption(k);
    const click = k => d.locator('[data-' + k + ']').click();
    const ready = () => d.locator('#replyProvider:enabled').waitFor();
    const paired = () => dialog.locator('[data-results][aria-busy=false]').waitFor();
    const idle = () => page.waitForFunction(() => document.querySelector('#midoriInputDock').dataset.busy === 'false');
    const send = async text => { await input.fill(text); await input.press('Enter'); };
    const playing = () => page.waitForFunction(() => {
      const a = document.querySelector('#audio'); return !a.paused && a.src.includes('/media/') && a.currentTime > .05;
    });
    const paused = () => page.locator('#audio').evaluate(a => a.paused);
    const enabled = async () => (await d.locator('[data-read-toggle]').getAttribute('aria-checked')) === 'true';
    await page.goto(base + '/?design=a#voice', { waitUntil: 'domcontentloaded' });
    await ready();
    assert.equal(await enabled(), false);
    await pick('fish');
    await click('voice-play');
    assert.match(await d.locator('[data-voice-result]').innerText(), /确认/);
    assert.deepEqual(callsToVoice, []);
    assert.equal(await d.locator('#replyVoiceId').isVisible(), false);
    assert((await d.locator('[data-get-key]').getAttribute('href')).startsWith('https://fish.audio/'));
    await d.locator('#voiceSecret').fill('test-key-only');
    await d.locator('#voiceConfirm').check();
    await click('voice-apply');
    await ready();
    assert.equal(await d.locator('#replyProvider').inputValue(), 'fish');
    assert.equal(await page.locator('[data-read-toggle]').count(), 1);
    assert.equal(await dialog.locator('[data-voice-panel], [data-read-toggle], [data-voice-open]').count(), 0);
    assert.equal(await d.locator('#voiceSecret').inputValue(), '');
    await click('voice-forget');
    await d.locator('[data-voice-result]').filter({hasText:'已清除'}).waitFor();
    await pick('fish');
    await d.locator('#voiceSecret').fill('never-send');
    if (await deck.count()) {
      await deck.locator('[data-page=options]').click();
      await deck.locator('[data-page=sound]').click();
    } else {
      await page.click('#collapsePanelBtn');
      await page.click('#panelToggleBtn');
    }
    assert.equal(await d.locator('#voiceSecret').inputValue(), '');
    assert.equal(await d.locator('#replyProvider').inputValue(), 'system');
    await pick('local');
    assert.equal(await d.locator('#voiceSecret').inputValue(), '');
    await d.locator('#voiceUrl').fill(url + '/tts');
    await click('voice-play');
    await playing();
    await click('voice-play');
    assert(await paused());
    assert.equal(calls.length, 1);
    assert(calls[0].includes('你好'));
    await click('voice-apply');
    await ready();
    assert(await enabled());
    assert.equal(calls.length, 1);
    assert.equal(chats.length, 0);
    if (await deck.count()) await deck.locator('[data-page=options]').click();
    await page.click('#openConnectionsBtn');
    await paired();
    await dialog.locator('[data-quick]').click();
    await dialog.locator('#agentKind').selectOption('http');
    await dialog.locator('#agentUrl').fill(url + '/chat');
    await dialog.locator('[data-bind]').click();
    await paired();
    assert(await enabled());
    await page.reload({ waitUntil: 'domcontentloaded' });
    if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await page.click('#panelToggleBtn');
    if (await deck.count()) await deck.locator('[data-page=sound]').click();
    await ready();
    assert(await enabled());
    assert.equal(await d.locator('#replyProvider').inputValue(), 'local');
    assert(await dialog.isHidden());
    await send('一轮 https://example.invalid/private');
    await idle();
    await playing();
    assert.equal(calls[1], '公开回复 一轮');
    await click('read-toggle');
    assert(await paused());
    await send('关闭');
    await idle();
    assert.equal(calls.length, 2);
    await click('read-toggle');
    await send('断流');
    await idle();
    assert.equal(await input.inputValue(), '断流');
    assert.equal(calls.length, 2);
    await send('取消');
    await page.waitForFunction(() => document.querySelector('#midoriReply').innerText.includes('不完整'));
    await input.press('Escape');
    await idle();
    waiting();
    assert.equal(await input.inputValue(), '取消');
    assert.equal(calls.length, 2);
    await send('延迟');
    await idle();
    for (let j = 0; j < 60 && calls.length < 3; j++) await page.waitForTimeout(30);
    assert.equal(calls.at(-1), '公开回复 延迟');
    await click('read-toggle');
    waiting();
    await page.waitForTimeout(400);
    assert(await paused(), 'late audio must not play after switching off');
    // Browsing options or returning to the current voice cannot abort a render.
    await click('read-toggle');
    await send('延迟确认');
    await idle();
    const strip = page.locator('.midori-readout');
    await strip.filter({hasText:'正在合成语音'}).waitFor();
    for (let j = 0; j < 60 && calls.length < 4; j++) await page.waitForTimeout(30);
    assert.equal(calls.at(-1), '公开回复 延迟确认');
    await pick('system');
    assert(await d.locator('[data-voice-apply]').isVisible());
    await click('voice-back');
    assert(await d.locator('[data-voice-apply]').isHidden());
    assert.equal(await strip.getAttribute('data-phase'), 'loading');
    await click('voice-play');
    assert.match(await d.locator('[data-voice-result]').innerText(), /朗读结束后/);
    assert.equal(calls.length, 4);
    waiting();
    await playing();
    await strip.filter({hasText:'正在朗读'}).waitFor();
    await strip.filter({hasText:'再听一次'}).waitFor({ timeout: 12000 });
    const path = await page.locator('#audio').evaluate(a => new URL(a.src).pathname);
    await strip.click();
    await playing();
    assert.equal(await page.locator('#audio').evaluate(a => new URL(a.src).pathname), path);
    assert.equal(calls.length, 4);
    await click('read-toggle');
    assert(await paused());
    assert(await strip.isHidden());
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(() => matchMedia('(max-width: 820px)').matches);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await page.click('#panelToggleBtn');
    if (await deck.count()) await deck.locator('[data-page=sound]').click();
    await pick('qwen');
    const fake = randomBytes(12).toString('hex');
    await d.locator('#voiceSecret').fill(fake);
    await d.locator('#voiceSpace').fill('llm-test');
    assert.equal(await d.locator('#replyVoiceId').isVisible(), false);
    await d.locator('#voiceConfirm').check();
    await click('voice-apply');
    await ready();
    assert.equal(await d.locator('#voiceSecret').inputValue(), '');
    assert(await enabled());
    assert.equal(await d.locator('#replyProvider').inputValue(), 'qwen');
    const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    for (const value of [fake,'llm-test','test-key-only','never-send',url+'/tts','公开回复 一轮']) assert(!stored.includes(value));
    await click('voice-forget');
    await d.locator('[data-voice-result]').filter({hasText:'已清除'}).waitFor();
    await ready();
    assert.equal(await d.locator('#replyProvider').inputValue(), 'system');
    assert(!await enabled());
    assert.equal(chats.length, 6);
    assert.equal(calls.length, 4);
    assert.deepEqual(callsToVoice, ['configure','forget','render','configure','render','render','render','configure','forget']);
    // Old services must never turn the settings view into a dead end. No POST to
    // an unsupported API or nonlocal host and no secret entry while unavailable.
    await page.route('**/api/capabilities', async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.tts = { configured: false, provider: 'none' };
      return route.fulfill({ response, json });
    });
    await page.route('**/voice-session.local.json', route => route.fulfill({json:{
      parent:base,port:443,proof:'not-a-proof',
    }}));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.goto(base + '/?design=a#voice', {waitUntil:'domcontentloaded'});
    await d.locator('#replyProvider').waitFor();
    for (const key of ['local','fish','qwen']) {
      await pick(key);
      assert(await d.locator('[data-voice-play]').isVisible());
      assert(await d.locator('[data-voice-play]').isDisabled());
      assert(await d.locator('[data-voice-apply]').isVisible());
      assert.equal(await d.locator('[data-voice-apply]').innerText(), '重新检测');
      const field = d.locator(key === 'local' ? '#voiceUrl' : '#voiceSecret');
      assert(await field.isVisible());
      assert(await field.isDisabled());
    }
    await click('voice-apply');
    await d.locator('[data-voice-result]').filter({hasText:'重启'}).waitFor();
    await pick('system');
    assert(await d.locator('[data-voice-play]').isEnabled());
    assert.equal(callsToVoice.length, 9);
    assert.deepEqual(errors, []);
    console.log('PASS: local preview, switch, refresh, completion, stop, abort, switch preview without interrupting, replay without re-synthesis, no duplicate, no fallback, Qwen consent and memory-only settings');
  } finally {
    waiting?.();
    if (service.exitCode === null) service.kill();
    fixture.closeAllConnections();
    fixture.close();
    await b.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
