// Production Web: node scripts/launch.mjs web --no-open; BAGYT_URL=http://127.0.0.1:4179 node tests/lunar-browser.cjs
// Set BAGYT_DEMO_SITE_URL for the direct Site → Web handoff.
// --mobile: built Mobile assets + real CSP + synthetic IPC, NOT Android or SQLite.
// PLAYWRIGHT_PACKAGE and BAGYT_BROWSER select installed tools; BAGYT_LUNAR_SHOTS captures evidence.
const assert = require('node:assert/strict');
const {createHash, randomUUID} = require('node:crypto');
const {join} = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const mobile = process.argv.includes('--mobile');
const base = new URL(mobile ? 'https://mobile.invalid' : process.env.BAGYT_URL || 'http://127.0.0.1:4179');
if (!mobile) assert.match(base.href,/^http:\/\/127\.0\.0\.1(?::\d+)?\/$/,'production loopback only');
const site = !mobile && process.env.BAGYT_DEMO_SITE_URL ? new URL(process.env.BAGYT_DEMO_SITE_URL) : null;
if (site) assert.match(site.href,/^http:\/\/127\.0\.0\.1(?::\d+)?\/$/);
const shots = process.env.BAGYT_LUNAR_SHOTS;
const platform = mobile ? 'mobile' : 'web';

