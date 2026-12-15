// Exercise the local player chrome without requesting third-party videos.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.MIDORI_BASE_URL || 'http://127.0.0.1:5178';

async function waitForIcons(page) {
  await page.locator('#siteIconDock:not([data-motion]) .site-icon-link').first().waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('.site-icon-link').style.getPropertyValue('--icon-x'));
}

async function sampleReads(page) {
  return page.evaluate(async () => {
    const icons = [...document.querySelectorAll('.site-icon-link')];
    const dock = document.getElementById('siteIconDock');
    let reads = 0;
    const targets = [...icons, dock];
    for (const element of targets) {
      const measure = element.getBoundingClientRect.bind(element);
      element.getBoundingClientRect = () => { reads++; return measure(); };
    }
    const counts = [];
    for (let i = 0; i < 25; ++i) {
      await new Promise(requestAnimationFrame);
      counts.push(reads);
      reads = 0;
    }
    for (const element of targets) delete element.getBoundingClientRect;
    return { median: counts.sort((a, b) => a - b)[12], numIcons: icons.length };
  });
}

async function drag(page, x, y, dx, dy) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

async function checkDock(page, platform) {
  const id = 'midori' + platform + 'Player';
  const dock = page.locator('#' + id + 'Dock');
  await dock.evaluate(el => { el.hidden = false; el.style.left = '100px'; el.style.top = '100px'; el.style.right = el.style.bottom = 'auto'; });
  const start = await dock.boundingBox();
  assert.equal(start.width, 420, 'players must not share saved dimensions');
  await drag(page, start.x + 80, start.y + 18, 98, 74);
  const moved = await dock.boundingBox();
  assert.equal(moved.x, 198);
  assert.equal(moved.y, 174);
  const handle = await dock.locator('[data-' + platform.toLowerCase() + '-resize="se"]').boundingBox();
  await drag(page, handle.x + handle.width / 2, handle.y + handle.height / 2, 60, 8);
  const resized = await dock.boundingBox();
  assert.equal(resized.width, moved.width + 60);
  const toggle = page.locator('#' + id + 'Minimize');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  const mini = await dock.boundingBox();
  await drag(page, mini.x + 70, mini.y + 18, -140, -80);
  const saved = await page.evaluate(id => JSON.parse(localStorage.getItem(id + 'PositionV1')), id);
  assert.deepEqual(saved, { left: moved.x, top: moved.y });
  await toggle.click();
  assert.deepEqual(await dock.boundingBox(), resized, 'minimization must not overwrite the expanded position');
  await page.setViewportSize({ width: 330, height: 430 });
  await page.waitForFunction(id => {
    const b = document.getElementById(id + 'Dock').getBoundingClientRect();
    return b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1;
  }, id);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.waitForFunction(id => document.getElementById(id + 'Dock').offsetWidth > 330, id);
  assert.deepEqual(await dock.boundingBox(), resized);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForIcons(page);
  await dock.evaluate(el => { el.hidden = false; });
  assert.deepEqual(await dock.boundingBox(), resized, 'preserve independent geometry on reload');
  await dock.evaluate(el => { el.hidden = true; });
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.click('#deckNav [data-page=options]');
    await page.click('#controlCard [data-view="full"]');
    await waitForIcons(page);
    const reads = await sampleReads(page);
    console.log('Median dock + icon rectangle reads per frame', reads);
    for (const platform of ['YouTube', 'Bilibili']) await checkDock(page, platform);
    assert(reads.median === 0, 'idle drift uses cached geometry');
    assert.deepEqual(errors, []);
    console.log('Player geometry and floating-icon read budget passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
