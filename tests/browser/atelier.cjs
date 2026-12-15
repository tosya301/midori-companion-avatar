// Isolated local browser test for the two decks and animated winter portrait.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { withAudioServer } = require('./audio-fixtures.cjs');

const out = process.env.MIDORI_TEST_OUTPUT;
const fail = [];
const ready = (p, id) => p.waitForFunction(expected => {
  const s = window.midoriAvatar?.getState();
  return s?.id === expected && s.started && s.scheduler?.renderCount > 2 && !s.loading;
}, id);
const state = p => p.evaluate(() => midoriAvatar.getState());
const tab = (p, key) => p.click('#deckNav [data-page=' + key + ']');
const save = async (p, name) => {
  if (!out) return;
  fs.mkdirSync(out, { recursive: true });
  await p.screenshot({ path: path.join(out, name + '.png') });
};
async function check(browser, base, design, viewport) {
  const mobile = viewport.width < 640;
  const p = await browser.newPage({ viewport, hasTouch: mobile, serviceWorkers: 'block', reducedMotion: 'no-preference' });
  p.setDefaultTimeout(18000);
  p.on('pageerror', error => fail.push(error.message));
  p.on('response', response => {
    if (response.status() >= 400) fail.push(new URL(response.url()).pathname + ' ' + response.status());
  });
  await p.route('**/*', route => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin === base && req.method() === 'GET') return route.continue();
    fail.push(req.method() + ' ' + u.pathname);
    return route.abort();
  });
  const shot = design + '-' + viewport.width;
  const url = base + (design === 'a' ? '/' : '/?design=b');
  const box = p.locator('#controlCard');
  const winter = async on => {
    await p.waitForFunction(expected => {
      const snow = document.querySelector('#snow');
      return snow.hidden !== expected && document.querySelector('#midoriInputDock').classList.contains('is-winter') === expected;
    }, on);
    assert.equal(await p.locator('#midoriInputDock .ice-pattern').isVisible(), on);
  };
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await ready(p, 'white-stage');
  assert.equal(await p.locator('html').getAttribute('data-proposal'), design);
  assert.equal((await state(p)).outfit, 'xmas');
  assert.equal(await p.locator('#panelToggleBtn').getAttribute('aria-expanded'), 'true');
  assert.equal(await box.locator('#portraitPicker [data-portrait]').count(), 7);
  assert.equal(await box.locator('#pickerButton').count(), Number(design === 'b'));
  assert.equal(await box.locator('[data-play]').count(), 6);
  assert.equal(await box.locator('[data-mood]').count(), 7);
  await winter(true);
  const bounds = await box.boundingBox();
  assert(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width + 1
    && bounds.y + bounds.height <= viewport.height + 1, 'console clipped ' + JSON.stringify(bounds));
  if (mobile) assert((await p.locator('#midoriInputDock').boundingBox()).y < bounds.y);
  await save(p, shot + '-light');
  if (!mobile) {
    await p.mouse.move(25, 25);
    await p.locator('#mitten').waitFor();
    const dock = p.locator('#midoriInput');
    await dock.hover();
    assert(await p.locator('#mitten').isHidden());
    await dock.fill('只保留草稿');
    await p.locator('#midoriInputDock[data-filled=true]').waitFor();
    await dock.fill('');
    const [x, y] = await p.evaluate(() => {
      const b = document.querySelector('#avatar').getBoundingClientRect();
      const x = b.x + b.width * .5;
      for (let y = b.y + b.height * .35; y < b.bottom - 20; y += 15) {
        if (document.elementFromPoint(x, y)?.matches('.n-actor canvas') && midoriAvatar.hitTest(x,y)) return [x,y];
      }
      throw Error('no hit on studio artwork');
    });
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 26, y - 45, { steps: 4 });
    await p.mouse.up();
    const moved = (await state(p)).position;
    assert(moved.x > 0 && moved.y < 0);
    await p.click('[data-wear=day]');
    assert.deepEqual((await state(p)).position, moved);
    await winter(false);
    await p.click('[data-center=origin]');
    assert.deepEqual((await state(p)).position, { x: 0, y: 0 });
    await p.click('[data-wear=xmas]');
    await winter(true);
  }
  await p.click('#modeToggleBtn');
  await p.waitForFunction(() => document.documentElement.dataset.theme === 'night');
  await p.waitForFunction(() => document.documentElement.classList.contains('moon-art-ready'));
  await winter(true);
  await save(p, shot + '-night');
  for (const face of ['tsun', 'jito', 'shy', 'wink', 'surprised', 'sleep', 'normal']) {
    await p.click('[data-mood=' + face + ']');
    assert.equal((await state(p)).expression, face);
  }
  for (const action of ['nod', 'tilt', 'hop', 'breeze', 'pat', 'talk']) {
    await p.click('[data-play=' + action + ']');
    assert(await p.locator('[data-play=' + action + '].playing').count());
  }
  await tab(p, 'motion');
  await p.click('[data-toggle=snow]');
  assert(await p.locator('#snow').isHidden());
  assert(await p.locator('#midoriInputDock .ice-pattern').isVisible());
  await p.click('[data-toggle=snow]');
  await winter(true);
  await p.click('#previewSpeech');
  await p.waitForFunction(() => {
    const pose = midoriAvatar.getState().articulation;
    return pose?.timing === 'preview' && pose.amount > .25;
  });
  assert.equal(await p.locator('#panelToggleBtn').getAttribute('aria-expanded'), 'true');
  await p.click('#previewSpeech');
  await p.click('#singLyrics');
  assert.equal(await p.locator('#singLyrics').getAttribute('aria-checked'), 'false');
  await tab(p, 'sound');
  await p.locator('[data-sheet=sound] #chatHistoryBtn').waitFor();
  await p.locator('[data-sheet=sound] #volumeSlider').waitFor();
  await tab(p, 'options');
  await p.locator('[data-sheet=options] #openConnectionsBtn').waitFor();
  await p.locator('[data-sheet=options] #musicBtn').waitFor();
  await tab(p, 'portrait');
  await p.click('[data-wear=classic]');
  await ready(p, 'white');
  await winter(false);
  await p.click('[data-wear=xmas]');
  await ready(p, 'white-stage');
  await winter(true);
  if (design === 'b') await p.click('#pickerButton');
  await p.click('#portraitPicker [data-portrait=green]');
  await ready(p, 'green');
  await winter(false);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await ready(p, 'green');
  assert.equal(await p.locator('#singLyrics').getAttribute('aria-checked'), 'false');
  await p.goto(base + '/?avatar=white-stage&design=' + design + '&lyricsFixture=1&lyricsMode=folia:lumiere',
    { waitUntil: 'domcontentloaded' });
  await ready(p, 'white-stage');
  await p.waitForFunction(() => window.__midoriSpotifyLyricsDebug?.snapshot().frameReady);
  const stage = p.locator('#spotifyLyricsLayer');
  assert.equal(await stage.getAttribute('data-mode'), 'lumiere');
  for (const selector of ['#spotifyLyricsLayer', '#spotifyLyricsFrame']) {
    const rect = await p.locator(selector).boundingBox();
    assert(rect && Math.abs(rect.x) <= 1 && Math.abs(rect.y) <= 1 &&
      Math.abs(rect.width - viewport.width) <= 1 && Math.abs(rect.height - viewport.height) <= 1, selector);
  }
  await p.click('#spotifyLyricsMenuToggle');
  assert.equal(await p.locator('#spotifyLyricsMenuPanel [data-mode-key]').count(), 20);
  await save(p, shot + '-lyrics');
  await p.keyboard.press('Escape');
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await ready(p, 'green');
  assert.deepEqual(fail, []);
  await p.close();
  console.log('PASS', shot, 'Xmas, snow, themes, controls, articulation, legacy portraits, saved choice, full stage and 20 modes');
}

withAudioServer(async ({ base }) => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const channel = executablePath || fs.existsSync(chromium.executablePath()) ? undefined : 'chrome';
  const browser = await chromium.launch({ executablePath, channel, args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const design of ['a', 'b']) {
      for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await check(browser, base, design, viewport);
      }
    }
  } finally { await browser.close(); }
}).catch(error => { console.error(error, fail); process.exitCode = 1; });
