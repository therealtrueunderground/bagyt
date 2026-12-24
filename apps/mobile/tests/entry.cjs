// After @bagyt/mobile build: PLAYWRIGHT_PACKAGE=... node apps/mobile/tests/entry.cjs.
// Add --vertical to check cultural inquiry, preset changes and private transfer.
// Real mobile production bundle, CSP and JS bridge. Synthetic IPC, no Android,
// no real SQLite and no requests leaving the process. This is not device QA.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const { app } = require('../src-tauri/tauri.conf.json');
const dist = process.env.BAGYT_MOBILE_DIST || path.join(__dirname, '../dist');
const base = 'https://mobile.invalid';

async function openHomeTools(page) {
  // The page starts with shifts and lessons; the photograph and the Atlas are folded below them.
  const home=page.locator('.v1-main details.hl-projects');
  await home.waitFor({state:'attached'});
  if (!await home.evaluate(el=>el.open)) await home.locator(':scope > summary').tap();
  await page.locator('.pocket-view').waitFor();
  assert.equal(await page.locator('[data-home-mode],.v1-learning-depth,input[name=web-depth]').count(),0);
}
async function chooseSettings(page,lang,preset) {
  await page.locator('.v1-top button[aria-label="Настройки"],.v1-top button[aria-label="Баптаулар"]').tap();
  await page.locator('.web-settings select').selectOption(lang);
  assert.deepEqual(await page.locator('input[name=web-depth]').evaluateAll(items=>items.map(r=>r.value)),['guided','studio']);
  await page.locator('input[name=web-depth][value='+preset+']').check();
  await page.locator('.v1-nav [data-section=home]').tap();
  await openHomeTools(page);
  await page.locator('.v1-shell[lang='+lang+'][data-help-mode='+preset+'] [data-approach='+preset+']').waitFor();
}

