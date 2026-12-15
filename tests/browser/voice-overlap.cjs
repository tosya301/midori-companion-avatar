// Repeated chat must not contend with its own unfinished local speech job.
// Each mode uses a new server, disposable Chrome context and a loopback chat fixture.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const http = require('node:http');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { chromium } = require('playwright');

const root = process.env.MIDORI_BROWSER_ROOT || path.resolve(__dirname, '../..');
const fixture = String.raw`
import sys, wave
from server import Config, make_server
from voice_vox import Vox

class SingleVoice(Vox):
    label = 'fixture'
    auto_read = True

    def synthesize(self, text):
        return super().synthesize_stream(text, lambda pcm: None)

    # The real Vox nonblocking lock is already held. Do not emit even one
    # sample before the test releases the named job over the private pipe.
    def _packets(self, text):
        name = text.split()[-1]
        print('start:' + name)
        if name.startswith('occupied'):
            raise BlockingIOError('Simulated unrelated job')
        if name.endswith(('First', 'Last')):
            print('held:' + name)
            if sys.stdin.readline().strip() != name:
                raise ValueError('wrong job released')
        with wave.open('audio/test-voice-human-01.wav', 'rb') as clip:
            assert clip.getparams()[:3] == (1, 2, 48000)
            for _ in range(8):
                yield clip.readframes(9600)

voice = SingleVoice('', '', 'cpu', '')
if sys.argv[2] == 'wav':
    voice.synthesize_stream = None
server = make_server(port=0, config=Config(chat_url=sys.argv[1]))
server.runtime.vox = voice
print('http://127.0.0.1:' + str(server.server_port))
server.serve_forever()
`;

