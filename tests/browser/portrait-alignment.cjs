const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.MIDORI_BASE_URL || 'http://127.0.0.1:5178';

(async () => {
  const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const p = await browser.newPage({viewport:{width:1552,height:844}});
    const errors = [];
    p.on('pageerror', error=>errors.push(error.message));
    await p.goto(base+'/?theme=night&avatar=green',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>document.documentElement.classList.contains('moon-art-ready') && window.midoriAvatar?.getState().started);
    await p.evaluate(()=>{
      window.eventsSeen = { downs:0, doubles:0 };
      const avatar = document.querySelector('#avatar');
      avatar.addEventListener('pointerdown',()=>eventsSeen.downs++);
      avatar.addEventListener('dblclick',()=>eventsSeen.doubles++);
    });
    await p.waitForTimeout(650);
    async function measure() {
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      return p.evaluate(()=>{
        const rect = selector=>document.querySelector(selector).getBoundingClientRect();
        const cx = r=>r.left + r.width/2;
        const a = rect('#avatar'), dock = rect('#midoriInputDock'), glow = rect('.avatar-glow'), moon = rect('.night-moon-art-host');
        const paint = getComputedStyle(document.querySelector('.avatar-glow'),'::before');
        return { geometry:[glow.x,glow.y,glow.width,glow.height,moon.x,moon.y,moon.width,moon.height],
          effects:[paint.translate,paint.transform], x:cx(dock), y:moon.y+moon.height/2, radius:moon.width*.45,
          offsets:[cx(a)-cx(dock), cx(glow)-cx(dock), cx(moon)-cx(dock),a.bottom-dock.top] };
      });
    }
    const ids = await p.evaluate(()=>midoriAvatar.catalog.map(a=>a.id));
    const reference = (await measure()).geometry;
    const rotation = ()=>p.evaluate(()=>window.__midoriMoonArt.getState().scene.rotation);
    const initial = await rotation();
    await p.mouse.move(25,25);
    await p.waitForTimeout(600);
    assert.notDeepEqual(await rotation(),initial, 'the lunar surface rotates at rest');
    assert.deepEqual((await measure()).geometry,reference, 'rotation does not move the disc');
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.waitForFunction(()=>window.__midoriMoonArt.getState().motionState==='static');
    const still = await rotation();
    await p.waitForTimeout(300);
    assert.deepEqual(await rotation(),still);
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.waitForFunction(()=>window.__midoriMoonArt.getState().motionState==='animating');
    for(const id of ids) {
      if(id!=='green') await p.evaluate(id=>midoriAvatar.select(id),id);
      const {x,y,radius,offsets,geometry}=await measure();
      assert.deepEqual(geometry,reference,id);
      assert(offsets.every(value=>Math.abs(value)<.5),JSON.stringify({id,offsets}));
      await p.evaluate(()=>{eventsSeen.downs=0;eventsSeen.doubles=0;});
      await p.mouse.dblclick(x,y,{delay:35});
      const result = await p.evaluate(()=>({...eventsSeen, action:midoriAvatar.getState().cycle.action}));
      console.log(id, result);
      assert.equal(result.downs,2);
      assert.equal(result.doubles,1);
      assert.equal(result.action,'wink');
      if(id==='green') {
        const [cx,cy] = await p.evaluate(()=>midoriAvatar.cheekPoint('left'));
        await p.mouse.move(cx,cy);
        await p.mouse.down();
        await p.mouse.move(cx-18,cy+4,{steps:3});
        assert.equal(await p.evaluate(()=>midoriAvatar.getState().cheeks.held),'left');
        await p.mouse.up();
        await p.mouse.move(x-radius*.83,y);
        await p.mouse.down();
        assert(await p.evaluate(()=>document.documentElement.classList.contains('moon-drag-active')));
        await p.mouse.move(x-radius*.75,y+10);
        await p.mouse.up();
        assert(!await p.evaluate(()=>document.documentElement.classList.contains('moon-drag-active')));
      }
    }
    await p.focus('#swayBtn');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await p.waitForFunction(()=>document.body.classList.contains('gachikoi-active') && !document.body.classList.contains('gachikoi-transitioning'));
    const dock = p.locator('#midoriInputDock');
    for (const hidden of [false,true]) {
      await p.mouse.dblclick(776,470,{delay:35});
      assert.equal(await dock.evaluate(el=>el.inert), hidden);
    }
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>!document.body.classList.contains('gachikoi-transitioning'));
    await p.locator('#modeToggleBtn').click();
    await p.waitForFunction(()=>document.documentElement.dataset.theme==='light');
    await p.waitForFunction(() => getComputedStyle(document.querySelector(".avatar-glow")).transform.startsWith("matrix(0.98,"));
    const day = await measure();
    for(const id of ids) {
      await p.evaluate(id=>midoriAvatar.select(id),id);
      await p.mouse.move(id==='green'?100:1400,100);
      const layout = await measure();
      assert.deepEqual(layout.geometry.slice(0,4),day.geometry.slice(0,4),id);
      assert(Math.abs(layout.geometry[1]+layout.geometry[3]/2-reference[1]-reference[3]/2)<.5);
      assert.notEqual(layout.effects[1],'none');
    }
    await p.waitForTimeout(300);
    assert(parseFloat((await measure()).effects[0])<0);
    await p.mouse.move(100,700);
    await p.waitForTimeout(300);
    assert(parseFloat((await measure()).effects[0])>0);
    await p.evaluate(()=>document.querySelector('#panelToggleBtn').click());
    await p.waitForTimeout(600);
    assert((await measure()).offsets.every(value=>Math.abs(value)<.5));
    for (const size of [{width:390,height:844},{width:1280,height:720}]) {
      await p.setViewportSize(size);
      await p.waitForTimeout(550);
      const layout = await measure();
      assert(layout.offsets.every(v=>Math.abs(v)<.5), JSON.stringify(layout));
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
