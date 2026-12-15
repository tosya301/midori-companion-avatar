// Fresh loopback ports and Chrome contexts only. No existing server, profile, model or TTS.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = process.env.MIDORI_BROWSER_ROOT || path.resolve(__dirname, '../..');
const turns = [
  ['问题 HX_USER_1 <b data-history-probe>原文</b>', '第一条公开回复 HX_REPLY_1'],
  ['第二个问题 HX_USER_2', '回答 HX_REPLY_2 <em data-history-probe>保留标签</em>'],
];
const privateMarker = 'HX_PRIVATE';
const sent = [];
const adapter = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/chat' || req.headers.authorization) {
    res.writeHead(400).end();
    return;
  }
  const parts = [];
  for await (const part of req) parts.push(part);
  const body = JSON.parse(Buffer.concat(parts));
  sent.push(body);
  if (body.text === turns[0][0]) {
    // An ordinary JSON adapter supplies one complete public answer.
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ text: turns[0][1], session_id: 'fixture-session' }));
  } else if (body.text === turns[1][0]) {
    // Only completed text belongs in history. Deltas must not create duplicates.
    const event = (name, content) => 'event: ' + name + '\ndata: ' + JSON.stringify({ content }) + '\n\n';
    const reply = turns[1][1];
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.write(event('thinking', privateMarker));
    res.write(event('assistant.delta', reply.slice(0, 10)));
    res.write(event('assistant.delta', reply.slice(10)));
    res.end(event('assistant.completed', reply));
  } else {
    res.writeHead(422).end();
  }
});

