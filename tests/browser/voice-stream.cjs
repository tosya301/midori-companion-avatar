// Real Avatar HTTP/SSE and Chrome audio paths. Only the chat adapter and the
// source of Vox PCM packets are fixtures. No desktop configuration or models.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const http = require('node:http');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { chromium } = require('playwright');

const root = process.env.MIDORI_BROWSER_ROOT || path.resolve(__dirname, '../..');
const runtime = String.raw`
import sys, wave
from server import Config, make_server
from voice_vox import Vox

class GatedVox(Vox):
    label = 'fixture'
    auto_read = True

    def __init__(self):
        super().__init__('', '', 'cpu', '')

    # Keep the real synthesize_stream, WAV assembly and on_pcm callbacks.
    def _packets(self, text):
        print('start')
        try:
            with wave.open('audio/test-voice-human-01.wav', 'rb') as clip:
                assert clip.getparams()[:3] == (1, 2, 48000)
                for _ in range(12):
                    yield clip.readframes(9600)
                # Do not make a final WAV available until the browser proves
                # that it can already play, pause, and resume the PCM stream.
                print('held')
                if sys.stdin.readline().strip() != 'finish':
                    raise ValueError('fixture pending speech failed')
                while packet := clip.readframes(9600):
                    yield packet
                print('complete')
        finally:
            print('exit')

server = make_server(port=0, config=Config(chat_url=sys.argv[1]))
server.runtime.vox = GatedVox()
print('http://127.0.0.1:' + str(server.server_port))
server.serve_forever()
`;

