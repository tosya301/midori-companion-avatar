// Isolated loopback harness. No user token, account, cloud call or persistent fixture.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');
const root = process.env.MIDORI_BROWSER_ROOT || path.resolve(__dirname, '../..');
const token = randomBytes(32).toString('hex');
const requests = [];
let releaseVoice;
const voiceGate = new Promise(resolve => { releaseVoice = resolve; });
const adapter = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = JSON.parse(Buffer.concat(chunks));
  requests.push({ body, auth: req.headers.authorization });
  if (req.url === '/tts') {
    await voiceGate;
    res.writeHead(200, { 'Content-Type': 'audio/wav' });
    res.end(fs.readFileSync(path.join(root, 'audio/test-voice-human-01.wav')));
  } else {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ text: '回执 ' + body.text, session_id: 'local-session' }));
  }
});

async function exercisePanel(page, configured) {
  const dialog = page.locator('#connectionsDialog');
  const ready = () => dialog.locator('[data-results][aria-busy="false"]').waitFor();
  const status = key => dialog.locator(`[data-check="${key}"]`).textContent();
  const writes = [];
  const record = request => { if (request.method() !== 'GET') writes.push(request.method()); };
  page.on('request', record);
  if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await page.click('#panelToggleBtn');
  const deck = page.locator('#deckNav');
  if (await deck.count()) await deck.locator('[data-page=options]').click();
  await page.click('#openConnectionsBtn');
  await ready();
  assert.equal(await status('health'), '已响应');
  assert.equal(await status('bridge'), '已连接');
  assert.equal(await status('chat'), configured ? '本机端口可达' : '未启用');
  assert.equal(await dialog.locator('[data-check=tts],[data-check=voice],#connectionSpeech,#connectionVoice').count(), 0);
  assert.equal(await page.locator('#livePanel #replyProvider').inputValue(), 'startup');
  assert.equal(await page.locator('#livePanel [data-read-toggle]').getAttribute('aria-checked'), String(configured));
  assert.equal(await status('lyrics'), '等待推送');
  assert.equal(await status('spotify'), process.platform === 'darwin' ? '未启用' : '仅限 Mac');
  if (!configured) {
    // Cover status degradation, a partial response and Fish without any provider calls.
    const health = '**/health', capabilities = '**/api/capabilities';
    await page.route(health, route => route.abort());
    await page.route(capabilities, route => route.fulfill({ json: {
      ok: true, runtime: 'midori-public', tts: { provider: 'fish', configured: true },
    } }));
    await dialog.locator('[data-refresh]').click();
    await ready();
    assert.equal(await status('health'), '未确认');
    assert.equal(await status('chat'), '未知');
    assert.match(await page.locator('#livePanel [data-cloud-consent]').textContent(), /可能产生费用/);
    await page.unroute(health);
    await page.unroute(capabilities);
    // Clipboard stub only, never replace the user's current clipboard.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: text => { window.copied = text; } } });
    });
    await dialog.locator('[data-setup]').click();
    const chat = dialog.locator('#connectionChat');
    const command = dialog.locator('#connectionCommand');
    const copy = dialog.locator('[data-copy]');
    assert(await copy.isDisabled());
    for (const url of ['https://localhost/', 'http://example.org/', 'http://127.1/', 'http://localhost:65536/',
      'http://localhost#x', 'http://127.0.0.1/x?key=value', 'http://u@localhost/', "http://localhost/a'"]) {
      await chat.fill(url);
      assert.equal(await command.inputValue(), '');
      assert(await copy.isDisabled());
    }
    await dialog.locator('#connectionShell').selectOption('sh');
    const pi = dialog.locator('#connectionPi');
    await pi.check();
    assert(await chat.isHidden());
    assert.match(await command.inputValue(), /^MIDORI_CHAT_URL='' .* --pi$/);
    assert(!/localhost|8080/.test(await command.inputValue()));
    await pi.uncheck();
    assert(await copy.isDisabled());
    await chat.fill('http://localhost:8080/chat');
    assert.match(await command.inputValue(), /^MIDORI_CHAT_URL='http:\/\/localhost:8080\/chat' python3 server.py --port \d+$/);
    assert(!/TTS|VOICE/.test(await command.inputValue()));
    await copy.click();
    assert.equal(await page.evaluate(() => window.copied), await command.inputValue());
    await dialog.locator('#connectionShell').selectOption('ps');
    assert.match(await command.inputValue(), /\$env:MIDORI_CHAT_URL='http:\/\/localhost:8080\/chat'/);
    await chat.fill('');
    assert(await copy.isDisabled());
    assert.equal(await command.inputValue(), '');
    await dialog.locator('[data-back]').click();
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelector('#connectionCommand').value === '');
  if (await deck.count()) await deck.locator('[data-page=sound]').click();
  page.off('request', record);
  assert.deepEqual(writes, []);
  assert.equal(requests.length, 0);
}

