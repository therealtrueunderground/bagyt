// Run against a served production Web build: BAGYT_URL=http://127.0.0.1:4179 node tests/v1-slice-browser.cjs
// Each run uses isolated synthetic profiles. No instrumentation of application state.
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const url = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname), 'loopback only');
const shots = process.env.BAGYT_V1_SHOTS;
const nav = {
  ru: ['Курсы','Лаборатории'],
  kk: ['Курстар','Зертханалар'],
};
const scripts = {ru:'Как река меняет берег?', kk:'Өзен жағалауды қалай өзгертеді?'};

// Compare actual image pixels, not filenames or renderer-supplied metadata.
async function raster(locator,maxEdge=Infinity) {
  return locator.evaluate(async (el,limit) => {
    if (el instanceof HTMLImageElement) {
      await el.decode();
      if (!el.src.startsWith('blob:') || (await fetch(el.src)).headers.get('content-type') !== 'image/png')
        throw new Error('Not a private PNG');
    }
    const canvas = document.createElement('canvas');
    const w = el.naturalWidth || el.width, h = el.naturalHeight || el.height;
    const ratio = Math.min(1,limit/Math.max(w,h));
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(el,0,0,canvas.width,canvas.height);
    const bytes = ctx.getImageData(0,0,canvas.width,canvas.height).data;
    if (!bytes.some((v,i) => v !== bytes[i%4])) throw new Error('Blank raster');
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))];
  },maxEdge);
}

async function family(page,tool,shot) {
  const q = s => page.locator(s);
  const live = await raster(q('canvas[data-'+tool+'-canvas=live]'));
  assert.equal(await q('[data-family-code],[data-family-revoke]').count(),0);
  await q('[data-family-prepare]').click();
  assert.deepEqual(await raster(q('[data-family-owner] img')),live,'preview differs from work');
  assert.equal(await q('[data-family-revoke]').count(),0);
  await q('[data-family-share]').click();
  const key = (await q('[data-family-code]').innerText()).trim();
  assert(/^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/.test(key));
  assert(!page.url().includes(key));
  assert.deepEqual(await q('[data-family-owner] a').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),['#family']);
  const viewer = await page.context().newPage();
  await viewer.goto(url.origin+'/#family');
  const input = viewer.locator('[data-family-input]');
  const result = viewer.locator('[data-family-result] img');
  async function submit(code,ok) {
    await input.fill(code);
    await viewer.locator('[data-family-open]').click();
    if (ok) await result.waitFor();
    else {
      await viewer.locator('[data-family-viewer] [role=alert]').waitFor();
      assert.equal(await input.inputValue(),'');
      assert.equal(await result.count(),0);
    }
    assert(!viewer.url().includes(key));
    assert.equal(await viewer.locator('.v1-nav,[data-project-slot],[data-family-owner],[data-match]').count(),0);
  }
  await submit((key[0]==='A'?'B':'A')+key.slice(1),false);
  await submit(key,true);
  assert.deepEqual(await raster(result),live,'family image differs from chosen canvas');
  await shot(tool+'-viewer',viewer);
  await q('[data-family-revoke]').click();
  await q('[data-family-prepare]').waitFor();
  await input.waitFor();
  await viewer.reload();
  await submit(key,false);
  await viewer.close();
}

