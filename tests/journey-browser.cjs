// Checks one linked learning project in the actual production build, including offline reopen.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const {chromium,firefox}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const origin=process.env.BAGYT_URL||'http://127.0.0.1:4179';
const engine=process.argv[2]||'chromium';
const go=(page,view)=>page.goto(new URL('#'+view,origin).href);
(async()=>{
 const browser=await ({chromium,firefox})[engine].launch();
 const ctx=await browser.newContext({viewport:{width:1366,height:960},reducedMotion:'reduce',acceptDownloads:true});
 const page=openHidden(await ctx.newPage()),errors=[],external=[];
 const observe=p=>{
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:'))external.push(r.url())});
 };
 observe(page);
 try {
  await page.goto(origin);
  await page.locator('[data-view=explore]').waitFor();
  await page.locator('[data-mode=guided]').first().click();
  await page.locator('[data-journey=evidence]').first().click();
  await page.locator('[data-view=evidence]').waitFor();
  await page.locator('[data-source=diary]').click();
  await page.locator('[data-claim=opened]').click();
  await page.locator('[data-action=save-evidence]').click();
  await page.locator('[data-evidence=confirmed]').waitFor();
  await page.locator('[data-save=saved]').waitFor();
  await page.locator('a[href="#workshop"]').first().click();
  await page.locator('.evidence-card').waitFor();
  assert.equal(await page.locator('[data-help-mode=guided]').count(),1);
  assert.equal(await page.locator('[data-passage]').getAttribute('data-passage'),'70');

  await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,fail)=>setTimeout(()=>fail(Error('offline shell not ready')),6000))]));
  const oldPage=page;
  await ctx.setOffline(true);
  const fresh=openHidden(await ctx.newPage());observe(fresh);
  await go(fresh,'workshop');
  await fresh.locator('.evidence-card').waitFor();
  assert.equal(await fresh.locator('[data-passage]').getAttribute('data-passage'),'70');
  assert.ok(await fresh.evaluate(()=>Boolean(navigator.serviceWorker.controller)));
  await fresh.setViewportSize({width:320,height:760});
  await fresh.locator('.lang select').selectOption('kk');
  assert.equal(await fresh.locator('html').getAttribute('lang'),'kk');
  assert.equal(await fresh.evaluate(()=>document.documentElement.scrollWidth),320);
  await oldPage.close();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:browser.version(),ageMode:'guided',offlineNewTab:true,savedEvidence:true,external:external.length,errors:errors.length}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
