// Media tests publish to a fresh loopback runtime, never a live user's SSE feed.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const samples = require('../../audio/samples.json').samples;

async function withAudioServer(run) {
  const token = randomBytes(32).toString('hex');
  const server = spawn(process.env.PYTHON || 'python3', ['-B', 'server.py', '--port', '0'], {
    cwd: root, env: { PATH: process.env.PATH, MIDORI_DISABLE_MEMORY: '1', MIDORI_API_TOKEN: token },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  try {
    const [line] = await Promise.race([
      once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) }),
      once(server, 'exit').then(() => { throw Error('Isolated runtime exited at startup'); }),
    ]);
    const base = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    assert(base, 'missing loopback runtime URL');
    async function post(route, data) {
      const response = await fetch(base + route, {
        method: 'POST', redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ request_id: randomUUID(), ...data }),
      });
      assert(response.ok, `${route} HTTP ${response.status}`);
      return response.json();
    }
    async function playSample(page, id, kind = 'test') {
      const sample = samples.find(s => s.id === id);
      assert(sample && /^[-\w]+\.(wav|mp3)$/.test(sample.file), 'unknown audio fixture');
      assert.equal(new URL(page.url()).origin, base);
      await page.waitForFunction(() => document.querySelector('#bridgeStatus').textContent.includes('online'));
      const result = await post('/api/audio', {
        format: path.extname(sample.file).slice(1), audio_kind: kind, text: sample.text || '',
        audio_base64: fs.readFileSync(path.join(root, 'audio', sample.file)).toString('base64'),
      });
      // Use the real permission action when the event arrives on an unarmed page.
      const ready = await page.waitForFunction(url => {
        const audio = document.querySelector('#audio');
        if (document.querySelector('#unlockBtn').getClientRects().length) return 'blocked';
        return !audio.paused && audio.currentSrc && new URL(audio.currentSrc).pathname === url;
      }, result.audio_url);
      if (await ready.jsonValue() === 'blocked') await page.click('#unlockBtn');
      await page.waitForFunction(url => {
        const audio = document.querySelector('#audio');
        return !audio.paused && audio.currentTime > .15 && new URL(audio.currentSrc).pathname === url;
      }, result.audio_url);
      assert(await page.locator('#unlockBtn').isHidden());
      return result;
    }
    await run({ base, post, playSample });
  } finally {
    server.kill();
  }
}

module.exports = { withAudioServer };