(async () => {
  const chats = [], renders = [], replies = [], errors = [], external = [];
  const agent = http.createServer(async (req, res) => {
    const parts = [];
    for await (const part of req) parts.push(part);
    const data = JSON.parse(Buffer.concat(parts));
    chats.push(data);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ text: '公开朗读测试 ' + data.text, session_id: data.session_id }));
  });
  let browser, service;
  try {
    agent.listen(0, '127.0.0.1');
    await once(agent, 'listening');
    const chat = 'http://127.0.0.1:' + agent.address().port + '/chat';
    service = spawn(process.env.PYTHON || 'python3', ['-B', '-u', '-c', runtime, chat], {
      cwd: root, stdio: ['pipe', 'pipe', 'inherit'],
      env: { PATH: process.env.PATH, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: randomBytes(32).toString('hex') },
    });
    const lines = createInterface({ input: service.stdout });
    const [base] = await once(lines, 'line', { signal: AbortSignal.timeout(8000) });
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
    const marks = [];
    lines.on('line', line => marks.push(line));
    const count = name => marks.filter(value => value === name).length;
    async function reach(name, expected) {
      const signal = AbortSignal.timeout(10000);
      while (count(name) < expected) await once(lines, 'line', { signal });
      assert.equal(count(name), expected);
    }

    browser = await chromium.launch({
      channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader', '--mute-audio'],
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(12000);
    const isRender = request => request.url() === base + '/api/voice/render';
    page.on('pageerror', error => errors.push(error.message));
    let firstRequest;
    page.on('request', request => {
      if (!isRender(request)) return;
      firstRequest ??= performance.now();
      renders.push(request.postDataJSON());
    });
    page.on('response', response => { if (isRender(response)) replies.push(response); });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === base || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
      external.push(url.origin);
      return route.abort();
    });
    const capabilities = page.waitForResponse(r => r.url() === base + '/api/capabilities');
    await page.goto(base + '/?design=a&avatar=green#voice', { waitUntil: 'domcontentloaded' });
    const { tts } = await (await capabilities).json();
    for (const flag of ['voxcpm2', 'vox_auto', 'vox_stream']) assert.equal(tts[flag], true, flag);
    const provider = page.locator('#livePanel #replyProvider:enabled');
    await provider.waitFor();
    assert.equal(await provider.inputValue(), 'voxcpm2');
    assert.equal(await page.locator('#livePanel [data-read-toggle]').getAttribute('aria-checked'), 'true');
    await page.waitForFunction(() => window.midoriAvatar?.getState().scheduler?.renderCount > 2);
    const input = page.locator('#midoriInput');
    const strip = page.locator('.midori-readout');
    const phase = name => page.locator('.midori-readout[data-phase="' + name + '"]').waitFor();
    const audible = () => page.waitForFunction(() => {
      const meter = parseFloat(document.querySelector('#meterFill').style.width);
      const state = window.midoriAvatar.getState();
      const mouth = state.parameters?.mouthOpen ?? state.articulation?.amount ?? 0;
      return (meter > 2 || mouth > .02) && { meter, mouth };
    });
    async function send(text) {
      const requested = page.waitForRequest(isRender);
      await input.fill(text);
      await input.press('Enter');
      const body = (await requested).postDataJSON();
      assert.equal(body.stream, true);
      assert.equal(body.ref, 'voxcpm2');
      assert.equal(body.reply_to, chats.at(-1).request_id);
      assert.equal(body.text, '公开朗读测试 ' + text);
      await page.waitForFunction(() => document.querySelector('#midoriInputDock').dataset.busy === 'false');
    }
    async function stop() {
      const stopped = page.waitForResponse(r => r.url() === base + '/api/stop' && r.ok());
      await page.click('#stopBtn');
      await stopped;
      await strip.waitFor({ state: 'hidden' });
    }
    async function packets(index) {
      const response = replies[index];
      assert.equal(response.status(), 200);
      assert.match(response.headers()['content-type'], /^application\/x-ndjson\b/);
      const rows = (await response.text()).trim().split('\n').map(line => JSON.parse(line));
      const end = rows.pop();
      assert(rows.length > 0);
      let frames = 0;
      for (const [sequence, row] of rows.entries()) {
        assert.equal(row.type, 'pcm');
        assert.equal(row.sequence, sequence);
        const bytes = Buffer.from(row.data, 'base64');
        assert(bytes.length && bytes.length <= 19200 && bytes.length % 2 === 0);
        frames += bytes.length / 2;
      }
      return { first: rows[0], frames, end };
    }

    await send('首段');
    await reach('held', 1);
    await phase('playing');
    await audible();
    const fixtureStartMs = Math.round(performance.now() - firstRequest);
    const peaks = await page.evaluate(async () => {
      let meter = 0, mouth = 0;
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        const state = window.midoriAvatar.getState();
        meter = Math.max(meter, parseFloat(document.querySelector('#meterFill').style.width));
        mouth = Math.max(mouth, state.parameters?.mouthOpen ?? state.articulation?.amount ?? 0);
      } while (performance.now() - start < 350);
      return { meter, mouth };
    });
    assert(peaks.meter > 2, 'PCM drives the volume meter before the WAV exists');
    assert(peaks.mouth > .02, 'the green portrait articulates before synthesis finishes');
    assert.equal(count('complete'), 0);
    await page.click('#pauseBtn');
    await phase('paused');
    assert.equal(await page.locator('#pauseBtn').innerText(), '继续');
    await page.click('#pauseBtn');
    await phase('playing');
    await audible();
    assert.equal(count('exit'), 0, 'speech must start before synthesis returns');
    service.stdin.write('finish\n');
    await reach('complete', 1);
    await phase('done');
    const { first, frames, end } = await packets(0);
    assert.equal(end.type, 'done');
    assert.equal(end.frames, frames);
    assert.equal(end.request_id, renders[0].request_id);
    assert.match(end.audio_url, /^\/media\/[a-f0-9]{32}\.wav$/);
    assert.match(await strip.innerText(), /再听一次/);
    await strip.click();
    await phase('playing');
    await page.waitForFunction(url => {
      const audio = document.querySelector('#audio');
      return !audio.paused && audio.currentTime > .1 && new URL(audio.currentSrc).pathname === url;
    }, end.audio_url);
    assert.equal(renders.length, 1);
    assert.equal(count('start'), 1);
    await stop();

    await send('合成报错');
    await reach('held', 2);
    await phase('playing');
    service.stdin.write('fail\n');
    await phase('failed');
    // A failed stream cancels its reader. Chrome need not retain that HTTP
    // body for DevTools, so assert the voice_vox-specific message shown instead.
    assert.equal(replies[1].status(), 200);
    assert.match(await page.locator('#generationStatus').textContent(), /VoxCPM2.*失败/);

    // A transport EOF after valid PCM differs from a server-reported error.
    await page.route('**/api/voice/render', route => route.fulfill({
      status: 200, contentType: 'application/x-ndjson', body: JSON.stringify(first) + '\n',
    }), { times: 1 });
    await send('中途断流');
    await phase('failed');
    assert.match(await page.locator('#generationStatus').textContent(), /完整音频/);
    await page.waitForFunction(() => document.querySelector('#midoriReply').textContent.includes('中途断流'));
    assert.equal(renders.length, 3);

    await send('手动停止');
    await reach('held', 3);
    await phase('playing');
    await audible();
    await stop();
    service.stdin.write('finish\n');
    await reach('exit', 3);
    await page.waitForTimeout(600);
    assert(await strip.isHidden());
    assert(await page.locator('#audio').evaluate(a => a.paused));
    assert.equal(await page.locator('#pauseBtn:visible, #stopBtn:visible').count(), 0);
    assert.equal(parseFloat(await page.locator('#meterFill').evaluate(node => node.style.width)), 0);
    assert.equal(count('start'), 3);
    assert.equal(count('complete'), 1, 'a cancelled stream must discard late PCM');
    const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    assert(!storage.includes('公开朗读测试') && !storage.includes(end.audio_url));
    assert.equal(chats.length, 4);
    assert.equal(renders.length, 4);
    assert.equal(new Set(renders.map(body => body.request_id)).size, 4);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('PASS: gated PCM, pause/resume, WAV replay, failed synthesis, truncated stream, stop without restart', { frames, fixtureStartMs, peaks });
  } finally {
    await browser?.close();
    service?.kill();
    agent.closeAllConnections();
    agent.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
