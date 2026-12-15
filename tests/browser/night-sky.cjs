const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.MIDORI_BASE_URL || 'http://127.0.0.1:5178';

(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const issues = [];
    page.on('pageerror', e => issues.push(e.message));
    page.on('request', req => { if (req.url().includes('/pragmata/')) issues.push(req.url()); });
    await page.goto(base + '/?theme=night', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__midoriNightAquaCat?.getState().motionState === 'waiting');
    assert.equal(await page.locator('#pragmataDrift').count(), 0);
    const sky = page.locator('#nightStarfield');
    const checkSize = async width => {
      await page.waitForFunction(w => document.querySelector('.night-stars canvas')?.width === 2 * w, width);
      const catWidth = await page.locator('#nightAquaCat').evaluate(el => parseFloat(getComputedStyle(el).width));
      assert(Math.abs(catWidth - .95 * Math.min(104, Math.max(64, width * .065))) < .02);
    };
    await checkSize(1440);
    assert(await sky.locator('.night-star.is-focus').count() > 0);
    const {track, profile} = await sky.evaluate(el => new Promise(resolve => {
      const track = [], profile = [];
      // A fixed, anti-aliased arc is exposed by a moving mask. Check the
      // coverage-weighted centre across the stroke, away from its end caps.
      function measure(canvas) {
        const {width, height} = canvas;
        const {data} = canvas.getContext('2d').getImageData(0, 0, width, height);
        for (let x = 20; x < width - 20; x++) {
          let weight = 0, moment = 0;
          for (let y = 0; y < height; y++) {
            const alpha = data[(y * width + x) * 4 + 3] / 255;
            weight += alpha;
            moment += y * alpha;
          }
          profile.push([moment / weight, weight / devicePixelRatio]);
        }
      }
      function sample() {
        const meteor = el.querySelector('.shooting-star');
        if (meteor) {
          if (!track.length) measure(meteor);
          const style = getComputedStyle(meteor);
          track.push([parseFloat(style.maskPosition), Number(style.opacity)]);
        } else if (track.length) return resolve({track, profile});
        requestAnimationFrame(sample);
      }
      sample();
      setTimeout(() => resolve({track, profile}), 13000);
    }));
    assert(track.length >= 3 && profile.length > 100, 'meteor played');
    assert(track.some(([x]) => x < 45) && track.some(([x]) => x > 55), 'draw then erase');
    assert(track.every(([x], i) => !i || x >= track[i - 1][0]), 'mask travels right to left');
    assert(Math.max(...track.map(v => v[1])) > .85);
    for (const [i, [y, weight]] of profile.entries()) {
      assert(weight > 1 && weight < 2, 'continuous thin line');
      if (i < 2) continue;
      assert(y < profile[i - 1][0], 'downward flight from the right');
      assert(Math.abs(y - 2 * profile[i - 1][0] + profile[i - 2][0]) < .06, 'no pixel steps');
    }
    assert.equal(await sky.locator('.shooting-star').count(), 0);
    console.log('Meteor frames:', track.length, 'stroke columns:', profile.length);
    for (const width of [390, 1800]) {
      await page.setViewportSize({ width, height: 844 });
      await checkSize(width);
    }
    await page.evaluate(() => {
      window.__midoriNightAquaCat.previewRoute('aqua-1', .2);
      window.__midoriNightSpaceship.previewRoute('route-1', 'forward', .75);
    });
    for (const selector of ['#nightAquaCat','#nightSpaceship']) {
      assert(await page.locator(selector).evaluate(el => +getComputedStyle(el).opacity > .9 && el.querySelector('img').naturalWidth > 0));
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await sky.locator('.night-star').first().evaluate(el => el.getAnimations().length), 0);
    assert.equal(await page.locator('#nightAquaCat, #nightSpaceship').evaluateAll(items => items.every(el => getComputedStyle(el).display === 'none')), true);
    await page.click('#modeToggleBtn');
    assert.equal(await sky.evaluate(el => getComputedStyle(el).opacity), '0');
    assert.deepEqual(issues, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
