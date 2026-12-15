// Fresh Avatar process, real Chrome and synthetic gateways. No user config or model.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { chromium } = require('playwright');
const cwd = path.resolve(__dirname, '../..'), python = process.env.PYTHON || 'python3';
const token = randomBytes(32).toString('hex'), key = randomBytes(32).toString('hex');
const env = { PATH: process.env.PATH, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: token };
const submissions = [], errors = [], auth = [];
let privateGateway = false;
const fixture = http.createServer(async (req, res) => {
  function json(obj) {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(obj));
  }
  if (req.url === '/health') {
    assert(!req.headers.authorization);
    return json({ platform: 'hermes-agent', status: 'ok' });
  }
  if (privateGateway && req.headers.authorization !== 'Bearer ' + key) {
    res.writeHead(401);
    return res.end('private-failure');
  }
  if (req.url === '/v1/models') return json({ data: [{ id: 'fixture' }] });
  const chunks = [];
  for await (const data of req) chunks.push(data);
  const body = JSON.parse(Buffer.concat(chunks));
  submissions.push(body);
  if (req.url === '/chat') return json({ text: '旧版接口正常', session_id: 'adapter-session' });
  assert.equal(req.url, '/v1/chat/completions');
  assert.equal(body.stream, true);
  if (privateGateway) {
    auth.push(req.headers['x-hermes-session-id']);
    assert(req.headers['idempotency-key']);
  }
  const query = body.messages.at(-1).content;
  if (query === '整段') return json({ choices: [{ message: { role: 'assistant', content: '仅正文',
    reasoning_content: 'private-reasoning' }, finish_reason: 'stop' }] });
  const frame = (delta, finish_reason = null) =>
    'data: ' + JSON.stringify({ choices: [{ delta, index: 0, finish_reason }] }) + '\n\n';
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  res.write('event: hermes.tool.progress\ndata: {"content":"private-status"}\n\n');
  res.write(frame({ role: 'assistant', reasoning_content: 'private-detail' }));
  if (query === '登录失效') {
    const diagnostic = 'Codex rejected the request HTTP 401 private-test-data';
    res.write(frame({ content: diagnostic }));
    const error = { choices: [{ index: 0, delta: {}, finish_reason: 'error' }],
      error: { type: 'agent_error', message: diagnostic }, hermes: { failed: true, error: diagnostic } };
    return res.end('data: ' + JSON.stringify(error) + '\n\ndata: [DONE]\n\n');
  }
  res.write(frame({ content: '收到' }));
  if (query === '中断') return res.end();
  if (query === '工具') return res.end(frame({ tool_calls: [{ private: 'data' }] }, 'tool_calls') + 'data: [DONE]\n\n');
  if (query === '截断') return res.end(frame({}, 'length') + 'data: [DONE]\n\n');
  res.end(frame({ content: '啦' }) + frame({}, 'stop') + 'data: [DONE]\n\n');
});

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const service = spawn(python, ['-B', 'server.py', '--port', '0'], { cwd, env, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const [line] = await once(service.stdout, 'data', { signal: AbortSignal.timeout(7000) });
    const origin = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0], port = new URL(origin).port;
    fixture.listen(0, '127.0.0.1');
    await once(fixture, 'listening');
    const url = 'http://127.0.0.1:' + fixture.address().port;
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const responses = [];
    page.on('response', res => {
      const endpoint = new URL(res.url()).pathname;
      if (endpoint.startsWith('/api/')) responses.push(res.text().catch(() => ''));
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#bridgeSummary').textContent === 'Online');
    const d = page.locator('#connectionsDialog'), input = page.locator('#midoriInput'), reply = page.locator('#midoriReply');
    const click = which => d.locator('[' + which + ']').click();
    const connect = async (kind, path) => {
      await click('data-quick');
      await d.locator('#agentKind').selectOption(kind);
      await d.locator('#agentUrl').fill(url + path);
      if (kind === 'compatible') await d.locator('#agentId').fill('fixture');
      await click('data-bind');
    };
    const send = async (query, expected) => {
      await input.fill(query);
      await input.press('Enter');
      await page.waitForFunction(() => document.querySelector('#midoriInputDock').dataset.busy === 'false');
      await page.waitForFunction(pattern => new RegExp(pattern).test(document.querySelector('#midoriReply').textContent), expected.source);
      assert.match(await reply.innerText(), expected);
    };
    const ready = () => d.locator('[data-quick]').filter({ hasText: '更换模型 / Agent' }).waitFor();
    const chat = async () => (await (await fetch(origin + '/api/capabilities')).json()).chat;
    await page.click('#deckNav [data-page=options]');
    await page.click('#openConnectionsBtn');
    await input.fill('private-draft');
    const download = page.waitForEvent('download');
    await d.locator('[data-summary] [data-guide]').click();
    const file = await download;
    const guide = require('node:fs').readFileSync(await file.path(), 'utf8');
    assert(guide.includes(port) && guide.includes('agent_link.py') && !guide.includes('private-draft'));
    assert(!guide.includes(token) && !guide.includes(key));
    for (const term of ['Hermes Agent', 'Pi + oMLX', 'Chat Completions', 'Avatar HTTP', 'API_SERVER_KEY',
      'No such file or directory', 'Codex 授权失败', '不自动重发']) assert(guide.includes(term), term);
    const selectedGuide = async () => {
      const saving = page.waitForEvent('download');
      await d.locator('[data-link] [data-guide]').click();
      const file = await saving;
      assert.equal(file.suggestedFilename(), '奶绿-Agent-接入.md');
      return require('node:fs').readFileSync(await file.path(), 'utf8');
    };
    await click('data-quick');
    await d.locator('#agentKind').selectOption('pi');
    const piGuide = await selectedGuide();
    assert(piGuide.includes('--kind pi') && !piGuide.includes('API_SERVER_KEY'));
    await click('data-return');
    await connect('compatible', '/v1');
    await ready();
    assert.equal(submissions.length, 0);
    assert.equal(await input.inputValue(), 'private-draft');
    const previous = (await chat()).binding;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(220);
    await click('data-quick');
    assert.match(await d.locator('[data-current]').innerText(), /兼容网关/);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(220);
    await click('data-return');
    await ready();
    assert.equal((await chat()).binding, previous);
    await send('第一条', /^收到啦$/);
    await send('中断', /草稿已恢复/);
    assert.equal(await input.inputValue(), '中断');
    await send('截断', /草稿已恢复/);
    await send('工具', /草稿已恢复/);
    await send('整段', /^仅正文$/);
    assert.deepEqual(submissions.at(-1).messages.map(m => m.content), ['第一条', '收到啦', '整段']);
    await input.fill('draft across switch');
    await connect('http', '/chat');
    await ready();
    assert.equal(await input.inputValue(), 'draft across switch');
    const old = (await chat()).binding;
    assert(old && old !== previous);
    const stale = await fetch(origin + '/api/chat/stream', { method: 'POST', headers: {
      Origin: origin, 'X-Midori-Action': 'public-ui', 'Content-Type': 'application/json',
    }, body: JSON.stringify({ text: 'wrong binding', binding: previous }) });
    assert.equal(stale.status, 409);
    await send('试一下', /旧版接口正常/);
    assert.equal(submissions.length, 6);
    privateGateway = true;
    await connect('hermes', '/v1');
    await d.locator('[data-auth]').waitFor();
    const command = await d.locator('[data-auth] textarea').inputValue();
    assert(command.includes('--replace ' + old) && command.endsWith('--ask-key'));
    const switchGuide = await selectedGuide();
    for (const term of ['--port ' + port, '--kind hermes', '--replace', 'chat.binding', '--ask-key',
      'API_SERVER_KEY', '~/.hermes/.env', 'Authorization received', '/help.html#model-login']) {
      assert(switchGuide.includes(term), term);
    }
    for (const excluded of [old, key, token, url, 'draft across switch', '--kind pi']) {
      assert(!switchGuide.includes(excluded), 'unrelated or private field in the switch download');
    }
    assert.match(await d.locator('[data-auth-hint]').innerText(), /agent_link\.py.*(终端|PowerShell).*API_SERVER_KEY/);
    assert.equal(await d.locator('[data-terminal-help]').getAttribute('href'), './help.html#agent-terminal');
    assert.equal((await chat()).binding, old);
    const proc = spawn(python, ['-B', 'agent_link.py', '--port', port, '--url', url, '--replace', old, '--use-hermes-key'],
      { env: { ...env, API_SERVER_KEY: key }, cwd, stdio: ['ignore', 'ignore', 'inherit'] });
    assert.equal((await once(proc, 'exit'))[0], 0);
    await ready();
    assert.equal(submissions.length, 6);
    await send('hello', /^收到啦$/);
    await send('again', /^收到啦$/);
    assert.equal(auth.length, 2);
    assert(auth[0].startsWith('midori-') && auth[0] === auth[1]);
    assert.equal(submissions.at(-1).messages.length, 1);
    await send('登录失效', /模型授权失败.*Codex/);
    assert.equal(await input.inputValue(), '登录失效');
    await d.locator('[data-note]').filter({ hasText: 'Codex 授权失败' }).waitFor();
    const help = d.locator('[data-recovery]');
    assert(await help.isVisible());
    assert.equal(await help.getAttribute('href'), './help.html#model-login');
    await click('data-refresh');
    await d.locator('[data-check=chat]').filter({ hasText: '上次对话失败' }).waitFor();
    assert.equal(submissions.length, 9);
    await send('新消息', /^收到啦$/);
    await d.locator('[data-check=chat]').filter({ hasText: '接口可达' }).waitFor();
    assert(await help.isHidden());
    assert.equal(submissions.length, 10);
    await click('data-disconnect');
    await d.locator('[data-quick]').filter({ hasText: '连接 Agent' }).waitFor();
    assert.equal((await chat()).configured, false);
    const output = (await Promise.all(responses)).join('');
    assert(!output.includes('private-') && !output.includes(token) && !output.includes(key));
    assert.deepEqual(errors, []);
    console.log('Switch + return, preserved draft, compatible stream + JSON, interrupted turns, stale binding, HTTP, authenticated Hermes fixture and disconnect passed');
  } finally {
    service.kill('SIGTERM');
    await browser.close();
    fixture.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
