// Production browser acceptance, using the app clock and ordinary keyboard/touch input.
// BAGYT_URL=http://127.0.0.1:4179 node tests/lunar-flight-browser.cjs
// WebGL2 via SwiftShader by default. Pass --fallback for the no-WebGL run.
// --mobile uses Mobile production assets + CSP with synthetic IPC. It is not Android.
// BAGYT_FLIGHT_SHOTS=<directory> saves evidence. No writes to storage from the test.
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {join} = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const {guest,mobileGuest} = require('./lunar-guests.cjs');

const mobile = process.argv.includes('--mobile');
const base = new URL(mobile ? 'https://mobile.invalid' : process.env.BAGYT_URL || 'http://127.0.0.1:4179');
if (!mobile) assert.match(base.href,/^http:\/\/127\.0\.0\.1(?::\d+)?\/$/,'production loopback only');
const shots = process.env.BAGYT_FLIGHT_SHOTS;
const platform = mobile ? 'mobile' : 'web';
const game = '[data-testid=lunar-flight]';
const canvas = 'canvas[data-flight-canvas]';
const control = id=>'[data-testid=flight-'+id+']';

async function review(browser,lang,touch) {
  const viewport = touch ? {width:320,height:640} : {width:1366,height:850};
  const ctx = await browser.newContext({viewport,hasTouch:touch,isMobile:touch,serviceWorkers:mobile?'block':'allow'});
  ctx.setDefaultTimeout(10000);
  const errors = [];
  const outside = url=>!['blob:','data:'].includes(url.protocol) && url.origin!==base.origin;
  await ctx.route(outside,route=>route.abort());
  ctx.on('request',req=>{
    const url = new URL(req.url());
    if (outside(url) || req.method()!=='GET' || url.pathname.startsWith('/v1/')) errors.push('request '+url.origin);
  });
  ctx.on('page',p=>{
    p.on('pageerror',e=>errors.push(e.message));
    p.on('websocket',()=>errors.push('unexpected socket'));
    p.on('framenavigated',f=>{
      if (f===p.mainFrame() && /project:|project%3A|[a-f0-9]{8}-[a-f0-9]{4}-/i.test(f.url()))
        errors.push('private identifier in URL');
    });
  });
  const read = mobile ? await mobileGuest(ctx,errors,base) : guest;
  let page = openHidden(await ctx.newPage());
  const q = selector=>page.locator(selector);
  const center = selector=>q(selector).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const frame = ()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const hit = async selector=>{
    if (!touch) return q(selector).click();
    await center(selector);
    await q(selector).tap();
  };
  const pane = name=>hit('[data-lunar-pane='+name+']');
  const status = (name,timeout=10000)=>q(game+'[data-status='+name+']').waitFor({timeout});
  const saved = ()=>q('[data-save=saved]').waitFor({state:'attached'});
  const state = ()=>q(game).evaluate(el=>{
    const {status,x,y,z,charge,score,goals,elapsed}=el.dataset;
    return {status,x:+x,y:+y,z:+z,charge:+charge,score:+score,goals:+goals,elapsed:+elapsed};
  });
  const add = async (part,cell)=>{
    await hit('[data-lunar-add='+part+']');
    await hit('[data-lunar-attach="'+cell+'"]');
  };
  async function screen(name,anchor=canvas) {
    if (anchor) await center(anchor);
    await page.evaluate(()=>document.fonts.ready);
    await frame();
    const overflow = await page.evaluate(game=>{
      const issues = document.documentElement.scrollWidth>innerWidth ? ['page'] : [];
      for (const b of document.querySelectorAll(game+' button')) {
        if (b.getClientRects().length && b.scrollWidth>b.clientWidth+2) issues.push(b.textContent.trim().slice(0,40));
      }
      return issues;
    },game);
    if (overflow.length) errors.push(name+' clipped: '+overflow.join(', '));
    if (shots) await page.screenshot({path:join(shots,[platform,lang,viewport.width,name].join('-')+'.png')});
  }

  // Chromium does not expose touchStart/touchEnd through touchscreen.tap().
  // CDP supplies actual contacts to the input pipeline, never JS game events.
  async function contact(selector,dx,dy,whileDown) {
    await center(selector);
    const box = await q(selector).boundingBox();
    assert(box);
    const point = (x,y)=>({x:box.x+box.width*(.5+x),y:box.y+box.height*(.5+y)});
    const from=point(0,0), to=point(dx,dy);
    if (!touch) {
      await page.mouse.move(from.x,from.y);
      await page.mouse.down();
      try {
        await page.mouse.move(to.x,to.y,{steps:6});
        await whileDown();
      } finally { await page.mouse.up(); }
      return;
    }
    const session = await ctx.newCDPSession(page);
    const send = (type,p)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:p?[p]:[]});
    try {
      await send('touchStart',from);
      if (dx || dy) await send('touchMove',to);
      await whileDown();
    } finally {
      await send('touchEnd');
      await session.detach();
    }
  }
  const stick = {d:[.4,0],a:[-.4,0],e:[0,-.4]};
  async function hold(key,whileDown) {
    if (touch) {
      if (stick[key]) return contact(control('joystick'),...stick[key],whileDown);
      return contact(control(key==='w'?'forward':'back'),0,0,whileDown);
    }
    await page.keyboard.down(key);
    try { await whileDown(); } finally { await page.keyboard.up(key); }
  }

  // Observe multiple animation frames during ONE uninterrupted press, without
  // key repeat, stepping the clock, reading private state or calling the model.
  async function sampleForward() {
    let sample;
    await hold('w',async()=>{
      sample=await q(game).evaluate(root=>new Promise(resolve=>{
        const seen=new Set(), drawn=new Set(), start=performance.now();
        const view=root.querySelector('canvas[data-flight-canvas]');
        function sampleFrame(now) {
          seen.add(root.dataset.z);
          drawn.add(view.dataset.flightZ);
          if (now-start<600 || (now-start<1800 && (seen.size<3 || drawn.size<3))) requestAnimationFrame(sampleFrame);
          else resolve({ms:Math.round(now-start),positions:seen.size,rendered:drawn.size});
        }
        requestAnimationFrame(sampleFrame);
      }));
    });
    console.log(platform,lang,'single held forward',sample);
    assert(sample.positions>=3 && sample.rendered>=3,'no continuous movement');
  }
  // Lift the key or finger when the visible game counter reaches the indicated
  // position. Do not assume SwiftShader runs at the same rate as Canvas 2D.
  const until = (key,axis,bound)=>hold(key,()=>page.waitForFunction(({game,axis,bound,key})=>{
    const n=Number(document.querySelector(game).dataset[axis]);
    return key==='a'?n<=bound:n>=bound;
  },{game,axis,bound,key},{timeout:20000}));

  async function finish(result) {
    await hold('w',()=>q(game+':is([data-status=won],[data-status=empty])').waitFor({timeout:45000}));
    assert.equal((await state()).status,result);
  }
  async function scene(parts) {
    const el=q(canvas+'[data-parts="'+parts+'"]');
    await el.waitFor();
    await frame();
    await q(canvas+'[data-textures="2"]').waitFor();
    const renderer=await el.getAttribute('data-renderer');
    const expected=process.argv.includes('--fallback')?'canvas2d':'webgl2';
    assert.equal(renderer,expected);
    if (renderer==='webgl2') {
      const depth=await el.evaluate(node=>{
        const gl=node.getContext('webgl2');
        return gl?.isEnabled(gl.DEPTH_TEST) && gl.getParameter(gl.DEPTH_BITS);
      });
      assert(depth>=16,'expected a real depth-tested WebGL2 scene');
    }
  }
  async function pixels() {
    // Hash the framebuffer itself, excluding CSS labels and touch feedback.
    return q(canvas).evaluate(async node=>{
      const png=await new Promise(ok=>node.toBlob(ok));
      const digest=await crypto.subtle.digest('SHA-256',await png.arrayBuffer());
      return [...new Uint8Array(digest)].join('-');
    });
  }
  async function checkRendered(expected) {
    await frame();
    const data=await q(canvas).evaluate(el=>({...el.dataset}));
    for (const axis of ['x','y','z']) {
      const actual=Number(data['flight'+axis.toUpperCase()]);
      assert(Math.abs(actual-expected[axis])<.02,'wrong position on canvas: '+axis+' '+actual);
    }
  }
  async function save() {
    const current = await state();
    const [old] = await read(page);
    await hit('[data-lunar-save]');
    await saved();
    const rows = await read(page);
    assert.equal(rows.length,1);
    const [head] = rows;
    assert.equal(head.slot,old.slot);
    assert.equal(head.revision,old.revision+1);
    const doc = JSON.parse(head.text);
    assert.equal(doc.v,2);
    assert.equal(doc.extensions['bagyt-work-kind-v1'],'lunar');
    const value = doc.extensions['lunar-studio-v1'];
    assert.equal(value.run,null,'turned into a board game');
    const {flight} = value;
    assert.equal(flight.status,current.status==='paused'?'playing':current.status);
    for (const k of ['x','y','z','charge','score','elapsed'])
      assert(Math.abs(flight[k]-current[k])<.002,'saved '+k+' differs');
    assert.equal(flight.goals.length,current.goals);
    assert.equal(flight.trace.length,Math.round(flight.elapsed*120));
    console.log(platform,lang,'saved',current,'rev',head.revision,createHash('sha256').update(head.text).digest('hex'));
    return {head,value,current};
  }
  async function reopen({head,current,value}) {
    if (!mobile) await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await page.close();
    if (!mobile) await ctx.setOffline(true);
    page=openHidden(await ctx.newPage());
    const response=await page.goto(base.origin+'/#projects');
    if (!mobile) assert(response?.fromServiceWorker() && !await page.evaluate(()=>navigator.onLine));
    await hit('[data-project-slot="'+head.slot+'"]');
    await q('[data-lunar-count="'+value.design.parts.length+'"]').waitFor();
    await pane('mission');
    await status(current.status);
    await scene(value.design.parts.length);
    assert.deepEqual(await state(),current);
    await checkRendered(current);
    assert.deepEqual(await read(page),[head]);
    await screen('restored-'+current.status);
  }
  try {
    await page.goto(base.href);
    await q('.v1-shell[data-platform='+platform+']').waitFor();
    if (lang==='kk') {
      await hit('.v1-top > button:last-child');
      await q('.web-settings select').selectOption(lang);
    }
    await q('.v1-shell[lang='+lang+']').waitFor();
    const bundle=await q('script[type=module][src]').first().getAttribute('src');
    assert.match(bundle,/\/assets\/[^/]+-[\w-]+\.js$/,'production bundle required');
    console.log(platform,lang,viewport.width,bundle,mobile?'synthetic IPC':'Web IndexedDB');
    await hit('.v1-nav [data-section=workshop]');
    await hit('[data-v1-start-tool=lunar]');
    await q('[data-lunar-count="1"]').waitFor();
    await saved();
    await pane('mission');
    await status('incomplete');
    assert.equal(await q(control('start')+':enabled').count(),0);
    await hit('[data-lunar-help]');
    await screen('tutorial','[data-lunar-tutorial="0"]');
    await add('dome','4,3');
    assert.equal(await q('[data-lunar-tutorial-next]').count(),0);
    await add('panel','3,4');
    await q('[data-lunar-charge="18"]').waitFor();
    await hit('[data-lunar-tutorial-next]');
    await q('[data-lunar-tutorial="1"]').waitFor();
    await status('ready');
    await scene(3);
    const view=q(canvas);
    console.log(platform,lang,'renderer',await view.getAttribute('data-renderer'));
    await screen('three');
    const initial=await pixels();
    await frame();
    assert(initial===await pixels(),'no stable baseline for paint comparison');
    // Change only the panel colour. The ready scene is static at this point.
    await pane('build');
    await hit('[data-lunar-color="#fa8274"]');
    await hit('[data-lunar-begin]');
    await scene(3);
    await screen('paint');
    const painted=await pixels();
    assert(initial!==painted,'paint did not reach the flying model');
    assert(painted===await pixels(),'paint frame is not stable');
    await q(control('forecast')).fill('3');
    await hit(control('start'));
    await status('playing');
    const first=await state();
    assert.deepEqual([first.x,first.y,first.z,first.charge],[0,0,0,18]);
    await screen('start',null);
    await sampleForward();
    const forward=await state();
    await q('[data-lunar-step="1"][data-lunar-step-done=true]').waitFor();
    assert(forward.z>0 && forward.x===0 && forward.y===0);
    await hit(control('pause'));
    await status('paused');
    const paused=await state();
    await checkRendered(paused);
    await screen('paused');
    const stationary=await pixels();
    await hit('[data-flight-camera=free]');
    await q(canvas+'[data-camera=free]').waitFor();
    const yaw=await view.getAttribute('data-yaw');
    const pitch=await view.getAttribute('data-pitch');
    await contact(canvas,.24,-.18,frame);
    await screen('free');
    assert.notEqual(await view.getAttribute('data-yaw'),yaw);
    assert.notEqual(await view.getAttribute('data-pitch'),pitch);
    assert(stationary!==await pixels(),'free camera did not change the image');
    assert.deepEqual(await state(),paused,'camera moved the player');
    await hit('[data-flight-camera=chase]');
    await q(canvas+'[data-camera=chase]').waitFor();
    await pane('build');
    await hit('[data-lunar-rotate]');
    await q('.lbe-confirm[open] [data-lunar-replace]').waitFor();
    await page.keyboard.press('Escape');
    await q('.lbe-confirm[open]').waitFor({state:'detached'});
    await pane('mission');
    assert.deepEqual(await state(),paused,'cancel lost the run');
    await hit(control('pause'));
    await status('playing');

    // Going straight passes through one penalty and no stars. Reaching the
    // far wall without solving the puzzle must not count as a win.
    await finish('empty');
    await screen('empty');
    const lost=await save();
    assert.deepEqual(lost.value.flight.hits,[0]);
    assert.deepEqual(lost.value.flight.goals,[]);
    assert.equal(lost.value.flight.z,48);
    assert.equal(lost.value.flight.charge,0);
    assert.equal(lost.value.flight.elapsed,15);
    assert.equal(lost.value.design.parts[2].color,'#fa8274');

    await pane('build');
    await add('box','5,4');
    await add('lens','4,5');
    await q('[data-lunar-charge="21"]').waitFor();
    await q('[data-lunar-bonus="2"]').waitFor();
    await screen('design','canvas[data-lunar-scene]');
    await hit('[data-lunar-begin]');
    await status('ready');
    await scene(5);
    await screen('five');
    assert(painted!==await pixels(),'extra parts did not repaint the model');
    await q(control('forecast')).fill('7');
    await hit(control('start'));
    await status('playing');
    assert.equal((await state()).charge,21);

    // Three independent axes. Collect two stars at the same X, then cross
    // over for a third. The camera is never used as a movement control.
    await until('d','x',2.86);
    const right=await state();
    assert(right.x>2.8 && right.y===0 && right.z===0);
    await until('e','y',.87);
    const up=await state();
    assert(up.y>.8 && up.x===right.x && up.z===0);
    await checkRendered(up);
    await until('w','z',16.3);
    await hit(control('pause'));
    await status('paused');
    const midway=await save();
    assert.deepEqual(midway.value.flight.goals,[0,1]);
    assert.equal(midway.current.score,24);
    assert.deepEqual(midway.value.previousFlight,{design:lost.value.design,flight:lost.value.flight,forecast:3});
    if (touch) {
      await page.setViewportSize({width:viewport.height,height:viewport.width});
      await screen('landscape');
      await page.setViewportSize(viewport);
      assert.deepEqual(await state(),midway.current);
    }
    await reopen(midway);
    await hit(control('pause'));
    await status('playing');
    await until('a','x',.14);
    await finish('won');
    await screen('won');
    await screen('chart',control('chart'));
    await screen('compare',control('compare'));
    const won=await save();
    assert.deepEqual(won.value.flight.goals,[0,1,2]);
    assert.deepEqual(won.value.flight.hits,[]);
    assert.equal(won.current.score,36);
    assert(won.value.flight.trace.startsWith(midway.value.flight.trace));
    assert.deepEqual(won.value.previousFlight,midway.value.previousFlight);
    assert.equal(won.value.flightForecast,7);
    await reopen(won);
    await q(control('compare')).waitFor();
    assert.deepEqual(errors,[]);
    console.log(platform,lang,'OK: real-time input, free camera, 3 axes, loss / win, restored active + terminal',
      mobile?'(Mobile assets, synthetic IPC)':'(offline Web)');
  } catch (error) {
    console.error({platform,lang,errors,state:await state().catch(()=>null)});
    if (shots && !page.isClosed()) await page.screenshot({path:join(shots,platform+'-'+lang+'-failed.png')}).catch(()=>{});
    throw error;
  } finally { await ctx.close(); }
}

(async()=>{
  const args=process.argv.includes('--fallback') ? ['--disable-webgl'] :
    ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.BAGYT_BROWSER || undefined,args});
  try {
    await review(browser,'ru',mobile);
    await review(browser,'kk',true);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
