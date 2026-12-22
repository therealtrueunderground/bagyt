// "How do I start my own project?" on the home page: three ways in for a new guest, a fourth once there is work.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const origin=(process.env.BAGYT_URL||'http://127.0.0.1:4179').replace(/\/$/,'');
(async()=>{
 const browser=await chromium.launch();
 try{for(const [lang,width] of [['ru',1366],['kk',320]]){
  const ctx=await browser.newContext({viewport:{width,height:820},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];
  const p=openHidden(await ctx.newPage());p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  const q=s=>p.locator(s),steps=q('[data-first-steps]'),summary=steps.locator('summary');
  const home=async()=>{await p.goto(origin+'/?lang='+lang+'#home');await steps.waitFor({state:'attached'});};
  const open=async()=>{if(!await steps.evaluate(e=>e.open))await summary.click();};
  const hash=()=>new URL(p.url()).hash;

  await home();await open();
  assert.deepEqual(await q('[data-step-choice]').evaluateAll(a=>a.map(e=>e.dataset.stepChoice)),['earth','charyn','make'],'no phantom work');
  const chosen=async key=>assert.deepEqual(await q('[data-step-choice][aria-pressed=true]').evaluateAll(a=>a.map(e=>e.dataset.stepChoice)),[key]);
  // Escape closes, returns to the caption and forgets the choice.
  await q('[data-step-choice=charyn]').press('Enter');await chosen('charyn');
  await q('[data-step-open=charyn]').press('Escape');
  assert.equal(await steps.evaluate(e=>e.open),false);
  assert(await summary.evaluate(e=>e===document.activeElement));
  await summary.press('Enter');await chosen('earth');
  assert((await steps.evaluate(e=>[...e.querySelectorAll('button')].map(b=>b.getBoundingClientRect().height))).every(h=>h>=44),'comfortable to tap');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  const routes=[];
  for(const key of ['earth','charyn','make']){
   await home();await open();await q('[data-step-choice='+key+']').click();await q('[data-step-open='+key+']').click();
   await p.waitForFunction(()=>location.hash!=='#home');
   routes.push(hash()+' '+await q('main :is(h1,h2)').first().innerText());
  }
  assert.equal(new Set(routes).size,3,'three different places: '+routes);

  await p.goto(origin+'/?lang='+lang+'#workshop');await q('[data-v1-start-tool=light]').click();
  await q('[data-save=saved]').waitFor({state:'attached'});
  await home();await open();await q('[data-step-choice=return]').click();await q('[data-step-open=return]').click();
  await p.waitForFunction(()=>location.hash==='#projects');await q('[data-project-slot]').first().waitFor();
  assert.deepEqual(errors,[]);
  console.log(lang,width,routes.join(' · '),'and back to work OK');
  await ctx.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
