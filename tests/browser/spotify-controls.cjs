// Fresh loopback server and a synthetic desktop. All writes are intercepted.
// This suite must never request OS automation access or change real playback.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { withAudioServer } = require('./audio-fixtures.cjs');

withAudioServer(async ({ base }) => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1380, height: 870 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(7500);
    const errors = [], writes = [], ids = new Set();
    let player = { supported: true, enabled: false, state: 'disabled' };
    let allow = false;
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== base) return route.abort();
      if (req.method() === 'GET') {
        if (url.pathname === '/api/capabilities') {
          const response = await route.fetch();
          const json = await response.json();
          return route.fulfill({ response, json: { ...json, spotify_control: player.enabled, spotify_desktop: player } });
        }
        if (url.pathname === '/api/spotify/status') return route.fulfill({ json: { ok: true, spotify: player } });
        return route.continue();
      }
      const body = req.postDataJSON();
      if (req.headers()['x-midori-action'] !== 'public-ui' || !body.request_id || ids.has(body.request_id)) {
        errors.push('write missing UI authorization or unique ID');
      }
      ids.add(body.request_id);
      if (url.pathname === '/api/spotify/connect') {
        writes.push(body.enabled ? 'connect' : 'disconnect');
        const enabled = body.enabled && allow;
        player = { supported: true, enabled, state: enabled ? 'paused' : body.enabled ? 'denied' : 'disabled' };
        return route.fulfill({ json: { ok: true, spotify: player } });
      }
      if (url.pathname === '/api/spotify/quick-control' && player.enabled) {
        writes.push(body.text);
        const confirmed = body.text !== '暂停';
        player.state = !confirmed ? 'unconfirmed' : body.text === 'pause' ? 'paused' : 'playing';
        return route.fulfill({ json: { ok: true, handled: true, confirmed, spotify: player, message: '模拟回执' } });
      }
      errors.push('unexpected write to ' + url.pathname);
      return route.abort();
    });
    await page.goto(base + '/#connect', { waitUntil: 'domcontentloaded' });
    const dialog = page.locator('#connectionsDialog');
    const status = text => dialog.locator('[data-check=spotify]').filter({ hasText: text }).waitFor();
    const toggle = dialog.locator('[data-spotify-toggle]');
    await status('未启用');
    assert.deepEqual(writes, []);
    await toggle.click();
    await status('未授权');
    assert(await dialog.locator('[data-transport]').isHidden());
    allow = true;
    await toggle.click();
    await status('已暂停');
    for (const action of ['play', 'next', 'previous', 'pause']) {
      await dialog.locator('[data-song=' + action + ']').click();
      await status(action === 'pause' ? '已暂停' : '正在播放');
    }
    assert.equal(await dialog.locator('[data-check=lyrics]').innerText(), '等待推送');
    await dialog.locator('[data-close]').click();
    const ordinary = page.locator('#midoriInput');
    await ordinary.fill('帮我播放 Spotify 的音乐');
    const playing = page.waitForResponse(r => r.url().endsWith('quick-control'));
    await ordinary.press('Enter');
    await playing;
    await page.waitForFunction(() => !document.querySelector('#midoriInput').readOnly);
    assert.equal(await page.locator('#midoriInputDock').getAttribute('data-context'), '');
    assert.equal(writes.at(-1), '播放');
    await page.click('#deckNav [data-page=options]');
    await page.click('#controlCard [data-view=full]');
    await page.locator('[data-family=music] .site-icon-context').press('Enter');
    const input = page.locator('#midoriInput');
    for (const text of ['下一首', '暂停']) {
      await input.fill(text);
      const result = page.waitForResponse(r => r.url().endsWith('quick-control'));
      await input.press('Enter');
      await result;
      await page.waitForFunction(() => !document.querySelector('#midoriInput').readOnly);
    }
    assert.equal(await input.inputValue(), '暂停');
    assert(await page.locator('#localAuditionDialog').isHidden());
    await page.click('#openConnectionsBtn');
    await dialog.locator('[data-spotify-off]').click();
    await status('未启用');
    assert.deepEqual(writes, ['connect', 'connect', 'play', 'next', 'previous', 'pause', '播放', '下一首', '暂停', 'disconnect']);
    assert.deepEqual(errors, []);
    console.log('PASS simulated Spotify authorization, controls, lyrics isolation, uncertain result and draft recovery');
  } finally {
    await browser.close();
  }
}).catch(error => { console.error(error); process.exitCode = 1; });
