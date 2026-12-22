// Default: existing Web production server. --vertical: BAGYT_WEB_DIST and
// BAGYT_DOCK_DIST (absolute build paths), optional BAGYT_EARTH_SHOTS directory.
// Only synthetic guest data. Never opens the user's browser profile.
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const base = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert.match(base.hostname,/^(127\.0\.0\.1|localhost|\[::1\])$/);
const root = base.origin;
const earth = lang=>root+'/?lang='+lang+'&topic=phenomenon%3Aspace-earth#atlas';
const near = (actual,expected,tol)=>assert.ok(Math.abs(actual-expected)<=tol,`${actual} ≠ ${expected}`);
// The former shader kept the exposed face over the same pixels while only
// the geography moved. Check both the image *and* independent hit testing.
async function exploreSection(page,shot,touch) {
  const q=s=>page.locator(s);
  const globe=q('[data-earth-canvas]');
  const ready=async()=>{
    await q('[data-earth-globe=webgl2]').waitFor();
    await globe.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  };
  async function centre() {
    await ready();
    const {x,y,width,height}=await globe.boundingBox();
    return {x:Math.round(x+width/2),y:Math.round(y+height/2)};
  }
  async function coreImage() {
    const {x,y}=await centre();
    return page.screenshot({clip:{x:x-9,y:y-9,width:18,height:18}});
  }
  const selected=async id=>q('[data-earth-layer='+id+'][aria-pressed=true]').waitFor({timeout:3000});
  const tapCentre=async()=>{
    const {x,y}=await centre();
    if(touch) await page.touchscreen.tap(x,y);
    else await page.mouse.click(x,y);
  };
  const turn=async n=>{for(let k=0;k<n;k++) await globe.press('ArrowRight');};
  await q('[data-earth-focus]').click();
  await q('dialog.be-earth-stage[open]').waitFor();
  await ready();
  assert.ok(await q('dialog.be-earth-stage').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('immersed-section');
  await tapCentre();
  await selected('inner-core');
  await q('[data-earth-layer=outer-core]').click();
  await q('[data-earth-actual]').click();
  await q('[data-earth-actual][aria-pressed=true]').waitFor();
  const front=await coreImage();
  await turn(2);
  await ready();
  await shot('rotated-section');
  await turn(13); // 15 x 12 degrees: Cape Town's cut now lies behind the centre.
  assert.notDeepEqual(await coreImage(),front,'a screen-space core stayed visible');
  await tapCentre();
  await selected('outer-core');
  await q('[data-earth-mode=surface]').click();
  await q('[data-earth-mode=interior]').click();
  await tapCentre();
  await selected('outer-core');
  await page.keyboard.press('Escape');
  await q('dialog.be-earth-stage').waitFor({state:'detached'});
  const back=await coreImage();
  await tapCentre();
  await selected('outer-core');
  await q('[data-earth-zoom=reset]').click();
  assert.notDeepEqual(await coreImage(),back,'reset button did not restore section');
  await tapCentre();
  await selected('inner-core');
  if (touch) {
    // Chromium touch input, never labelled a native Android run.
    const session=await page.context().newCDPSession(page);
    const {x,y}=await centre();
    const send=(type,...offsets)=>session.send('Input.dispatchTouchEvent',{
      type,touchPoints:offsets.map((dx,id)=>({x:x+dx,y,id})),
    });
    const before=await globe.screenshot();
    await send('touchStart',-24,24);
    await send('touchMove',-41,41);
    await send('touchEnd');
    await ready();
    assert.notDeepEqual(await globe.screenshot(),before,'pinch did not zoom');
    near(Number(await q('[data-earth-zoom-level]').getAttribute('data-earth-zoom-level')),41/24,.02);
    await selected('inner-core');
    await q('[data-earth-zoom=reset]').click();
    await ready();
    const reset=await globe.screenshot();
    await send('touchStart',-24,24);
    await send('touchMove',-45,45);
    await send('touchCancel');
    await ready();
    assert.deepEqual(await globe.screenshot(),reset,'cancelled pinch mutated the camera');
    await send('touchStart',0);
    await send('touchMove',-45);
    await send('touchEnd');
    await ready();
    assert.notDeepEqual(await globe.screenshot(),reset,'one-finger drag did not rotate');
    await selected('inner-core');
    await session.detach();
  }
  await q('[data-earth-zoom=reset]').click();
}

// Ordinary guest bookmarks are explicitly requested, not account history.
// Restore the anchor, the rotated view and the scale independently of a Guide.
async function viewRoundtrip(page,flat,shot) {
  const q=s=>page.locator(s);
  const level=()=>q('[data-earth-zoom-level]').getAttribute('data-earth-zoom-level');
  const canvas=q('[data-earth-canvas]');
  const pixels=async()=>{
    await canvas.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    return canvas.screenshot();
  };
  await q('[data-earth-landmark="8"]').click();
  assert.equal(await q('[data-earth-place]').inputValue(),'8');
  await q('[data-earth-sunlight]').check();
  await q('[data-earth-globe][data-earth-lit=true]').waitFor();
  if (flat) await q('[data-earth-night]').waitFor();
  else {
    assert.equal(await level(),'3');
    await canvas.press('ArrowRight');
  }
  await shot('caspian');
  await q('[data-earth-mode=interior]').click();
  await q('[data-earth-actual]').click();
  await q('[data-earth-layer=mantle]').click();
  const before=flat?null:await pixels();
  await q('[data-earth-bookmark]').click();
  await q('[data-earth-bookmarks="1"]').waitFor();
  await q('[data-earth-bookmark]').click();
  assert.equal(await q('[data-earth-recall]').count(),1);
  await page.reload();
  await q(flat?'[data-earth-globe=flat]':'[data-earth-globe=webgl2]').waitFor();
  await q('[data-earth-actual][aria-pressed=true]').waitFor();
  await q('[data-earth-layer=mantle][aria-pressed=true]').waitFor();
  assert.ok(await q('[data-earth-sunlight]').isChecked());
  if (before) {
    assert.equal(await level(),'3');
    assert.deepEqual(await pixels(),before,'tab lost the rotated view');
    await q('[data-earth-zoom=reset]').click();
  }
  await q('[data-earth-actual]').click();
  await q('[data-earth-sunlight]').uncheck();
  await q('[data-earth-mode=surface]').click();
  await q('[data-earth-place]').selectOption('0');
  await q('[data-earth-bookmarks="1"]').click();
  await q('[data-earth-recall]').click();
  await q('[data-earth-actual][aria-pressed=true]').waitFor();
  assert.ok(await q('[data-earth-sunlight]').isChecked());
  if (before) {
    assert.equal(await level(),'3');
    assert.deepEqual(await pixels(),before,'bookmark restored a different view');
    await q('[data-earth-zoom=reset]').click();
  }
  await q('[data-earth-forget]').click();
  await q('[data-earth-remove]').click();
  await q('[data-earth-bookmarks="0"]').waitFor();
  await q('[data-earth-actual]').click();
  await q('[data-earth-sunlight]').uncheck();
  await q('[data-earth-mode=surface]').click();
  assert.equal(await q('[data-earth-place]').inputValue(),'8');
  await q('[data-earth-place]').selectOption('0');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
}

async function run(browser, lang, width, flat=false) {
  const page = openHidden(await browser.newPage({viewport:{width,height:width===320?700:900},hasTouch:width===320,reducedMotion:'reduce'}));
  const failures = [];
  page.on('pageerror',x=>failures.push(x.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==root) failures.push(r.url());});
  const q = s=>page.locator(s);
  const attr = async (key)=>Number(await q('[data-earth-'+key+']').getAttribute('data-earth-'+key));
  async function shot(name) {
    if(process.env.BAGYT_EARTH_SHOTS) {
      await q('[data-earth]').evaluate(el=>{
        const dialog=el.querySelector('dialog[open]');
        if (dialog) dialog.scrollTop=0;
        else {
          el.scrollIntoView({block:'start',behavior:'instant'});
          const bar=document.querySelector('.v1-top');
          if (bar && getComputedStyle(bar).position==='sticky')
            scrollBy({top:Math.min(0,el.getBoundingClientRect().top-bar.getBoundingClientRect().bottom-6),behavior:'instant'});
        }
      });
      await page.screenshot({path:join(process.env.BAGYT_EARTH_SHOTS,`earth-${lang}-${width}-${name}.png`)});
    }
  }
  try {
    await page.goto(earth(lang));
    if(flat) await q('[data-earth-globe="flat"]').waitFor();
    else {
      await q('[data-earth-globe="webgl2"]').waitFor();
      const bounds = await q('[data-earth-canvas]').boundingBox();
      assert.ok(bounds && bounds.width>=200 && bounds.height>=180,JSON.stringify(bounds));
      await shot('surface');
    }
    await viewRoundtrip(page,flat,shot);
    await q('[data-earth-mode=motion]').click();
    // Independent geometric horizontal-plane integral: Astana, June ≈16 h 21 min;
    // December ≈7 h 39 min. Not apparent sunrise or the weather forecast.
    near(await attr('daylight'),16.35,0.04);
    await q('[data-earth-noon]').click();
    assert.equal(await q('[data-earth-hour]').inputValue(),'7');
    near(await attr('shadow'),.53,.01);
    await shot('noon');
    const a = flat?null:await q('[data-earth-canvas]').screenshot();
    await q('[data-earth-day="353.75"]').click();
    near(await attr('daylight'),7.65,0.04);
    if(a) assert.notDeepEqual(await q('[data-earth-canvas]').screenshot(),a);
    near(await attr('shadow'),3.65,.05);
    const altitude = await attr('elevation');
    await q('[data-earth-hour]').press('End');
    assert.ok(Math.abs((await attr('elevation'))-altitude)>10);
    assert.equal(await q('[data-earth-shadow]').getAttribute('data-earth-shadow'),'dark');
    near(await attr('daylight'),7.65,0.04);
    await q('[data-earth-tilt]').click();
    near(await attr('daylight'),12,0.001);
    await q('[data-earth-tilt]').click();
    await q('[data-earth-place]').selectOption('1'); // Cape Town, Southern Hemisphere.
    assert.ok((await attr('daylight'))>14);
    await page.reload();
    await q('[data-earth=motion]').waitFor();
    assert.equal(await q('[data-earth-place]').inputValue(),'1');
    assert.equal(await q('[data-earth-hour]').inputValue(),'23.5');
    assert.equal(await q('[data-earth-day="353.75"]').getAttribute('aria-pressed'),'true');
    near(await attr('daylight'),14.26,0.03);
    await q('[data-earth-depth]').click();
    await q('[data-earth-year]').press('Home');
    assert.equal(await q('[data-earth-year]').inputValue(),'1');
    const customDay = await attr('daylight');
    await q('[data-earth-depth]').click();
    if(!flat) await shot('motion');
    await q('[data-earth-mode=interior]').click();
    await q('[data-earth-layer=outer-core]').click();
    assert.equal(await q('[data-earth-layer=outer-core]').getAttribute('aria-pressed'),'true');
    if(!flat) {
      await shot('interior');
      await exploreSection(page,shot,width===320);
    } else {
      await q('[data-earth-profile=interior] button').last().click();
      await q('[data-earth-layer=inner-core][aria-pressed=true]').waitFor();
    }
    await q('[data-earth-mode=atmosphere]').click();
    await q('[data-earth-ozone]').click();
    await q('[data-earth-layer=stratosphere][aria-pressed=true]').waitFor();
    assert.equal(await q('[data-earth-altitude]').inputValue(),'25');
    near(await attr('pressure'),25.49,.02);
    if(!flat) await shot('ozone');
    await q('[data-earth-altitude]').press('Home');
    near(await attr('pressure'),1013.25,0.1);
    await q('[data-earth-altitude]').press('End');
    near(await attr('pressure'),0.010525,0.0001);
    await q('[data-earth-lower-edge]').waitFor();
    if (!flat) {
      const canvas=q('[data-earth-canvas]');
      // Sample a ray well inside each graphic band. A tap above the model
      // boundary must never result in a fictitious high-altitude reading.
      const tap=async band=>{
        await canvas.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
        const box=await canvas.boundingBox();
        const radius=.303*Math.min(box.width,box.height);
        const x=box.x+box.width/2+radius*(1+band/10), y=box.y+box.height/2;
        if (width===320) await page.touchscreen.tap(x,y);
        else await page.mouse.click(x,y);
      };
      await canvas.press('ArrowRight');
      await tap(1.4);
      await q('[data-earth-layer=stratosphere][aria-pressed=true]').waitFor({timeout:3000});
      const altitude=Number(await q('[data-earth-altitude]').inputValue());
      assert.ok(altitude>=20 && altitude<=34,'ozone ring selected '+altitude);
      const pressure=await attr('pressure');
      await canvas.press('ArrowRight');
      near(await attr('pressure'),pressure,1e-7);
      await tap(3.5);
      await q('[data-earth-lower-edge]').waitFor({timeout:3000});
      near(await attr('pressure'),.010525,.0001);
      await tap(4.5);
      await q('[data-earth-layer=exosphere][aria-pressed=true]').waitFor({timeout:3000});
    }
    await q('[data-earth-layer=exosphere]').click();
    assert.equal(await q('[data-earth-pressure]').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    if(!flat) {
      await q('[data-earth-mode=surface]').click();
      await q('[data-earth-canvas]').evaluate(el=>{
        const ext=el.getContext('webgl2').getExtension('WEBGL_lose_context');
        if(!ext) throw Error('test renderer has no context loss extension');
        window.restoreEarth=()=>ext.restoreContext();
        ext.loseContext();
      });
      await q('[data-earth-globe="flat"]').waitFor();
      await page.evaluate(()=>window.restoreEarth());
      await q('[data-earth-globe="webgl2"]').waitFor();
      await page.evaluate(()=>navigator.serviceWorker.ready);
      await page.context().setOffline(true);
      await page.reload();
      await q('[data-earth-globe="webgl2"]').waitFor();
      await q('[data-earth-mode=motion]').click();
      assert.equal(await q('[data-earth-place]').inputValue(),'1');
      near(await attr('daylight'),customDay,0.0001);
      await q('[data-earth-depth]').click();
      assert.equal(await q('[data-earth-year]').inputValue(),'1');
      await page.context().setOffline(false);
      await page.goto(root+'/?lang='+lang+'&topic=profession%3Aspace-weather#atlas');
      await q('[data-weather-result=mixed]').waitFor();
      await q('[data-weather-hour="12"][data-weather-station=valley]').click();
      assert.match(await q('[data-weather-result=valley]').innerText(),/−3 гПа/);
      await q('[data-weather-hour="9"][data-weather-station=ridge]').click();
      await q('[data-weather-result=mixed]').waitFor();
      await q('[data-weather-hour="12"][data-weather-station=ridge]').click();
      assert.match(await q('[data-weather-result=ridge]').innerText(),/\+1 гПа/);
      await q('[data-weather-explore]').click();
      await q('[data-earth=atmosphere]').waitFor();
      // The Atlas and a specifically seeded Site link have distinct working
      // comparisons. Reloading a link is not the same as arriving again.
      await q('[data-earth-mode=motion]').click();
      await q('[data-evidence-predict=parallel]').click();
      const site=root+'/?lang='+lang+'&topic=concept%3Aspace-seasons&earth=v1%3A-33.92%3A18.42%3A353.75%3A12%3A0#atlas';
      await page.goto(site);
      await q('[data-evidence-predict=diverge]').click();
      await page.reload();
      await q('[data-evidence-forecast=diverge]').waitFor();
      await q('[data-earth-mode=interior]').click();
      await q('[data-earth-mode=motion]').click();
      await q('[data-evidence-forecast=diverge]').waitFor();
      await page.goto(earth(lang));
      await q('[data-earth-mode=motion]').click();
      await q('[data-evidence-forecast=parallel]').waitFor();
      await page.goto(site);
      await q('[data-evidence-predict=parallel]').waitFor();
      assert.equal(await q('[data-evidence-forecast]').count(),0);
      assert.equal(await q('[data-earth-place]').inputValue(),'1');
      near(await attr('daylight'),12,1e-7);
      await page.reload();
      await q('[data-evidence-predict=diverge]').waitFor();
    }
    assert.deepEqual(failures,[]);
  } finally { await page.close(); }
}
// --vertical previews both production entries, never a development server.
// Only the native IPC boundary is synthetic. This is *not* a Tauri launch.
async function vertical(browser) {
  const {preview} = await import('vite');
  const {app} = require('../apps/desktop/src-tauri/tauri.conf.json');
  for (const platform of ['web','desktop']) {
    const web = platform==='web';
    const outDir = (web?process.env.BAGYT_WEB_DIST:process.env.BAGYT_DOCK_DIST)||'dist';
    const server = await preview({
      configFile:false,root:join(__dirname,'..','apps',platform),build:{outDir},
      preview:{host:'127.0.0.1',port:0,headers:web?{}:{'Content-Security-Policy':app.security.csp}},
    });
    try {
      const origin = 'http://127.0.0.1:'+server.httpServer.address().port;
      await journey(browser,origin,platform,'ru',web?1366:1280);
      await journey(browser,origin,platform,'kk',web?320:1000);
    } finally { await server.close(); }
  }
}

async function journey(browser,origin,platform,lang,width) {
  const web = platform==='web', kk = lang==='kk';
  const context = await browser.newContext({
    viewport:{width,height:width===320?700:850},hasTouch:width===320,reducedMotion:'reduce',
  });
  const errors = [], rows = new Map();
  const page = openHidden(await context.newPage());
  page.setDefaultTimeout(10000);
  const outside = url=>/^https?:/.test(url)&&new URL(url).origin!==origin;
  context.on('request',r=>{
    if (outside(r.url())||r.url().startsWith(origin+'/v1/')) errors.push(r.url());
  });
  await context.route(url=>outside(url.href),route=>route.abort());
  page.on('pageerror',e=>errors.push(e.message));
  await page.exposeFunction('reportCsp',directive=>errors.push('CSP: '+directive));
  await page.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>window.reportCsp(e.violatedDirective)));
  if (!web) {
    // Empty on first visit; preserve actual encoded revisions across reload, not test fixtures.
    await page.exposeFunction('guestIpc',(command,args)=>{
      if (command==='project_list') {
        assert.equal(args.includeTrash,true);
        return Array.from(rows,([slot,versions])=>{
          const [token,document] = versions.at(-1);
          return [slot,JSON.parse(document).title,...token,false];
        });
      }
      const history = rows.get(args.slot)??[];
      if (command==='project_read') return (args.revision==null?history.at(-1):history[args.revision-1])??null;
      assert.equal(command,'project_write');
      assert.deepEqual(args.expected,history.at(-1)?.[0]??null);
      const token = [history.length+1,require('node:crypto').randomUUID()];
      rows.set(args.slot,[...history,[token,args.document]]);
      return token;
    });
    await page.addInitScript(()=>{ window.__TAURI_INTERNALS__={invoke:(...args)=>window.guestIpc(...args)}; });
  }
  const q = s=>page.locator(s);
  const go = id=>q('.v1-nav [data-section='+id+']').click();
  const topic = id=>q('[data-atlas-node="'+id+'"]');
  const place = q('[data-earth-place]');
  const daylight = ()=>number(q('[data-earth-daylight]'),'data-earth-daylight');
  async function number(node,key) {
    const value = await node.getAttribute(key);
    assert.ok(value?.trim()&&Number.isFinite(+value),key+'='+value);
    return +value;
  }
  async function check(name,selector) {
    await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
    const node = q(selector);
    await node.waitFor();
    await node.evaluate(el=>{
      el.scrollIntoView({block:'start',behavior:'instant'});
      // Keep section titles below the sticky shell without altering app styles.
      const bar = document.querySelector('.v1-top');
      if (getComputedStyle(bar).position==='sticky')
        scrollBy({top:Math.min(0,el.getBoundingClientRect().top-bar.getBoundingClientRect().bottom-6),behavior:'instant'});
    });
    const overflow = await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=0,name+' overflow: '+overflow);
    assert.deepEqual(errors,[]);
    if (process.env.BAGYT_EARTH_SHOTS) await page.screenshot({animations:'disabled',
      path:join(process.env.BAGYT_EARTH_SHOTS,['b',platform,lang,width,name].join('-')+'.png')});
  }
  const contrast = kk!==web;
  const counter = contrast?'contrast':'control', alternate = contrast?'control':'contrast';
  const prediction = web?'parallel':'diverge', other = web?'diverge':'parallel';
  async function evidencePair(forecast,branch) {
    await q('[data-evidence-forecast='+forecast+']').waitFor();
    await q('[data-evidence-result='+branch+']').waitFor();
    const pair = await q('[data-evidence-row]').evaluateAll(rows=>rows.map(row=>({...row.dataset})));
    assert.equal(pair.length,2);
    return pair;
  }
  const pressure = ()=>number(q('[data-earth-pressure]'),'data-earth-pressure');
  async function endpoint(mode,second) {
    await q('[data-earth='+mode+']').waitFor();
    if (mode==='motion') {
      assert.equal(await place.inputValue(),second&&contrast?'1':'0');
      near(await daylight(),!second?7.65444:contrast?14.26:12,0.03);
    } else if (mode==='atmosphere') {
      assert.equal(await q('[data-earth-altitude]').inputValue(),!second?'10':contrast?'35':'8');
      if (!second) {
        near(await pressure(),264.99,0.03);
        assert.match(await q('[data-earth-pressure]').innerText(),/[−-]49[,.]9\s*°C/);
      }
    } else await q('[data-earth-layer=outer-core][aria-pressed=true]').waitFor();
  }
  async function compare(mode) {
    const air = mode==='atmosphere';
    await q('[data-earth-evidence='+mode+']').waitFor();
    const run = q('[data-evidence-run]');
    assert.ok(await run.isDisabled());
    await q('[data-evidence-predict='+prediction+']').click();
    await q('[data-evidence-forecast='+prediction+']').waitFor();
    assert.equal(await q('[data-evidence-predict]:enabled').count(),0);
    await run.click();
    await q('[data-evidence-row=first]').waitFor();
    assert.equal(await q('[data-evidence-result],[data-evidence-continue]:enabled').count(),0);
    await endpoint(mode,false);
    await q('[data-evidence-counter='+counter+']').click();
    await q('[data-evidence-result='+counter+']').waitFor();
    await endpoint(mode,true);
    // Independent reference: count lit surface normals once per second;
    // air: geometric heights in U.S. Standard Atmosphere 1976, Part 4, table I.
    const reference = air ? [[-17.47,-49.898],contrast?[-56.5,-36.637]:[2,-36.93]]
      : [[16.34556,7.65444],contrast?[9.74,14.26]:[12,12]];
    for (const [i,[before,after]] of reference.entries()) {
      const row = q('[data-evidence-row='+(i?'second':'first')+']');
      near(await number(row,'data-before'),before,0.03);
      near(await number(row,'data-after'),after,0.03);
      near(await number(row,'data-delta'),after-before,0.05);
      if (air) {
        const pAfter = await number(row,'data-p-after');
        assert.ok(pAfter>0 && pAfter<await number(row,'data-p-before'));
        near(pAfter,i?await pressure():264.99,0.03);
      }
    }
    const verdict = q('[data-evidence-result] strong');
    if (contrast) assert.match(await verdict.innerText(),web?/пересмотр|қайта қара/i:/согласуется|сәйкес/i);
    else assert.equal(await verdict.count(),0,'a control alone does not select a forecast');
    const references = q('[data-earth-evidence] details a');
    assert.equal(await references.count(),2);
    for (const href of await references.evaluateAll(items=>items.map(a=>a.href)))
      assert.match(href,/^https:\/\/[a-z]+\.(?:weather|nasa|noaa)\.gov\//);
    await q('[data-evidence-outside]').waitFor();
    const limit = await q('[data-evidence-limit]').innerText();
    assert.match(limit,air?/погод|ауа рай|болжам|прогноз/i:/температур|погод|ауа рай|жылу|климат/i);
    await check(mode,'[data-earth-evidence='+mode+']');
    await q('[data-evidence-replay=first]').click();
    await endpoint(mode,false);
    await q('[data-evidence-replay=second]').click();
    await endpoint(mode,true);
    await q('[data-evidence-forecast='+prediction+']').waitFor();
  }
  async function investigate(role) {
    if (role==='weather') {
      const mixed = q('[data-weather-result=mixed]');
      assert.match(await mixed.innerText(),/−114 гПа/);
      assert.match(await mixed.locator('[data-role-limit]').innerText(),/высота|биіктік/i);
      await q('[data-weather-hour="12"][data-weather-station=valley]').click();
      assert.match(await q('[data-weather-result=valley]').innerText(),/−3 гПа/);
      await q('[data-weather-hour="9"][data-weather-station=ridge]').click();
      assert.match(await mixed.innerText(),/\+112 гПа/);
      await q('[data-weather-hour="12"][data-weather-station=ridge]').click();
      assert.match(await q('[data-weather-result=ridge]').innerText(),/\+1 гПа/);
      assert.match(await q('[data-role-limit]').innerText(),/дождь|жаңбыр/i);
      await page.reload();
      await q('[data-weather-result=ridge]').waitFor();
    } else if (role==='sensing') {
      const initial = await q('[data-water-result=uncertain]').innerText();
      assert.match(initial,/300/); assert.match(initial,/700/);
      const cells = q('[data-water-cell]');
      assert.equal(await cells.count(),4);
      // July's lower bound must exceed, not equal, June's measured 500 m².
      for (const i of [2,0]) await cells.nth(i).click();
      assert.match(await q('[data-water-result=uncertain]').innerText(),/500–700/);
      await cells.nth(1).click();
      assert.match(await q('[data-water-result=increase]').innerText(),/600–700/);
      await cells.nth(1).click();
      assert.match(await q('[data-water-result=uncertain]').innerText(),/500–700/);
      for (const i of [3,1]) await cells.nth(i).click();
      assert.match(await q('[data-water-result=increase]').innerText(),/600/);
      assert.match(await q('[data-role-limit]').innerText(),/глубин|терең/i);
      const bands=q('[data-water-bands]');
      await bands.locator(':scope > summary').click();
      const output=q('[data-band-output]');
      assert.match(await output.innerText(),/8 %.*8 %/);
      assert.equal(await bands.locator('[data-cell="?"]').count(),4,'field data invented optical measurements');
      await q('[data-band-view=infrared]').click();
      assert.match(await output.innerText(),/2 %.*15 %/);
      await q('[data-band-view=difference]').click();
      assert.match(await output.innerText(),/= 6 .* = -7 /);
      await q('[data-band-cell="3"]').click();
      assert.match(await output.innerText(),/= 6 .* = -6 /);
      await q('[data-band-include]').check();
      await check('bands','[data-water-bands]');
      await page.reload();
      await q('[data-water-result=increase]').waitFor();
      await bands.locator(':scope > summary').click();
      assert.ok(await q('[data-band-include]').isChecked());
      assert.match(await output.innerText(),/= 6 .* = -6 /);
      await bands.locator(':scope > summary').click();
    } else {
      const prediction = q('[data-core-depth]');
      await prediction.press('Home');
      assert.equal(await prediction.inputValue(),'1');
      await q('[data-core-check]').click();
      assert.ok(await prediction.isDisabled());
      assert.match(await q('[data-core-result=checked]').innerText(),/5\s*м.*4\s*м/);
      await page.reload();
      await q('[data-core-result=checked]').waitFor();
      assert.equal(await prediction.inputValue(),'1');
      await q('[data-role-limit]').waitFor();
    }
    await check(role,'[data-earth-role='+role+']');
    await q('[data-role-explore="action:space-'+role+'"]').click();
    await topic('action:space-'+role).waitFor();
    await q('[data-earth-finding="profession:space-'+role+'"] summary').click();
    await q('[data-earth-finding] p').waitFor();
    if (web && role==='sensing') {
      const observation=await q('[data-earth-finding] p').innerText();
      await page.reload();
      await q('[data-earth-finding="profession:space-'+role+'"] summary').click();
      assert.equal(await q('[data-earth-finding] p').innerText(),observation);
    }
    await q('.va-outside p').waitFor();
    assert.equal(await q('[data-probe]:visible,[data-guide-mode]').count(),0);
    if (role==='geologist') {
      await q('[data-earth=interior]').waitFor();
      await q('[data-earth-layer=outer-core]').click();
      await endpoint('interior',true);
      if (!web) {
        // Opening a media element used to stall native Arch WebKit when the
        // system audio sink was missing, even though this clip has no audio.
        await q('[data-earth-media] > summary').click();
        const source = q('[data-earth-media-source]');
        await source.waitFor();
        assert.match(await source.innerText(),/https:\/\/www\.usgs\.gov\/media\/videos\/shadow-zone/);
        assert.equal(await q('[data-earth-media] video').count(),0);
        await q('[data-earth-station="120"]').click();
        await q('[data-earth-station="120"][aria-pressed=true]').waitFor();
        await q('[data-earth-media] > summary').click();
      }
      await check('interior','[data-earth=interior]');
      return 'interior';
    }
    if (role==='sensing') {
      await q('[data-earth=surface]').waitFor();
      await place.selectOption('1');
      await q('[data-earth-motion]').click();
      near(await daylight(),9.74,0.03);
      if (!web) {
        const media=q('[data-earth-media=motion]');
        await media.locator(':scope > summary').click();
        const image=media.locator('img');
        await image.waitFor();
        assert.ok(await image.evaluate(async el=>{await el.decode();return el.naturalWidth>0;}));
        assert.equal(await media.locator('video').count(),0);
        await check('season-still','[data-earth-media=motion]');
        await media.locator(':scope > summary').click();
      }
      await place.selectOption('3');
      near(await daylight(),24,0.001);
      await q('[data-earth-day="353.75"]').click();
      near(await daylight(),0,0.001);
      await q('[data-earth-tilt]').click();
      near(await daylight(),12,0.001);
    }
    const mode = role==='sensing'?'motion':'atmosphere';
    await compare(mode);
    return mode;
  }
  const projects = new Map();
  const stop = i=>q('[data-guide-stop="'+i+'"]');
  const field = l=>q('[data-guide-text='+l+']');
  async function scripts() {
    const stops = [];
    for (const i of [0,1]) {
      await stop(i).click();
      const copy = {ru:await field('ru').inputValue(),kk:await field('kk').inputValue()};
      assert.notEqual(copy.ru,copy.kk,'identical translations');
      assert.match(copy.kk,/[әғқңөұүһі]/i);
      stops.push(copy);
    }
    await stop(0).click();
    return stops;
  }
  async function capture(role,mode) {
    if (!web) assert.equal(rows.size,projects.size,'implicit project');
    const pair = mode==='interior'?null:await evidencePair(prediction,counter);
    const note = await q('[data-earth-finding] p').innerText();
    const caveat = mode==='interior'?null:await q('[data-evidence-limit]').innerText();
    await q(mode==='interior'?'[data-earth-capture]':'[data-evidence-continue]').click();
    await q('[data-earth-source]').waitFor();
    assert.equal(await q('[data-field-work=charyn],aside.tool-field:not([data-earth-source])').count(),0);
    await q('[data-v1-pin-project][aria-pressed=false]:enabled').waitFor();
    const copy = await scripts();
    assert.equal(copy[1][lang],note,'the role handoff changed the measured result');
    if (caveat) assert.ok(copy[0][lang].includes(caveat),'lost limitation on the claim');
    for (const l of ['ru','kk']) {
      const [observation,finding] = copy.map(pair=>pair[l]);
      assert.ok(observation.length<=800,'long observation risks downstream truncation');
      if (mode==='interior') {
        assert.match(observation,/2\s?900.*5\s?150/);
        assert.match(observation,/жидк|сұйық/i);
        assert.match(finding,/5\s*м/);
      } else if (mode==='motion') {
        assert.match(observation,/Астана/);
        assert.match(observation,contrast?/Кейптаун/:/12/);
        assert.match(finding,/600/);
        assert.match(finding,/№6 = 6 .*№4 = -6 /);
      } else {
        assert.match(observation,/10/);
        assert.match(observation,contrast?/35/:/8/);
        assert.match(finding,/\+1/);
      }
    }
    if (mode==='motion') await check('guide','[data-earth-source]');
    // The handoff is editable work, not a generated answer shown in a modal.
    copy[0][lang] += kk?' Менің байқағаным.':' Моё наблюдение.';
    await field(lang).fill(copy[0][lang]);
    await q('[data-guide-save]').click();
    await q('[data-save=saved]').waitFor();
    await q('[data-v1-pin-project][aria-pressed=false]').click();
    await q('[data-v1-pin-project][aria-pressed=true]').waitFor();
    await go('projects');
    const buttons = q('[data-project-slot]');
    await buttons.nth(projects.size).waitFor();
    const fresh = (await buttons.evaluateAll(items=>items.map(b=>b.dataset.projectSlot))).filter(id=>!projects.has(id));
    assert.equal(fresh.length,1,'exactly one new project');
    projects.set(fresh[0],{mode,copy,pair});
    console.log(platform,lang,role,mode,mode==='interior'?'observation':counter,'edited + saved + pinned');
  }
  try {
    const direct = web&&kk;
    await page.goto(origin+(direct?'/?lang=kk&source=charyn&topic=profession%3Aspace-weather#atlas':'/'));
    if (kk&&!web) {
      await q('.v1-top button').filter({hasText:/Настройки/}).click();
      await q('.web-settings select').selectOption('kk');
    }
    await q('.v1-shell[data-platform='+platform+'][lang='+lang+']').waitFor();
    for (const role of ['weather','sensing','geologist']) {
      const id = 'profession:space-'+role;
      if (!(direct && role==='weather')) {
        await go('home');
        await q('[data-home-interest="interest:space"]').click();
        await topic('interest:space').waitFor();
        await q('[data-atlas-link="'+id+'"]').click();
      }
      await topic(id).waitFor();
      if (web) assert.equal(new URL(page.url()).searchParams.get('topic'),id);
      await capture(role,await investigate(role));
    }
    // Make the separate Atlas experiment disagree with the pinned Guide, using
    // only real controls. Reload must restore both independently without seeding.
    await go('home');
    await q('[data-home-interest="interest:space"]').click();
    await q('[data-atlas-link="phenomenon:space-earth"]').click();
    await q('[data-earth-mode=motion]').click();
    await q('[data-evidence-reset]').click();
    await q('[data-evidence-predict='+other+']').click();
    await q('[data-evidence-run]').click();
    await q('[data-evidence-counter='+alternate+']').click();
    const localPair = await evidencePair(other,alternate);
    const localHours = await daylight(), localSite = await place.inputValue();
    await go('path');
    await q('[data-v1-path-project]').nth(2).waitFor();
    if (web) {
      await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
      await context.setOffline(true);
    }
    const restored = await page.reload();
    if (web) {
      assert.ok(restored?.fromServiceWorker(),'not offline cache');
      assert.equal(await page.evaluate(()=>navigator.onLine),false);
    }
    await q('[data-v1-path-project]').nth(2).waitFor();
    await check('path','[data-v1-path]');
    for (const [slot,{mode,copy,pair}] of projects) {
      await go('path');
      await q('[data-v1-path-project="'+slot+'"]').click();
      assert.deepEqual(await scripts(),copy,'saved findings or local edits changed');
      await q('[data-earth-reopen]').click();
      await topic('phenomenon:space-earth').waitFor();
      if (mode==='motion') {
        await page.reload();
        await q('[data-earth-replay]').waitFor();
        assert.equal(await q('[data-earth-bookmark],[data-earth-recall]').count(),0,'a Guide must not open the local bookmark shelf');
      }
      await endpoint(mode,true);
      if (pair) {
        assert.deepEqual(await evidencePair(prediction,counter),pair,'unrelated live evidence replaced saved evidence');
        await q('[data-evidence-reset]').click();
        await q('[data-evidence-predict=parallel]').waitFor();
        assert.equal(await q('[data-evidence-row]').count(),0);
      }
      // Looking at a new model state is not an edit to the saved observation.
      await q('[data-earth-mode=surface]').click();
      await place.selectOption('2');
      await q('[data-earth-replay] button').click();
      assert.deepEqual(await scripts(),copy);
      await q('[data-earth-reopen]').click();
      await endpoint(mode,true);
      if (pair) assert.deepEqual(await evidencePair(prediction,counter),pair,'reset mutated saved experiment');
    }
    // Return via a school subject, without relying on a previous project's view.
    for (const id of ['concept:space-strata','subject:nature','concept:space-seasons','phenomenon:space-earth']) {
      await q('[data-atlas-link="'+id+'"]').click();
      await topic(id).waitFor();
      assert.equal(await q('[data-earth-replay],[data-earth-finding]').count(),0);
      if (id.endsWith('strata')) await q('[data-earth=interior]').waitFor();
      if (id.endsWith('seasons')) {
        near(await daylight(),16.34556,0.03);
        assert.deepEqual(await evidencePair(other,alternate),localPair,'project replay overwrote the separate Atlas draft');
      }
    }
    await q('[data-earth=motion]').waitFor();
    assert.equal(await place.inputValue(),localSite);
    near(await daylight(),localHours,0.0001);
    assert.deepEqual(await evidencePair(other,alternate),localPair);
    await q('[data-role-paths]').waitFor();
    assert.equal(await q('[data-role-paths] [data-atlas-link]').count(),3);
    if (!web) assert.equal(rows.size,projects.size);
    await charynWorkingView(page,lang,web);
    assert.deepEqual(errors,[]);
    console.log(platform,lang,width,'restored 3 projects + model state',web?'via offline SW':'via synthetic IPC (frontend only)');
  } catch (error) {
    console.error({platform,lang,width,url:page.url(),errors});
    throw error;
  } finally { await context.close(); }
}

