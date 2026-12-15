const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.MIDORI_BASE_URL || 'http://127.0.0.1:5178';

(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    const p = await browser.newPage({ viewport: { width: 1552, height: 844 } });
    const errors = [];
    p.on('pageerror', error => errors.push(error.message));
    await p.goto(base + '/?theme=night', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__midoriNightSpaceship?.getState().motionState === 'waiting'
      && document.querySelector('#nightSpaceship img').naturalWidth && window.__midoriMoonArt?.getState().scene?.ready);
    await p.waitForFunction(() => document.querySelector('#nightAquaCat img')?.naturalWidth > 0);
    const overflow = await p.evaluate(() => {
      const root = document.documentElement;
      const width = root.scrollWidth;
      window.__midoriNightAquaCat.previewRoute('aqua-1', .97);
      const delta = root.scrollWidth - width;
      window.__midoriNightAquaCat.resume();
      return delta;
    });
    assert.equal(overflow, 0, 'decorations leaving the sky must not widen the page');
    const deck = await p.evaluate(() => window.__midoriNightSpaceship.buildDeck('route-1'));
    assert.notEqual(deck[0].pairId, 'route-1');
    assert.equal(new Set(deck.map(e => e.directedId)).size, 10);
    for (let i = 1; i < deck.length; i++) {
      assert.notEqual(deck[i-1].pairId, deck[i].pairId);
      assert.notEqual(deck[i-1].direction, deck[i].direction);
    }
    for (const width of [1552, 390, 2100]) {
      await p.setViewportSize({ width, height: 844 });
      const angles = await p.evaluate(deck => {
        const ship = document.querySelector('#nightSpaceship');
        const api = window.__midoriNightSpaceship;
        const angles = [];
        for (const {pairId, direction, reverse} of deck) {
          const flight = api.previewRoute(pairId, direction, 0);
          const anim = ship.getAnimations()[0];
          const bounds = t => {
            anim.currentTime = flight.duration * t;
            return ship.getBoundingClientRect();
          };
          const start = bounds(0), mid = bounds(.5), end = bounds(1);
          const [left, right] = reverse ? [end, start] : [start, end];
          if (left.right >= 0 || right.left <= innerWidth || Math.abs(mid.x + mid.width/2 - innerWidth/2) > 1
            || Math.min(start.top, end.top) < 0 || Math.max(start.bottom, end.bottom) > innerHeight) {
            throw new Error(JSON.stringify({flight,start,mid,end}));
          }
          const tilt = Math.atan2(right.y - left.y, right.x - left.x) * 180 / Math.PI;
          if (Math.abs(tilt) > 12.01 || Math.abs(flight.angle - (reverse ? -90 : 90) - tilt) > .01) {
            throw new Error(JSON.stringify({flight,tilt}));
          }
          angles.push(tilt.toFixed(1));
        }
        api.previewRoute('route-2', 'reverse', .25);
        return angles;
      }, deck);
      console.log(width, angles.join(', '));
      await p.setViewportSize({ width: width + 100, height: 900 });
      await p.waitForFunction(() => {
        const ship = document.querySelector('#nightSpaceship');
        const r = ship.getBoundingClientRect();
        const expected = innerWidth * .75 + (ship.offsetWidth + 20) * .5;
        return Math.abs(r.x + r.width/2 - expected) < 1;
      });
    }
    await p.evaluate(() => window.__midoriNightSpaceship.resume());
    assert.equal(await p.locator('#nightSpaceship').getAttribute('data-motion-state'), 'waiting');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