async function run(browser, configured) {
  const url = 'http://127.0.0.1:' + adapter.address().port;
  const server = spawn(process.env.PYTHON || 'python3', ['server.py', '--port', '0'], {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: token, MIDORI_TTS_PROVIDER: 'local', MIDORI_CHAT_VOICE: '1',
      MIDORI_TTS_URL: url + '/tts', MIDORI_CHAT_URL: configured ? url + '/chat' : '' },
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  try {
    page.setDefaultTimeout(15000);
    const [line] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) });
    const base = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    const errors = [], calls = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => calls.push(new URL(request.url()).pathname));
    await page.addInitScript(() => {
      if (self !== top) return;
      localStorage.setItem('midori.siteIconUnread.gmail', '42');
      localStorage.setItem('unrelated.fixture', 'keep');
    });
    await page.goto(base + '/?gmailUnread=12', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#bridgeStatus').title.includes('适配器'));
    await exercisePanel(page, configured);
    assert.equal(await page.locator('[data-site="gmail"] .site-icon-target').count(), 1);
    assert.equal(await page.locator('.site-icon-badge, .has-unread, [data-unread], [data-check=gmail]').count(), 0);
    assert.deepEqual(await page.evaluate(() => [
      localStorage.getItem('midori.siteIconUnread.gmail'), localStorage.getItem('unrelated.fixture'),
      'setMidoriSiteIconUnread' in window, 'setGmailUnread' in window, 'refreshGmailUnread' in window,
    ]), [null, 'keep', false, false, false]);
    const submit = async text => {
      await page.fill('#midoriInput', text);
      await page.press('#midoriInput', 'Enter');
      if (configured && text === '测试连接') {
        await page.waitForFunction(() => document.querySelector('#midoriReply').textContent.includes('回执 测试连接'));
        releaseVoice(); // Speech may finish only after the answer is visible.
      }
      await page.waitForFunction(() => document.querySelector('#midoriInputDock').dataset.busy === 'false');
    };
    const post = async (route, body) => {
      const response = await fetch(base + route, { method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      assert.ok(response.ok, route);
    };
    await submit('测试连接');
    if (!configured) {
      assert.equal(await page.inputValue('#midoriInput'), '测试连接');
      assert.equal(calls.includes('/api/chat/cancel'), false);
      assert.equal(requests.length, 0);
    } else {
      await page.waitForFunction(() => document.querySelector('#audio').currentTime > 0.15);
      await submit('继续对话');
      assert.equal(requests[2].body.session_id, 'local-session');
      await post('/api/stop', {});
      await page.waitForFunction(() => document.querySelector('#audio').paused);
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
      await post('/api/speak', { text: '语音测试' });
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await page.waitForFunction(() => {
        const audio = document.querySelector('#audio');
        return audio.currentSrc.includes('/media/') && !audio.paused && audio.currentTime > 0.15;
      });
      assert.equal(calls.filter(url => url === '/events').length, 2);
      assert.equal(requests.length, 5);
      assert.ok(requests.every(r => !r.auth));
      await page.click('#stopBtn');
      await page.waitForFunction(() => document.querySelector('#audio').paused);
    }
    assert.equal(calls.includes('/api/gmail-unread'), false);
    assert.deepEqual(errors, []);
    console.log(configured ? 'Local chat, session, SSE resume, local TTS playback and stop passed'
      : 'Unconfigured chat preserves input, disabled integrations stay idle');
  } finally {
    server.kill();
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'] });
  try {
    adapter.listen(0, '127.0.0.1');
    await once(adapter, 'listening');
    await run(browser, false);
    await run(browser, true);
  } finally {
    releaseVoice();
    adapter.close();
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
