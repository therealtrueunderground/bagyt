// Production build, two synthetic tabs, isolated local profile. No storage writes from test code.
const siteSection=require('./site-section.cjs');
const assert = require('node:assert/strict');
const engines = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const url = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const engine = process.argv[2] || 'chromium';

// Observe the actual bytes rather than trusting the current editor or the success banner.
async function read(page,slot) {
  return page.evaluate(slot=>new Promise((resolve,reject)=>{
    const open = indexedDB.open('bagyt:guest');
    open.onerror = ()=>reject(open.error);
    open.onsuccess = ()=>{
      const db = open.result;
      const tx = db.transaction(['heads','snapshots']);
      const head = tx.objectStore('heads').get(slot);
      const versions = tx.objectStore('snapshots').getAll(IDBKeyRange.bound([slot,1],[slot,Number.MAX_SAFE_INTEGER]));
      tx.oncomplete = ()=>{db.close(); resolve({head:head.result,versions:versions.result})};
      tx.onabort = ()=>{db.close(); reject(tx.error)};
    };
  }),slot);
}

async function pixelHash(locator) {
  return locator.evaluate(async el=>{
    if (el instanceof HTMLImageElement) {
      await el.decode();
      if (!el.src.startsWith('blob:')||el.naturalWidth!==320)throw Error('Not a local raster');
    }
    const canvas=document.createElement('canvas');
    canvas.width=320;
    canvas.height=Math.round(320*(el.naturalHeight||el.height)/(el.naturalWidth||el.width));
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(el,0,0,canvas.width,canvas.height);
    const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    if (!data.some((x,i)=>x!==data[i%4]))throw Error('Blank preview');
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
  });
}

async function check(browser,lang,width) {
  const ctx = await browser.newContext({viewport:{width,height:width===320?640:800},reducedMotion:'reduce'});
  ctx.setDefaultTimeout(9000);
  const errors=[];
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  try {
    const page=await ctx.newPage();
    const q=s=>page.locator(s);
    const nav=id=>siteSection(page,id);
    const slot='bagyt-spatial-v1';
    const trash=q('[data-trash-project="'+slot+'"]');
    const restore=q('[data-restore-project="'+slot+'"]');
    const add=async (p,kind)=>{
      await p.locator('[data-add='+kind+']').click();
      await p.locator('[data-save=saved]').waitFor();
    };
    await page.goto(url.origin+'/?lang='+lang+'#plan');
    await q('[data-plan-ready=true]').waitFor();
    await add(page,'table');
    await q('[data-v1-pin-project][aria-pressed=false]').click();
    await nav('projects');
    await trash.click();
    assert(await q('[data-trash-cancel]').evaluate(el=>el===document.activeElement),'cancel is first focus');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'dialog overflow');
    await q('[data-trash-cancel]').click();
    const unchanged=await read(page,slot);
    assert.equal(unchanged.head.revision,1);
    assert(!unchanged.head.trashed);
    await trash.click();
    const writer=await ctx.newPage();
    await writer.goto(url.origin+'/#plan');
    await writer.locator('[data-save=saved]').waitFor();
    await add(writer,'plant');
    const before=await read(writer,slot);
    assert.equal(before.head.revision,2);
    await q('[data-trash-confirm]').click();
    await q('.vp-shelf [role=alert]').first().waitFor();
    assert.deepEqual(await read(page,slot),before,'stale confirmation changed head');
    await page.reload();
    await q('[data-history="'+slot+'"]').click();
    await pixelHash(q('[data-copy-version="1"] [data-version-preview=plan]'));
    await trash.click();
    await q('[data-trash-confirm]').click();
    await q('[data-local-trash] summary').waitFor();
    const hidden=await read(page,slot);
    assert.equal(hidden.head.trashed,true);
    assert.notEqual(hidden.head.stamp,before.head.stamp);
    assert.deepEqual(hidden.versions,before.versions);
    assert.equal(await q('[data-project-slot]').count(),0);
    // A direct editor URL must not create a transient slot with unresolvable drafts.
    await page.goto(url.origin+'/?lang='+lang+'#guide');
    await q('[data-start-work=guide]').waitFor();
    assert.equal(await q('[data-guide-title]').count(),0);
    await nav('projects');
    await page.reload();
    await q('[data-local-trash] summary').waitFor();
    await nav('path');
    await q('[data-v1-path] .vp-empty').waitFor();
    assert.equal(await q('[data-v1-path-project]').count(),0);
    await nav('projects');
    await q('[data-local-trash] summary').click();
    await q('.v1-find').click();
    await q('[data-search-scope=own]').click();
    assert.equal(await q('.v1-search [data-match]').count(),0);
    await page.keyboard.press('Escape');
    await restore.click();
    await trash.waitFor();
    const after=await read(page,slot);
    assert(!after.head.trashed);
    assert.notEqual(after.head.stamp,before.head.stamp);
    assert.notEqual(after.head.stamp,hidden.head.stamp);
    assert.equal(after.head.revision,before.head.revision);
    assert.deepEqual(after.versions,before.versions);
    await writer.locator('[data-add=display]').click();
    await writer.locator('[data-save=storeConflict]').waitFor();
    assert.deepEqual(await read(page,slot),after,'writer from before removal won after restore');
    await nav('path');
    await q('[data-v1-path-project="'+slot+'"]').click();
    await q('[data-save=saved]').waitFor();
    assert.equal(await q('button.object').count(),2);
    await writer.close();
    await nav('projects');
    for(const tool of ['guide','light']){
      await q('[data-new-work='+tool+']').click();
      await q('[data-save=saved]').waitFor();
      const id=await page.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
      let written;
      for(let i=0;i<2;i++){
        if(tool==='guide'){
          await q('[data-guide-title]').fill('PRIVATE-CUE');
          await q('[data-guide-text='+lang+']').fill((lang==='ru'?'Зал ':'Бөлме ')+(i+1));
        }else{
          if(!i)await q('[data-light-add]').click();
          await q('[data-light-depth]').fill(i?'91':'43');
        }
        await q('[data-'+tool+'-save]').click();
        await q('[data-save=saved]').waitFor();
        await q('[data-family-prepare]').waitFor();
        if(tool==='guide'&&!i)written=await pixelHash(q('canvas[data-guide-canvas=live]'));
      }
      const snapshot=await read(page,id);
      await nav('projects');
      await q('[data-history="'+id+'"]').click();
      const image=await pixelHash(q('[data-copy-version="2"] [data-version-preview='+tool+']'));
      if(tool==='guide'){
        assert.deepEqual(image,written,'historical page must match the actual earlier reading canvas');
        assert(!(await q('.vp-history').innerText()).includes('PRIVATE-CUE'));
        assert.equal(await q('[data-copy-version="1"] img').count(),0,'no invented empty guide page');
      }else{
        const empty=await pixelHash(q('[data-copy-version="1"] [data-version-preview=light]'));
        assert.notDeepEqual(image,empty,'light history always shows the same canvas');
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'history overflow');
      assert.deepEqual(await read(page,id),snapshot,'preview mutated document');
    }
    assert.deepEqual(errors,[]);
    console.log(engine,lang,width,'cancel, stale delete, soft-delete, pin/search, restore, stale writer, exact bytes, plan/light/guide PNG history');
  } finally {await ctx.close()}
}
(async()=>{
  assert(['chromium','firefox','webkit'].includes(engine));
  const browser=await engines[engine].launch(engine==='chromium'?{executablePath:process.env.BAGYT_CHROMIUM||undefined}:{});
  try{for(const [lang,width] of [['ru',1280],['kk',320]])await check(browser,lang,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
