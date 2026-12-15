// Optional. Uses the installed Pi SDK against a synthetic, disposable oMLX
// endpoint. No real model, user profile, network provider or account tools.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const model = 'pi-test', token = randomBytes(32).toString('hex');
const calls = [], errors = [], writes = [];
let ready = true, redirect = false, redirected = false, cancelled = false;
const fake = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/api/status') {
    return res.end(JSON.stringify({ default_model: ready ? model : 'other', loaded_models: [model] }));
  }
  if (req.url !== '/v1/chat/completions') {
    redirected = true;
    return res.writeHead(403).end();
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = JSON.parse(Buffer.concat(chunks));
  calls.push(body);
  assert(!JSON.stringify(req.headers).includes(token));
  assert.equal(body.model, model);
  assert.equal(body.reasoning_effort, 'off');
  assert.equal(body.chat_template_kwargs.enable_thinking, false);
  assert.equal(body.tools?.length || 0, 0);
  if (redirect) return res.writeHead(307, { Location: '/must-not-follow' }).end();
  const piece = (delta, finish_reason = null) => res.write('data: ' + JSON.stringify({
    object: 'chat.completion.chunk', id: 'test', created: 1000, model, choices: [{ index: 0, delta, finish_reason }],
  }) + '\n\n');
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  piece({ role: 'assistant', reasoning_content: 'PRIVATE_REASONING_FIXTURE' });
  piece({ content: '本地' });
  if (JSON.stringify(body.messages.at(-1)).includes('取消问题')) {
    res.on('close', () => { cancelled = true; });
    return;
  }
  piece({ content: '回执' });
  piece({}, 'stop');
  res.end('data: [DONE]\n\n');
});

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  let service;
  try {
    fake.listen(0, '127.0.0.1');
    await once(fake, 'listening');
    service = spawn(process.env.PYTHON || 'python3',
      ['-B', 'server.py', '--port', '0', '--pi', '--pi-model', model, '--pi-port', String(fake.address().port)],
      { cwd: path.resolve(__dirname, '../..'), stdio: ['ignore', 'pipe', 'inherit'],
        env: { PATH: process.env.PATH, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: token } });
    const [line] = await once(service.stdout, 'data', { signal: AbortSignal.timeout(6000) });
    const base = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    const page = await browser.newPage({ viewport: { width: 1366, height: 840 } });
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (r.method() === 'POST') writes.push(new URL(r.url()).pathname); });
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    page.setDefaultTimeout(12000);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#bridgeStatus').title.includes('Pi'));
    await page.click('#deckNav [data-page=options]');
    await page.click('#openConnectionsBtn');
    await page.waitForFunction(() => document.querySelector('[data-check=chat]').textContent.includes('已就绪'));
    assert.equal(calls.length, 0);
    const input = page.locator('#midoriInput'), reply = page.locator('#midoriReply');
    const idle = () => page.waitForFunction(() => document.querySelector('#midoriInputDock').dataset.busy === 'false');
    async function ask(text, stop = false) {
      await input.fill(text);
      const req = page.waitForResponse('**/api/chat/stream');
      await input.press('Enter');
      const response = await req;
      if (stop) {
        await page.waitForFunction(() => document.querySelector('#midoriReply').textContent === '本地');
        await page.click('#midoriInputEnter');
      }
      await idle();
      if (!stop && ready && !redirect) {
        await page.waitForFunction(() => document.querySelector('#midoriReply').textContent === '本地回执');
        const raw = await response.text();
        assert(!raw.includes('PRIVATE_REASONING_FIXTURE') && !raw.includes(token));
      }
    }
    await ask('/not-a-command 纯文本');
    assert.equal(await reply.innerText(), '本地回执');
    await ask('取消问题', true);
    assert.equal(await input.inputValue(), '取消问题');
    for (let i = 0; i < 30 && !cancelled; i++) await page.waitForTimeout(50);
    assert(cancelled, 'Pi closes the model stream on cancellation');
    await ask('续聊');
    assert.equal(await reply.innerText(), '本地回执');
    const history = JSON.stringify(calls.at(-1).messages);
    assert(history.includes('/not-a-command 纯文本') && history.includes('本地回执'));
    assert(!history.includes('取消问题') && !history.includes('PRIVATE_REASONING_FIXTURE'));
    ready = false;
    await page.click('[data-refresh]');
    await page.waitForFunction(() => document.querySelector('[data-check=model]').textContent.includes('模型不符'));
    await ask('模型不符');
    assert.equal(calls.length, 3);
    assert.equal(await input.inputValue(), '模型不符');
    assert.match(await reply.innerText(), /不符/);
    ready = true;
    redirect = true;
    await ask('拒绝重定向');
    assert.equal(await input.inputValue(), '拒绝重定向');
    assert.equal(redirected, false);
    assert.equal(calls.length, 4);
    redirect = false;
    await ask('恢复后手动发送');
    assert.equal(await reply.innerText(), '本地回执');
    assert.equal(calls.length, 5);
    assert.equal(writes.filter(p => p.endsWith('/stream')).length, 6);
    assert.equal(writes.filter(p => p.endsWith('/cancel')).length, 1);
    assert.deepEqual(errors, []);
    console.log('Installed Pi + fixture model: public-only stream, abort at model, clean history, mismatch, blocked redirect and manual recovery passed');
  } finally {
    if (service) service.kill('SIGINT');
    await browser.close();
    fake.closeAllConnections();
    fake.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
