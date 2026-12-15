const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.MIDORI_BASE_URL || 'http://127.0.0.1:5178';
const ids = ['lil', 'lil-maid', 'lil-casual'];

// Read the neutral render, not the empty sky above the hat or a moving hair tip.
async function measure(page) {
  return page.evaluate(async () => {
    const frame = document.querySelector('#avatarSwayFrame');
    const image = new Image();
    image.src = frame.dataset.boundsSrc;
    await image.decode();
    const canvas = document.createElement('canvas');
    const w = canvas.width = image.width, h = canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    const top = Math.floor(pixels.findIndex((v, i) => i % 4 === 3 && v > 20) / (w * 4));
    const bottom = 1 + Math.floor(pixels.findLastIndex((v, i) => i % 4 === 3 && v > 20) / (w * 4));
    const art = frame.querySelector('canvas').getBoundingClientRect();
    const anchor = document.body.classList.contains('gachikoi-active')
      ? innerHeight : document.querySelector('#midoriInputDock').getBoundingClientRect().top;
    const host = document.querySelector('#avatar').getBoundingClientRect();
    return {
      height: anchor - (art.y + top / h * art.height),
      bleed: art.y + bottom / h * art.height - anchor,
      host: host.height, center: host.x + host.width / 2, anchor
    };
  });
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1552, height: 844 } });
    await page.goto(base + '/?theme=night', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.midoriAvatar?.getState().started);
    await page.click('#freezeBtn');
    await page.waitForTimeout(650);
    for (const width of [1552, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(500);
      for (const close of [false, true]) {
        if (close) {
          await page.focus('#swayBtn');
          await page.keyboard.press('ArrowDown');
          await page.keyboard.press('Enter');
          await page.waitForFunction(() => document.body.matches('.gachikoi-active:not(.gachikoi-transitioning)'));
        }
        for (const id of ids) {
          await page.evaluate(id => midoriAvatar.select(id), id);
          await page.waitForTimeout(250);
          const { height, bleed, host, center, anchor } = await measure(page);
          const size = id === 'lil-casual' ? .95 : 1;
          const target = close ? host * 1.03 * 1.62 * .8 * .85 * size - 2 : host * (.9785 - .04) * .7 * size;
          console.log(width, close ? 'Gachi' : 'normal', id, height.toFixed(1), 'target', target.toFixed(1));
          assert(Math.abs(height - target) < 3 && bleed >= -0.5);
          const y = anchor - height * .35;
          assert(await page.evaluate(([x, y]) => Boolean(midoriAvatar.hitTest(x, y)), [center, y]));
        }
      }
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.body.matches('.gachikoi-active,.gachikoi-transitioning'));
      const returned = await measure(page);
      assert(Math.abs(returned.height - returned.host * .9385 * .7 * .95) < 3);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