async function check(browser, lang, mode, width, height) {
  const page = await browser.newPage({viewport: {width, height}, hasTouch: true, isMobile: true,
    reducedMotion: 'reduce', serviceWorkers: 'block'});
  page.setDefaultTimeout(4000);
  const errors = [];
  const rows = new Map();
  const trash = new Set();
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base || !/^\/(?:assets\/[\w.-]+)?$/.test(url.pathname)) {
      errors.push(url.href);
      return route.abort();
    }
    return route.fulfill({
      path: path.join(dist, url.pathname === '/' ? 'index.html' : url.pathname),
      headers: {'Content-Security-Policy': app.security.csp}
    });
  });
  await page.exposeFunction('ipc', (name, args) => {
    if (name === 'project_list') {
      assert.equal(args.includeTrash, true);
      return [...rows].map(([id,[head,doc]]) => [id,JSON.parse(doc).title,...head,trash.has(id)]);
    }
    if (name === 'project_trash') {
      const [head,doc] = rows.get(args.slot);
      assert.deepEqual(args.expected,head);
      assert.equal(args.title,JSON.parse(doc).title);
      assert.notEqual(args.trashed,trash.has(args.slot));
      if(args.trashed)trash.add(args.slot);else trash.delete(args.slot);
      rows.set(args.slot,[[head[0],crypto.randomUUID()],doc]);
      return;
    }
    assert(!trash.has(args.slot));
    if (name === 'project_read') return rows.get(args.slot) ?? null;
    assert.equal(name, 'project_write');
    const prior = rows.get(args.slot)?.[0] ?? null;
    assert.deepEqual(args.expected, prior);
    const head = [(prior?.[0] ?? 0) + 1, 'synthetic'];
    rows.set(args.slot, [head, args.document]);
    return head;
  });
  await page.exposeFunction('violation', directive => errors.push(directive));
  await page.addInitScript(() => {
    window.__TAURI_INTERNALS__ = {invoke: window.ipc};
    document.addEventListener('securitypolicyviolation', e => window.violation(e.violatedDirective));
  });
  const q = selector => page.locator(selector);
  const shot = async name => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.BAGYT_MOBILE_SHOTS) await page.screenshot({
      path: path.join(process.env.BAGYT_MOBILE_SHOTS, 'mobile-entry-'+lang+'-'+mode+'-'+name+'.png')
    });
  };
  // Check the actual touch targets before Playwright can scroll them clear
  // of the fixed dock. A visible DOM element alone is not sufficient.
  const exposed = async selector => {
    const box = await q(selector).evaluate(el => {
      const {left, right, top, bottom, height, width} = el.getBoundingClientRect();
      const edge = document.querySelector('.v1-nav').getBoundingClientRect().top;
      const points = [[left+8,top+8], [(left+right)/2,(top+bottom)/2], [right-8,bottom-8]];
      return {left,right,top,bottom,height,width,edge,
        hit:points.every(([x,y])=>el.contains(document.elementFromPoint(x,y)))};
    });
    assert(box.top>=0 && box.bottom<=box.edge && box.left>=0 && box.right<=width &&
      box.height>=44 && box.width>=44 && box.hit, selector+' '+JSON.stringify(box));
    return box;
  };
  const home = async () => {
    await q('.v1-nav [data-section=home]').tap();
    await openHomeTools(page);
  };
  // Four sections are on the bar. With large text the bar keeps one button and all of them move into its menu.
  const go = async section => {
    const target = q('.v1-nav [data-section='+section+']');
    if (!await target.isVisible()) await q('[data-v1-more]').tap();
    await target.tap();
  };
  await page.goto(base);
  if (mode !== 'vertical') await chooseSettings(page,lang,mode === 'engineering' || mode === 'logic-access' ? 'studio' : mode === 'flagship' ? 'guided' : mode);
  if (mode === 'logic-access') {
    const tap=async selector=>{await q(selector).evaluate(e=>e.scrollIntoView({block:'center'}));await q(selector).tap();};
    const ld=(key,value)=>'[data-logic-'+key+(value===undefined?'':'="'+value+'"')+']';
    const pane='[data-sp-panel=program]', dialog=q('dialog.sl-dialog[open]');
    const openEditor=async ()=>{
      // Every new document loses test-only inline zoom, even when color emulation persists.
      await page.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'));
      const colorScheme=process.env.BAGYT_MOBILE_CONTRAST_SCHEME==='dark'?'dark':'light';
      await page.emulateMedia({forcedColors:'active',colorScheme,reducedMotion:'reduce'});
      assert(await page.evaluate(()=>innerWidth===320&&getComputedStyle(document.documentElement).fontSize==='32px'&&visualViewport.scale===1));
      if(await q(pane).getAttribute('aria-expanded')!=='true')await tap(pane);
      await tap(ld('expand'));await dialog.waitFor();
    };
    const save=async ()=>{
      await tap(ld('expand'));await dialog.waitFor({state:'hidden'});
      await tap('[data-sp-save]');
      await q('[data-sp-save-status]').getByText(lang==='kk'?'Сақталды':'Сохранено',{exact:true}).waitFor();
    };
    const noOverflow=async ()=>{
      assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+2));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    };
    try {
      await page.goto(base+'/#studio');
      await tap('[data-hub-action=engineering-empty]');
      await q('[data-sp-studio]').waitFor();
      await openEditor();
      if(await q(ld('language')).inputValue()!=='ST'){await q(ld('language')).selectOption('ST');await tap(ld('blank'));}
      const code=q(ld('text')), head='(* neutral example *)\n'.repeat(22);
      await code.fill(head+'LAMP := ;');
      await tap('[data-logic-diagnostics] li button:not([data-sp-study-open])');
      assert.equal(await code.evaluate(e=>e.selectionStart),head.length+8);
      assert(await code.evaluate(e=>{
        const css=getComputedStyle(e),r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        return document.activeElement===e&&hit===e&&parseFloat(css.fontSize)===28;
      }));
      await noOverflow();await shot('diagnostic');
      await code.fill(head+'LAMP := NOT SENSOR;');
      assert.equal(await q('[data-logic-diagnostics] li').count(),0);
      await save();
      assert([...rows.values()].some(([,doc])=>doc.includes('LAMP := NOT SENSOR;')));
      await page.reload();await q('[data-sp-studio]').waitFor();await openEditor();
      assert.equal(await code.inputValue(),head+'LAMP := NOT SENSOR;');
      await q(ld('language')).selectOption('GATES');await tap(ld('blank'));
      for (const [kind,name] of [['INPUT','SENSOR'],['OUTPUT','LAMP']]) {
        await q(ld('add-kind')).selectOption(kind);await tap(ld('add'));await q(ld('signal')).fill(name);
      }
      await tap('.sl-connections>summary');
      await q(ld('link-from')).selectOption('n1');await q(ld('link-to')).selectOption('n2');
      const link=q(ld('link-commit'));
      const metrics=()=>link.evaluate(el=>{
        const cs=getComputedStyle(el), box=el.getBoundingClientRect(), reference=document.createElement('span');
        reference.style.cssText='position:absolute;visibility:hidden;color:ButtonText;background:ButtonFace;forced-color-adjust:none';
        el.closest('dialog').append(reference);
        const expected=[getComputedStyle(reference).color,getComputedStyle(reference).backgroundColor];reference.remove();
        return {text:el.innerText,color:cs.color,background:cs.backgroundColor,expected,tap:cs.webkitTapHighlightColor,
          font:cs.fontSize,root:getComputedStyle(document.documentElement).fontSize,rect:[box.x,box.y,box.width,box.height],
          width:innerWidth,device:screen.width,scale:visualViewport.scale,active:el.matches(':active')};
      });
      await link.evaluate(e=>e.scrollIntoView({block:'center'}));
      const prior=await metrics();
      assert.equal(prior.font,'28px');
      assert.equal(prior.root,'32px');
      assert.equal(prior.tap,'rgba(0, 0, 0, 0)');
      assert.notEqual(prior.color,prior.background);
      assert.deepEqual([prior.color,prior.background],prior.expected);
      await tap(ld('link-commit'));
      for(const key of ['link-from','link-to','link-commit'])assert((await q(ld(key)).boundingBox()).height>=44);
      assert.equal(await q(ld('edge')).count(),1);
      await noOverflow();await shot('connection');
      if(process.env.BAGYT_MOBILE_VISUAL_PROBE==='1') {
        const afterTap=await metrics();
        await page.waitForTimeout(360);
        console.log('Mobile link visual probe',lang,JSON.stringify({prior,afterTap,settled:await metrics()}));
        await shot('connection-settled');
      }
      await q(ld('test-mode')).check();
      for(const signal of [false,true]) {
        await q(ld('input','SENSOR')).setChecked(signal);await tap(ld('step'));
        assert.equal(await q(ld('output','LAMP')).innerText(),String(Number(signal)));
      }
      await save();
      await page.reload();await q('[data-sp-studio]').waitFor();await openEditor();
      assert.equal(await q(ld('language')).inputValue(),'GATES');assert.equal(await q(ld('edge')).count(),1);
      assert.deepEqual(errors,[]);
      console.log('Mobile Web entry, synthetic IPC',lang,JSON.stringify({width,height,font:28,focusAndHit:true,
        noOuterHorizontalScroll:true,stSavedAndReloaded:true,gatesTouchLink:true,lamp:[0,1],gatesSavedAndReloaded:true}));
    } catch(error) {
      if(process.env.BAGYT_MOBILE_SHOTS)await page.screenshot({
        path:path.join(process.env.BAGYT_MOBILE_SHOTS,'mobile-logic-access-'+lang+'-failure.png')
      }).catch(()=>{});
      throw error;
    } finally {await page.close();}
    return;
  }
  if (mode === 'engineering') {
    try {
      const tap = async selector => {
        await q(selector).evaluate(n=>n.scrollIntoView({block:'center'}));
        await q(selector).tap();
      };
      await page.goto(base+'/#studio');
      await tap('[data-hub-action=engineering-empty]');
      await q('[data-sp-studio]').waitFor();
      await tap('[data-sp-panel=library]');
      await tap('[data-sp-insert=box]');
      const object=q('[data-sp-object=box]');
      await object.waitFor();
      await object.tap();
      const field=q('[data-sp-field=name]');
      if (!await field.isVisible()) await tap('[data-sp-inspector]');
      const name=lang==='kk'?'Бұрылыс сынағы':'Проверка поворота';
      await field.fill(name);await field.press('Tab');
      const layout=()=>page.evaluate(()=>{
        const scene=document.querySelector('.sp-view').getBoundingClientRect();
        const panel=document.querySelector('.sp-inspector').getBoundingClientRect();
        const control=document.querySelector('[data-sp-field=name]').getBoundingClientRect();
        const dock=document.querySelector('.v1-nav')?.getBoundingClientRect();
        const dockTop=dock?.height>0?dock.top:innerHeight;
        const visibleScene=Math.max(0,Math.min(scene.bottom,dockTop,innerHeight)-Math.max(0,scene.top));
        const transport=document.querySelector('.sp-transport').getBoundingClientRect();
        const toolbar=document.querySelector('.sp-toolbar').getBoundingClientRect();
        const distinctBars=transport.bottom<=toolbar.top+1;
        const controls44=Array.from(document.querySelectorAll('.sp-transport button,.sp-axis-map button,.sp-toolbar button'))
          .filter(n=>n.getClientRects().length).every(n=>n.getBoundingClientRect().height>=44);
        const title=document.querySelector('.sp-inspector-title h2');
        const titleRect=title?.getBoundingClientRect();
        const hit=titleRect&&document.elementFromPoint(titleRect.left+titleRect.width/2,titleRect.top+titleRect.height/2);
        return {sceneRight:scene.right,sceneHeight:scene.height,sceneTop:scene.top,visibleScene,distinctBars,controls44,panelLeft:panel.left,panelTop:panel.top,
          inspectorInView:!!hit&&title.contains(hit),sceneBottom:scene.bottom,controlHeight:control.height,objectHeight:document.querySelector('[data-sp-object=box]').getBoundingClientRect().height,
          scrollWidth:document.documentElement.scrollWidth,width:innerWidth};
      });
      const portrait=await layout();
      assert(portrait.panelTop>=portrait.sceneBottom-1&&portrait.controlHeight>=44&&portrait.scrollWidth<=portrait.width, JSON.stringify(portrait));
      await shot('portrait');
      await page.setViewportSize({width:844,height:390});
      await page.waitForFunction(()=>document.querySelector('.sp-scene-row')?.getBoundingClientRect().width>650);
      // The shared dock uses a separate visual preference on small viewports.
      // Reopen it if the new layout defaults to closed; the authored object must stay selected.
      if (!await field.isVisible()) await tap('[data-sp-inspector]');
      await field.waitFor();
      const landscape=await layout();
      assert(landscape.panelLeft>=landscape.sceneRight-1&&landscape.sceneHeight>=180&&landscape.controlHeight>=44&&landscape.objectHeight>=44&&landscape.scrollWidth<=landscape.width, JSON.stringify(landscape));
      assert(landscape.visibleScene>=120&&landscape.inspectorInView&&landscape.distinctBars&&landscape.controls44&&Math.abs(landscape.panelTop-landscape.sceneTop)<=2,JSON.stringify(landscape));
      assert.equal(await field.inputValue(),name);
      await tap('[data-sp-inspector-close]');
      await q('.sp-inspector').waitFor({state:'hidden'});
      assert(await q('[data-sp-inspector]').evaluate(n=>n===document.activeElement));
      await tap('[data-sp-inspector]');
      await field.waitFor();
      assert.equal(await field.inputValue(),name);
      await shot('landscape');
      await page.setViewportSize({width:672,height:360});
      await field.waitFor();
      const compactLandscape=await layout();
      assert(compactLandscape.panelLeft>=compactLandscape.sceneRight-1&&compactLandscape.sceneHeight>=180&&
        compactLandscape.scrollWidth<=compactLandscape.width&&compactLandscape.controlHeight>=44&&compactLandscape.objectHeight>=44, JSON.stringify(compactLandscape));
      assert.equal(await field.inputValue(),name);
      assert(compactLandscape.visibleScene>=110&&compactLandscape.inspectorInView&&compactLandscape.distinctBars&&compactLandscape.controls44&&Math.abs(compactLandscape.panelTop-compactLandscape.sceneTop)<=2,JSON.stringify(compactLandscape));
      await shot('landscape-with-system-space');
      // The tools stay at hand; only the precision settings fold away.
      for (const shown of [false,true,false]) {
        await q('[data-sp-snap]').waitFor({state:shown?'visible':'hidden'});
        assert(await q('[data-sp-tool=translate]').isVisible());
        await tap('[data-sp-more-tools]');
      }
      await tap('[data-sp-more-tools]');
      await q('[data-sp-snap]').waitFor({state:'hidden'});
      await tap('[data-studio-command-strip] [data-studio-palette-open]');
      await tap('[data-studio-command-pick=export]');
      await q('dialog[open] [data-transfer-json]').waitFor();
      assert((await q('dialog[open] [data-transfer-json]').inputValue()).includes(name));
      await page.keyboard.press('Escape');
      await tap('[data-sp-save]');
      await q('[data-sp-save-status]').getByText(lang==='kk'?'Сақталды':'Сохранено',{exact:true}).waitFor();
      assert([...rows.values()].some(([,doc])=>doc.includes(name)));
      await page.reload();
      await q('[data-sp-studio]').waitFor();
      const restored=q('[data-sp-object=box]');
      await restored.waitFor();assert.match(await restored.getAttribute('title'),new RegExp(name));
      await page.setViewportSize({width:320,height:640});
      await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
      await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
      await restored.tap();
      if (!await field.isVisible()) await tap('[data-sp-inspector]');
      await field.waitFor();assert.equal(await field.inputValue(),name);
      await field.evaluate(n=>n.scrollIntoView({block:'center'}));
      await field.tap();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const units=await q('.sp-length-preference').evaluate(el=>{
        const raw=Array.from(el.childNodes).find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim());
        const range=document.createRange();range.selectNodeContents(raw);
        return {text:raw.textContent.trim(), lines:range.getClientRects().length,
          stacked:getComputedStyle(el).display==='grid'};
      });
      assert(units.stacked&&units.lines<=2,JSON.stringify(units));
      const enlarged=await field.evaluate(n=>{
        const r=n.getBoundingClientRect();
        return {height:r.height,fits:r.left>=0&&r.right<=innerWidth,
          widthRatio:r.width/n.closest('.sp-inspector').getBoundingClientRect().width,
          focus:n===document.activeElement,visibleFocus:getComputedStyle(n).outlineStyle!=='none',
          hits:[r.top+8,(r.top+r.bottom)/2,r.bottom-8].every(y=>document.elementFromPoint((r.left+r.right)/2,y)===n),
          scrollWidth:document.documentElement.scrollWidth,width:innerWidth};
      });
      assert(enlarged.height>=44&&enlarged.fits&&enlarged.widthRatio>=.82&&enlarged.focus&&enlarged.visibleFocus&&enlarged.hits&&enlarged.scrollWidth<=enlarged.width, JSON.stringify(enlarged));
      await shot('320-large-text-forced-colors');
      assert.deepEqual(errors,[]);
      console.log('Mobile Web entry, synthetic IPC',lang,JSON.stringify({portrait,landscape,compactLandscape,enlarged,units,savedAndReloaded:true}));
    } catch (error) {
      if (process.env.BAGYT_MOBILE_SHOTS) await page.screenshot({
        path:path.join(process.env.BAGYT_MOBILE_SHOTS,'mobile-engineering-'+lang+'-failure.png')
      }).catch(()=>{});
      throw error;
    } finally { await page.close(); }
    return;
  }
  if (mode === 'flagship') {
    try {
      const tap = async s => {
        await q(s).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
        await q(s).tap();
      };
      const tab = name=>tap('[data-flagship-tab='+name+']');
      await tap('[data-home-interest="interest:space"]');
      await q('[data-space-flagship]').waitFor();
      await tab('moon');
      await tap('[data-moon-phase=full]');
      assert.equal(Number(await q('[data-moon-light]').getAttribute('data-moon-light')),1);
      await shot('moon');
      await tab('watch');
      await tap('[data-film-topic=crew]');
      await tap('[data-film-consent]');
      assert.equal(await q('[data-film-external],iframe').count(),0);
      await tab('lab');
      await tap('[data-lab-point=mountain]');
      await q('[data-lab-exposure]').press('Home');
      await q('[data-lab-forecast]').fill('18');
      await tap('[data-lab-measure]');
      assert.match(await q('[data-lab-reading]').innerText(),/\b21\b/);
      await shot('lab');
      await tap('[data-lab-save]');
      await q('[data-flagship-reopen]:enabled').waitFor();
      assert.equal(rows.size,1);
      const payload=JSON.parse([...rows.values()][0][1]).extensions['bagyt-observatory-v1'];
      assert.equal(payload.current.forecast,18);
      assert.equal(payload.current.exposure,1);
      await page.reload();
      await tap('[data-flagship-reopen]');
      await q('[data-flagship-replay]').waitFor();
      assert.match(await q('[data-lab-reading]').innerText(),/\b21\b/);
      assert.deepEqual(errors,[]);
      console.log('Mobile dist + synthetic IPC',lang,width+'x'+height, 'Moon, no YouTube embed, Observatory save/replay under Mobile CSP');
      return;
    } finally { await page.close(); }
  }
  if (mode === 'vertical') {
    try {
      await vertical(page,lang,rows,shot);
      assert.deepEqual(errors,[]);
      return;
    } finally {
      await page.close();
    }
  }
  await q('.pocket-home').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
  const frame = q('.pocket-view img');
  await frame.evaluate(img => img.decode());
  await shot('initial');
  const cta = await q('[data-home-interest]').boundingBox();
  const nav = await q('.v1-nav').boundingBox();
  assert(cta.y + cta.height <= nav.y, JSON.stringify({cta,nav}));
  await exposed('[data-mobile-globe]');
  assert(await q('.pocket-home button:visible').evaluateAll(items => items.every(item => item.offsetHeight >= 48)));
  const before = await frame.boundingBox();
  await q('.pocket-view').tap();
  await q('.pocket-view[aria-pressed=true]').waitFor();
  await shot('near');
  assert(Math.abs((await frame.boundingBox()).width - 2 * before.width) < 1);
  // Chromium touch events on the bundled Mobile client, not Android-device evidence.
  // Pan between two landmarks, then return with the non-gesture control. A
  // synthetic click after the drag must not accidentally reset the zoom.
  const island = await frame.boundingBox();
  const photo = await q('.pocket-view').boundingBox();
  assert.equal(await q('.pocket-view').evaluate(el=>getComputedStyle(el).touchAction),'pan-y pinch-zoom');
  const touch = await page.context().newCDPSession(page);
  const send = (type, fraction) => touch.send('Input.dispatchTouchEvent', {type,
    touchPoints: fraction === undefined ? [] : [{x:photo.x+photo.width*fraction, y:photo.y+photo.height*.44}]});
  try {
    await send('touchStart',.30);
    await send('touchMove',.48);
    await send('touchMove',.70);
    await send('touchEnd');
  } finally { await touch.detach(); }
  await q('[data-photo-view=africa]').waitFor();
  const mainland = await frame.boundingBox();
  assert(Math.abs(mainland.width-island.width)<1 && mainland.x > island.x+before.width*.42);
  await shot('mainland');
  await q('[data-photo-compare=island]').press('Enter');
  await q('[data-photo-view=island]').waitFor();
  assert(Math.abs((await frame.boundingBox()).x-island.x)<1);
  if (mode === 'guided') {
    assert.equal(await q('[data-mobile-scale]').count(), 0);
  } else {
    await q('[data-mobile-scale]').tap();
    await q('[data-atlas-node="concept:plan"]').waitFor();
    await home();
  }
  await q('[data-mobile-scene=canyon]').tap();
  await q('.v1-field-image img').evaluate(img => img.decode());
  await q('[data-field-point=light]').tap();
  await q('[data-field-target="subject:light"]').tap();
  await q('[data-atlas-node="subject:light"]').waitFor();
  await home();
  await q('[data-mobile-globe]').tap();
  await q('[data-atlas-node="phenomenon:space-earth"] [data-earth=surface]').waitFor();
  await q('[data-earth-mode=motion]').tap();
  await q('[data-earth-day="353.75"]').tap();
  assert(Math.abs(Number(await q('[data-earth-daylight]').getAttribute('data-earth-daylight'))-7.65)<.04);
  await home();
  await q('[data-home-interest]').tap();
  await q('[data-atlas-node="interest:space"]').waitFor();
  await q('[data-atlas-return]').tap();
  const picker = q('[data-mobile-lens]');
  await picker.waitFor();
  assert.equal(await picker.locator('option').count(), 6);
  for (const lens of ['concept','subject','profession','template','phenomenon','interest']) {
    await picker.selectOption(lens);
    await q('[data-atlas-open^="'+lens+':"]').first().waitFor();
  }
  await q('[data-atlas-filter]').fill(lang === 'ru' ? 'программирование' : 'бағдарламалау');
  await q('[data-atlas-open="interest:game-code"]').tap();
  await q('[data-atlas-node="interest:game-code"]').waitFor();
  await q('[data-atlas-return]').tap();
  await q('[data-atlas-open="interest:game-code"]:focus').waitFor();
  await shot('catalog');
  assert.equal(rows.size, 0, 'Discovery must not write a project');
  await go('studio');
  await q('[data-hub-action=tools]').tap();
  await q('[data-v1-start-tool=light]').tap();
  await q('.light-studio').waitFor();
  if (height>=640) {
    await exposed('[data-light-add]');
    await q('.ls-add select').press('Tab');
    const focus = await q('[data-light-add]:focus-visible').evaluate(el => {
      const s=getComputedStyle(el);
      const luminance = rgb => rgb.match(/\d+/g).slice(0,3)
        .map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
        .reduce((y,v,i)=>y+v*[.2126,.7152,.0722][i],0);
      const a=luminance(s.outlineColor), b=luminance(s.backgroundColor);
      return {style:s.outlineStyle, width:parseFloat(s.outlineWidth), offset:parseFloat(s.outlineOffset),
        ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    });
    assert(focus.style==='solid' && focus.width>=3 && focus.offset<=-focus.width && focus.ratio>=3,JSON.stringify(focus));
    await shot('light-focus');
  }
  await home();
  await q('[data-mobile-resume]').waitFor();
  assert.equal(rows.size, 1);
  const saved = [...rows][0];
  await page.reload();
  await openHomeTools(page);
  await q('[data-mobile-resume]').waitFor();
  await shot('resume');
  await q('[data-mobile-resume]').tap();
  await q('.light-studio').waitFor();
  assert.deepEqual([...rows], [saved]);
  await q('.v1-nav [data-section=projects]').tap();
  await q('[data-trash-project]').tap();
  await q('[data-trash-confirm]').tap();
  await q('[data-local-trash] summary').waitFor();
  assert(trash.has(saved[0]));
  await home();
  assert.equal(await q('[data-mobile-resume]').count(),0);
  await go('studio');
  await q('[data-hub-action=tools]').tap();
  await q('[data-v1-start-tool=light]').tap();
  await q('.light-studio').waitFor();
  await q('[data-save=saved]').waitFor();
  assert.equal(rows.size,2,'a new document must not resurrect or overwrite Trash');
  await q('.v1-nav [data-section=projects]').tap();
  await q('[data-local-trash] summary').tap();
  await q('[data-restore-project]').tap();
  await q('[data-project-slot="'+saved[0]+'"]').tap();
  await q('.light-studio').waitFor();
  assert.equal(trash.size,0);
  assert.equal(rows.get(saved[0])[1],saved[1][1]);
  assert.notEqual(rows.get(saved[0])[0][1],saved[1][0][1]);
  if (height>=640) {
    const box=await exposed('[data-light-add]');
    const keyboard=mode==='studio' && width===320;
    const beforeAdd=await page.evaluate(()=>scrollY);
    if (keyboard) await q('[data-light-add]').press('Enter');
    else await page.touchscreen.tap((box.left+box.right)/2,(box.top+box.bottom)/2);
    await q('[data-light-depth]').waitFor();
    assert.equal(await q('[data-light-depth]').evaluate(el=>el.matches(':focus')),keyboard);
    if (!keyboard) assert.equal(await page.evaluate(()=>scrollY),beforeAdd);
    await exposed('[data-light-depth]');
    assert.match(await q('[data-light-width]').innerText(),/^27\s/);
    await shot('light-depth');
    await q('.tool-file summary').tap();
    await q('[data-v1-pin-project]').waitFor();
  }
  // Back on the phone: every panel closes first, and with none open the button is left to Android.
  const phoneBack = () => page.evaluate(() => window.bagytBack());
  await page.goto(base + '#home');
  for (const [open, panel] of [['[data-testid=guide-toggle]','[data-testid=guide-panel]'],['.v1-find','dialog.v1-search'],['[data-v1-more]','#v1-more-dialog']]) {
    await q(open).tap();
    await q(panel).waitFor();
    assert.equal(await phoneBack(), true, panel);
    await q(panel).waitFor({state:'hidden'});
    assert.equal(await phoneBack(), false, panel);
  }
  assert.deepEqual(errors, []);
  console.log({lang,mode,width,height,ctaBottom:cta.y+cta.height,navTop:nav.y,projectCount:rows.size});
  await page.close();
}

