const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withAudioServer } = require('./audio-fixtures.cjs');
const OUT = process.env.MIDORI_TEST_OUTPUT || path.resolve('test-results/avatar-renewal');
fs.mkdirSync(OUT, { recursive: true });
const report = { checks: [], portraits: [], pageErrors: [], resourceErrors: [] };

withAudioServer(async ({ base: BASE, playSample }) => {
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(45000);
    page.on('pageerror', error => report.pageErrors.push(error.message));
    page.on('response', response => { if (response.status() >= 400 && /\/(src\/avatar|assets\/(characters|mesh-characters|fullbody))\//.test(response.url())) report.resourceErrors.push({ url: response.url(), status: response.status() }); });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.midoriAvatar?.getState().id === 'white-stage');
    await page.click('#portraitPicker [data-portrait=green]');
    await page.waitForFunction(() => window.midoriAvatar?.getState().id === 'green' && window.midoriAvatar.getState().scheduler?.renderCount > 1);
    await page.waitForTimeout(250);
    assert.equal(await page.locator('#avatar').getAttribute('data-sway-mode'), 'green');
    assert.equal(await page.locator('#avatarFrame, #avatarFrameNext, #cycleDirBtn, #mouth').count(), 0);
    for (const mode of ['white', 'black', 'swim', 'lil', 'lil-maid', 'lil-casual', 'green']) {
      await page.click('#swayBtn');
      await page.waitForFunction(() => document.querySelector('#swayBtn').getAttribute('aria-busy') === 'false');
      assert.equal(await page.locator('#avatar').getAttribute('data-sway-mode'), mode);
    }
    report.checks.push('selects V4 half and cycles through seven animated portraits');
    const catalog = await page.evaluate(() => window.midoriAvatar.catalog);
    for (const item of catalog.filter(value => ['svg', 'mesh'].includes(value.renderer))) {
      console.log('Checking portrait', item.id);
      await page.evaluate(id => window.midoriAvatar.select(id), item.id);
      await page.waitForTimeout(450);
      const loaded = await page.evaluate(() => {
        const state = window.midoriAvatar.getState(), canvas = document.querySelector('#avatarSwayFrame canvas');
        return { id: state.id, renderer: state.renderer, renderCount: state.scheduler.renderCount,
          width: canvas?.width, height: canvas?.height, svg: Boolean(document.querySelector('#avatarSwayFrame > svg')) };
      });
      assert.equal(loaded.id, item.id); assert(loaded.renderCount > 1);
      if (item.renderer === 'mesh') assert(loaded.width > 0 && loaded.height > 0); else assert(loaded.svg);
      await page.screenshot({ path: path.join(OUT, `${item.id}-natural.png`) });
      for (const expression of item.expressions) {
        await page.evaluate(value => window.midoriAvatar.setExpression(value), expression);
        await page.waitForTimeout(expression.startsWith('wink') ? 90 : 70);
      }
      await page.evaluate(() => window.midoriAvatar.setExpression('smile'));
      await page.waitForTimeout(550);
      await page.screenshot({ path: path.join(OUT, `${item.id}-smile.png`) });
      await page.evaluate(() => window.midoriAvatar.setExpression('winkRight'));
      await page.waitForTimeout(1450);
      const returned = await page.evaluate(() => window.midoriAvatar.getState());
      assert.equal(returned.expression, 'smile');
      assert.equal(returned.intent.action, null);
      report.portraits.push({ ...loaded, expressions: item.expressions });
    }
    assert.deepEqual(report.resourceErrors, []);
    report.checks.push('all seven dynamic portraits and every advertised expression render; wink returns to its selected base');

    await page.evaluate(() => window.midoriAvatar.select('lil'));
    await page.evaluate(() => { window.midoriAvatar.setExpression('cat'); window.midoriAvatar.setMotion({ strength: 73 }); });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT, 'lil-cat.png') });
    const lilNormal = await page.evaluate(() => {
      const art = document.querySelector('#avatarSwayFrame canvas');
      return { rect: art.getBoundingClientRect().toJSON(), transform: art.style.transform, origin: art.style.transformOrigin };
    });
    // Enter through the original keyboard/button controls. The old Lil artwork
    // calibration also applies to its new canvas; a frame-only zoom clips its mouth.
    await page.focus('#swayBtn'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.body.classList.contains('gachikoi-active'));
    await page.waitForFunction(() => !document.body.classList.contains('gachikoi-transitioning'));
    await page.waitForTimeout(150);
    const lilClose = await page.evaluate(async () => {
      const art = document.querySelector('#avatarSwayFrame canvas'), rect = art.getBoundingClientRect();
      const rig = await (await fetch('./assets/mesh-characters/lil/rig.json')).json();
      const scale = Math.min(rect.width / rig.image.width, rect.height / rig.image.height);
      const left = rect.x + (rect.width - rig.image.width * scale) / 2;
      const top = rect.bottom - rig.image.height * scale;
      const landmarks = Object.fromEntries(['eyeA', 'eyeB', 'mouth', 'jaw'].map(key => {
        const feature = rig.face[key];
        return [key, { x: left + feature.cx * scale, y: top + feature.cy * scale, bottom: top + (feature.cy + feature.ry) * scale }];
      }));
      const css = getComputedStyle(art);
      return { rect: rect.toJSON(), artScale: new DOMMatrix(css.transform).a, origin: css.transformOrigin,
        layoutHeight: art.clientHeight, width: art.width, height: art.height, dpr: Math.min(devicePixelRatio, 2),
        viewport: { width: innerWidth, height: innerHeight }, landmarks };
    });
    assert(Math.abs(lilClose.artScale - .8 * .85) < .0001, 'Lil close-up is 85% of the previous close-up');
    assert(Math.abs(parseFloat(lilClose.origin.split(' ')[1]) - lilClose.layoutHeight) <= 1, 'Lil scale is anchored at its bottom edge');
    for (const feature of Object.values(lilClose.landmarks)) {
      assert(feature.x > 0 && feature.x < lilClose.viewport.width && feature.y > 0
        && feature.bottom < lilClose.viewport.height, 'Lil eyes, mouth and jaw remain inside the close-distance viewport');
    }
    assert(Math.abs(lilClose.width - lilClose.rect.width * lilClose.dpr) <= 1);
    assert(Math.abs(lilClose.height - lilClose.rect.height * lilClose.dpr) <= 1);
    await page.screenshot({ path: path.join(OUT, 'lil-gachi.png') });
    await page.focus('#gachikoiBtn'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.body.classList.contains('gachikoi-active') && !document.body.classList.contains('gachikoi-transitioning'));
    const lilReturned = await page.evaluate(() => {
      const art = document.querySelector('#avatarSwayFrame canvas');
      return { rect: art.getBoundingClientRect().toJSON(), transform: art.style.transform, origin: art.style.transformOrigin };
    });
    for (const key of ['x', 'y', 'width', 'height']) assert(Math.abs(lilNormal.rect[key] - lilReturned.rect[key]) < .5);
    assert.equal(lilReturned.transform, lilNormal.transform); assert.equal(lilReturned.origin, lilNormal.origin);
    report.lilClose = lilClose;
    report.checks.push('original Gachi controls preserve Lil surface scale, visible face, display-sized canvas and exact normal geometry on exit');
    await page.evaluate(() => {
      window.oldAvatarCanvas = document.querySelector('#avatarSwayFrame canvas');
      const extension = window.oldAvatarCanvas.getContext('webgl2').getExtension('WEBGL_lose_context');
      if (!extension) throw Error('WEBGL_lose_context unavailable');
      window.avatarLossExtension = extension; extension.loseContext();
    });
    await page.waitForFunction(() => window.midoriAvatar.getState().recovery.phase === 'lost');
    assert.equal(await page.evaluate(() => window.midoriAvatar.getState().scheduler.hidden), true);
    await page.evaluate(() => window.avatarLossExtension.restoreContext());
    await page.waitForFunction(() => window.midoriAvatar.getState().recovery.phase === 'ready' && document.querySelector('#avatarSwayFrame canvas') !== window.oldAvatarCanvas);
    await page.waitForTimeout(550);
    const recovered = await page.evaluate(() => window.midoriAvatar.getState());
    assert.equal(recovered.id, 'lil'); assert.equal(recovered.expression, 'cat');
    assert.equal(recovered.motion.strength, 73);
    assert.equal(recovered.recovery.attempts, 1); assert.equal(recovered.recovery.failures, 0);
    report.recovery = { ...recovered.recovery, expression: recovered.expression, accessories: recovered.accessories, motion: recovered.motion };
    report.checks.push('real WebGL context loss rebuilds the canvas once and retains expression and motion');

    if (await page.locator('#panelToggleBtn').getAttribute('aria-expanded') !== 'true') await page.click('#panelToggleBtn');
    await page.click('#deckNav [data-page=sound]');
    await playSample(page, 'tone');
    const audioSamples = await page.evaluate(async () => {
      const samples = [];
      for (let i = 0; i < 15; i++) { const s = window.midoriAvatar.getState(); samples.push({ time: document.querySelector('#audio').currentTime,
        talking: s.talking, level: s.speech.level, mouth: s.parameters.mouthOpen, source: s.speech.source }); await new Promise(resolve => setTimeout(resolve, 80)); }
      return samples;
    });
    assert(audioSamples.some(sample => sample.level > .02 && sample.mouth > .02));
    await page.click('#stopBtn'); await page.waitForTimeout(450);
    const stopped = await page.evaluate(() => window.midoriAvatar.getState());
    assert.equal(stopped.talking, false); assert.equal(stopped.parameters.mouthOpen, 0);
    assert.equal(stopped.parameters.mouthCat, 1);
    report.audioSamples = audioSamples;
    report.checks.push('real local WAV playback drives measured mouth opening; stop releases back to selected cat mouth');

    // A slow old load cannot replace a later chosen character.
    await page.route('**/assets/mesh-characters/milky-white/character.json', async route => { await new Promise(resolve => setTimeout(resolve, 400)); await route.continue(); });
    const race = await page.evaluate(async () => {
      const old = window.midoriAvatar.select('white').catch(error => ({ cancelled: true, message: error.message }));
      await new Promise(resolve => setTimeout(resolve, 25));
      await window.midoriAvatar.select('green'); await old;
      return { id: window.midoriAvatar.getState().id, count: document.querySelectorAll('#avatarSwayFrame').length };
    });
    assert.deepEqual(race, { id: 'green', count: 1 });
    await page.unroute('**/assets/mesh-characters/milky-white/character.json');
    report.checks.push('rapid character switching discards a late previous load and keeps exactly one visible owner');

    await page.evaluate(() => window.midoriAvatar.select('lil'));
    await page.mouse.move(1, 1); await page.waitForTimeout(14000);
    const idle = await page.evaluate(async () => {
      const rates = [];
      for (let i = 0; i < 15; i++) { rates.push(window.midoriAvatar.getState().scheduler.targetFps); await new Promise(resolve => setTimeout(resolve, 100)); }
      return rates;
    });
    assert(idle.includes(30), 'settled avatar requests 30 fps between automatic blinks');
    await page.mouse.move(700, 300); await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => window.midoriAvatar.getState().scheduler.targetFps), 60);
    report.idleRates = idle;
    report.checks.push('settled renderer switches to 30 fps; real pointer input wakes 60 fps');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.midoriAvatar?.getState().id === "lil" && window.midoriAvatar.getState().scheduler?.renderCount > 1);
    report.checks.push('reload restores the selected animated portrait');
    assert.deepEqual(report.pageErrors, []);
    report.status = 'PASS';
  } finally { fs.writeFileSync(path.join(OUT, 'verification.json'), JSON.stringify(report, null, 2)); await browser.close(); }
  console.log(JSON.stringify({ status: report.status, checks: report.checks, portraits: report.portraits.length }));
}).catch(error => { console.error(error); process.exitCode = 1; });