async function exercise(browser, base, design) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  const writes = [], errors = [];
  const start = sent.length;
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'POST') writes.push(url.pathname);
    return url.origin === base ? route.continue() : route.abort();
  });

  const button = page.locator('#chatHistoryBtn');
  const dialog = page.locator('dialog#chatHistoryDialog');
  const keep = dialog.locator('#keepChatHistory');
  const toggle = page.locator('#livePanel [data-read-toggle]');
  const input = page.locator('#midoriInput');
  const deck = page.locator('#deckNav');
  const open = async () => {
    await button.click();
    await page.locator('dialog#chatHistoryDialog[open]').waitFor();
  };
  const close = async () => {
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
  };
  const checkStorage = async (saved = false) => {
    const state = await page.evaluate(() => ({
      local: JSON.stringify(localStorage),
      session: JSON.stringify(sessionStorage),
      history: sessionStorage.getItem('midori.chat-history.v1'),
    }));
    assert.doesNotMatch(state.local, /HX_(USER|REPLY|PRIVATE)/);
    if (saved) {
      assert(!state.session.includes(privateMarker));
      assert.deepEqual(JSON.parse(state.history).map(row => [row.question, row.answer]), turns);
    } else {
      assert.equal(state.history, null, 'no session copy without explicit opt-in');
      assert.doesNotMatch(state.session, /HX_(USER|REPLY|PRIVATE)/);
    }
  };
  const checkHistory = async (expected, saved = false) => {
    const text = await dialog.innerText();
    let cursor = -1;
    for (const value of expected) {
      const at = text.indexOf(value);
      assert(at > cursor, 'missing or out of order: ' + value);
      assert.equal(at, text.lastIndexOf(value), 'duplicate history entry: ' + value);
      cursor = at;
    }
    assert.equal(await dialog.locator('[data-history-probe]').count(), 0, 'markup must remain literal text');
    assert(!(await dialog.textContent()).includes(privateMarker), 'only public answers');
    assert.equal(await keep.isChecked(), saved);
    await checkStorage(saved);
  };
  const send = async ([question, answer]) => {
    assert.equal(await toggle.getAttribute('aria-checked'), 'false');
    await input.fill(question);
    await input.press('Enter');
    await page.waitForFunction(text =>
      document.querySelector('#midoriInputDock').dataset.busy === 'false' &&
      document.querySelector('#midoriReply').textContent === text, answer);
    assert.equal(await input.inputValue(), '');
    await checkStorage();
  };

  try {
    await page.goto(base + '/?design=' + design + '#voice', { waitUntil: 'domcontentloaded' });
    await page.locator('#livePanel [data-read-toggle]:enabled').waitFor();
    await button.waitFor();
    const preview = (await deck.count()) > 0;
    if (preview) {
      assert.equal(await page.locator('[data-sheet=sound] #chatHistoryBtn').count(), 1);
      assert.equal(await page.locator('[data-sheet=sound] #musicBtn').count(), 0);
      await deck.locator('[data-page=options]').click();
      await page.locator('[data-sheet=options] #musicBtn').waitFor();
      await deck.locator('[data-page=sound]').click();
    }
    await page.locator('#volumeSlider').waitFor();
    assert(await button.evaluate(btn => btn.getBoundingClientRect().top >=
      document.querySelector('#volumeSlider').getBoundingClientRect().bottom - 1), 'history below volume');

    await send(turns[0]);
    await open();
    await checkHistory(turns[0]);
    await close();

    // Changing the voice preference must neither remove history nor read old answers.
    await toggle.click();
    await page.locator('[data-read-toggle][aria-checked=true]').waitFor();
    await toggle.click();
    await page.locator('[data-read-toggle][aria-checked=false]').waitFor();
    await send(turns[1]);
    await open();
    await checkHistory(turns.flat());
    await keep.check();
    await checkStorage(true);

    // This checkbox grants persistence only for the current tab. Revoking it
    // removes the saved copy immediately, keeping the open page readable.
    await page.reload({ waitUntil: 'domcontentloaded' });
    if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') {
      await page.click('#panelToggleBtn');
    }
    if (preview) await deck.locator('[data-page=sound]').click();
    await open();
    await checkHistory(turns.flat(), true);
    await keep.uncheck();
    await checkHistory(turns.flat());
    await close();
    const draft = '  保留的草稿\n下一行  ';
    await input.fill(draft);
    await open();
    await checkHistory(turns.flat());
    assert(!(await dialog.innerText()).includes('保留的草稿'));

    const clear = dialog.locator('#clearChatHistory');
    const confirm = dialog.locator('#confirmClearChatHistory');
    assert(await confirm.isHidden());
    await clear.click();
    await confirm.waitFor();
    await page.keyboard.press('Escape');
    await confirm.waitFor({ state: 'hidden' });
    await checkHistory(turns.flat());
    await clear.click();
    await confirm.click();
    if (await dialog.isHidden() && await button.isEnabled()) await open();
    assert(!/HX_(USER|REPLY)/.test((await dialog.textContent()) || ''), 'confirmed clear removes entries');
    if (await dialog.isVisible()) await close();
    assert.equal(await input.inputValue(), draft, 'history does not submit or discard a draft');
    await checkStorage();

    assert.deepEqual(writes, ['/api/chat/stream', '/api/chat/stream'], 'no retries or narration');
    const submissions = sent.slice(start);
    assert.deepEqual(submissions.map(s => s.text), turns.map(t => t[0]));
    assert.equal(new Set(submissions.map(s => s.request_id)).size, 2);
    assert.deepEqual(errors, []);
    console.log('PASS ' + (preview ? 'preview ' + design.toUpperCase() : 'formal') +
      ' | volume placement, two ordered text turns, escaped markup, private filtering, voice off, confirmation, draft, opt-in refresh and revocation');
    return preview;
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  let service;
  try {
    adapter.listen(0, '127.0.0.1');
    await once(adapter, 'listening');
    service = spawn(process.env.PYTHON || 'python3', ['-B', 'server.py', '--port', '0'], {
      cwd: root, stdio: ['ignore', 'pipe', 'inherit'],
      env: { PATH: process.env.PATH, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: randomBytes(32).toString('hex'),
        MIDORI_CHAT_URL: 'http://127.0.0.1:' + adapter.address().port + '/chat' },
    });
    const [line] = await once(service.stdout, 'data', { signal: AbortSignal.timeout(7000) });
    const base = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    if (await exercise(browser, base, 'a')) await exercise(browser, base, 'b');
  } finally {
    if (service && service.exitCode === null) service.kill();
    adapter.closeAllConnections();
    adapter.close();
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
