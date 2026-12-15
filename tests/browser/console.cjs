const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { withAudioServer } = require('./audio-fixtures.cjs');

withAudioServer(async ({ base }) => {
  const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport: {width: 1552, height: 844}});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const ready = id => page.waitForFunction(id => window.midoriAvatar?.getState().id === id &&
      midoriAvatar.getState().scheduler?.renderCount > 1, id);
    const snapshot = () => page.evaluate(() => midoriAvatar.getState());
    const view = async key => {
      await page.click('#deckNav [data-page=options]');
      await page.click('#controlCard [data-view="'+key+'"]');
    };
    const panel = page.locator('#controlCard');
    const bar = page.locator('.status-row');
    const checkAlignment = async () => {
      const box = await bar.boundingBox();
      const toggle = await page.locator('#modeToggleBtn').boundingBox();
      assert(Math.abs(box.height - toggle.height) < .1);
      assert(Math.abs(box.y + box.height - toggle.y - toggle.height) < .1);
      assert(Math.abs(toggle.x - box.x - box.width - 10) < 1);
    };
    const idle = () => page.waitForTimeout(650);
    const checkEntry = async () => {
      assert.equal(await page.locator('body').getAttribute('data-view'), 'companion');
      assert.equal(await panel.locator('[data-view=companion]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#panelToggleBtn').getAttribute('aria-expanded'), 'true');
      assert(await panel.isVisible());
      assert(await page.locator('#midoriInputDock').isVisible());
      assert(!await page.locator('#siteIconDock').isVisible());
      assert(!await page.locator('#midoriPomodoro #clock').isVisible());
      await page.waitForFunction(() => document.querySelector('#bridgeSummary').textContent === 'Online');
      assert.equal(await bar.innerText(), 'Online');
      await checkAlignment();
    };
    const switchWithoutClosing = async (mode, bounds) => {
      await view(mode);
      await idle();
      assert.equal(await page.locator('body').getAttribute('data-view'), mode);
      assert.equal(await bar.isVisible(), mode !== 'immersive');
      if (mode === 'companion') await checkAlignment();
      assert.equal(await page.locator('.avatar-shell .status-row').count(), mode === 'full' ? 1 : 0);
      assert.equal(await page.locator('#bridgeSummary').isVisible(), mode === 'companion');
      assert.equal(await page.locator('#bridgeStatus').isVisible(), mode === 'full');
      assert.equal(await page.locator('#statusText').isVisible(), mode === 'full');
      assert.equal(await page.locator('#panelToggleBtn').getAttribute('aria-expanded'), 'true');
      assert(await panel.isVisible());
      assert.deepEqual(await panel.boundingBox(), bounds, mode + ' keeps the console in place');
    };
    await page.goto(base);
    await ready('white-stage');
    await checkEntry();
    assert.equal(await page.locator('.avatar-shell .avatar-toolbar').count(), 1);
    assert.equal(await bar.count(), 1);
    assert.equal(await panel.locator('#portraitPicker [data-portrait]').count(), 7);
    await idle();
    await switchWithoutClosing('full', await panel.boundingBox());
    assert(await page.locator('#siteIconDock').isVisible());
    await page.click('#deckNav [data-page=portrait]');
    await panel.locator('#portraitPicker [data-portrait="lil-maid"]').click();
    await ready('lil-maid');
    await page.click('#glassesBtn');
    await page.click('[data-expression="cat"]');
    assert.equal((await snapshot()).expression, 'cat');
    await page.click('[data-expression="auto"]');
    assert.equal((await snapshot()).manual, false);
    await page.click('#deckNav [data-page=motion]');
    await page.fill('#motionStrength', '72');
    await page.click('#deckNav [data-page=sound]');
    await page.click('#freezeBtn');
    await page.click('#siteIconToggleBtn');
    assert.equal(await page.locator('#volumeBtn').count(), 0);
    assert(await page.locator('#volumeSlider').isVisible());
    await page.fill('#volumeSlider', '41');
    await page.click('#collapsePanelBtn');
    await page.reload();
    await ready('lil-maid');
    await idle();
    const state = await snapshot();
    assert(state.frozen && state.accessories.glasses);
    assert.equal(state.motion.strength, 72);
    assert.equal(await page.locator('#audio').evaluate(el => el.volume), .41);
    assert.equal(await panel.getAttribute('aria-hidden'), 'true');
    assert.equal(await page.locator('#siteIconDock').getAttribute('data-collapsed'), 'true');
    await page.click('#panelToggleBtn');
    await idle();
    const bounds = await panel.boundingBox();
    await switchWithoutClosing('companion', bounds);
    assert(await page.locator('#midoriInputDock').isVisible());
    assert(!await page.locator('#midoriPomodoro #clock').isVisible());
    await switchWithoutClosing('immersive', bounds);
    assert(!await page.locator('#midoriInputDock').isVisible());
    await page.reload();
    await ready('lil-maid');
    assert.equal(await page.locator('body').getAttribute('data-view'), 'immersive');
    await page.mouse.move(1, 1);
    await page.waitForTimeout(3500);
    assert(await panel.isVisible());
    assert.deepEqual(await panel.boundingBox(), bounds);
    await page.click('#collapsePanelBtn');
    await page.mouse.move(1, 1);
    await page.waitForFunction(() => document.body.classList.contains('is-quiet'));
    assert(!await page.locator('#midoriInputDock').isVisible());
    await page.mouse.move(100, 20);
    await page.click('#panelToggleBtn');
    await view('full');
    await idle();
    assert(await panel.isVisible());
    assert.equal(await page.locator('#siteIconDock').getAttribute('data-collapsed'), 'true');
    await page.click('#deckNav [data-page=portrait]');
    await page.click('#zoomPortrait');
    await page.waitForFunction(() => document.body.matches('.gachikoi-active:not(.gachikoi-transitioning)'));
    await page.reload();
    await ready('lil-maid');
    await page.waitForFunction(() => document.body.matches('.gachikoi-active:not(.gachikoi-transitioning)'));
    await page.keyboard.press('Escape');
    await idle();
    // Old site-wide layout preferences must not reopen a previous session.
    await page.evaluate(() => {
      const key = 'midoriCompanionV1';
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)),
        view: 'full', panel: false, smallPanel: false }));
    });
    await page.goto(base + '/?avatar=white');
    await ready('white');
    await checkEntry();
    await page.goto(base);
    await ready('lil-maid');
    await page.setViewportSize({width:390,height:844});
    await idle();
    await checkEntry();
    await idle();
    const box = await panel.boundingBox();
    assert(box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844);
    for (const mode of ['companion', 'immersive', 'full']) await switchWithoutClosing(mode, box);
    await page.click('#openConnectionsBtn');
    await page.locator('#connectionsDialog').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#connectionsDialog').waitFor({state:'hidden'});

    // Close the first stream, reject its retry, then let the real server recover.
    let attempt = 0;
    await page.route(url => url.pathname === '/events', async route => {
      attempt++;
      if (attempt === 1) return route.fulfill({ contentType: 'text/event-stream', body: 'retry: 500\n\n' });
      if (attempt === 2) return route.fulfill({ status: 503 });
      return route.continue();
    });
    await page.addInitScript(() => {
      window.signals = [];
      new MutationObserver(() => {
        const label = document.getElementById('bridgeSummary')?.textContent;
        if (label && label !== window.signals.at(-1)) window.signals.push(label);
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(base + '/?theme=night');
    await checkEntry();
    assert.deepEqual(await page.evaluate(() => window.signals), ['Connecting', 'Reconnecting', 'Offline', 'Online']);
    assert.deepEqual(errors, []);
    console.log('Console, wardrobe, modes, saved settings, preview isolation, Gachi, narrow layout passed');
  } finally { await browser.close(); }
}).catch(error => { console.error(error); process.exitCode = 1; });
