// Stream fixtures and transport failures stay in an isolated Chromium context.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const base = process.env.MIDORI_BASE_URL || 'http://127.0.0.1:5178';
const event = (type, payload) => `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;

(async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const channel = executablePath || existsSync(chromium.executablePath()) ? undefined : 'chrome';
  const browser = await chromium.launch({ executablePath, channel, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1552, height: 844 } });
    page.setDefaultTimeout(15000);
    const requests = [], errors = [];
    let release, outcome = 'success', cancelled;
    const pending = new Promise(resolve => { release = resolve; });
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (url.pathname === '/events') {
        return route.fulfill({ contentType: 'text/event-stream', body: ': isolated\n\n' });
      }
      if (url.pathname === '/api/capabilities') {
        return route.fulfill({ json: { ok: true, chat: { configured: true }, spotify_control: false } });
      }
      if (req.method() !== 'POST') return route.continue();
      if (url.pathname === '/api/chat/cancel') return route.fulfill({ json: { ok: true, cancelled: true } });
      if (url.pathname !== '/api/chat/stream') {
        errors.push('Unexpected POST ' + url.pathname);
        return route.abort();
      }
      const body = req.postDataJSON();
      requests.push(body);
      if (outcome === 'pending') await pending;
      if (outcome === 'timeout') {
        await cancelled;
        return route.abort();
      }
      if (outcome === 'broken') return route.abort('failed');
      if (outcome === 'offline') return route.fulfill({ status: 503, json: { code: 'chat_not_configured' } });
      let stream = event('session.ready', { session_id: 'test-' + (body.context || 'main') });
      if (outcome === 'cancelled') stream += event('request.cancelled', {});
      else if (outcome !== 'interrupted') stream += event('assistant.completed', { content: '已回复' });
      if (outcome === 'after-completion') stream += event('error', { message: '语音失败' });
      await route.fulfill({ contentType: 'text/event-stream', body: stream });
    });
    await page.clock.install();
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.midoriShortcutFamilies && window.midoriAvatar?.getState().started);
    const dock = page.locator('#midoriInputDock'), input = page.locator('#midoriInput');
    const clear = page.locator('#clearContextBtn');
    const label = id => page.locator(`[data-family="${id}"] .site-icon-context`);
    const context = () => dock.getAttribute('data-context');
    const idle = () => page.waitForFunction(() => document.querySelector('#midoriInputDock').dataset.busy === 'false');
    const submit = async (text, result = 'success') => {
      outcome = result;
      const count = requests.length;
      await input.fill(text);
      await input.press('Enter');
      if (result !== 'pending' && result !== 'timeout') {
        await idle();
        assert.equal(requests.length, count + 1);
      }
    };
    if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await page.click('#panelToggleBtn');
    const options = page.locator('#deckNav [data-page=options]');
    if (await options.count()) await options.click();
    await page.click('#controlCard [data-view="full"]');
    await label('mail').waitFor({ state: 'visible' });
    await label('mail').press('Enter');
    assert.equal(await context(), 'gmail');
    assert.equal(await label('mail').getAttribute('aria-label'), '使用 Gmail 聊天上下文');
    assert.equal(await clear.getAttribute('aria-label'), '清除 Gmail 聊天上下文');
    await submit('第一条');
    assert.equal(await context(), 'gmail');
    await label('mail').press('Enter');
    await submit('第二条');
    assert.equal(requests.at(-1).session_id, 'test-gmail');
    await label('social').press('Enter');
    await submit('另一个应用');
    assert.equal(requests.at(-1).context, 'x');
    assert.equal(requests.at(-1).session_id, '');
    await label('mail').press('Enter');
    const pendingRequest = page.waitForRequest('**/api/chat/stream');
    await submit('等待回复', 'pending');
    assert.equal((await pendingRequest).postDataJSON().session_id, 'test-gmail');
    assert(await clear.isDisabled());
    await input.press('Backspace');
    await label('social').press('Enter');
    assert.equal(await context(), 'gmail');
    release();
    await idle();
    assert(await clear.isEnabled());
    await clear.click();
    assert.equal(await context(), '');
    assert(await input.evaluate(el => document.activeElement === el));
    assert.equal(await label('mail').getAttribute('aria-pressed'), 'false');
    await label('mail').press('Enter');
    await input.fill('文字');
    await input.evaluate(el => el.setSelectionRange(0, 1));
    await input.press('Backspace');
    assert.equal(await context(), 'gmail');
    assert.equal(await input.inputValue(), '字');
    await input.press('Backspace');
    assert.equal(await context(), '');
    await label('mail').press('Enter');
    const raw = '  测试输入\n第二行  ';
    for (const result of ['offline', 'broken', 'cancelled', 'interrupted']) {
      await submit(raw, result);
      assert.equal(await context(), 'gmail');
      assert.equal(await input.inputValue(), raw, result);
      assert.equal(await dock.getAttribute('data-filled'), 'true');
      const count = requests.length;
      await input.dispatchEvent('keydown', { key: 'Enter', repeat: true });
      await page.waitForTimeout(200);
      assert.equal(requests.length, count, 'never retry an uncertain turn');
    }
    await submit('已经收到完整回复', 'after-completion');
    assert.equal(requests.at(-1).session_id, '', 'an interrupted stream starts a fresh session');
    assert.equal(await input.inputValue(), '', 'a completed answer never restores its draft');
    const started = page.waitForRequest('**/api/chat/stream');
    cancelled = page.waitForRequest('**/api/chat/cancel');
    await submit(raw, 'timeout');
    const request = await started;
    await page.clock.fastForward(120_010);
    assert.equal((await cancelled).postDataJSON().request_id, request.postDataJSON().request_id);
    await idle();
    assert.equal(await input.inputValue(), raw);
    assert.equal(await context(), 'gmail');
    await submit('手动提交新一条');
    assert.equal(requests.at(-1).session_id, '');
    assert.deepEqual(errors, []);
    console.log('Context resume, busy guard, clear button, Backspace, request timeout and draft recovery passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
