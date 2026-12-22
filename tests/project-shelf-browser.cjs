// Several projects in one guest profile: each opens as it was left, also after a cold start without a network,
// and an edit rejected because of another tab becomes a separate project instead of replacing the winner.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const {chromium,firefox}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {guest}=require('./lunar-guests.cjs');
const origin=(process.env.BAGYT_URL||'http://127.0.0.1:4179').replace(/\/$/,'');
const engine=process.argv[2]||'chromium';

(async()=>{
 const browser=await ({chromium,firefox})[engine].launch();
 try {
  const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'});
  const page=openHidden(await ctx.newPage()),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(9000);
  const title=p=>p.locator('[data-guide-title]').first();
  const shelf=async p=>{await p.locator('.v1-nav > [data-section=projects]').click();await p.locator('[data-project-slot]').first().waitFor();};
  const saved=p=>p.locator('[data-save=saved]').waitFor({state:'attached'});
  async function write(p,name){await title(p).fill(name);await p.locator('[data-guide-save]').click();}
  const create=async()=>{await page.goto(origin+'/#workshop');await page.locator('[data-v1-start-tool=guide]').click();await title(page).waitFor();};

  await create();await write(page,'Первая остановка');await saved(page);
  await page.waitForTimeout(300);
  const [first]=await guest(page);
  await create();await write(page,'Музыка двора');await saved(page);
  await page.waitForTimeout(300);
  let rows=await guest(page);
  assert.equal(rows.length,2);
  assert.deepEqual(rows.find(r=>r.slot===first.slot),first,'a second project leaves the first one alone');
  const second=rows.find(r=>r.slot!==first.slot);
  const open=async(p,slot)=>{await shelf(p);await p.locator('button.vp-open[data-project-slot="'+slot+'"], [data-project-slot="'+slot+'"]').first().click();await title(p).waitFor();};
  await open(page,first.slot);assert.equal(await title(page).inputValue(),'Первая остановка');
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await ctx.setOffline(true);
  await page.reload();
  await open(page,second.slot);assert.equal(await title(page).inputValue(),'Музыка двора');
  await open(page,first.slot);assert.equal(await title(page).inputValue(),'Первая остановка');
  assert.deepEqual(await guest(page),rows,'opening is not editing');
  await ctx.setOffline(false);

  // Two tabs hold the same project; the later save loses and is offered as a copy.
  const writer=openHidden(await ctx.newPage());
  writer.setDefaultTimeout(9000);
  writer.on('pageerror',e=>errors.push(e.message));
  await writer.goto(origin+'/#projects');await open(writer,first.slot);
  await write(page,'Победившая версия');await saved(page);
  await page.waitForTimeout(300);
  const winning=(await guest(page)).find(r=>r.slot===first.slot);
  assert.equal(winning.revision,first.revision+1);
  await write(writer,'Отдельная копия');
  await writer.locator('[data-save=storeConflict]').waitFor();
  await writer.locator('.v1-nav > [data-section=projects]').click();
  await writer.locator('[data-fork-project]').click();
  await saved(writer);
  await writer.waitForTimeout(300);
  rows=await guest(writer);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.find(r=>r.slot===first.slot),winning,'the winner is untouched');
  assert.match(rows.find(r=>![first.slot,second.slot].includes(r.slot)).text,/Отдельная копия/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,projects:rows.length,offlineSwitch:true,conflictFork:true,winnerIdentical:true}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
