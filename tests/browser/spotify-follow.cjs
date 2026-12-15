// A simulated Spotify desktop and timed lyrics. No player, account, chat or online lyric service.
// Optionally set MIDORI_BASE_URL to a disposable loopback site. Otherwise use a fresh server.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { withAudioServer } = require('./audio-fixtures.cjs');

const track = (key, title, first) => ({
  // The ID travels through a request header and must be ASCII.
  meta: { id: key.repeat(22), type: 'track', title, artist: '测试歌手', album: '本机测试',
    durationMs: 90000, artworkUrl: '' },
  first,
});
const first = track('A', '开始播放', '首行');
const slow = track('B', '上一首', '迟到的旧歌词');
const next = track('C', '已切歌', '新歌首行');
const instrumental = track('D', '没有歌词的器乐曲', null);
const tracks = new Map([first, slow, next, instrumental].map(item => [item.meta.id, item]));

async function exercise({ base }) {
  assert(/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(base), 'use a disposable loopback origin');
  assert(!['5178', '56319', '56320'].includes(new URL(base).port), 'refusing normal app ports');
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const channel = executablePath || existsSync(chromium.executablePath()) ? undefined : 'chrome';
  const browser = await chromium.launch({ headless: true, executablePath, channel,
    args: ['--enable-unsafe-swiftshader'] });
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  try {
    const page = await browser.newPage({ viewport: { width: 1380, height: 870 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(8000);
    const errors = [], writes = [], requests = [];
    let current = first, positionMs = 750, playing = true, enabled = true, reads = 0;
    const summary = () => ({
      supported: true, enabled, follow: enabled, lyrics_online: enabled,
      state: enabled ? (playing ? 'playing' : 'paused') : 'disabled',
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== base) return route.abort();
      const path = url.pathname;
      if (req.method() !== 'GET') {
        writes.push(path);
        return route.abort();
      }
      const json = value => route.fulfill({ json: value });
      if (path === '/api/capabilities') {
        return json({ ok: true, runtime: 'midori-public', events: true, lyrics: true, lyrics_words: true,
          chat: { configured: false, ui_voice: false },
          tts: { configured: false, provider: 'none', panel: 'fixture' },
          spotify_control: enabled, spotify_desktop: summary() });
      }
      if (path === '/api/spotify/status') return json({ ok: true, spotify: summary() });
      if (path === '/api/spotify/now-playing') {
        reads++;
        return json({ ok: true, spotify: summary(), track: enabled ? current.meta : null,
          playback: { state: summary().state, isPlaying: enabled && playing, positionMs, sampledAtMs: Date.now() } });
      }
      if (path === '/api/spotify/lyrics') {
        const id = req.headers()['x-midori-track'];
        const item = tracks.get(id);
        requests.push(id);
        if (!item) {
          errors.push('missing or invalid x-midori-track');
          return route.fulfill({ status: 400, json: { ok: false } });
        }
        if (item === slow) {
          await delayed;
          if (req.failure()) return; // Cancelling the previous track is also valid.
        }
        return json(item.first ? { ok: true, status: 'ready', lrc: '[00:00.00]' + item.first + '\n[00:05.00]下一行' }
          : { ok: true, status: 'not-found' });
      }
      // An unrelated HTTP publisher must not be needed to wake the Spotify stage.
      if (path === '/api/lyrics/state' || path === '/api/spotify/lyrics-state') {
        return json({ ok: true, connection: 'disabled', track: null,
          playback: { state: 'idle', isPlaying: false, positionMs: 0, sampledAtMs: 0 },
          lyrics: { status: 'idle', lines: [] } });
      }
      if (path.startsWith('/api/')) {
        errors.push('unexpected API ' + path);
        return route.abort();
      }
      return route.continue();
    });

    const dock = page.locator('#midoriInputDock');
    const menu = page.locator('#spotifyLyricsMenu');
    const frame = page.frameLocator('#spotifyLyricsFrame');
    const active = value => page.waitForFunction(on =>
      ['#spotifyLyricsMenu', '#spotifyLyricsLayer'].every(selector =>
        document.querySelector(selector).dataset.active === String(on)), value);
    const wake = () => page.evaluate(detail =>
      window.dispatchEvent(new CustomEvent('midori:spotify-status', { detail })), summary());
    const snapshot = () => page.evaluate(() => window.__midoriSpotifyLyricsDebug.snapshot().state);
    const ready = item => page.waitForFunction(({ id, firstLine }) => {
      const snap = window.__midoriSpotifyLyricsDebug?.snapshot();
      return snap?.frameReady && snap.state?.track?.id === id && snap.state.playback.isPlaying &&
        snap.state.lyrics?.lines?.[0]?.text === firstLine && snap.state.lyrics.lines[1]?.timeMs === 5000;
    }, { id: item.meta.id, firstLine: item.first });
    const lyricRequest = item => page.waitForRequest(req =>
      new URL(req.url()).pathname === '/api/spotify/lyrics' && req.headers()['x-midori-track'] === item.meta.id);

    // The initial connection must come from capabilities alone, without a synthetic wake.
    await page.goto(base + '/?design=a&lyricsMode=folium:aurora', { waitUntil: 'domcontentloaded' });
    await active(true);
    await ready(first);
    await frame.getByText('首行', { exact: true }).waitFor();
    assert.equal(await dock.getAttribute('data-context'), '');
    assert.equal(await menu.getAttribute('aria-hidden'), 'false');
    assert(await page.locator('#localAuditionDialog').isHidden());

    if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await page.click('#panelToggleBtn');
    const options = page.locator('#deckNav [data-page=options]');
    if (await options.count()) await options.click();
    await page.click('#controlCard [data-view=full]');
    await page.locator('[data-family=social] .site-icon-context').press('Enter');
    assert.equal(await dock.getAttribute('data-context'), 'x');

    // Simulate the user dragging the desktop playhead forwards and backwards.
    // Leave both updates to the normal polling loop, without a status event.
    const before = reads;
    for (const [position, line] of [[19000, '下一行'], [800, '首行']]) {
      positionMs = position;
      await page.waitForFunction(expected => {
        const state = window.__midoriSpotifyLyricsDebug.snapshot().state;
        return Math.abs(state?.playback?.positionMs - expected) < 500;
      }, position, { timeout: 5000 });
      await frame.getByText(line, { exact: true }).waitFor();
      await active(true);
    }
    assert(reads >= before + 2, 'seek updates require new local clock samples');

    playing = false;
    await wake();
    await active(false);
    assert(!(await snapshot())?.playback?.isPlaying);
    playing = true;
    await wake();
    await active(true);
    await ready(first);

    // Resolve a prior song's lyric lookup only after its replacement is already visible.
    current = slow;
    await Promise.all([lyricRequest(slow), wake()]);
    current = next;
    await wake();
    await ready(next);
    await frame.getByText(next.first, { exact: true }).waitFor();
    release();
    await page.waitForTimeout(300);
    const latest = await snapshot();
    assert.equal(latest.track.id, next.meta.id);
    assert.deepEqual(latest.lyrics.lines.map(line => line.text), [next.first, '下一行']);
    assert(!(await frame.locator('#aurora').textContent()).includes(slow.first));

    current = instrumental;
    await Promise.all([lyricRequest(instrumental), wake()]);
    await frame.getByText(instrumental.meta.title, { exact: true }).waitFor();
    await active(true);
    const blank = await snapshot();
    assert.equal(blank.track.id, instrumental.meta.id);
    assert.equal(blank.lyrics.lines.length, 0);
    await menu.locator('#spotifyLyricsMenuToggle').click();
    await menu.locator('#spotifyLyricsMenuPanel').waitFor();
    assert.equal(await menu.locator('.spotify-lyrics-menu-mode').count(), 20);
    await page.keyboard.press('Escape');

    enabled = false;
    await wake();
    await active(false);
    await page.waitForTimeout(2200);
    assert.equal(await menu.getAttribute('data-active'), 'false', 'disconnect must survive the next poll');
    assert.equal(await dock.getAttribute('data-context'), 'x');
    assert.deepEqual(new Set(requests), new Set(tracks.keys()));
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log('PASS synthetic Spotify follow, automatic lyrics, chat switch, two seeks, pause/resume, late lyrics, no lyrics, disconnect',
      { snapshots: reads, lyricRequests: requests.length });
  } finally {
    release();
    await browser.close();
  }
}

const target = process.env.MIDORI_BASE_URL?.replace(/\/$/, '');
(target ? exercise({ base: target }) : withAudioServer(exercise))
  .catch(error => { console.error(error); process.exitCode = 1; });
