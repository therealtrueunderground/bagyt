// Actual Web release; synthetic fixtures in a new isolated browser context.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const {chromium,firefox}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const origin=process.env.BAGYT_URL||'http://127.0.0.1:4179';
const engine=process.argv[2]||'chromium';
const legacy='bagyt-spatial-v1';

(async()=>{
 const browser=await ({chromium,firefox})[engine].launch();
 try {
  const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
  const page=openHidden(await ctx.newPage()),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const nav=hash=>page.locator('nav a[href="#'+hash+'"]').click();
  async function rename(title){
   const compact=page.locator('.project-bar .compact-tools');
   if(await compact.getAttribute('aria-expanded')==='false')await compact.click();
   await page.locator('#project-title').fill(title);
   await page.locator('.project-bar button[type=submit]').click();
   await page.locator('[data-save=saved]').waitFor();
  }
  function getRaw(){
   return page.evaluate(key=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('bagyt:guest');request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
     const db=request.result,t=db.transaction(['heads','snapshots']),head=t.objectStore('heads').get(key);
     let snapshot;
     head.onsuccess=()=>{snapshot=t.objectStore('snapshots').get([key,head.result.revision]);};
     t.oncomplete=()=>{db.close();resolve([head.result,snapshot.result]);};
    };
   }),legacy);
  }
  await page.goto(origin+'/#workshop');
  await rename('Первая выставка');
  const initial=await getRaw();
  const first=page.locator('[data-project-slot="'+legacy+'"]');
  const second=page.locator('[data-project-slot^="project:"]');
  await nav('projects');
  assert.match(await first.textContent(),/Первая выставка/);
  await page.getByRole('button',{name:'Новая выставка'}).click();
  await page.locator('[data-view=workshop] [data-save=saved]').waitFor();
  await rename('Выставка музыки');
  await nav('projects');
  assert.match(await first.textContent(),/Первая выставка/);
  assert.match(await second.textContent(),/Выставка музыки/);
  await first.click();
  await page.locator('[data-view=workshop] [data-save=saved]').waitFor();
  assert.equal(await page.locator('#project-title').inputValue(),'Первая выставка');
  assert.deepEqual(await getRaw(),initial);
  await nav('projects');
  await second.click();
  await page.locator('[data-view=workshop] [data-save=saved]').waitFor();
  assert.equal(await page.locator('#project-title').inputValue(),'Выставка музыки');
  await page.reload();
  await page.locator('[data-view=workshop] [data-save=saved]').waitFor();
  assert.equal(await page.locator('#project-title').inputValue(),'Выставка музыки');
  await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Service worker not ready')),7000))]));
  await ctx.setOffline(true);
  await page.reload();
  await page.locator('[data-view=workshop] [data-save=saved]').waitFor();
  await nav('projects');
  await first.click();
  await page.locator('[data-view=workshop] [data-save=saved]').waitFor();
  assert.equal(await page.locator('#project-title').inputValue(),'Первая выставка');
  assert.deepEqual(await getRaw(),initial);
  await nav('projects');
  await page.locator('.lang select').selectOption('kk');
  await page.getByRole('heading',{name:'Менің жобаларым'}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  // Two pages load the same existing slot. Recover the rejected edit into a
  // separate project rather than overriding the other page's committed work.
  await first.click();
  await page.locator('[data-save=saved]').waitFor();
  const writer=openHidden(await ctx.newPage());
  await writer.goto(origin+'/#workshop');
  await writer.locator('[data-save=saved]').waitFor();
  await rename('Победившая версия');
  const winning=await getRaw();
  const button=writer.locator('.project-bar .compact-tools');
  if(await button.isVisible()&&await button.getAttribute('aria-expanded')==='false')await button.click();
  await writer.locator('#project-title').fill('Отдельная копия');
  await writer.locator('.project-bar button[type=submit]').click();
  await writer.locator('[data-save=storeConflict]').waitFor();
  await writer.locator('nav a[href="#projects"]').click();
  await writer.locator('[data-fork-project]').click();
  await writer.locator('[data-view=workshop] [data-save=saved]').waitFor();
  assert.equal(await writer.locator('#project-title').inputValue(),'Отдельная копия');
  assert.deepEqual(await getRaw(),winning);
  await writer.locator('nav a[href="#projects"]').click();
  await writer.locator('[data-project-slot]').nth(2).waitFor();
  assert.equal(await writer.locator('[data-project-slot]').count(),3);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:browser.version(),projects:3,offlineSwitch:true,conflictFork:true,lastSelectionRestored:true,legacyByteIdentical:true,localizedNarrow:true}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
