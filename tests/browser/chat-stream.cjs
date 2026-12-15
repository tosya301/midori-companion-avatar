// A local fixture controls first output, transport loss and completion separately.
// Uses an isolated browser and a new loopback port. Never connects to a model.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const submissions = [], writes = [], errors = [];
let finish;
const adapter = http.createServer(async (request, res) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks));
  submissions.push(input);
  const frame = (event, payload) => 'event: ' + event + '\n' + 'data: ' + JSON.stringify(payload) + '\n\n';
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  res.write(frame('thinking', { content: 'PRIVATE_FIXTURE' }) + frame('assistant.delta', { content: '第一段' }));
  finish = () => res.end(frame('assistant.delta', { content: '，结束。' }) +
    frame('assistant.completed', { content: '第一段，结束。', session_id: 'chat-fixture' }));
  if (input.text === '长回复') {
    const longText = '这一行用来测试滚动、换行和回看。\n'.repeat(32) + 'x'.repeat(120);
    res.write(frame('assistant.delta', { content: longText }));
    finish = () => res.end(frame('assistant.delta', { content: '，结束。' }) +
      frame('assistant.completed', { content: '第一段' + longText + '，结束。' }));
    return;
  }
  if (input.text === '断开') res.destroy();
  if (input.text === '完成') finish();
});
let service;
async function start(port) {
  service = spawn(process.env.PYTHON || 'python3', ['-B', 'server.py', '--port', String(port)], {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'], env: {
      PATH: process.env.PATH, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: randomBytes(25).toString('hex'),
      MIDORI_CHAT_URL: 'http://127.0.0.1:' + adapter.address().port + '/chat',
    },
  });
  const [line] = await once(service.stdout, 'data', { signal: AbortSignal.timeout(7000) });
  return line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    adapter.listen(0, '127.0.0.1');
    await once(adapter, 'listening');
    const base = await start(0);
    const page = await browser.newPage({ viewport: { width: 1366, height: 840 } });
    page.setDefaultTimeout(12000);
    await page.route('**/*', route =>
      new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    page.on('request', req => {
      if (req.method() === 'POST') writes.push(new URL(req.url()).pathname);
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/?bubble=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#bridgeSummary').textContent === 'Online');
    const input = page.locator('#midoriInput'), reply = page.locator('#midoriReply');
    const idle = () => page.waitForFunction(() => document.querySelector('#midoriInputDock').dataset.busy === 'false');
    const typed = target => page.waitForFunction(t => document.querySelector('#midoriReply').textContent === t, target);
    const first = () => typed('第一段');
    const submit = async text => {
      await input.fill(text);
      await input.press('Enter');
    };
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await submit('等待确认');
    await first();
    assert(await reply.evaluate(el => {
      const css = getComputedStyle(el);
      return css.backgroundColor === 'rgba(0, 0, 0, 0)' && css.boxShadow === 'none' &&
        css.color === 'rgba(35, 62, 46, 0.88)' && css.textShadow === 'none' &&
        getComputedStyle(el.parentElement, '::before').content === 'none' &&
        css.lineHeight === '18.7px' && css.paddingInline === '12px' && css.fontSize === '15.3px' && el.scrollTop === 0;
    }));
    const firstGlyph = await reply.locator('.midori-reply-grapheme').first().elementHandle();
    assert.equal(await reply.locator('.midori-reply-grapheme').count(), 3);
    assert.deepEqual(await firstGlyph.evaluate(el => {
      const css = getComputedStyle(el);
      return [el.textContent, css.animationName, css.animationDuration];
    }), ['第', 'midori-reply-color-tail', '0.68s']);
    const portrait = await page.locator('#avatar').boundingBox();
    // Compare settled positions. The first three characters appear during the 5px entrance.
    await page.locator('.midori-reply-float').evaluate(async el => {
      await Promise.allSettled(el.getAnimations().map(animation => animation.finished));
    });
    const short = await reply.boundingBox();
    assert(short.x > 0 && short.x + short.width < portrait.x + portrait.width * .2);
    assert(short.y > portrait.y && short.y + short.height < portrait.y + portrait.height);
    assert(await input.evaluate(element => element.readOnly));
    assert.equal(await page.locator('#midoriInputEnter').getAttribute('aria-label'), '取消回复');
    await input.press('Enter');
    finish();
    await idle();
    await typed('第一段，结束。');
    assert.equal(await reply.innerText(), '第一段，结束。');
    assert(await firstGlyph.evaluate(n => n === document.querySelector('#midoriReply').firstChild),
      'completion must not replay the rainbow on the first chunk');
    assert.equal(submissions.length, 1);
    const draft = '  保持换行\n还有缩进  ';
    await submit(draft);
    await first();
    assert.equal(submissions.at(-1).session_id, 'chat-fixture');
    await input.press('Escape');
    await idle();
    finish();
    await page.waitForTimeout(180);
    assert.match(await reply.innerText(), /已取消/);
    assert.equal(await input.inputValue(), draft);
    assert.equal(writes.filter(p => p.endsWith('/cancel')).length, 1);
    await submit('断开');
    await idle();
    assert.match(await reply.innerText(), /草稿已恢复/);
    assert.equal(await input.inputValue(), '断开');
    assert.match(submissions.at(-1).session_id, /^[0-9a-f-]{36}$/);
    await page.click('#deckNav [data-page=options]');
    await page.click('#openConnectionsBtn');
    await page.locator('[data-results][aria-busy=false]').waitFor();
    await submit('服务重启');
    await first();
    const stopped = once(service, 'exit');
    service.kill();
    await stopped;
    await idle();
    assert.equal(await input.inputValue(), '服务重启');
    await page.waitForFunction(() => ['Offline', 'Reconnecting'].includes(document.querySelector('#bridgeSummary').textContent));
    const t = Date.now();
    await start(new URL(base).port);
    await page.waitForFunction(() => document.querySelector('#bridgeSummary').textContent === 'Online' &&
      document.querySelector('[data-check=chat]').textContent === '本机端口可达' &&
      document.querySelector('[data-check=bridge]').textContent === '已连接');
    console.log('SSE and live diagnostics recovered after runtime restart in ' + (Date.now()-t) + ' ms');
    assert.equal(await input.inputValue(), '服务重启');
    assert.equal(submissions.length, 4);
    assert.equal(writes.filter(p => p.endsWith('/stream')).length, 4);
    await submit('完成');
    await idle();
    await typed('第一段，结束。');
    assert.equal(await reply.innerText(), '第一段，结束。');
    assert.equal(submissions.length, 5);
    assert.equal(new Set(submissions.map(s => s.request_id)).size, 5);
    await page.locator('#connectionsDialog [data-close]').click();
    await submit('长回复');
    await page.waitForFunction(() => document.querySelector('#midoriReply').scrollTop > 100, undefined, { timeout: 30000 });
    const long = await page.locator('.midori-reply-float').boundingBox();
    const line = await reply.evaluate(el => parseFloat(getComputedStyle(el).lineHeight));
    // CSS rows are fractional. Scroll offsets are rounded to device pixels.
    const rowError = h => Math.abs(h - Math.round(h / line) * line);
    assert(rowError(await reply.evaluate(el => el.scrollTop)) <= 1, 'automatic scroll stays aligned');
    assert(Math.abs(long.y - short.y) < 1, 'first line stays put as the reply grows');
    assert(Math.abs(long.y - (portrait.y + .275 * portrait.height)) < 2);
    assert(long.height <= portrait.height * .59 && long.height > portrait.height * .59 - line);
    assert(rowError(long.height) < 0.02, 'only complete rows in the scroll area');
    await reply.hover();
    const tail = await reply.evaluate(el => el.scrollTop);
    await page.mouse.wheel(0, -260);
    await page.waitForFunction(t => document.querySelector('#midoriReply').scrollTop < t, tail);
    const reading = await reply.evaluate(el => el.scrollTop);
    finish();
    await idle();
    await page.waitForFunction(() => document.querySelector('#midoriReply').textContent.endsWith('，结束。'), undefined, { timeout: 30000 });
    assert((await reply.innerText()).endsWith('，结束。'));
    assert.equal(await reply.evaluate(el => el.scrollTop), reading, 'keep manual scroll on completion');
    const column = () => reply.evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x, y, width, height, el.scrollTop, el.scrollHeight, el.lastElementChild.offsetTop];
    });
    const day = await column();
    for (const theme of ['night', 'light']) {
      await page.click('#modeToggleBtn');
      await page.waitForFunction(t => document.documentElement.dataset.theme === t, theme);
      assert.deepEqual(await column(), day, 'theme leaves the reading column and scroll position unchanged');
      const shadow = await reply.evaluate(el => getComputedStyle(el.parentElement).filter);
      assert.equal(shadow.includes('drop-shadow'), theme === 'night');
    }
    assert(await reply.evaluate(el => el.clientHeight >= 18.7 * 19 && el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth));
    await page.setViewportSize({width: 390, height: 844});
    await page.waitForFunction(() => document.querySelector('.midori-reply-float').dataset.placement === 'compact');
    const compact = await reply.boundingBox();
    assert(compact.x >= 0 && compact.x + compact.width <= 390 && compact.y > 0);
    assert(compact.y + compact.height < (await page.locator('#controlCard').boundingBox()).y);
    await page.click('#collapsePanelBtn');
    await page.waitForFunction(() => document.querySelector('.midori-reply-float').dataset.placement === 'above');
    // Wait for the same panel slide as the avatar, including breakpoint changes.
    await page.locator('.avatar-shell').evaluate(async el => {
      await Promise.allSettled(el.getAnimations().map(animation => animation.finished));
    });
    const narrow = await reply.boundingBox();
    assert(narrow.x >= 0 && narrow.x + narrow.width <= 390 && narrow.y > 0);
    assert(narrow.y + narrow.height < (await page.locator('#avatar').boundingBox()).y);
    assert.equal(submissions.length, 6);
    assert.deepEqual(errors, []);
    console.log('Rainbow graphemes, fixed 15.3px desktop text, whole-row long-reply scroll, early public text, Escape, late suppression, draft restore, no resubmission and manual continuation passed');
  } finally {
    if (service && service.exitCode === null) service.kill();
    adapter.closeAllConnections();
    adapter.close();
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