// C acceptance. Drive the actual mobile entry. Only the host's project IPC is
// replaced. No age, graph choice, project, permission or draft is pre-seeded.
async function vertical(page, lang, rows, shot) {
  const q = s => page.locator(s);
  const nav = async section => {
    const target=q('.v1-nav [data-section='+section+']');
    if (section==='path') await q('[data-v1-more]').tap();
    await target.tap();
  };
  const home = async () => { await nav('home'); await openHomeTools(page); };
  const mode = preset => chooseSettings(page,lang,preset);
  const view = async (preset,depth) => {
    await q('[data-atlas-mode='+preset+'][data-atlas-depth='+depth+']').waitFor();
  };
  const center = locator => locator.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const kk = lang==='kk';
  await mode('guided');
  // Simulate lost viewport height, not an Android keyboard or OS insets.
  await q('.v1-find').tap();
  const query=page.getByRole('searchbox');
  await query.fill(kk?'ғарыш':'космос');
  await page.setViewportSize({width:320,height:280});
  const first=q('.v1-matches [data-match]').first();
  await first.waitFor();
  await query.press('ArrowDown');
  assert(await first.evaluate(el=>el===document.activeElement));
  await center(first);
  const reach=await first.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    return {list:el.parentElement.clientHeight,target:r.height,
      hit:[-20,0,20].every(dy=>el.contains(document.elementFromPoint(x,y+dy)))};
  });
  assert(reach.list>=44 && reach.target>=44 && reach.hit,JSON.stringify(reach));
  await shot('search-short');
  await page.setViewportSize({width:320,height:640});
  await q('.v1-search-line button').tap();
  await q('.v1-search[open]').waitFor({state:'hidden'});
  await q('[data-guided-choice="phenomenon:light"]').tap();
  if (!kk) {
    await center(q('[data-approach=guided]'));
    await shot('guided');
  }
  await q('[data-guided-open="phenomenon:light"]').tap();
  await q('[data-atlas-node="phenomenon:light"]').waitFor();
  await view('guided','guided');
  const distance=q('[data-probe-distance]');
  await distance.fill('50');
  await q('[data-topic-options] summary').tap();
  for (const level of ['compare','studio','auto']) {
    await q('[data-topic-depth]').selectOption(level);
    await view('guided',level==='auto'?'guided':level);
    assert.equal(await distance.inputValue(),'50','changing depth reset the trial');
    // Similar triangles: 16 cm at 50 cm from the lamp on a screen 120 cm away.
    assert.match(await q('[data-probe-width]').innerText(),/^38[,.]4\s/);
    assert.equal(await q('[data-probe-pin]').count(),Number(level!=='auto'));
    assert.equal(await q('[data-probe-size]').count(),Number(level==='studio'));
  }
  await home();

  // Override one subject without switching the entire child to "advanced".
  await q('[data-mobile-globe]').tap();
  await view('guided','guided');
  await q('[data-earth-mode=motion]').tap();
  await q('[data-earth-place]').selectOption('7');
  await q('[data-earth-day="353.75"]').tap();
  await q('[data-topic-options] summary').tap();
  await q('[data-topic-depth]').selectOption('studio');
  await view('guided','studio');
  await q('[data-evidence-depth=studio]').waitFor();
  assert.equal(await q('[data-earth-place]').inputValue(),'7','override reset latitude');
  assert.ok(Math.abs(Number(await q('[data-earth-daylight]').getAttribute('data-earth-daylight'))-15.426)<0.03);
  await q('[data-topic-help]').tap();
  await q('[data-topic-example]').waitFor();
  await view('guided','studio');
  await home();

  const role = kk?'profession:evidence-curator':'profession:evidence';
  await q('[data-home-catalog=profession]').tap();
  await q('[data-atlas-open="'+role+'"]').tap();
  await q('[data-atlas-link="phenomenon:evidence-charyn"]').tap();
  await view('guided','guided');
  await q('[data-charyn-history][data-reading-depth=guided]').waitFor();
  await q('[data-charyn-role='+(kk?'curator':'historian')+'][aria-pressed=true]').waitFor();
  if (kk) await q('[data-charyn-role=historian]').tap();

  // Independent sources: adilet.zan.kz/rus/docs/P040000213_ (park, 2004),
  // unesco.org/en/mab/charyn (MAB designation, 2018). Neither establishes
  // the first visitor date, even in conjunction with a modern photograph.
  const ask = question => q('[data-charyn-question='+question+']').tap();
  const source = id => q('[data-charyn-source='+id+']').tap();
  const verdict = async year => {
    const result = q('[data-charyn-verdict='+(year?'supported':'unsupported')+']');
    await result.waitFor();
    if (year) assert.match(await result.innerText(),new RegExp('\\b'+year+'\\b'));
  };
  await ask('reserve');
  await verdict();
  await source('photo'); await verdict();
  await source('decree'); await verdict();
  await ask('park'); await verdict(2004);
  await source('unesco'); await ask('visitors'); await verdict();
  await ask('reserve'); await verdict(2018);
  await source('unesco'); await verdict();
  await source('unesco'); await verdict(2018);
  await q('[data-charyn-role=curator]').tap();
  const metaphor = kk?/мұнара/i:/башн/i;
  assert.doesNotMatch(await q('[data-reading-caption]').innerText(),metaphor);
  await q('[data-reading-detail=image]').check();
  assert.match(await q('[data-reading-caption]').innerText(),metaphor);
  assert.equal(rows.size,0,'discovery created an unsolicited project');
  await center(q('[data-reading-caption]'));
  await shot('caption');
  await q('[data-charyn-guide]').tap();
  await q('[data-field-work=charyn] [data-guide-mode=guided]').waitFor();
  await q('[data-save=saved]').waitFor();
  assert.equal(await q('[data-earth-source]').count(),0);
  assert.equal(rows.size,1);
  const [slot,seed] = [...rows][0];
  const document = JSON.parse(seed[1]);
  const guide = document.extensions['audio-guide-v1'];
  assert.equal(document.v,2);
  assert.equal(guide.stops.length,2);
  for(const l of ['ru','kk']) {
    assert.match(guide.stops[0][l],/2018/);
    assert.match(guide.stops[1][l],l==='ru'?/башн/i:/мұнара/i);
  }
  const script = q('[data-guide-text='+lang+']');
  assert.equal(await q('[data-guide-text]').count(),1);
  assert.equal(await script.inputValue(),guide.stops[0][lang]);
  await q('[data-guide-stop="1"]').tap();
  assert.equal(await script.inputValue(),guide.stops[1][lang]);
  await q('[data-guide-stop="0"]').tap();
  assert.equal(await script.inputValue(),guide.stops[0][lang]);
  const edit = guide.stops[0][lang]+(kk?' Өз сауалым.':' Мой вопрос.');
  await script.fill(edit);
  await page.setViewportSize({width:640,height:320});
  assert.equal(await script.inputValue(),edit);
  await page.setViewportSize({width:320,height:640});
  await page.reload();
  await q('[data-draft-prompt=guide] [data-draft-restore]').tap();
  assert.equal(await script.inputValue(),edit);
  assert.deepEqual(rows.get(slot),seed,'draft silently committed');
  await q('[data-guide-save]').tap();
  await q('[data-v1-pin-project][aria-pressed=false]:enabled').tap();
  await q('[data-v1-pin-project][aria-pressed=true]').waitFor();
  const saved = rows.get(slot);
  guide.stops[0][lang]=edit;
  assert.deepEqual(JSON.parse(saved[1]).extensions,document.extensions,'changed unrelated content');

  const pin=q('[data-v1-path-project="'+slot+'"]');
  await nav('path');
  await pin.waitFor();
  const note = q('#v1-path-note');
  const privateNote = 'private-local-'+lang;
  await note.fill(privateNote);
  await page.reload();
  await q('[data-draft-prompt=path-note]').waitFor();
  assert.equal(await note.inputValue(),'');
  assert.equal(await note.isEditable(),false);
  await q('[data-draft-prompt=path-note] [data-draft-restore]').tap();
  assert.equal(await note.inputValue(),privateNote);
  await q('[data-path-save]').tap();
  await q('[data-v1-path] form [role=status]').waitFor();

  for (const preset of ['guided','studio']) {
    await home();
    await mode(preset);
    const id=preset==='guided'?'phenomenon:evidence-charyn':'profession:plan';
    await q('[data-'+preset+'-choice="'+id+'"]').tap();
    if (preset==='studio') await q('[data-studio-new=plan]:enabled').waitFor();
    if (kk && preset==='studio') {
      await center(q('[data-approach=studio]'));
      await shot('studio');
    }
    await q('[data-'+preset+'-open="'+id+'"]').tap();
    await q('[data-atlas-node="'+id+'"]').waitFor();
    await view(preset,preset);
    await nav('path');
    assert.equal(await note.inputValue(),privateNote);
    await pin.tap();
    await q('[data-guide-mode='+preset+']').waitFor();
    assert.equal(await q('[data-guide-text]').count(),preset==='guided'?1:2);
    assert.equal(await script.inputValue(),edit);
    if (preset==='studio') {
      await q('[data-guide-pace]').press('Home');
      assert.equal(await q('[data-guide-pace]').inputValue(),'60');
    }
    assert.deepEqual([...rows],[[slot,saved]],'preset changed the stored project');
  }
  await page.reload();
  await q('[data-guide-mode=studio]').waitFor();
  assert.equal(await script.inputValue(),edit);
  const replay=async()=>{
    await q('[data-charyn-reopen]').tap();
    await q('[data-charyn-replay]').waitFor();
    await q('[data-charyn-role=curator][aria-pressed=true]').waitFor();
    assert(await q('[data-reading-detail=image]').isChecked());
    await q('[data-charyn-role=historian]').tap();
    await q('[data-charyn-question=reserve][aria-pressed=true]').waitFor();
    assert.equal(await q('[data-charyn-source][aria-pressed=true]').count(),3);
    await verdict(2018);
  };
  await replay();
  await source('unesco'); await verdict();
  await q('[data-charyn-replay] button').tap();
  await replay(); // A comparison is not an edit to the source record.
  await q('[data-charyn-replay] button').tap();
  assert.equal(await script.inputValue(),edit);
  assert.deepEqual([...rows],[[slot,saved]],'source replay changed the project');
  await center(script);
  await shot('return');
  await q('[data-family-prepare]').waitFor();
  assert.equal(await q('[data-family-code],[data-family-revoke]').count(),0);
  // Mobile CSP forbids fetch(blob:); decode and compare the displayed pixels in place.
  const pixels = selector => q(selector).evaluate(async el=>{
    if (el instanceof HTMLImageElement) {
      if (!el.src.startsWith('blob:')) throw Error('Not a local preview');
      await el.decode();
    }
    const w=el.naturalWidth||el.width,h=el.naturalHeight||el.height;
    const ctx=new OffscreenCanvas(w,h).getContext('2d');
    ctx.drawImage(el,0,0);
    const bytes=ctx.getImageData(0,0,w,h).data;
    if (!bytes.some((v,i)=>v!==bytes[i%4])) throw Error('Empty snapshot');
    return [w,h,...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))];
  });
  const live=await pixels('canvas[data-guide-canvas=live]');
  await q('[data-family-prepare]').tap();
  await q('[data-family-share]:enabled').waitFor();
  assert.deepEqual(await pixels('[data-family-owner] img'),live,'preview is not the selected canvas');
  assert.equal(await q('[data-family-code]').count(),0,'preview auto-granted access');
  await q('[data-family-share]').tap();
  const code = (await q('[data-family-code]').innerText()).trim();
  assert.ok(code.length>0);
  await q('[data-family-owner] a[href="#family"]').tap();
  const unlock = async () => {
    await q('[data-family-input]').fill(code);
    await q('[data-family-open]').tap();
  };
  await unlock();
  assert.deepEqual(await pixels('[data-family-result] img'),live,'family received a different image');
  assert.equal(await q('[data-guide-text],#v1-path-note,[data-project-slot]').count(),0);
  assert.ok(!(await q('body').innerText()).includes(privateNote));
  assert.ok(!page.url().includes(code));
  await q('.v1-family-entry main > button').tap();
  await nav('path');
  await pin.tap();
  await q('[data-family-revoke]').tap();
  await q('[data-family-prepare]').waitFor();
  await page.goto(base+'/#family');
  await unlock();
  await q('[data-family-viewer] [role=alert]').waitFor();
  assert.equal(await q('[data-family-result]').count(),0);
  assert.deepEqual([...rows],[[slot,saved]],'local note or family grant changed the project');
  console.log('Mobile dist + synthetic IPC',lang,'320x640: topic explanation, two sources, retraction, two-stop Guide, drafts, rotation, pin, local family revoke');
}

(async () => {
  const browser = await chromium.launch();
  try {
    if (process.argv.includes('--logic-access')) {
      for (const lang of ['ru','kk']) await check(browser,lang,'logic-access',320,640);
      return;
    }
    if (process.argv.includes('--engineering')) {
      for (const lang of ['ru','kk']) await check(browser, lang, 'engineering', 390, 800);
      return;
    }
    if (process.argv.includes('--flagship')) {
      for (const lang of ['ru','kk']) await check(browser, lang, 'flagship', 320, 640);
      return;
    }
    if (process.argv.includes('--vertical')) {
      for (const lang of ['ru','kk']) await check(browser, lang, 'vertical', 320, 640);
      return;
    }
    await check(browser, 'ru', 'studio', 390, 800);
    await check(browser, 'kk', 'guided', 320, 640);
    await check(browser, 'ru', 'studio', 320, 640);
    await check(browser, 'kk', 'studio', 730, 420);
  } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});