async function exercise(browser, mode) {
  const chats = [], renders = [], cancels = [], responses = [], errors = [], requests = [];
  const agent = http.createServer(async (req, res) => {
    const parts = [];
    for await (const part of req) parts.push(part);
    const body = JSON.parse(Buffer.concat(parts));
    chats.push(body);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ text: '语音测试 ' + body.text, session_id: body.session_id }));
  });
  let service, page;
  try {
    agent.listen(0, '127.0.0.1');
    await once(agent, 'listening');
    const url = 'http://127.0.0.1:' + agent.address().port + '/chat';
    service = spawn(process.env.PYTHON || 'python3', ['-B', '-u', '-c', fixture, url, mode], {
      cwd: root, stdio: ['pipe', 'pipe', 'inherit'],
      env: { PATH: process.env.PATH, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: randomBytes(32).toString('hex') },
    });
    const lines = createInterface({ input: service.stdout });
    const [base] = await once(lines, 'line', { signal: AbortSignal.timeout(8000) });
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
    const marks = [];
    lines.on('line', line => marks.push(line));
    async function held(name) {
      const signal = AbortSignal.timeout(10000);
      while (!marks.includes('held:' + name)) await once(lines, 'line', { signal });
    }
    const release = name => service.stdin.write(name + '\n');

    page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(10000);
    const render = base + '/api/voice/render';
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', r => {
      if (r.url() === render) renders.push(r.postDataJSON());
      if (r.url() === base + '/api/voice/cancel') cancels.push(r.postDataJSON());
      if (r.url() === base + '/api/stop') errors.push('global stop would affect other tabs');
    });
    page.on('response', r => { if (r.url() === render) responses.push(r); });
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin === base || ['blob:', 'data:'].includes(u.protocol)) return route.continue();
      errors.push(u.origin);
      return route.abort();
    });
    const capabilities = page.waitForResponse(r => r.url() === base + '/api/capabilities');
    await page.goto(base + '/?design=a&avatar=green#voice', { waitUntil: 'domcontentloaded' });
    const { tts } = await (await capabilities).json();
    assert.equal(tts.vox_stream, mode === 'stream');
    assert.equal(tts.vox_cancel, mode === 'stream');
    const provider = page.locator('#livePanel #replyProvider:enabled');
    await provider.waitFor();
    assert.equal(await provider.inputValue(), 'voxcpm2');
    assert.equal(await page.locator('#livePanel [data-read-toggle]').getAttribute('aria-checked'), 'true');
    await page.waitForFunction(() => window.midoriAvatar?.getState().scheduler?.renderCount > 2);

    // Capture short-lived status changes and actual audio activity, including
    // old audio that might otherwise disappear before the next assertion.
    await page.evaluate(() => {
      const strip = document.querySelector('.midori-readout');
      const error = document.querySelector('#errorBox');
      const meter = document.querySelector('#meterFill');
      window.resetTrace = () => { window.trace = { phases: [], media: 0, busy: false, signal: false }; };
      window.resetTrace();
      const observer = new MutationObserver(() => {
        const phase = strip.hidden ? 'hidden' : strip.dataset.phase;
        if (trace.phases.at(-1) !== phase) trace.phases.push(phase);
        if (phase === 'busy' || (!error.hidden && error.textContent.includes('忙'))) trace.busy = true;
        // After ended, the analyser can still contain a few milliseconds of
        // the preceding clip. Count only the active playback meter.
        if (!meter.parentElement.hidden && parseFloat(meter.style.width) > 2) trace.signal = true;
      });
      for (const node of [strip, meter, error]) observer.observe(node, { attributes: true, childList: true });
      document.querySelector('#audio').addEventListener('playing', e => {
        if (!e.target.muted && e.target.currentSrc.includes('/media/')) trace.media++;
      });
    });
    const trace = () => page.evaluate(() => window.trace);
    const phase = name => page.locator('.midori-readout[data-phase="' + name + '"]').waitFor();
    async function send(name) {
      requests.push(name);
      await page.fill('#midoriInput', name);
      await page.press('#midoriInput', 'Enter');
      await page.waitForFunction(text => document.querySelector('#midoriInputDock').dataset.busy === 'false'
        && document.querySelector('#midoriReply').textContent.includes('语音测试 ' + text), name);
    }
    async function overlap(prefix, triple) {
      const first = prefix + 'First', last = prefix + 'Last';
      const cancelStart = cancels.length, responseStart = responses.length;
      await page.evaluate(() => window.resetTrace());
      await send(first);
      await held(first);
      const started = performance.now();
      if (triple) await send(prefix + 'Middle');
      await send(last);
      const replyMs = Math.round(performance.now() - started);
      // The latest text is already visible while the old synthesizer is blocked.
      await page.waitForTimeout(200);
      assert.equal((await trace()).busy, false, mode + ': self-contention before releasing ' + first);
      release(first);
      await held(last);
      await page.waitForTimeout(300);
      const prior = await trace();
      assert(!prior.busy && !prior.media && !prior.signal && !prior.phases.includes('playing'),
        mode + ': superseded speech must stay silent ' + JSON.stringify(prior));
      release(last);
      await phase('playing');
      await page.waitForFunction(() => window.trace.signal);
      await phase('done');
      const done = await trace();
      assert.equal(done.busy, false);
      assert.equal(done.phases.filter(p => p === 'playing').length, 1);
      assert.equal(done.media, mode === 'stream' ? 0 : 1);
      assert.equal(renders.filter(body => body.text.endsWith(last)).length, 1);
      if (triple) assert(!renders.some(body => body.text.endsWith('Middle')), 'a superseded waiter must not synthesize');
      assert.equal(marks.filter(line => line === 'start:' + last).length, 1);
      const old = renders.find(body => body.text.endsWith(first));
      assert.deepEqual(cancels.slice(cancelStart), tts.vox_cancel ? [{ request_id: old.request_id }] : []);
      const [expired, current] = responses.slice(responseStart);
      if (tts.vox_cancel) {
        assert.equal(expired.status(), 409);
        assert.equal((await expired.json()).code, 'stopped');
      } else assert.equal(expired.status(), 200);
      assert.equal(current.status(), 200);
      assert.equal(current.request().postDataJSON().text, '语音测试 ' + last);
      console.log(mode, { turns: triple ? 3 : 2, replyMs, phases: done.phases });
    }

    await overlap('two', false);
    await overlap('three', true);
    // A separate service conflict should still be reported. Its warning must
    // not survive a successful subsequent readout.
    const rejected = page.waitForResponse(r => r.url() === render && r.status() === 409);
    await send('occupied');
    assert.equal((await (await rejected).json()).code, 'busy');
    await phase('busy');
    await send('recovered');
    await phase('playing');
    assert(await page.locator('#errorBox').evaluate(e => e.hidden || !e.textContent.includes('忙')));
    assert.doesNotMatch(await page.locator('#generationStatus').textContent(), /忙/);
    await phase('done');
    // A genuine busy warning also expires when the user simply waits.
    await send('occupiedAgain');
    await phase('busy');
    await page.waitForFunction(() => {
      const error = document.querySelector('#errorBox');
      return document.querySelector('.midori-readout').hidden && (error.hidden || !error.textContent.includes('忙'))
        && !document.querySelector('#generationStatus').textContent.includes('忙');
    }, null, { timeout: 8000 });
    assert.deepEqual(chats.map(chat => chat.text), requests, 'chat requests must not be replayed');
    assert.equal(new Set(chats.map(chat => chat.request_id)).size, requests.length);
    assert.equal(new Set(renders.map(body => body.reply_to)).size, renders.length);
    for (const body of renders) {
      assert.equal(body.ref, 'voxcpm2');
      assert.equal(body.stream === true, mode === 'stream');
      assert(chats.some(chat => chat.request_id === body.reply_to && body.text === '语音测试 ' + chat.text));
    }
    assert.deepEqual(errors, []);
    console.log('PASS', mode, { chats: chats.length, renders: renders.length, recovered: true });
  } finally {
    service?.kill();
    await page?.close();
    agent.closeAllConnections();
    agent.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  });
  try {
    for (const mode of ['wav', 'stream']) await exercise(browser, mode);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
