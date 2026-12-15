// Exercise the actual web host with a disposable backend, browser profile and
// no external requests. Optional synthetic PCM WAV fixtures stay outside the repo.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { withAudioServer } = require('./audio-fixtures.cjs');
const root = path.resolve(__dirname, '../..');
const out = process.env.MIDORI_TEST_OUTPUT || path.join(root, 'test-results/avatar-articulation');
const allowed = new Set('a i e u o jaU yu eh er rest'.split(' '));
const report = { checks: [], models: [], speech: [], errors: [], workers: [], network: [] };
function pass(label) { console.log(label); report.checks.push(label); }

withAudioServer(async ({ base, playSample }) => {
  fs.mkdirSync(out, { recursive: true });
  let browser;
  try {
    report.port = new URL(base).port;
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true,
      args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
    const page = await browser.newPage({ serviceWorkers: 'block', hasTouch: true, viewport: { width: 1400, height: 940 } });
    page.setDefaultTimeout(24000);
    await page.route('**/*', route => {
      const target = new URL(route.request().url());
      if (target.origin === base || ['data:', 'blob:'].includes(target.protocol)) return route.continue();
      report.network.push(target.origin);
      return route.abort('blockedbyclient');
    });
    page.on('pageerror', error => { report.errors.push(error.message); console.error(error.message); });
    page.on('response', r => {
      if (r.status() >= 400 && /\/(src\/avatar|assets\/(mesh-characters|fullbody))\//.test(r.url()))
        report.errors.push(new URL(r.url()).pathname);
    });
    page.on('worker', worker => report.workers.push(new URL(worker.url()).pathname));
    // Sample the same completed render frames the browser displays.
    const trace = ms => page.evaluate(async duration => {
      const frames = [], start = performance.now(), audio = document.querySelector('#audio');
      let count;
      while (performance.now() - start < duration) {
        await new Promise(requestAnimationFrame);
        const state = midoriAvatar.getState();
        if (state.scheduler.renderCount === count) continue;
        count = state.scheduler.renderCount;
        frames.push({ ms: Math.round(audio.currentTime * 1000), t: Math.round(performance.now()-start),
          playing: !audio.paused && !audio.ended, ...state.articulation });
      }
      return frames;
    }, ms);
    const getState = () => page.evaluate(() => midoriAvatar.getState());
    const waitPose = timing => page.waitForFunction(type => {
      const pose = midoriAvatar.getState().articulation;
      return type ? pose?.timing === type && pose.amount > .25 : !pose;
    }, timing);
    const save = id => page.screenshot({ path: path.join(out, id + '.png') });
    const post = async (url, data) => {
      const response = await page.evaluate(async ([url, data]) => {
        const r = await fetch(url, { method: 'POST', headers: {
          'Content-Type': 'application/json', 'X-Midori-Action': 'public-ui' }, body: JSON.stringify(data) });
        return { ok: r.ok, status: r.status };
      }, [url, { ...data, request_id: randomUUID() }]);
      assert.equal(response.status, 200, url);
    };
    await page.goto(base + '/?avatar=green&lyricsMode=original:luminous', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.midoriAvatar?.getState().id === 'green'
      && window.midoriAvatar.getState().scheduler?.renderCount > 2);
    await page.waitForFunction(async () => (await (await fetch('/api/capabilities')).json()).event_subscribers > 0);
    await page.click('#deckNav [data-page=motion]');
    await page.click('#previewSpeech');
    await waitPose('preview');
    await save('controls');
    assert.equal(await page.locator('[data-v4-view]').count(), 0);
    await assert.rejects(page.evaluate(() => midoriAvatar.select('green-full')), /未知的立绘/);
    const ids = ['green', 'white', 'black', 'swim', 'lil', 'lil-maid', 'lil-casual'];
    for (const id of ids) {
      if (id !== 'green') await page.evaluate(value => midoriAvatar.select(value), id);
      if (id === 'green') await page.evaluate(() => midoriAvatar.setExpression('determined'));
      if (id === 'lil-maid') await page.evaluate(() => midoriAvatar.setAccessories({ glasses: true }));
      const preview = page.locator('#previewSpeech');
      if (await preview.getAttribute('aria-pressed') === 'true') await preview.click();
      await preview.click();
      await waitPose('preview');
      const frames = await trace(750);
      const state = await getState();
      assert.equal(state.renderer, 'mesh');
      assert.equal(state.id, id);
      assert.ok(frames.length > 2 && frames.every(f => allowed.has(f.shape)));
      report.models.push({ id, frames: frames.length, poses: [...new Set(frames.map(f=>f.shape))] });
      await waitPose('preview');
      await save(id);
      console.log('Rendered', id);
    }
    await page.click('#previewSpeech');
    await waitPose(null);
    pass('All seven portraits display vowel-only preview, including determined V4 and maid glasses.');
    // Verify a real context rebuild with the 0.7.94 mouth patch active.
    await page.click('#previewSpeech');
    await waitPose('preview');
    await page.evaluate(() => {
      const canvas = document.querySelector('#avatarSwayFrame canvas');
      window.lostArt = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
      window.lostArt.loseContext();
    });
    await page.waitForFunction(() => midoriAvatar.getState().recovery.phase === 'lost');
    await page.evaluate(() => window.lostArt.restoreContext());
    await page.waitForFunction(() => midoriAvatar.getState().recovery.phase === 'ready');
    if (await page.locator('#previewSpeech').getAttribute('aria-pressed') !== 'true') await page.click('#previewSpeech');
    await waitPose('preview');
    await page.click('#previewSpeech');
    await waitPose(null);
    pass('The mouth layer is available after a WebGL context rebuild.');
    await page.click('#deckNav [data-page=sound]');
    await playSample(page, 'human-01');
    await waitPose('speech');
    const pauseButton = page.locator('#pauseBtn');
    await pauseButton.click();
    await waitPose(null);
    assert.equal(await pauseButton.innerText(), '继续');
    await pauseButton.click();
    await waitPose('speech');
    assert.equal(await pauseButton.innerText(), '暂停');
    await page.click('#playBtn');
    await waitPose('speech');
    await page.click('#stopBtn');
    await waitPose(null);
    assert.equal(await pauseButton.innerText(), '继续');
    pass('A test speech upload supports pause, resume, restart and stop.');
    await playSample(page, 'tone');
    await waitPose('spectrum');
    await page.click('#stopBtn');
    await waitPose(null);
    pass('A tone without a transcript drives the spectrum fallback.');
    await page.evaluate(() => midoriAvatar.select('green'));
    const words = Array.from({ length: 50 }, (_, i) =>
      ({ text: '妈绿飞雪'[i % 4], timeMs: i * 500, endMs: i * 500 + 500 }));
    const score = { track: { id: 'qa-lyrics', title: '演示', durationMs: 25000 },
      playback: { isPlaying: true, positionMs: 0, sampledAtMs: Date.now() },
      lyrics: { lines: [{ timeMs: 0, endMs: 25000, text: words.map(w => w.text).join(''), words }] } };
    await post('/api/lyrics/state', score);
    await page.evaluate(() => { document.querySelector('#midoriInputDock').dataset.context = 'spotify'; });
    await waitPose('word');
    const music = await trace(2700);
    report.song = [...new Set(music.map(f => f.shape))];
    assert(music.some(f => ['mbp','fv','tdnl','sh','sz'].includes(f.shape)), 'song consonants');
    await page.click('#deckNav [data-page=motion]');
    await page.click('#singLyrics');
    await waitPose(null);
    await page.click('#singLyrics');
    await waitPose('word');
    await page.click('#deckNav [data-page=sound]');
    pass('The lyric clock articulates consonants. Its on/off control updates immediately.');
    const fixtures = process.env.MIDORI_MOUTH_FIXTURES;
    const voices = fixtures ? JSON.parse(fs.readFileSync(fixtures, 'utf8'))
      : [{ file: 'test-voice-human-01.wav', text: '你好呀，我是阿绿。听得到吗？我们可以开始聊天啦。' }];
    for (const [i, voice] of voices.entries()) {
      const file = path.join(fixtures ? path.dirname(fixtures) : path.join(root, 'audio'), voice.file);
      const wav = fs.readFileSync(file);
      await post('/api/audio', { format: 'wav', audio_kind: 'speech', text: voice.text, audio_base64: wav.toString('base64') });
      await page.waitForFunction(() => document.querySelector('#audio').currentSrc.includes('/media/')
        && !document.querySelector('#audio').paused && midoriAvatar.getState().speaking);
      const length = await page.evaluate(() => document.querySelector('#audio').duration * 1000);
      const frames = await trace(length + 350);
      fs.writeFileSync(path.join(out, 'speech-' + i + '.json'), JSON.stringify(frames));
      const speaking = frames.filter(f => f.playing);
      const script = speaking.filter(f => f.timing === 'speech');
      assert(script.length > 10);
      assert(speaking.every(f => allowed.has(f.shape) && (!f.from || allowed.has(f.from))), 'speech must own the mouth');
      if (voice.pause) {
        const pause = speaking.filter(f => f.ms > voice.pause[0] && f.ms < voice.pause[1]);
        assert(pause.length && pause.every(f => f.shape === 'rest'), 'scripted silence stays closed');
      }
      const vowelSet = [...new Set(script.map(f=>f.shape))];
      assert(vowelSet.length >= 3);
      report.speech.push({ frames: speaking.length, aligned: script.length, vowelSet });
      await waitPose('word');
      pass('Spoken phrase '+(i+1)+' takes priority over the song. The original song clock resumes.');
    }
    score.playback.isPlaying = false;
    await post('/api/lyrics/state', score);
    await page.evaluate(() => window.dispatchEvent(new Event('midori:spotify-control')));
    await waitPose(null);
    await page.click('.recent-play >> nth=0');
    await waitPose('speech');
    await page.click('#stopBtn');
    await waitPose(null);
    pass('Music pause, recent speech replay and clearing the queue restore the normal expression.');
    const clip = fs.readFileSync(path.join(root, 'audio/demo-tone.wav')).toString('base64');
    await post('/api/audio', { format: 'wav', audio_kind: 'music', text: '音乐曲名', audio_base64: clip });
    await page.waitForFunction(() => !document.querySelector('#audio').paused
      && document.querySelector('#audio').dataset.originalKind === 'music');
    assert((await trace(450)).every(f => !f.shape));
    await page.click('#stopBtn');
    pass('An explicit music upload never reads the title as speech.');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await page.tap('#panelToggleBtn');
    await page.tap('#deckNav [data-page=motion]');
    await page.tap('#singLyrics');
    assert.equal(await page.locator('#singLyrics').getAttribute('aria-checked'), 'false');
    await page.tap('#singLyrics');
    assert.equal(await page.locator('#singLyrics').getAttribute('aria-checked'), 'true');
    await save('narrow-controls');
    await page.tap('#previewSpeech');
    await waitPose('preview');
    assert.equal(await page.locator('#panelToggleBtn').getAttribute('aria-expanded'), 'true');
    await page.waitForTimeout(400);
    await save('narrow-preview');
    await waitPose(null);
    pass('At 390px both controls accept taps. The unobscured preview ends automatically.');
    assert(report.workers.some(w => w.endsWith('/speech-worker.mjs')));
    assert(report.workers.some(w => w.endsWith('/song-worker.mjs')));
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.network, []);
  } finally {
    await browser?.close();
    fs.writeFileSync(path.join(out, 'browser.json'), JSON.stringify(report, null, 2));
  }
}).catch(error => { console.error(error); process.exitCode = 1; });
