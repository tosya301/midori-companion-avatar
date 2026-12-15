// Supply MIDORI_BASE_URL and MIDORI_API_TOKEN for a disposable loopback runtime.
// This test replaces lyric snapshots. It never reads the project's token or sends chat.
const assert = require('node:assert/strict');
const { once, EventEmitter } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const base = (process.env.MIDORI_BASE_URL || '').replace(/\/$/, '');
const token = (process.env.MIDORI_API_TOKEN || '').trim();
const endpoint = '/api/spotify/lyrics-state';
const reset = { track: null };

function song(id, positionMs = 1000, isPlaying = true) {
  return {
    track: { id, title: '同步测试 ' + id, artist: '本机夹具', durationMs: 60000 },
    playback: { positionMs, isPlaying, sampledAtMs: Date.now() },
    lyrics: { lines: [{ timeMs: 0, text: id + '开头' }, { timeMs: 15000, text: id + '后半段' }] },
  };
}

async function post(state) {
  const response = await fetch(base + '/api/lyrics/state', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(state),
  });
  assert.equal(response.status, 200, 'fixture POST rejected');
  assert.equal((await response.json()).ok, true);
}

(async () => {
  assert(/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(base) && token,
    'Set MIDORI_BASE_URL and MIDORI_API_TOKEN for a disposable server');
  assert(!['5178', '56319', '56320'].includes(new URL(base).port), 'refusing normal app ports');
  const get = async path => {
    const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(3000) });
    assert(response.ok);
    return response.json();
  };
  const caps = await get('/api/capabilities');
  assert.equal(caps.runtime, 'midori-public');
  assert.equal(caps.event_subscribers, 0, 'use a fresh server without other viewers');
  assert((await get(endpoint)).track === null, 'refusing to replace an existing song');

  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const browser = await chromium.launch({ headless: true, executablePath,
    channel: executablePath ? undefined : 'chrome', args: ['--enable-unsafe-swiftshader'] });
  let release, changed = false;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 840 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(10000);
    const errors = [], writes = [], notices = new EventEmitter();
    let failOnce = false, holdOnce = false, streams = 0, received = 0;
    page.on('pageerror', error => errors.push(error.message));
    // Observe the application's real EventSource. No second subscription or manual wakes.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    cdp.on('Network.eventSourceMessageReceived', event => {
      if (event.eventName === 'lyrics') {
        received++;
        notices.emit('lyrics');
      }
    });
    await page.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== base) return route.abort();
      if (!['GET', 'HEAD'].includes(req.method())) {
        writes.push(url.pathname);
        return route.abort();
      }
      if (url.pathname === '/events') streams++;
      if (url.pathname !== endpoint || (!holdOnce && !failOnce)) return route.continue();
      // Fault only the intended revision, even if a background poll happens to overlap.
      const actual = await route.fetch({ maxRedirects: 0 });
      const id = actual.status() === 200 && (await actual.json()).track?.id;
      if (failOnce && id === '恢复') {
        failOnce = false;
        return route.fulfill({ status: 503, json: { ok: false } });
      }
      if (holdOnce && id === '旧快照') {
        holdOnce = false;
        notices.emit('held');
        await gate;
        if (req.failure()) return; // A newer notification may have cancelled this fetch.
      }
      await route.fulfill({ response: actual });
    });

    const dock = page.locator('#midoriInputDock');
    const layer = page.locator('#spotifyLyricsLayer');
    const frame = page.frameLocator('#spotifyLyricsFrame');
    const matches = (state, timeout = 1500) => page.waitForFunction(expected => {
      const { state } = window.__midoriSpotifyLyricsDebug.snapshot();
      const layer = document.querySelector('#spotifyLyricsLayer').dataset;
      const menu = document.querySelector('#spotifyLyricsMenu').dataset;
      const active = String(!!expected.playback?.isPlaying);
      if (layer.active !== active || menu.active !== active) return false;
      if (!expected.track) return !state?.track;
      return state?.track?.id === expected.track.id &&
        state.playback.isPlaying === expected.playback.isPlaying &&
        state.playback.positionMs === expected.playback.positionMs &&
        state.lyrics.lines[0]?.text === expected.lyrics.lines[0].text &&
        (active === 'false' || layer.track === expected.track.id);
    }, state, { timeout });
    const update = async (state, limit = 1500) => {
      const start = performance.now();
      changed = true;
      await post(state);
      await matches(state, limit);
      const elapsed = performance.now() - start;
      assert(elapsed < limit, 'late lyric update ' + elapsed.toFixed(1) + ' ms');
      return Math.round(elapsed);
    };
    const onceNotice = name => once(notices, name, { signal: AbortSignal.timeout(3000) });

    await page.goto(base + '/?design=a&lyricsMode=folium:aurora', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__midoriSpotifyLyricsDebug &&
      document.querySelector('#bridgeSummary').textContent === 'Online');
    assert.equal(await dock.getAttribute('data-context'), '');
    const firstMs = await update(song('甲'), 1000);
    await frame.getByText('甲开头', { exact: true }).waitFor();
    assert.equal(await dock.getAttribute('data-context'), '');
    await update(song('甲', 23000));
    await frame.getByText('甲后半段', { exact: true }).waitFor();
    await update(song('甲', 23000, false));
    await update(song('甲', 3400));
    await update(song('乙', 7000));
    await frame.getByText('乙开头', { exact: true }).waitFor();
    const resetMs = await update(reset, 1000);
    await update(song('丙'));

    // Change only the local context label. No account, playback or message request.
    if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await page.click('#panelToggleBtn');
    const settings = page.locator('#deckNav [data-page=options]');
    if (await settings.count()) await settings.click();
    await page.click('#controlCard [data-view=full]');
    await page.locator('[data-family=social] .site-icon-context').press('Enter');
    assert.equal(await dock.getAttribute('data-context'), 'x');
    assert.equal(await layer.getAttribute('data-active'), 'true');
    failOnce = true;
    const recovery = song('恢复'), since = performance.now();
    await Promise.all([
      page.waitForResponse(r => r.url() === base + endpoint && r.status() === 503),
      post(recovery),
    ]);
    await matches(recovery, 12000);
    const recoveryMs = Math.round(performance.now() - since);
    assert.equal(await dock.getAttribute('data-context'), 'x');

    // Hold an old GET until another SSE notification is observed. The newer state
    // must arrive without waiting for the normal five-second playback poll.
    holdOnce = true;
    const held = onceNotice('held');
    await Promise.all([held, post(song('旧快照'))]);
    const latest = song('新快照');
    await Promise.all([onceNotice('lyrics'), post(latest)]);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    release();
    await matches(latest);
    await frame.getByText('新快照开头', { exact: true }).waitFor();
    await page.waitForTimeout(250);
    await matches(latest, 500);

    // The final observation is never updated again. A natural 304 must neither
    // restart its sampled clock nor leave the stage open after the track ends.
    const tail = song('尾声', 55500);
    const endsAt = tail.playback.sampledAtMs + tail.track.durationMs - tail.playback.positionMs;
    await update(tail);
    const cached = await page.waitForResponse(r => r.url() === base + endpoint &&
      r.status() === 304 && r.request().headers()['if-none-match'], { timeout: 4200 });
    assert.equal(cached.request().headers()['if-none-match'], cached.headers().etag);
    assert(Date.now() < endsAt, 'cached response should precede natural end');
    assert.equal(await layer.getAttribute('data-active'), 'true');
    await page.waitForFunction(() => ['#spotifyLyricsLayer', '#spotifyLyricsMenu'].every(id =>
      document.querySelector(id).dataset.active === 'false'), undefined, { timeout: 5500 });
    const drift = Date.now() - endsAt;
    assert(drift >= -150 && drift < 2000, 'unexpected end timing ' + drift + ' ms');
    assert.equal(streams, 1, 'reuse the existing event stream');
    assert(received > 0);
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log('PASS music sync', { firstMs, resetMs, recoveryMs, endDriftMs: drift, notifications: received, streams });
  } finally {
    release();
    await browser.close();
    if (changed) await post(reset);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