// Inspect committed heads, not React state, session drafts or the text of a save notice.
function guest(page) {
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

// As in apps/mobile/tests/entry.cjs, only the bridge is simulated. Keep each
// revision so that history cannot accidentally return the current document.
async function mobileGuest(ctx,errors) {
  const dist = process.env.BAGYT_MOBILE_DIST || join(__dirname,'../apps/mobile/dist');
  const {app} = require('../apps/mobile/src-tauri/tauri.conf.json');
  await ctx.route(url=>url.origin===base.origin,route=>{
    const {pathname} = new URL(route.request().url());
    if (!/^\/(?:assets\/[\w-][\w.-]*)?$/.test(pathname)) {
      errors.push('unexpected bundle path '+pathname);
      return route.abort();
    }
    return route.fulfill({path:join(dist,pathname==='/'?'index.html':pathname),
      headers:{'Content-Security-Policy':app.security.csp}});
  });
  const rows = new Map();
  await ctx.exposeFunction('ipc',(name,args)=>{
    if (name==='project_list') {
      assert.equal(args.includeTrash,true);
      return [...rows].map(([slot,versions])=>{
        const [head,doc] = versions.at(-1);
        return [slot,JSON.parse(doc).title,...head,false];
      });
    }
    const versions = rows.get(args.slot) || [];
    if (name==='project_read') return versions.at(args.revision===null?-1:args.revision-1) ?? null;
    assert.equal(name,'project_write');
    assert.deepEqual(args.expected,versions.at(-1)?.[0] ?? null);
    const head = [versions.length+1,randomUUID()];
    versions.push([head,args.document]);
    rows.set(args.slot,versions);
    return head;
  });
  await ctx.exposeFunction('violation',rule=>errors.push('CSP '+rule));
  await ctx.addInitScript(()=>{
    window.__TAURI_INTERNALS__ = {invoke:window.ipc};
    document.addEventListener('securitypolicyviolation',e=>window.violation(e.violatedDirective));
  });
  return ()=>[...rows].map(([slot,versions])=>({slot,revision:versions.length,text:versions.at(-1)[1]}));
}

// Independent fixture. On this path we cross the same recharge tile four
// times but earn +5 just once. 18+5 runs out one cell early; 21+5 reaches
// the finish with 2 left. The lens changes four star awards from 10 to 12.
const path = [...'RRRURRRUURRDDRLRLRLRRDRR'].map(c=>({R:'right',L:'left',U:'up',D:'down'})[c]);
const lost = {x:11,y:3,ticks:23,charge:0,score:40,stars:4,status:'empty'};
const won = {x:12,y:3,ticks:24,charge:2,score:48,stars:4,status:'won'};
function checkRun(run,expected) {
  assert.deepEqual(run,{...expected,moves:path.slice(0,expected.ticks),collected:[41,30,8,35,49]});
}
function project(row) {
  const doc = JSON.parse(row.text);
  assert.equal(doc.v,2);
  assert.equal(doc.extensions['bagyt-work-kind-v1'],'lunar');
  const value = doc.extensions['lunar-studio-v1'];
  assert.equal(value.version,1);
  return value;
}

async function review(browser,lang,width) {
  const touch = width<600;
  const viewport = {width,height:touch?640:850};
  const ctx = await browser.newContext({viewport,hasTouch:touch,isMobile:touch,reducedMotion:'reduce',
    serviceWorkers:mobile?'block':'allow'});
  ctx.setDefaultTimeout(8500);
  const errors = [];
  const outside = url=>!['blob:','data:'].includes(url.protocol) && url.origin!==base.origin && url.origin!==site?.origin;
  await ctx.route(outside,route=>route.abort());
  ctx.on('request',req=>{
    const url = new URL(req.url());
    if (outside(url) || req.method()!=='GET' || url.pathname.startsWith('/v1/')) errors.push('request '+url.origin);
  });
  ctx.on('page',p=>{
    p.on('pageerror',e=>errors.push(e.message));
    p.on('framenavigated',frame=>{
      if (frame===p.mainFrame() && /project:|project%3A|[a-f0-9]{8}-[a-f0-9]{4}-/i.test(frame.url()))
        errors.push('private identifier in URL');
    });
  });
  const read = mobile ? await mobileGuest(ctx,errors) : guest;
  let page = await ctx.newPage();
  const q = s=>page.locator(s);
  const center = el=>el.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
  const hit = async s=>{
    const el = q(s);
    await el.waitFor();
    if (!touch) return el.click();
    await center(el);
    await el.tap();
  };
  const nav = key=>hit('.v1-nav [data-section='+key+']');
  const pane = key=>hit('[data-lunar-pane='+key+']');
  const game = id=>'[data-testid=lunar-'+id+']';
  const board = game('board');
  const scene = 'canvas[data-lunar-scene]';
  const saved = ()=>q('[data-save=saved]').waitFor({state:'attached'});
  const count = n=>q('[data-lunar-count="'+n+'"]').waitFor();
  const add = async (kind,xy,n)=>{
    await hit('[data-lunar-add='+kind+']');
    await hit('[data-lunar-attach="'+xy+'"]');
    await count(n);
  };
  const frame = ()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  async function screen(name,anchor,align=true) {
    await q(anchor).waitFor();
    await page.evaluate(()=>document.fonts.ready);
    if (align) await center(q(anchor));
    await frame();
    const issues = await page.evaluate(()=>{
      const list = [];
      if (document.documentElement.scrollWidth>innerWidth) list.push('page overflow');
      for (const el of document.querySelectorAll('[data-lunar-workshop] button')) {
        if (el.getClientRects().length && el.scrollWidth>el.clientWidth+2)
          list.push('clipped '+el.textContent.trim().slice(0,40));
      }
      return list;
    });
    for (const problem of issues) errors.push(name+': '+problem);
    if (shots) await page.screenshot({path:join(shots,[platform,lang,width,name].join('-')+'.png')});
  }
  async function state(expected) {
    const mission = q(game('mission'));
    await mission.waitFor();
    const actual = await mission.evaluate(el=>({...el.dataset}));
    for (const [key,value] of Object.entries(expected))
      assert.equal(actual[key],String(value),key+' in '+JSON.stringify(actual));
  }
  const move = direction=>touch ? hit(game(direction)) :
    page.keyboard.press('Arrow'+direction[0].toUpperCase()+direction.slice(1));
  try {
    await page.goto(base.href);
    await q('.v1-shell[data-platform='+platform+']').waitFor();
    if (lang==='kk') {
      await hit('.v1-top > button:last-child');
      await q('.web-settings select').selectOption(lang);
      await nav('home');
    }
    await q('.v1-shell[lang='+lang+']').waitFor();
    const bundle = await q('script[type=module][src]').first().getAttribute('src');
    assert.match(bundle,/\/assets\/[^/]+-[\w-]+\.js$/,'production bundle required');
    console.log(platform,lang,width,bundle,mobile?'synthetic IPC':'Web IndexedDB');

    // Produce two earlier works through their real entry points and keep
    // their committed bytes for comparison after all lunar operations.
    await hit('[data-home-interest="interest:space"]');
    await hit('[data-flagship-tab=lab]');
    await hit('[data-lab-point=mountain]');
    await q('[data-lab-exposure]').press('Home');
    await q('[data-lab-forecast]').fill('18');
    await hit('[data-lab-measure]');
    const reading = await q('[data-lab-reading]').innerText();
    assert.match(reading,/\b21\b/);
    await hit('[data-lab-save]');
    await q('[data-flagship-reopen]:enabled').waitFor();
    const [lab] = await read(page);
    assert.equal(JSON.parse(lab.text).extensions['bagyt-observatory-v1'].current.forecast,18);
    await nav('workshop');
    await hit('[data-v1-start-tool=plan]');
    await q('canvas[data-plan-ready=true]').waitFor();
    await hit('[data-add=table]');
    await saved();
    const before = await read(page);
    assert.equal(before.length,2);
    const plan = before.find(row=>row.slot!==lab.slot);
    assert.equal(JSON.parse(plan.text).items[0].kind,'table');

    if (site) {
      await page.goto(site.href+'?lang='+lang+'&probe=local');
      const cta = '[data-site-story=lunar] a';
      await screen('site',cta);
      assert.equal(await q(cta).getAttribute('referrerpolicy'),'no-referrer');
      const url = new URL(await q(cta).getAttribute('href'),site);
      assert.equal(url.origin,base.origin);
      assert.equal(url.hash,'#workshop');
      assert.deepEqual([...url.searchParams],[['lang',lang]]);
      await hit(cta);
      await q('.v1-shell[data-platform=web][lang='+lang+']').waitFor();
      assert.equal(await q('script[type=module][src]').first().getAttribute('src'),bundle);
    } else await nav('workshop');
    await screen('workshop','[data-lunar-entry]');
    await hit('[data-v1-start-tool=lunar]');
    await count(1);
    await saved();
    const initial = await read(page);
    assert.equal(initial.length,3);
    const fresh = initial.find(row=>row.slot!==lab.slot && row.slot!==plan.slot);
    const blank = project(fresh);
    assert.deepEqual(blank.design.parts.map(p=>p.kind),['shell']);
    assert.equal(blank.run,null);
    assert(await q('[data-lunar-save]').isDisabled());
    await pane('mission');
    await state({status:'incomplete'});
    assert.equal(await q(game('start')+':enabled').count(),0);
    await hit('[data-lunar-help]');
    await q('[data-lunar-tutorial="0"]').waitFor();
    await screen('tutorial','[data-lunar-tutorial]');
    await screen('empty-shell',scene);
    await add('dome','4,3',2);
    await q('[data-lunar-ready=false]').waitFor();
    assert.equal(await q('[data-lunar-tutorial-next]').count(),0,'incomplete design advanced tutorial');
    await hit('[data-lunar-undo]');
    await count(1);
    await hit('[data-lunar-redo]');
    await count(2);
    await add('panel','3,4',3);
    await q('[data-lunar-ready=true]').waitFor();
    await q('[data-lunar-charge="18"]').waitFor();
    await q('[data-lunar-bonus="0"]').waitFor();
    await hit('[data-lunar-move="3,3"]');
    await hit('[data-lunar-move="3,4"]');
    await hit('[data-lunar-rotate]');
    await hit('[data-lunar-color="#ac94ff"]');
    await q('[data-save=changed]').waitFor({state:'attached'});
    const [kind] = await Promise.all([
      page.waitForEvent('dialog').then(async d=>{await d.dismiss(); return d.type();}),
      nav('projects')
    ]);
    assert.equal(kind,'confirm');
    await count(3);
    assert.deepEqual(await read(page),initial,'unsaved edit escaped the editor');

    await screen('assembly',scene);
    const canvas = q(scene);
    const yaw = await canvas.getAttribute('data-yaw');
    const original = await canvas.screenshot();
    if (touch) {
      const box = await canvas.boundingBox();
      const session = await ctx.newCDPSession(page);
      const send = (type,f)=>session.send('Input.dispatchTouchEvent',{type,
        touchPoints:f===undefined?[]:[{x:box.x+box.width*f,y:box.y+box.height*.1}]});
      try {
        await send('touchStart',.12);
        await send('touchMove',.25);
        await send('touchMove',.45);
        await send('touchEnd');
      } finally { await session.detach(); }
    } else await canvas.press('ArrowRight');
    await frame();
    assert.notEqual(await canvas.getAttribute('data-yaw'),yaw);
    assert(!original.equals(await canvas.screenshot()),'rotation left the image unchanged');
    await canvas.press('Home');
    for (const view of ['open','split','solid']) {
      await hit('[data-set-view='+view+']');
      await q('.lunar-scene[data-view='+view+']').waitFor();
      if (view!=='solid') {
        await screen(view,scene);
        assert(!original.equals(await canvas.screenshot()),view+' did not change the model');
      }
    }
    await q('[data-lunar-step="0"][data-lunar-step-done=true]').waitFor();
    await hit('[data-lunar-tutorial-next]');
    await q('[data-lunar-tutorial="1"]').waitFor();

    async function attempt(expected,charge,forecast) {
      await state({status:'ready'});
      await q(game('forecast')).fill(String(forecast));
      await hit(game('start'));
      await state({status:'playing',charge,ticks:0,x:0,y:3});
      if (expected===lost) {
        await screen('board',board,false);
        const image = await q(board).screenshot();
        const camera = await q(game('mission')).getAttribute('data-camera');
        await hit(game('camera'));
        await screen('other-camera',board);
        assert.notEqual(await q(game('mission')).getAttribute('data-camera'),camera);
        assert(!image.equals(await q(board).screenshot()),'map camera did not repaint');
        await hit(game('pause'));
        await state({status:'paused',ticks:0});
        await q(board).press('ArrowRight');
        await state({status:'paused',ticks:0});
        await hit(game('pause'));
        await state({status:'playing',ticks:0});
        await q(board).press('ArrowLeft'); // Outside the board.
        await state({charge,ticks:0});
      }
      if (!touch) assert(await q(board).evaluate(el=>document.activeElement===el));
      for (const [i,dir] of path.slice(0,expected.ticks).entries()) {
        if (touch && i===14 && expected===lost) {
          await page.setViewportSize({width:viewport.height,height:width});
          await screen('landscape',board);
          const button = q(game(dir));
          const box = await button.boundingBox();
          assert(box && box.width>=44 && box.height>=44);
          // Raw touchscreen tap: no auto-scroll to help a hidden D-pad.
          await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
          await state({ticks:15,x:8,y:2,charge:8});
          await page.setViewportSize(viewport);
        } else await move(dir);
        const ticks = i+1;
        if (ticks===3 && !touch) await move('right'); // Solid tile.
        await state({ticks,charge:charge-ticks+(ticks>=14?5:0)});
        if (ticks===14 && expected===lost) {
          await screen('in-progress',board);
          await pane('build');
          await hit('[data-lunar-rotate]');
          await q('.lbe-confirm[open] [data-lunar-replace]').waitFor();
          await page.keyboard.press('Escape');
          await q('.lbe-confirm[open]').waitFor({state:'detached'});
          await q('[data-lunar-rotation="90"]').waitFor();
          await pane('mission');
          await state({status:'playing',x:9,y:2,ticks:14,charge:9,score:30});
          await q(board).focus();
        }
      }
      await state(expected);
      await screen(expected.status,game('outcome'));
      await q(game('chart')).waitFor();
      await hit(game('history')+' > summary');
      const rows = q(game('history')+' tbody tr');
      assert.equal(await rows.count(),expected.ticks+1);
      assert.deepEqual(await rows.last().locator('td').allTextContents(),
        [expected===lost?'L4':'M4',String(expected.charge),'4',String(expected.score)]);
      await hit(game('history')+' > summary');
      await q(game('review')).press('Home');
      assert.deepEqual(await q('.lm-hud b').allTextContents(),[String(charge),'0','0','0']);
      await state(expected); // Scrubbing is not another move.
      await q(game('review')).press('End');
      await screen(expected.status+'-chart',game('chart'));
      const snapshot = await read(page);
      await hit('[data-lunar-save]');
      await saved();
      const all = await read(page);
      assert.deepEqual(all.filter(row=>row.slot!==fresh.slot),before);
      const commit = all.find(row=>row.slot===fresh.slot);
      assert.equal(commit.revision,snapshot.find(row=>row.slot===fresh.slot).revision+1);
      const value = project(commit);
      assert.equal(value.forecast,forecast);
      checkRun(value.run,expected);
      console.log(platform,lang,expected.status,expected.ticks,'moves',expected.charge,'left',
        expected.score,'points, revision',commit.revision,createHash('sha256').update(commit.text).digest('hex'));
      return value;
    }
    const first = await attempt(lost,18,4);
    await q('[data-lunar-step="1"][data-lunar-step-done=true]').waitFor();
    assert.deepEqual(first.design.parts.map(p=>[p.kind,p.x,p.y]),[['shell',4,4],['dome',4,3],['panel',3,4]]);
    const panel = first.design.parts[2];
    assert.equal(panel.rotation,1);
    assert.equal(panel.color,'#ac94ff');
    await hit('[data-lunar-tutorial-next]');
    await q('[data-lunar-tutorial="2"]').waitFor();
    await pane('build');
    await add('box','5,4',4);
    await add('lens','4,5',5);
    await q('[data-lunar-charge="21"]').waitFor();
    await q('[data-lunar-bonus="2"]').waitFor();
    await hit('[data-scene-action=reset]');
    await hit('[data-scene-action=angle]');
    await frame();
    // Symmetric cross, overhead: the centre of the raster is the shell.
    await hit(scene);
    assert.equal(await q('[data-lunar-selected]').inputValue(),'shell');
    await hit('[data-scene-action=reset]');
    await screen('revised',scene);
    await hit('[data-lunar-begin]');
    const second = await attempt(won,21,3);
    assert.deepEqual(second.design.parts.slice(3).map(p=>[p.kind,p.x,p.y]),[['box',5,4],['lens',4,5]]);
    assert.deepEqual(second.previous,{design:first.design,run:first.run,forecast:first.forecast});
    await q('[data-lunar-step="2"][data-lunar-step-done=true]').waitFor();
    await q(game('outcome')+'[data-error="-1"]').waitFor();
    const compare = game('compare')+'[data-prev-status=empty][data-delta-charge="2"][data-delta-score="8"]';
    await screen('compare',compare);
    const summary = await q(compare).innerText();
    assert.match(summary,/\b40\b/);
    assert.match(summary,/\b48\b/);
    const committed = await read(page);

    await pane('learn');
    const result = q('[data-lunar-result]');
    assert.match(await result.innerText(),/8 см³/);
    await hit('[data-lunar-edge="3"]');
    assert.match(await result.innerText(),/27 см³/);
    await screen('cube','.ble-box');
    await hit('[data-lunar-layers]');
    assert.equal(await q('.ble-layers .ble-grid i').count(),27);
    await screen('layers','.ble-layers');
    await hit('[data-lunar-topic=vector]');
    await hit('[data-lunar-walk=return]');
    assert.match(await result.innerText(),/6 м.*0 м/);
    await screen('vector','.ble-map');
    await hit('[data-lunar-pace]');
    await hit('[data-lunar-seconds="12"]');
    assert.match(await q('[data-lunar-speed]').innerText(),/6 м \/ 12 с\s*=\s*0,5 м\/с/);
    await hit('[data-lunar-topic=gravity]');
    assert.match(await result.innerText(),/9,81 Н/);
    await hit('[data-lunar-body=moon]');
    assert.match(await result.innerText(),/1,62 Н/);
    await hit('[data-lunar-books="2"]');
    assert.match(await result.innerText(),/3,25 Н[\s\S]*1 м\/с²/);
    await screen('books','.ble-bars');
    await hit('[data-lunar-topic=media]');
    await hit('[data-film-topic=seasons]');
    await q('[data-flagship-media] img').evaluate(img=>img.decode());
    assert.equal(await q('iframe').count(),0);
    await screen('media','[data-flagship-media] img');
    await pane('mission');
    await state(won);
    assert.deepEqual(await read(page),committed,'a lesson wrote into a project');

    // Re-open from Projects without a history entry, React tree or draft.
    if (!mobile) await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await page.close();
    if (!mobile) await ctx.setOffline(true);
    page = await ctx.newPage();
    const response = await page.goto(base.origin+'/#projects');
    if (!mobile) assert(response?.fromServiceWorker() && !await page.evaluate(()=>navigator.onLine));
    const open = row=>hit('[data-project-slot="'+row.slot+'"]');
    await hit('[data-history="'+fresh.slot+'"]');
    await q('[data-copy-version="2"]').waitFor();
    await open(fresh);
    await count(5);
    await pane('mission');
    await state(won);
    assert.equal(await q(compare).innerText(),summary);
    await screen('restored',compare);
    await page.reload();
    await count(5);
    await pane('mission');
    await state(won);
    await nav('projects');
    await open(plan);
    await q('.object[data-kind=table]').waitFor();
    await nav('projects');
    await open(lab);
    await hit('[data-flagship-reopen]');
    await q('[data-flagship-replay]').waitFor();
    assert.equal(await q('[data-lab-reading]').innerText(),reading);
    assert.deepEqual(await read(page),committed,'restoring changed committed bytes');
    assert.deepEqual(errors,[]);
    console.log(platform,lang,width,'OK: manual input, comparison, history, lessons, plan and observatory',
      mobile?'(Mobile bundle, synthetic IPC)':'(offline Web)');
  } catch (error) {
    console.error({platform,lang,width,url:page.url(),errors});
    if (shots && !page.isClosed()) await page.screenshot({path:join(shots,platform+'-'+lang+'-failed.png')}).catch(()=>{});
    throw error;
  } finally { await ctx.close(); }
}

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.BAGYT_BROWSER || undefined,args:['--disable-webgl']});
  try {
    await review(browser,'ru',mobile?320:1366);
    await review(browser,'kk',320);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error); process.exitCode=1;});