async function review(browser,lang,width) {
  const errors = [];
  const touch=width===320;
  const ctx = await browser.newContext({viewport:{width,height:width>500?900:780},hasTouch:touch,reducedMotion:'reduce'});
  ctx.setDefaultTimeout(20000);
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  ctx.on('request',r=>{if (/^https?:/.test(r.url()) && new URL(r.url()).origin!==url.origin) errors.push('nonlocal request')});
  const page = openHidden(await ctx.newPage());
  const q = s=>page.locator(s);
  let taps=0;
  async function activate(s) {
    const button=q(s);
    if(!touch)return button.press('Enter');
    await button.waitFor();
    const bounds=await button.boundingBox();
    assert(bounds&&bounds.width>=44&&bounds.height>=44,'small touch target: '+s);
    await button.tap();
    taps++;
  }
  // Main destinations are in the bar, the rest one tap away in "More".
  const go = async id=>{
    const direct=q('.v1-nav > [data-section='+id+']:visible');
    if (await direct.count()) return direct.click();
    if (id==='home') return q('.v1-brand').click();
    await q('[data-v1-more]').click();
    await q('#v1-more-dialog [data-section='+id+']').click();
  };
  async function shot(name,p=page) {
    await p.evaluate(()=>document.fonts.ready.then(()=>window.scrollTo(0,0)));
    const overflow = await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    if (overflow>0) errors.push(name+': horizontal overflow '+overflow);
    if (shots) await p.screenshot({animations:'disabled',path:path.join(shots,lang+'-'+width+'-'+name+'.png')});
  }
  try {
    await page.goto(url.origin);
    await q('.v1-nav').waitFor();
    await q('.v1-top button').filter({hasText:/Настройки|Баптаулар/}).click();
    await q('.web-settings select').selectOption(lang);
    const bar=await q('.v1-nav > [data-section] .v1-destination-copy > span').allTextContents();
    assert.deepEqual(bar.filter(n=>nav[lang].includes(n)),nav[lang],'courses first, then laboratories');
    for (const depth of ['guided','studio']) {
      await q('input[name=web-depth][value='+depth+']').check();
      await go('home');
      await q('.v1-shell[data-help-mode='+depth+']').waitFor();
      await shot('home-'+depth);
      if (depth==='guided') await q('.v1-top button').filter({hasText:/Настройки|Баптаулар/}).click();
    }
    const slots = new Set();
    for (const tool of ['light','guide']) {
      const light = tool==='light';
      const id = light?'phenomenon:light':'profession:guide';
      const title = light ? (lang==='ru'?'Почему тень растёт?':'Көлеңке неге үлкейеді?')
                          : (lang==='ru'?'Автор аудиогида':'Аудиогид авторы');
      await page.keyboard.press('Control+k');
      await q('dialog[open] [role=searchbox]').fill(title);
      await shot(tool+'-search');
      await q('dialog [data-match]').filter({hasText:title}).first().click();
      await q('[data-atlas-node="'+id+'"]').waitFor();
      const related = q('[data-atlas-link]').first();
      await related.click();
      await q('[data-atlas-link="'+id+'"]').click();
      const probe = q('[data-probe='+tool+']');
      if (light) {
        const before = await probe.locator('[data-probe-width]').innerText();
        await probe.locator('[data-probe-distance]').fill('49');
        assert.notEqual(await probe.locator('[data-probe-width]').innerText(),before);
      } else {
        for (const l of ['ru','kk']) await probe.locator('[data-probe-text='+l+']').fill(scripts[l]);
      }
      await shot(tool+'-atlas');
      await probe.locator('[data-probe-continue]').click();
      const field = q(light?'[data-light-depth]':'[data-guide-text='+lang+']');
      assert.equal(await field.inputValue(),light?'49':scripts[lang]);
      if (!light) for (const l of ['ru','kk']) assert.equal(await q('[data-guide-text='+l+']').inputValue(),scripts[l]);
      const final = light?'54':scripts[lang]+' '+(lang==='kk'?'Құмға қара.':'Посмотри на песок.');
      await q('[data-family-prepare]').waitFor();
      await field.fill(final);
      await q('[data-family-prepare]').waitFor({state:'hidden'});
      await q('[data-'+tool+'-save]').click();
      await q('[data-save=saved]').waitFor();
      await q('[data-family-prepare]').waitFor();
      // Undo after Apply is a *draft*, never a destructive database rollback.
      await activate('[data-edit-undo]');
      assert.equal(await field.inputValue(),light?'49':scripts[lang]);
      await q('[data-family-prepare]').waitFor({state:'hidden'});
      await activate('[data-edit-redo]');
      assert.equal(await field.inputValue(),final);
      assert(await q('[data-'+tool+'-save]').isDisabled());
      await q('[data-family-prepare]').waitFor();
      await page.reload();
      assert.equal(await field.inputValue(),final,'reload lost saved edit');
      assert(await q('[data-edit-undo]').isDisabled(),'undo crossed the session boundary');
      await shot(tool+'-editor');
      await go('projects');
      const entries = q('[data-project-slot]');
      await entries.nth(slots.size).waitFor();
      const ids = await entries.evaluateAll(list=>list.map(b=>b.dataset.projectSlot));
      const fresh = ids.filter(k=>!slots.has(k));
      assert.equal(fresh.length,1,'one saved work per route');
      const slot = fresh[0];
      slots.add(slot);
      await shot(tool+'-projects');
      await q('[data-project-slot="'+slot+'"]').click();
      assert.equal(await field.inputValue(),final);
      const thumbnail = await raster(q('canvas[data-'+tool+'-canvas=live]'),320);
      await q('[data-v1-pin-project][aria-pressed=false]').click();
      await go('path');
      const pinned = q('[data-v1-path-project="'+slot+'"]');
      assert.deepEqual(await raster(pinned.locator('[data-v1-thumb]')),thumbnail,'not the selected work');
      await page.reload();
      assert.deepEqual(await raster(pinned.locator('[data-v1-thumb]')),thumbnail,'pin did not persist');
      assert.equal(await q('[data-v1-path-project]').count(),slots.size);
      await shot(tool+'-path');
      await pinned.click();
      assert.equal(await field.inputValue(),final);
      await family(page,tool,shot);
      console.log(lang,width,tool,'handoff, edit, reopen, pin, PNG, deny, allow, revoke');
    }
    for (const tool of ['guide','light']) {
      await go('workshop');
      const start = q('[data-v1-start-tool='+tool+']');
      await start.waitFor();
      assert.deepEqual((await q('[data-v1-start-tool]').evaluateAll(nodes=>nodes.map(node=>node.dataset.v1StartTool))).sort(),
        ['guide','light','lunar','plan']);
      await shot('workshop');
      await start.click();
      await q('[data-'+tool+'-save]').waitFor();
      assert.equal(await q('[data-probe],[data-family-code],[data-family-revoke]').count(),0);
      await q('[data-v1-pin-project][aria-pressed=false]').waitFor();
      const light = tool==='light';
      const field = q(light?'[data-light-depth]':'[data-guide-text='+lang+']');
      const value = light?'62':lang==='ru'?'Откуда прилетают птицы?':'Құстар қайдан ұшып келеді?';
      const save=q('[data-'+tool+'-save]');
      assert(await save.isDisabled());
      await activate('[data-first-open]');
      await q('[data-first-skip]').press('Escape');
      assert(await q('[data-first-open]:focus').count());
      assert.equal(await q('[data-first-open]').getAttribute('aria-expanded'),'false');
      await activate('[data-first-open]');
      assert(await save.isDisabled(),'opening hints must not mutate the draft');
      if (light) {
        assert.equal(await q('[data-light-width]').count(),0);
        await activate('[data-light-choose]');
        await q('.ls-add select:focus').waitFor();
        await activate('[data-light-add]');
        if(!touch)await q('[data-light-depth]:focus').waitFor();
        assert.equal(await field.inputValue(),'80');
        assert.equal(await q('[data-light-width]').innerText(),'27 см');
        await activate('[data-light-try]');
        assert.equal(await field.inputValue(),'40');
        assert.equal(await q('[data-light-width]').innerText(),'54 см');
        assert.match(await q('[data-light-reading]').innerText(),/27 → 54/);
        await activate('[data-light-try]');
        assert.equal(await field.inputValue(),'80','the comparison must be reversible');
      } else {
        assert.equal(await field.inputValue(),'');
        await q('[data-guide-title]').fill(lang==='ru'?'Озеро':'Көл');
        await activate('[data-guide-write]');
        await q('[data-guide-text='+lang+']:focus').waitFor();
      }
      await field.fill(value);
      if (!light) {
        await activate('[data-guide-rehearse]');
        const line=q('[data-guide-script] [aria-current=step]:focus');
        assert.equal(await line.innerText(),value);
        await activate('[data-guide-return]');
        await activate('[data-guide-other]');
        const other=lang==='ru'?'kk':'ru';
        assert.equal(await q('[data-guide-text='+other+']:focus').inputValue(),'');
        assert.equal(await q('[data-guide-rehearse]').count(),0,'no substitute translation');
        await activate('[data-guide-other]');
        assert.equal(await field.inputValue(),value);
        assert.match(await q('[data-guide-estimate]').innerText(),/2 с/);
      }
      await activate('[data-first-skip]');
      assert.equal(await field.inputValue(),value,'closing help lost a real edit');
      const count=()=>q(light?'.ls-inspector [aria-pressed]':'[data-guide-stop]').count();
      assert.equal(await count(),1);
      await activate('[data-'+tool+'-copy]');
      assert.equal(await count(),2);
      assert.equal(await field.inputValue(),value);
      await activate('[data-edit-undo]');
      assert.equal(await count(),1);
      await activate('[data-edit-redo]');
      assert.equal(await count(),2);
      await activate('[data-edit-undo]');
      assert.equal(await count(),1);
      if(light&&!touch) {
        // A continuous direct manipulation is one step, not 16 micro-edits.
        const stage=q('[data-light-canvas=live]');
        await stage.scrollIntoViewIfNeeded();
        const rect=await stage.boundingBox();
        const centre=q('[data-light-centre]');
        const before=await centre.textContent();
        await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
        await page.mouse.down();
        await page.mouse.move(rect.x+rect.width*.68,rect.y+rect.height/2,{steps:16});
        await page.mouse.up();
        const moved=await centre.textContent();
        assert.notEqual(moved,before);
        assert(await q('[data-edit-redo]').isDisabled(),'new operation retained a stale branch');
        await field.press('Control+z');
        assert.equal(await centre.textContent(),before);
        await field.press('Control+Shift+z');
        assert.equal(await centre.textContent(),moved);
        await activate('[data-edit-undo]');
      }
      console.log(lang,width,tool,'copy + undo/redo; applied versions remain intact'+(light&&!touch?'; one drag = one action':''));
      if (!light) {
        if(touch){
          await activate('[data-guide-add]');
          const rail=q('.guide-stops');
          const metrics=await rail.evaluate(r=>{
            const {left,right}=r.getBoundingClientRect();
            return Array.from(r.querySelectorAll('button'),el=>{
              const box=el.getBoundingClientRect();
              return Math.round(Math.min(right,box.right)-Math.max(left,box.left));
            });
          });
          assert.equal(metrics.length,2);
          assert(metrics.every(w=>w>=44),'touch stops hidden by chrome');
          await activate('[data-guide-stop="0"]');
          assert.equal(await field.inputValue(),value);
          console.log(lang,'Web 320px, visible guide stops (px):',metrics);
        }
        // Selecting another saved work via search must not silently discard an editor draft.
        let confirms = 0;
        const cancel = async dialog=>{ if(dialog.type()==='confirm') confirms++; await dialog.dismiss(); };
        page.on('dialog',cancel);
        await page.keyboard.press('Control+k');
        const projectName = lang==='kk'?'Жарық театры':'Театр света';
        await q('dialog[open] [role=searchbox]').fill(projectName);
        await q('dialog [data-match]').filter({hasText:projectName}).filter({hasText:nav[lang][3]}).first().click();
        await q('dialog[open]').waitFor({state:'hidden'});
        page.off('dialog',cancel);
        assert.equal(confirms,1,'dirty editor was switched without confirmation');
        assert.equal(await field.inputValue(),value);
      }
      await q('[data-family-prepare]').waitFor({state:'hidden'});
      await q('[data-'+tool+'-save]').click();
      await q('[data-save=saved]').waitFor();
      await q('[data-family-prepare]').waitFor();
      await page.reload();
      assert.equal(await field.inputValue(),value);
    }
    console.log(lang,width,'first actions: reversible light, rehearsal & return, skip, reopen; synthetic Web taps:',taps);
    await go('projects');
    await page.waitForFunction(()=>document.querySelectorAll('[data-project-slot]').length===4 &&
      [...document.querySelectorAll('[data-project-slot] [data-v1-thumb]')].filter(el=>el.naturalWidth>0).length===2);
    const names = await q('[data-project-slot]').allTextContents();
    assert.equal(new Set(names).size,4,'duplicate titles are indistinguishable');
    await shot('projects-pinned');
    await go('home');
    await q('.hl-resume button').waitFor();
    await shot('home-returning');
    await q('.hl-resume button').click();
    assert.equal(await q('[data-light-depth]').inputValue(),'62');
    await go('path');
    await page.waitForFunction(()=>document.querySelectorAll('[data-v1-path-project] [data-v1-thumb]').length===2);
    assert.deepEqual(new Set(await q('[data-v1-path-project]').evaluateAll(list=>list.map(b=>b.dataset.v1PathProject))),slots,
      'pin list differs from the two deliberate choices');
    const note = q('#v1-path-note');
    const question = lang==='kk'?'Көлеңке неге өзгереді?':'Что изменит тень?';
    await note.fill(question);
    const guard = async navigate=>{
      const decision = page.waitForEvent('dialog');
      const action = navigate();
      const dialog = await decision;
      assert.equal(dialog.type(),'confirm');
      await dialog.dismiss();
      await action;
      await page.waitForURL(u => u.origin === url.origin && u.hash === '#path');
      assert.equal(await note.inputValue(),question,'cancelled navigation discarded note');
    };
    await guard(()=>go('home'));
    await page.keyboard.press('Control+k');
    await q('dialog[open] [role=searchbox]').fill(lang==='kk'?'Қос тілді аудиогид':'Двуязычный аудиогид');
    await guard(()=>q('dialog [data-match]').first().click());
    await q('form:has(#v1-path-note) button[type=submit]').click();
    await q('form:has(#v1-path-note) [role=status]').waitFor();
    await go('home');
    await q('.hl-resume button').waitFor();
    await go('path');
    await note.waitFor();
    await page.reload();
    assert.equal(await note.inputValue(),question,'saved note did not survive reload');
    console.log(lang,width,'direct starts + pin identities + duplicate labels + resume + note guard & reload');
    assert.deepEqual(errors,[]);
  } finally { await ctx.close(); }
}
async function slowStudio(browser){
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:1024,height:800}});
  const page=openHidden(await ctx.newPage());
  page.setDefaultTimeout(20000);
  const q=s=>page.locator(s);
  let release;
  const hold=new Promise(resolve=>{release=resolve});
  const asset=/\/assets\/light-studio-[^/?]+\.js(?:\?|$)/u;
  try{
    await page.goto(url.origin+'/#home');
    await q('[data-home-start=light]').click();
    await q('canvas[data-light-canvas=live]').waitFor();
    await q('[data-save=saved]').waitFor();
    await q('[data-v1-more]').click();await q('#v1-more-dialog [data-section=projects]').click();
    await page.route(asset,async route=>{await hold;await route.continue()});
    await page.reload();
    const requested=page.waitForRequest(req=>asset.test(req.url()));
    await q('button.vp-open[data-project-slot]').first().click();
    await requested;
    assert.equal(await q('canvas[data-light-canvas=live]:visible').count(),0);
    assert.equal(await q('[data-v1-pin-project]:visible').count(),0);
    release();
    await q('canvas[data-light-canvas=live]').waitFor();
    await q('[data-v1-pin-project]').click();
    await q('[data-v1-more]').click();await q('#v1-more-dialog [data-section=path]').click();
    const img=q('[data-v1-path-project] [data-v1-thumb]');
    await img.waitFor();
    await raster(img);
    await page.reload();
    await raster(img);
    console.log('Delayed light module: pin waits for the real canvas, PNG survives reload');
  } finally {release();await ctx.close();}
}

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.BAGYT_CHROMIUM || undefined});
  try {
    console.log('Chromium',browser.version());
    for (const [lang,w] of [['ru',1366],['kk',320],['ru',320]]) {
      try { await review(browser,lang,w); }
      catch(e) { console.error(lang,w,String(e.stack).replace(/\b[0-9A-F]{4}(?:-[0-9A-F]{4}){7}\b/g,'[redacted]')); process.exitCode=1; }
    }
    await slowStudio(browser);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e.message);process.exitCode=1});
