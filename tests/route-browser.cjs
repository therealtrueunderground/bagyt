// Actual Web editor, real Worker and Canvas. Run against production localhost.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const {chromium,firefox}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const origin=process.env.BAGYT_URL||'http://127.0.0.1:4179';
const engine=process.argv[2]||'chromium';
(async()=>{
 const browser=await ({chromium,firefox})[engine].launch();
 try {
  const page=openHidden(await browser.newPage({viewport:{width:380,height:820},reducedMotion:'reduce'}));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('#workshop',origin).href);
  await page.locator('.route-lab summary').click();
  const run=()=>page.locator('[data-route-run]').click();
  const state=name=>page.locator('[data-route-state='+name+']').waitFor();
  const canvasHash=()=>page.locator('[data-plan]').evaluate(async c=>{
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return c.toDataURL();
  });
  const initial=await canvasHash();
  await run();await state('blocked-end');
  const invalid=await canvasHash();
  assert.notEqual(invalid,initial,'Canvas draws visible endpoint markers for a negative result');
  await page.locator('[data-route-width]').selectOption('60');
  await state('stale');
  await run();await state('found');
  const narrow=await canvasHash();assert.notEqual(narrow,invalid);
  await page.locator('[data-route-width]').selectOption('120');
  await page.locator('button[data-id=display-1]').click();
  const x=page.locator('input[data-coordinate=x]');
  await x.fill('415');await x.press('Enter');
  await page.locator('[data-save=saved]').waitFor();
  assert.equal(await page.locator('[data-passage]').getAttribute('data-passage'),'125');
  assert.equal(await page.locator('[data-plan]').getAttribute('data-route'),null);
  await run();await state('found');
  await page.locator('.lang select').selectOption('kk');
  await page.getByText('Бағыт табылды',{exact:false}).waitFor();
  await page.locator('.route-lab summary').click();
  await page.waitForFunction(()=>!document.querySelector('[data-plan]').hasAttribute('data-route'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),380);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:browser.version(),blockedAt120:true,foundAt60:true,foundAfterMove:true,canvasChanged:true,staleHidden:true,kk:true}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