// A working source selection is a tab preference; an explicitly created
// Guide is a distinct saved project. Replaying one must not edit the other.
async function charynWorkingView(page,lang,web) {
  const q=s=>page.locator(s);
  const title=lang==='ru'?'Чарын: почему даты разные?':'Шарын: жылдар неге әртүрлі?';
  const find=async()=>{
    await q('.v1-find').click();
    await q('dialog[open] [role=searchbox]').fill(title);
    await q('dialog [data-match]').filter({hasText:title}).first().click();
    await q('[data-charyn-history]').waitFor();
  };
  const unesco=q('[data-charyn-source=unesco]');
  const selected=async()=>{
    await q('[data-charyn-question=reserve][aria-pressed=true]').waitFor();
    assert.equal(await unesco.getAttribute('aria-pressed'),'true');
    assert.match(await q('[data-charyn-verdict=supported]').innerText(),/2018/);
  };
  await find();
  await q('[data-charyn-question=reserve]').click();
  await unesco.click();
  await selected();
  await page.reload();
  await selected();
  await q('[data-charyn-role=curator]').click();
  await q('[data-reading-detail=image]').check();
  await q('.v1-nav [data-section=projects]').click();
  await q('[data-project-slot]').first().waitFor();
  await find();
  assert.ok(await q('[data-reading-detail=image]').isChecked());
  await q('[data-charyn-role=historian]').click();
  await selected();
  await q('[data-charyn-guide]').click();
  await q('[data-save=saved]').waitFor();
  await q('[data-charyn-reopen]').click();
  await q('[data-charyn-replay]').waitFor();
  await unesco.click();
  await q('[data-charyn-verdict=unsupported]').waitFor();
  await page.reload();
  await q('[data-charyn-replay]').waitFor();
  await selected();
  await q('[data-charyn-replay] button').click();
  await q('[data-charyn-reopen]').waitFor();
  await find();
  assert.equal(await q('[data-charyn-replay]').count(),0);
  await selected();
  if (web) {
    await page.context().setOffline(false);
    const url=page.url();
    await page.goto(new URL('/',url).href);
    await page.goto(url);
    await q('[data-charyn-question=park][aria-pressed=true]').waitFor();
    assert.equal(await unesco.getAttribute('aria-pressed'),'false','fresh public link inherited an older working view');
  }
  console.log(lang,'Charyn: tab reload, detour, separate Guide replay and source selection');
}

(async()=>{
  const options = {executablePath:process.env.BAGYT_BROWSER || undefined};
  const globe = await chromium.launch({...options,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    if (process.argv.includes('--vertical')) return await vertical(globe);
    await run(globe,'ru',1366); await run(globe,'kk',320);
  }
  finally { await globe.close(); }
  const flat = await chromium.launch({...options,args:['--disable-webgl']});
  try { await run(flat,'ru',320,true); } finally { await flat.close(); }
  console.log('Earth production: RU 1366, KK 320 WebGL2 (software), offline; RU 320 no-WebGL fallback');
})().catch(error=>{console.error(error);process.exitCode=1;});
