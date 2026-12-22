// Production Site → Web (node scripts/launch.mjs demo --no-open).
// BAGYT_DEMO_SITE_URL=http://127.0.0.1:4180 BAGYT_URL=http://127.0.0.1:4179 node tests/flagship-browser.cjs
// BAGYT_FLAGSHIP_SHOTS=<directory> for evidence; --layouts sweeps five widths.
// New synthetic guest profiles only. A touch viewport in Chromium is not Android.
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {join} = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const shots = process.env.BAGYT_FLAGSHIP_SHOTS;

function loopback(address) {
  const url = new URL(address);
  assert.equal(url.protocol,'http:');
  assert.equal(url.hostname,'127.0.0.1');
  assert.equal(url.username+url.password+url.pathname+url.search+url.hash,'/');
  return url.origin;
}
const site = loopback(process.env.BAGYT_DEMO_SITE_URL || 'http://127.0.0.1:4180');
const web = loopback(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert.notEqual(site,web);

// Inspect bytes committed by the application. No fixture writes or fake IPC.
async function guest(page) {
  return page.evaluate(async () => {
    const done = request => new Promise((resolve,reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const request = indexedDB.open('bagyt:guest');
    request.onupgradeneeded = () => request.transaction.abort();
    const db = await done(request);
    try {
      const tx = db.transaction(['heads','snapshots'],'readonly');
      const heads = tx.objectStore('heads');
      const slots = await done(heads.getAllKeys());
      return await Promise.all(slots.map(async slot => {
        const {revision} = await done(heads.get(slot));
        const text = await done(tx.objectStore('snapshots').get([slot,revision]));
        return {slot,revision,text};
      }));
    } finally { db.close(); }
  });
}

// Input to the second animation-frame callback brackets a paint opportunity.
// Not device FPS, compositor timing, or an acceptance-budget benchmark.
async function turnCamera(page,scene) {
  const probe = await scene.evaluateHandle(canvas=>{
    const samples = [];
    const onKey = ()=>{
      const start = performance.now();
      requestAnimationFrame(()=>requestAnimationFrame(()=>samples.push(performance.now()-start)));
    };
    canvas.addEventListener('keydown',onKey,true);
    return {samples,stop:()=>canvas.removeEventListener('keydown',onKey,true)};
  });
  try {
    for (let n=1;n<=12;n++) {
      await scene.press('ArrowRight');
      await page.waitForFunction(({probe,n})=>probe.samples.length===n,{probe,n});
    }
    const times = await probe.evaluate(p=>p.samples.sort((a,b)=>a-b));
    assert(times.every(t=>t>0));
    console.log('Chromium Solar keydown → 2nd rAF, n=12 median/max ms',((times[5]+times[6])/2).toFixed(1),times[11].toFixed(1));
  } finally {
    await probe.evaluate(p=>p.stop());
    await probe.dispose();
  }
}

async function review(browser,lang,width,flat) {
  const touch = width < 600;
  const initial = {width,height:touch?640:850};
  const ctx = await browser.newContext({viewport:initial,hasTouch:touch,reducedMotion:'reduce'});
  ctx.setDefaultTimeout(10000);
  const failures = [], links = [], films = [];
  const outside = url => !['blob:','data:'].includes(url.protocol) && ![site,web].includes(url.origin);
  await ctx.route(outside,route=>route.abort());
  ctx.on('request',req=>{
    const url = new URL(req.url());
    if (outside(url) || req.method()!=='GET'&&url.pathname!=='/__bagyt/ai/status') failures.push('unexpected request '+req.method()+' '+url.href);
    if (/\.(webm|mp4)$/i.test(url.pathname)) films.push(url.pathname);
  });
  ctx.on('page',p=>{
    p.on('pageerror',e=>failures.push(e.message));
    p.on('framenavigated',frame=>{if (frame===p.mainFrame()) links.push(frame.url());});
  });
  let page = openHidden(await ctx.newPage());
  const q = s=>page.locator(s);
  const hit = async s => {
    const target = q(s);
    await target.waitFor();
    if (!touch) return target.click();
    await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await target.tap();
  };
  const nav = section=>hit(section==='path'?'#v1-more-dialog [data-section=path]':'.v1-nav [data-section='+section+']:not(#v1-more-dialog *)');
  const tab = key=>hit('[data-flagship-tab='+key+']');
  const nextFrame = ()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  async function screen(name,selector) {
    const el = q(selector);
    await el.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const sweep = process.argv.includes('--layouts') && ['site','hub','solar','moon','math','media','lab'].includes(name);
    const sizes = sweep?[320,390,768,1366,1920].filter(n=>n!==width):[];
    for (const size of [...sizes,page.viewportSize().width]) {
      if (sweep) await page.setViewportSize(size===width?initial:{width:size,height:size<600?740:900});
      await nextFrame();
      const issues = await page.evaluate(()=>{
        const problems = [];
        if (document.documentElement.scrollWidth>innerWidth) problems.push('page overflow');
        for (const button of document.querySelectorAll('[data-space-flagship] button')) {
          if (!button.getClientRects().length) continue;
          if (button.scrollWidth>button.clientWidth+2) problems.push('clipped button: '+button.textContent.trim().slice(0,36));
        }
        return problems;
      });
      for (const issue of issues) failures.push(name+' '+size+' '+issue);
      if (shots) {
        await el.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
        await page.screenshot({path:join(shots,[lang,size,name].join('-')+'.png')});
      }
    }
  }
  const bundle = async () => {
    const src = await q('script[type=module][src]').first().getAttribute('src');
    assert.match(src,/\/assets\/[^/]+-[\w-]+\.js$/,'expected production assets');
    return src;
  };
  try {
    await page.goto(site+'/?lang='+lang+'&probe=private-synthetic');
    const cta = '[data-site-story=flagship] a';
    await screen('site',cta);
    const url = new URL(await q(cta).getAttribute('href'),site);
    assert.equal(url.origin,web);
    assert.equal(await q(cta).getAttribute('referrerpolicy'),'no-referrer');
    assert.equal(url.hash,'#atlas');
    assert.deepEqual([...url.searchParams],[['lang',lang],['topic','interest:space']]);
    const siteAsset = await bundle();
    await hit(cta);
    await q('.v1-shell[data-platform=web][lang='+lang+'] [data-space-flagship]').waitFor();
    assert((await q('.v1-nav [data-section]:visible').count())>=4);
    assert.equal(await q('[data-flagship-tab]').count(),5);
    await q('[data-space-flagship] figure a').click({trial:true});
    await screen('hub','[data-flagship-earth]');
    console.log(lang,width,'Site → Web',siteAsset,await bundle());

    await hit('[data-flagship-earth]');
    await q(flat?'[data-earth-globe=flat]':'[data-earth-globe=webgl2]').waitFor();
    await hit('[data-earth-mode=motion]');
    await hit('[data-earth-day="353.75"]');
    const hours = Number(await q('[data-earth-daylight]').getAttribute('data-earth-daylight'));
    assert(Math.abs(hours-7.65)<.04,'Astana in December');
    await q('[data-earth-hour]').press('End');
    await hit('[data-earth-noon]');
    const length = Number(await q('[data-earth-shadow]').getAttribute('data-earth-shadow'));
    assert(Math.abs(length-3.63)<.06,'expected a ~3.63 m shadow at model noon');
    await screen('noon','[data-earth-shadow]');
    await hit('[data-earth-capture]');
    await q('[data-earth-reopen]:enabled').waitFor();
    const previous = await guest(page);
    assert.equal(previous.length,1);
    await hit('[data-earth-reopen]');
    await q('[data-earth-replay]').waitFor();
    await hit('[data-space-home]');
    await tab('solar');
    const system = q('[data-bs-solar]');
    const scene = system.locator('canvas');
    await scene.waitFor();
    const planets = q('[data-solar-select]');
    const ids = await planets.locator('option').evaluateAll(options=>options.map(o=>o.value));
    for (const id of ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']) assert(ids.includes(id),id);
    await planets.selectOption('mars');
    await q('[data-bs-solar][data-planet=mars]').waitFor();
    await hit('[data-solar-view=system]');
    await hit('[data-solar-scale=linear]');
    await q('[data-bs-solar][data-distance=linear]').waitFor();
    await screen('solar','[data-bs-solar] canvas');
    const raster = async ()=>createHash('sha256').update(await scene.screenshot()).digest('hex');
    const before = await raster();
    const yaw = await scene.getAttribute('data-yaw');
    await scene.press('ArrowRight');
    await nextFrame();
    assert.notEqual(await scene.getAttribute('data-yaw'),yaw);
    assert.notEqual(await raster(),before,'no rendered change when turning the scene');
    await turnCamera(page,scene);
    await hit('[data-solar-reset]');
    assert.equal(await scene.getAttribute('data-yaw'),yaw);
    const day = await system.getAttribute('data-day');
    await q('[data-solar-time]').press('ArrowRight');
    assert.equal(Number(await system.getAttribute('data-day')),Number(day)+1);
    await hit('[data-solar-days="687"]');
    assert.equal(Number(await system.getAttribute('data-day')),Number(day)+687);
    await hit('[data-solar-view=focus]');
    await q('[data-bs-solar][data-view=focus]').waitFor();
    await screen('mars','[data-bs-solar] canvas');
    await hit('[data-solar-view=compare]');
    await q('[data-solar-pair]').selectOption('earth');
    await screen('compare','[data-solar-ratio]');
    const ratio = await q('[data-solar-ratio]').innerText();
    assert.match(ratio,/687\s*\/\s*365/);
    assert.match(ratio,/0[,.]532\s*:\s*1/);
    console.log(lang,'Earth → Solar System: Mars/Earth 687/365, diameter ratio 0.532');

    await tab('moon');
    const moon = q('[data-flagship-moon] canvas');
    for (const [phase,lit] of [['new',0],['first',.5],['full',1],['third',.5]]) {
      await hit('[data-moon-phase='+phase+']');
      assert.equal(Number(await q('[data-moon-light]').getAttribute('data-moon-light')),lit);
      if (lit!==.5) continue;
      // Identical illuminated fractions, opposite sides in the northern view.
      await nextFrame();
      const brightRight = await moon.evaluate(c=>{
        const ctx = c.getContext('2d');
        const light = x=>ctx.getImageData(x,c.height/2,1,1).data[0];
        return light(c.width*.75)>light(c.width*.25);
      });
      assert.equal(brightRight,phase==='first');
    }
    await screen('moon','[data-flagship-moon] canvas');

    await hit('[data-flagship-question]');
    await q('[data-edu-origin]').selectOption('3');
    await hit('[data-edu-axis=y]');
    await hit('[data-edu-frame="5"]');
    assert.match(await q('[data-edu-result]').innerText(),/\(0; −2\)/);
    await screen('math','[data-flagship-education] figure');
    await hit('[data-edu-role=analyst]');
    await hit('[data-edu-frame="2"]');
    const result = q('[data-edu-result]');
    const measured = await result.innerText();
    await hit('[data-edu-frame="3"]');
    assert.notEqual(await result.innerText(),measured);
    assert.match(await result.innerText(),/не ноль|нөл емес/);
    await screen('evidence','[data-edu-result]');
    await hit('[data-edu-history] > summary');
    await hit('[data-edu-year="1991"]');
    const event = q('[data-edu-event]');
    const first = await event.innerText();
    await hit('[data-edu-year="2015"]');
    assert.notEqual(await event.innerText(),first);
    assert.match(await event.locator('a').first().getAttribute('href'),/^https:\/\//);
    await screen('history','[data-edu-event]');

    await tab('watch');
    const caption = q('[data-film-caption]');
    const captions = new Set();
    for (const topic of ['crew','planets','seasons']) {
      await hit('[data-film-topic='+topic+']');
      const original = await caption.innerText();
      captions.add(original);
      await hit('[data-film-view="1"]');
      assert.notEqual(await caption.innerText(),original);
      await hit('[data-film-view="0"]');
      if (topic==='seasons') continue;
      assert.equal(await q('[data-film-external]:visible').count(),0);
      await hit('[data-film-consent]');
      const external = q('[data-film-external]');
      const ref = new URL(await external.getAttribute('href'));
      assert.equal(ref.origin+ref.pathname,'https://www.youtube.com/watch');
      assert.equal(ref.searchParams.get('v'),topic==='crew'?'1TtdOVbWjXo':'y6D3qUPEVGA');
      assert.match(await external.getAttribute('rel'),/\bnoreferrer\b/);
    }
    assert.equal(captions.size,3);
    assert.equal(await q('iframe').count(),0);
    assert.deepEqual(films,[],'a clip was fetched without consent');
    await hit('[data-film-reveal]');
    await screen('media','[data-film-caption]');
    await hit('[data-film-play]');
    await page.waitForFunction(()=>{
      const v = document.querySelector('[data-flagship-media] video');
      if (!v || v.paused || !v.videoWidth || v.readyState<2 || v.currentTime<8 || v.currentTime>11) return false;
      // Clock and captions can advance over black. Sample decoded pixels, not controls.
      const c=document.createElement('canvas');
      c.width=64; c.height=48;
      const g=c.getContext('2d');
      g.drawImage(v,0,0,c.width,c.height);
      const pixels=g.getImageData(0,0,c.width,c.height).data;
      let bright=0;
      for (let i=0;i<pixels.length;i+=4)
        if (pixels[i]+pixels[i+1]+pixels[i+2]>300) bright++;
      return bright>=12 && [...v.textTracks].some(t=>t.mode==='showing' && t.cues?.length===5);
    },null,{timeout:8500});
    await nextFrame();
    const tracks = await q('[data-flagship-media] video').evaluate(v=>[...v.textTracks].map(t=>t.language));
    assert.deepEqual(tracks.sort(),['kk','ru']);
    const video = q('[data-flagship-media] video');
    const active = await video.evaluate(v=>[...v.textTracks].find(t=>t.mode==='showing')?.language);
    assert.equal(active,lang);
    await screen('playback','[data-flagship-media] video');
    assert.ok(films.length);
    console.log(lang,'education, primary source, local playback',films[0]);

    await tab('lab');
    const lab = '[data-bs-lab]';
    const reading = q('[data-lab-reading]');
    const bench = q('canvas[data-lab-scene]');
    await bench.waitFor();
    const image = await bench.screenshot();
    await bench.press('ArrowRight');
    await nextFrame();
    assert(!image.equals(await bench.screenshot()),'bench did not rotate');
    await hit('[data-lab-sensor=camera]');
    await q('[data-lab-exposure]').press('Home');
    // Synthetic field of 24 points. At one exposure: 4 >= 8; 21 >= 2.
    await q('[data-lab-forecast]').fill('25');
    assert(await q('[data-lab-measure]').isDisabled());
    await q('[data-lab-forecast]').fill('6');
    assert.equal(await q('[data-lab-save]:enabled').count(),0);
    await hit('[data-lab-measure]');
    const city = await reading.innerText();
    assert.match(city,/\b4\b/);
    assert.match(city,/[−-]2\b/);
    await hit('[data-lab-connect]');
    assert.notEqual(await reading.innerText(),city);
    await hit('[data-lab-undo]');
    await hit('[data-lab-redo]');
    assert.notEqual(await reading.innerText(),city);
    await hit('[data-lab-undo]');
    await hit('[data-lab-move=D]');
    await q('[data-lab-forecast]').fill('6');
    await hit('[data-lab-measure]');
    assert.match(await reading.innerText(),/\b4\b/);
    await hit('[data-lab-compare]');
    await hit('[data-lab-point=mountain]');
    await q('[data-lab-forecast]').fill('18');
    await hit('[data-lab-measure]');
    const mountain = await reading.innerText();
    assert.match(mountain,/\b21\b/);
    assert.match(mountain,/\+3\b/);
    const diff = await q('[data-lab-comparison]').innerText();
    assert.match(diff,/\+17\b/);
    await screen('lab','canvas[data-lab-scene]');
    if (touch) {
      await page.setViewportSize({width:initial.height,height:width});
      await screen('landscape','canvas[data-lab-scene]');
      await page.setViewportSize(initial);
      assert.equal(await reading.innerText(),mountain);
    }
    await screen('measurement','[data-lab-comparison]');
    assert.deepEqual(await guest(page),previous,'implicit project or old work changed');
    const conclusion = lang==='ru'?'В горах видно больше звёзд.':'Тауда жұлдыз көп көрінеді.';
    await q('[data-lab-conclusion]').fill(conclusion);
    await tab('moon');
    await q('[data-moon-light]').waitFor();
    await tab('lab');
    assert.equal(await q('[data-lab-conclusion]').inputValue(),conclusion);
    await hit('[data-lab-save]');
    await q('[data-flagship-reopen]:enabled').waitFor();
    const script = '[data-guide-text='+lang+']';
    const seed = await q(script).inputValue();
    assert.match(seed,/\b21\b/);
    assert(seed.includes(conclusion));
    const marker = lang==='ru'?' Моя проверка: тот же участок неба.':' Менің тексеруім: аспанның сол бөлігі.';
    const revised = seed+marker;
    await q(script).fill(revised);
    await hit('[data-guide-save]');
    await q('[data-save=saved]').waitFor();
    const saved = await guest(page);
    assert.equal(saved.length,2);
    const sample = saved.find(x=>x.slot!==previous[0].slot);
    assert.deepEqual(saved.filter(x=>x!==sample),previous);
    assert(sample.revision>=2 && sample.text.includes(marker));
    const payload = JSON.parse(sample.text).extensions['bagyt-observatory-v1'];
    assert.equal(payload.version,1);
    assert.equal(payload.reference.point,'city');
    assert.equal(payload.current.point,'mountain');
    assert.equal(payload.current.exposure,1);
    assert.equal(payload.reference.forecast,6);
    assert.equal(payload.current.forecast,18);
    assert.equal(payload.conclusion,conclusion);
    assert.deepEqual(payload.current.ports[3],{sensor:'camera',connected:true});
    await hit('[data-v1-pin-project][aria-pressed=false]');
    await nav('path');
    await q('[data-v1-path-project="'+sample.slot+'"]').waitFor();
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await page.close();

    // New tab: no React tree, history or session draft. Start offline through
    // the public route, make a different measurement, recover the saved one.
    await ctx.setOffline(true);
    page = openHidden(await ctx.newPage());
    const response = await page.goto(url.href);
    assert(response?.fromServiceWorker() && !await page.evaluate(()=>navigator.onLine));
    await tab('watch');
    await hit('[data-film-topic=seasons]');
    const still = q('[data-flagship-media] img');
    await still.evaluate(img=>img.decode());
    assert((await still.evaluate(img=>img.naturalWidth))>0);
    await hit('[data-film-reveal]');
    assert.ok(await q('[data-film-caption]').innerText());
    await tab('lab');
    await hit('[data-lab-point=steppe]');
    await nav('projects');
    await hit('[data-project-slot="'+sample.slot+'"]');
    assert.equal(await q(script).inputValue(),revised);
    await screen('guide','[data-flagship-reopen]');
    await hit('[data-flagship-reopen]');
    await q('[data-flagship-replay]').waitFor();
    assert.equal(await q('[data-lab-reading]').innerText(),mountain);
    assert.equal(await q('[data-lab-comparison]').innerText(),diff);
    assert.equal(await q(lab+' [data-lab-save]:enabled').count(),0);
    await hit('[data-lab-point=city]');
    await hit('[data-lab-measure]');
    assert.match(await q('[data-lab-reading]').innerText(),/\b4\b/);
    await page.reload();
    await q('[data-flagship-replay]').waitFor();
    assert.equal(await q('[data-lab-reading]').innerText(),mountain,'replay edited the snapshot');
    await hit('[data-flagship-replay] button');
    assert.equal(await q(script).inputValue(),revised);
    assert.deepEqual(await guest(page),saved,'replaying the model must not write');
    for (const address of links.filter(link=>link.startsWith(web+'/'))) {
      const route = new URL(address);
      for (const [key,value] of route.searchParams) {
        assert(key==='lang' && value===lang || key==='topic' && ['interest:space','phenomenon:space-earth'].includes(value));
      }
      assert(!decodeURIComponent(address).includes(marker.trim()) && !address.includes(sample.slot));
      assert.match(route.hash,/^#[a-z]+$/);
    }
    assert.deepEqual(failures,[]);
    console.log(lang,width,flat?'WebGL disabled':'software WebGL2','guest IndexedDB, path, offline projects and replay OK');
  } catch (error) {
    console.error({lang,width,url:page.url(),failures});
    if (shots && !page.isClosed()) await page.screenshot({path:join(shots,lang+'-failed.png')}).catch(()=>{});
    throw error;
  } finally { await ctx.close(); }
}

(async()=>{
  for (const [lang,width,flat] of [['ru',1366,false],['kk',320,true]]) {
    const args = flat?['--disable-webgl']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
    const browser = await chromium.launch({executablePath:process.env.BAGYT_BROWSER || undefined,args});
    try { await review(browser,lang,width,flat); }
    finally { await browser.close(); }
  }
})().catch(error=>{ console.error(error); process.exitCode=1; });
