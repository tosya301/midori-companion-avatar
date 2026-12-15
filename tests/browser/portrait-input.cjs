const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = 'test-results/portrait-input';
fs.mkdirSync(out, {recursive:true});
(async () => {
  const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(process.env.MIDORI_BASE_URL || 'http://127.0.0.1:5178', {waitUntil:'domcontentloaded'});
    for (const id of ['green','white','lil-maid']) {
      await page.evaluate(id => midoriAvatar.select(id),id);
      await page.waitForTimeout(400);
      if (id === 'lil-maid') {
        await page.evaluate(()=>midoriAvatar.setAccessories({glasses:true}));
        await page.waitForFunction(()=>midoriAvatar.getState().accessories.glasses);
        await page.screenshot({path:out+'/glasses.png'});
        continue;
      }
      for (const side of ['left','right']) {
        const [x,y] = await page.evaluate(side => midoriAvatar.cheekPoint(side),side);
        console.log(id, side);
        await page.mouse.move(x,y);
        await page.mouse.down();
        await page.mouse.move(x+(side==='left'?-24:24), y+12,{steps:5});
        await page.waitForTimeout(200);
        const cheeks = await page.evaluate(()=>midoriAvatar.getState().cheeks);

        assert.equal(cheeks.held,side);
        assert(Math.abs(cheeks[side].dx)>0);
        await page.screenshot({path:out+'/'+id+'-'+side+'.png'});
        await page.mouse.up();
        await page.waitForTimeout(850);
        assert.equal(await page.evaluate(()=>midoriAvatar.getState().cheeks.held),null);
      }
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
