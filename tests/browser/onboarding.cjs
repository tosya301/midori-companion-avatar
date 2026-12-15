// Only successful, newly delivered speech can set the origin-local playback flag.
// These are test uploads to a fresh runtime, with no agent, TTS or account calls.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { withAudioServer } = require('./audio-fixtures.cjs');
const ROOT = path.resolve(__dirname, '../..');
const OUT = process.env.MIDORI_TEST_OUTPUT || path.resolve(ROOT, 'test-results/onboarding');
const KEY = 'midori.public.agent-speech-played.v1';
fs.mkdirSync(OUT, { recursive: true });

withAudioServer(async ({ base, post, playSample }) => {
  const report = { url: base, fixture: 'Synthetic speech events with bundled audio', checks: [], errors: [] };
  const browser = await chromium.launch({
    headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || chromium.executablePath(),
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const p = await context.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', error => report.errors.push(error.message));
    const completed = () => p.evaluate(k => localStorage.getItem(k), KEY);
    const checkPanel = async () => {
      await p.waitForFunction(() => window.midoriAvatar?.getState().scheduler?.renderCount > 2);
      // Match-media changes may reinstate the narrow-screen preference one frame later.
      await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (await p.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await p.click('#panelToggleBtn');
      await p.waitForFunction(() => {
        const panel = document.querySelector('#controlCard');
        const box = panel.getBoundingClientRect();
        return !panel.inert && getComputedStyle(panel).opacity === '1' && box.left >= 0 && box.right <= innerWidth + 1;
      });
      await p.click('#deckNav [data-page=options]');
      assert(await p.locator('#musicBtn').isVisible());
      await p.click('#deckNav [data-page=sound]');
      await p.locator('#livePanel #replyProvider').waitFor();
      assert.equal(await p.locator('[data-read-toggle]').count(), 1);
      assert(await p.locator('#livePanel [data-read-toggle]').isVisible());
      assert(await p.locator('#chatHistoryBtn').isVisible());
      assert(await p.locator('#volumeSlider').isVisible());
      assert.equal(await p.locator('#volumeBtn, #sampleSelect, #samplePlayBtn, #publicOnboarding, #localAuditionOpen').count(), 0);
    };
    const stop = async () => {
      const confirmed = p.waitForResponse(r => r.url() === base + '/api/stop' && r.ok());
      await p.click('#stopBtn');
      await confirmed;
      assert(await p.locator('#audio').evaluate(e => e.paused));
    };
    await p.goto(base);
    await p.waitForFunction(() => document.querySelector('#bridgeStatus').textContent.includes('online'));
    assert.equal(await p.title(), `Midori Companion Avatar ${require('../../package.json').version}`);
    assert.equal(await completed(), null);
    await checkPanel();
    assert.equal(await p.locator('#unlockBtn:visible, #playBtn:visible, #pauseBtn:visible, #stopBtn:visible').count(), 0);
    assert(await p.locator('#audio').evaluate(e => e.paused && !e.controls && e.currentTime === 0));
    await p.screenshot({ path: path.join(OUT, 'before.png') });
    for (const id of ['tone', 'human-01', 'human-02', 'human-03']) {
      await playSample(p, id);
      assert.equal(await p.locator('#playBtn:visible, #pauseBtn:visible, #stopBtn:visible').count(), 3);
      assert.equal(await completed(), null);
      if (id === 'human-03') report.mp3Duration = await p.locator('#audio').evaluate(e => e.duration);
      await stop();
    }
    report.checks.push('No playback controls at rest. Four test uploads play without setting the speech flag.');

    // Metadata alone cannot count as successful speech, even with a real media URL.
    const bytes = fs.readFileSync(path.join(ROOT, 'audio/test-voice-human-03.mp3')).toString('base64');
    const blockSpeech = async () => {
      await p.evaluate(() => {
        window.fixtureOriginalPlay = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('Fixture rejected playback', 'NotAllowedError'));
      });
      const event = await post('/api/audio', {
        audio_base64: bytes, format: 'mp3', audio_kind: 'speech', text: 'FIXTURE rejected playback',
      });
      await p.locator('#unlockBtn').waitFor();
      assert.match(await p.locator('#generationStatus').textContent(), /暂停|阻止|待播/);
      assert.equal(await completed(), null);
      await p.evaluate(() => { HTMLMediaElement.prototype.play = window.fixtureOriginalPlay; });
      return event.audio_url;
    };
    const playing = url => p.waitForFunction(expected => {
      const audio = document.querySelector('#audio');
      return !audio.paused && audio.currentTime > .15 && new URL(audio.currentSrc).pathname === expected;
    }, url);
    const refused = await blockSpeech();
    await stop();
    assert(await p.locator('#unlockBtn').isHidden());
    await p.locator('.recent-play').first().click();
    await playing(refused);
    assert.equal(await completed(), null);
    await stop();
    report.checks.push('Permission rejection, cancellation and a replay from history do not count as live speech.');

    for (const kind of ['unknown', 'test', 'music']) {
      await playSample(p, 'human-03', kind);
      assert.equal(await completed(), null);
      await stop();
    }
    report.checks.push('Non-speech bridge events play without setting the speech flag.');

    const pending = await blockSpeech();
    await p.click('#unlockBtn');
    await playing(pending);
    assert(await p.locator('#unlockBtn').isHidden());
    await p.waitForFunction(k => localStorage.getItem(k) === '1', KEY);
    await checkPanel();
    await p.screenshot({ path: path.join(OUT, 'speech.png') });
    await p.reload();
    await checkPanel();
    assert.equal(await completed(), '1');
    await p.setViewportSize({ width: 390, height: 844 });
    await checkPanel();
    await p.locator('#volumeSlider').scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(OUT, 'narrow.png') });
    const other = await context.newPage();
    const alternateOrigin = new URL(base);
    alternateOrigin.hostname = 'localhost';
    await other.goto(alternateOrigin.href);
    assert.equal(await other.evaluate(k => localStorage.getItem(k), KEY), null);
    await other.close();
    report.checks.push('Unlock resumes the exact pending clip and successful speech persists per origin. The same voice settings remain available on desktop and mobile.');
    assert.deepEqual(report.errors, []);
    report.ok = true;
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
}).catch(error => { console.error(error); process.exitCode = 1; });
