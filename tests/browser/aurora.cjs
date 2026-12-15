// Run against a disposable public runtime. This test updates the lyric state.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const base = process.env.MIDORI_BASE_URL || 'http://127.0.0.1:5178';
const output = process.env.MIDORI_TEST_OUTPUT || 'test-results/aurora';
const token = (process.env.MIDORI_API_TOKEN || fs.readFileSync(path.join(__dirname, '../../.local/api-token'), 'utf8')).trim();
async function post(body) {
  const response = await fetch(base + '/api/lyrics/state', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + token},
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 200);
}
(async () => {
  const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  const errors = [];
  try {
    fs.mkdirSync(output, {recursive:true});
    const p = await browser.newPage({viewport: {width: 1280, height: 720}});
    p.setDefaultTimeout(12000);
    p.on('pageerror', error => errors.push(error.message));
    const track = {id:'aurora', title:'Aurora check', artist:'Demo', durationMs:60000};
    const update = (positionMs, lines, isPlaying = true, sampledAtMs = Date.now()) => post({
      track, playback:{isPlaying, positionMs, sampledAtMs}, lyrics:{lines},
    });
    const wake = () => p.evaluate(() => window.__midoriSpotifyLyricsDebug.wake());
    const lines = [
      {timeMs:0, endMs:18000, text:'逐词扫光', words:[
        {timeMs:0,endMs:2000,text:'逐'},
        {timeMs:2000,endMs:10500,text:'词'},
        {timeMs:11000,endMs:13000,text:'扫'},
        {timeMs:13000,endMs:18000,text:'光'},
      ]},
      {timeMs:20000, text:'播放时钟已跳转'},
    ];
    await update(0, []);
    await p.goto(base + '/?lyricsMode=folium:aurora', {waitUntil:'domcontentloaded'});
    await p.click('#deckNav [data-page=options]');
    await p.click('#controlCard [data-view=full]');
    await p.locator('[data-family="music"] .site-icon-context').press('Enter');
    const frame = p.frameLocator('#spotifyLyricsFrame');
    await frame.getByText('Aurora check', {exact:true}).waitFor();
    await update(2300, lines, true, 0);
    await wake();
    const spans = frame.locator('#aurora span');
    await spans.nth(3).waitFor();
    const color = () => spans.evaluateAll(items => items.map(item => item.style.color));
    const before = await color();
    await p.waitForTimeout(700);
    const after = await color();
    assert.notEqual(before[1], after[1]);
    assert.equal(after[2], 'var(--aurora-dim)');
    await p.screenshot({path:path.join(output, 'word-timing.png')});
    const hit = p.waitForResponse(r => r.url().endsWith('/api/spotify/lyrics-state') && r.status() === 304);
    await wake();
    await hit;
    // Chat app selection is independent of the playing song, including
    // polling, theme changes, seek and pause/resume after a context switch.
    await p.locator('#midoriInput').press('Backspace');
    assert.equal(await p.locator('#midoriInputDock').getAttribute('data-context'), '');
    assert.equal(await p.locator('#spotifyLyricsLayer').getAttribute('data-active'), 'true');
    await p.locator('[data-site="gmail"] .site-icon-context').press('Enter');
    assert.equal(await p.locator('#midoriInputDock').getAttribute('data-context'), 'gmail');
    assert.equal(await p.locator('#spotifyLyricsLayer').getAttribute('data-active'), 'true');
    await p.locator('#modeToggleBtn').click();
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'night');
    await p.waitForFunction(() => document.querySelector('#spotifyLyricsFrame').contentDocument.querySelector('#aurora > div').style.getPropertyValue('--aurora-dim').includes('255'));
    await update(22500, lines);
    await wake();
    await frame.getByText('播放时钟已跳转').waitFor();
    await p.screenshot({path:path.join(output, 'seek-night.png')});
    await update(22500, lines, false);
    await wake();
    await p.waitForFunction(() => document.querySelector('#spotifyLyricsLayer').dataset.active === 'false');
    await update(2100, lines);
    await wake();
    await frame.getByText('逐词扫光').waitFor();
    await p.waitForFunction(() => document.querySelector('#spotifyLyricsLayer').dataset.active === 'true');
    await post({track: null});
    await wake();
    await p.waitForFunction(() => document.querySelector('#spotifyLyricsLayer').dataset.active === 'false');

    const menu = p.locator('#spotifyLyricsMenu');
    const toggle = p.locator('#spotifyLyricsMenuToggle');
    const modeKey = 'midori.spotifyLyrics.mode';
    const preference = () => p.evaluate(key => localStorage.getItem(key), modeKey);
    for (const retired of ['original:pixel', 'folia:tilt', 'folia:claddagh']) {
      await p.evaluate(([key, value]) => localStorage.setItem(key, value), [modeKey, retired]);
      await p.goto(base + '/?lyricsFixture=1');
      await p.waitForFunction(() => window.__midoriSpotifyLyricsDebug?.snapshot().frameReady);
      assert.equal(await preference(), null);
      assert.equal(await menu.getAttribute('data-selection'), 'auto');
      assert.notEqual(await menu.getAttribute('data-current'), retired);
      assert.equal(await p.locator('[data-mode-key="' + retired + '"]').count(), 0);
    }
    await p.goto(base + '/?lyricsFixture=1');
    await toggle.click();
    assert.equal(await p.locator('.spotify-lyrics-menu-mode').count(), 20);
    await p.locator('[data-mode-key="folium:aurora"]').click();
    assert.equal(await preference(), 'folium:aurora');
    await p.reload();
    await toggle.click();
    assert.equal(await menu.getAttribute('data-selection'), 'folium:aurora');
    await p.keyboard.press('Escape');
    await p.click('#deckNav [data-page=options]');
    await p.click('#publicDebug > summary');
    await p.click('#automaticLyrics');
    assert.equal(await preference(), null);
    assert.equal(await menu.getAttribute('data-selection'), 'auto');
    assert.notEqual(await menu.getAttribute('data-current'), 'folium:aurora');
    await p.reload();
    await toggle.click();
    assert.equal(await menu.getAttribute('data-selection'), 'auto');
    assert.deepEqual(errors, []);
    console.log('Aurora passed: timing, polling, chat changes, theme, seek, pause, resume, stop and saved mode reset');
  } finally {
    await browser.close();
    await post({track:null});
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
