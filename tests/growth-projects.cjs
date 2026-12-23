// Synthetic guests. Run only against a BAĞYT loopback production build; no app state injected.
// BAGYT_URL=http://127.0.0.1:4179 node tests/growth-projects.cjs
const openHidden=require('./lesson-steps.cjs');
const siteSection=require('./site-section.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const url = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const shots = process.env.BAGYT_V1_SHOTS;

async function pixels(el, cut = Infinity) {
  return el.evaluate(async (el,cut) => {
    if(el instanceof HTMLImageElement) {
      await el.decode();
      if (!el.src.startsWith('blob:') || (await fetch(el.src)).headers.get('content-type')!=='image/png') throw Error('Not a PNG');
    }
    const width = el.naturalWidth || el.width, height = el.naturalHeight || el.height;
    const scale = Math.min(1,cut/Math.max(width,height));
    const copy = document.createElement('canvas');
    copy.width = Math.round(width*scale); copy.height = Math.round(height*scale);
    const ctx = copy.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(el,0,0,copy.width,copy.height);
    const bytes = ctx.getImageData(0,0,copy.width,copy.height).data;
    if(!bytes.some((v,i)=>v!==bytes[i%4])) throw Error('Blank raster');
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
  },cut);
}

async function check(browser,lang,width) {
  const ctx = await browser.newContext({viewport:{width,height:width<500?780:920},hasTouch:width<500,reducedMotion:'reduce'});
  const issues = [];
  ctx.setDefaultTimeout(7000);
  ctx.on('page',p=>p.on('pageerror',e=>issues.push(e.message)));
  ctx.on('request',r=>{if(/^https?:/.test(r.url())&& new URL(r.url()).origin!==url.origin)issues.push('nonlocal request')});
  const p = openHidden(await ctx.newPage());
  const q = sel=>p.locator(sel);
  const nav = name=>siteSection(p,name);
  const title=lang==='ru'?'Три стола для книжного клуба':'Кітап клубына арналған үш үстел';
  const label=title+(lang==='ru'?' · копия':' · көшірме');
  const note=lang==='ru'?'Хочу сравнить с залом библиотеки.':'Кітапхана залымен салыстырып көргім келеді.';
  const saved=()=>q('[data-save=saved]').waitFor();
  const canvas=q('canvas[data-plan-ready=true][data-dragging=false]');
  const row=id=>q('[data-project-slot="'+id+'"]');
  const item=q('[data-project-slot]');
  const rows=()=>item.evaluateAll(list=>list.map(it=>it.dataset.projectSlot));
  const ids=async n=>{await p.waitForFunction(n=>document.querySelectorAll('[data-project-slot]').length===n,n);return rows()};
  async function shot(id) {
    await p.evaluate(()=>document.fonts.ready.then(()=>scrollTo(0,0)));
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'overflow '+id);
    if(shots)await p.screenshot({animations:'disabled',path:path.join(shots,lang+'-'+width+'-'+id+'.png')});
  }
  const share=async()=>{
    await q('[data-family-prepare]').click();
    const digest=await pixels(q('[data-family-owner] img'));
    assert.deepEqual(digest,await pixels(canvas,2048),'preview is not actual canvas');
    await q('[data-family-share]').click();
    const key=(await q('[data-family-code]').innerText()).trim();
    assert.equal(key.length,39);
    assert(!p.url().includes(key));
    return {digest,key};
  };
  const verify = async(viewer,grant,accepted)=>{
    await viewer.goto(url.origin+'/#family');
    const field=viewer.locator('[data-family-input]');
    await field.fill(grant.key);
    await viewer.locator('[data-family-open]').click();
    if(accepted){
      assert.deepEqual(await pixels(viewer.locator('[data-family-result] img')),grant.digest,'wrong project opened');
    }else{
      await viewer.locator('[data-family-viewer] [role=alert]').waitFor();
      assert.equal(await viewer.locator('[data-family-result]').count(),0);
    }
    const text=await viewer.locator('body').innerText();
    assert(!text.includes(title)&&!text.includes(note)&&!viewer.url().includes(grant.key));
    assert.equal(await viewer.locator('.v1-nav,[data-project-slot],textarea,[data-family-owner]').count(),0);
  };
  try{
    await p.goto(url.origin+'/?lang='+lang+'#workshop');
    await q('[data-v1-start-tool=plan]').click();
    await canvas.waitFor();
    if (width<670) await q('.compact-tools').click();
    await q('#project-title').fill(title);
    await q('#project-title').press('Enter');
    await saved();
    if (width<670) await q('.compact-tools').click();
    for(let i=0;i<3;i++){
      await q('[data-add=table]').click();
      await saved();
      for(const [axis,val] of [['x',70+155*i],['y',100+35*i]]) {
        const input=q('[data-coordinate='+axis+']');
        await input.fill(String(val)); await input.press('Enter'); await saved();
        assert.equal(await input.inputValue(),String(val));
      }
    }
    await canvas.waitFor();
    await shot('plan');
    const thumb=await pixels(canvas,320);
    await q('[data-v1-pin-project][aria-pressed=false]').click();
    const original=await share();
    await nav('projects');
    const [id]=await ids(1);
    assert.deepEqual(await pixels(row(id).locator('[data-v1-thumb]')),thumb);
    const duplicate=q('[data-duplicate-project="'+id+'"]');
    await row(id).focus();
    await p.keyboard.press('Tab');
    assert(await duplicate.evaluate(el=>el===document.activeElement),'copy not separate tab stop');
    await p.keyboard.press('Enter');
    const list=await ids(2);
    assert.equal(list[0],id,'duplicate should not automatically replace selection');
    const copy=list[1];
    assert.equal(await row(copy).locator('bdi').innerText(),label);
    assert.equal(await row(copy).locator('[data-v1-thumb]').count(),0,'pinned automatically');
    await shot('managed');
    const find=q('[data-v1-project-search]');
    const sort=q('[data-v1-project-sort]');
    await sort.selectOption('asc');
    assert.deepEqual(await rows(),[id,copy]);
    await sort.selectOption('desc');
    assert.deepEqual(await rows(),[copy,id]);
    await find.fill(lang==='ru'?'КОПИЯ  ТРИ':'КӨШІРМЕ  ҮШ');
    assert.deepEqual(await rows(),[copy]);
    await q('[data-v1-project-pinned]').click();
    assert.equal(await item.count(),0,'unpinned copy is visible under pinned filter');
    await q('.vp-empty button').click();
    assert.equal(await find.inputValue(),'');
    assert.deepEqual(await rows(),[copy,id]);
    await row(copy).click();
    await saved();
    assert.equal(await q('button.object').count(),3);
    await q('[data-family-prepare]').waitFor();
    assert.equal(await q('[data-family-revoke],[data-family-code]').count(),0,'copy inherited existing grant');
    assert.equal(await q('[data-v1-pin-project]').getAttribute('aria-pressed'),'false');
    await q('[data-add=bench]').click();
    await saved(); await canvas.waitFor();
    assert.equal(await q('button.object').count(),4);
    const second=await share();
    assert(second.key!==original.key);
    assert.notDeepEqual(second.digest,original.digest);
    await nav('path');
    const pin=q('[data-v1-path-project="'+id+'"]');
    assert.deepEqual(await pixels(pin.locator('[data-v1-thumb]')),thumb);
    assert.equal(await q('[data-v1-path-project]').count(),1);
    const other=await ctx.newPage();
    await other.goto(url.origin+'/#path');
    await other.locator('#v1-path-note').fill('A');
    await q('#v1-path-note').fill(note);
    await q('form:has(#v1-path-note) button').click();
    await q('form:has(#v1-path-note) [role=status]').waitFor();
    // The second tab has noticed the change by itself: it explains the conflict and will not overwrite.
    await other.locator('[data-v1-path] [role=alert]').first().waitFor();
    assert(await other.locator('form:has(#v1-path-note) button[type=submit]').isDisabled());
    assert.equal(await other.locator('#v1-path-note').inputValue(),'A');
    await other.close();
    await p.reload();
    assert.equal(await q('#v1-path-note').inputValue(),note);
    await shot('note');
    await pin.click(); await saved();
    assert.equal(await q('button.object').count(),3,'copy changed original');
    const family1=await ctx.newPage(), family2=await ctx.newPage(), outsider=await browser.newPage();
    outsider.setDefaultTimeout(7000);
    await verify(family1,original,true);
    await verify(family2,second,true);
    await verify(outsider,original,false);
    await outsider.close();
    await q('[data-family-revoke]').click();
    await family1.locator('[data-family-input]').waitFor({timeout:9500});
    assert.deepEqual(await pixels(family2.locator('[data-family-result] img')),second.digest);
    await nav('projects');
    await q('[data-v1-project-pinned]').click();
    assert.deepEqual(await rows(),[id]);
    await q('.vp-switch button').first().click();
    await row(copy).click(); await saved();
    assert.equal(await q('button.object').count(),4);
    await q('[data-family-revoke]').click();
    await family2.locator('[data-family-input]').waitFor({timeout:9500});
    await ctx.setOffline(true);
    const cold=await ctx.newPage();
    await cold.goto(url.origin+'/#projects');
    await cold.locator('[data-project-slot]').nth(1).waitFor();
    assert.equal(await cold.locator('[data-project-slot]').count(),2);
    await cold.locator('[data-project-slot="'+copy+'"]').click();
    await cold.locator('[data-save=saved]').waitFor();
    assert.equal(await cold.locator('button.object').count(),4);
    await siteSection(cold,'projects');
    await cold.locator('[data-history="'+copy+'"]').click();
    const prior = cold.locator('[data-copy-version="1"]');
    await prior.waitFor();
    assert.match(await prior.locator('small').innerText(), /: 3 ·/);
    assert.equal(await cold.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'version list overflow');
    await prior.click();
    await cold.locator('[data-project-slot]').nth(2).waitFor();
    const restored = cold.locator('[data-project-slot]').filter({hasText:' · v1 · '});
    await restored.click();
    await cold.locator('[data-save=saved]').waitFor();
    assert.equal(await cold.locator('button.object').count(),3,'restored revision must be a new copy');
    await siteSection(cold,'projects');
    await cold.locator('[data-project-slot="'+copy+'"]').click();
    await cold.locator('[data-save=saved]').waitFor();
    assert.equal(await cold.locator('button.object').count(),4,'restoration changed source');
    assert.deepEqual(issues,[]);
    console.log(lang,width,'copy, search, pin, sort, tabs, private PNG ×2, other profile denied, grant isolation+revocation, offline reopening');
  } finally {await ctx.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BAGYT_CHROMIUM||undefined});
  try{for(const [lang,width] of [['ru',1366],['kk',320]]){try{await check(browser,lang,width)}
    catch(err){console.error(lang,width,String(err.stack).replace(/\b[0-9A-F]{4}(?:-[0-9A-F]{4}){7}\b/g,'[redacted]'));process.exitCode=1}}}
  finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
