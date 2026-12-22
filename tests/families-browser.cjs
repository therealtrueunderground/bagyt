// Use a served BAĞYT production build on localhost, isolated synthetic data.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,firefox}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const engine=process.argv[2]||'chromium';
const origin=(process.env.BAGYT_URL||'http://127.0.0.1:4179').replace(/\/$/,'');
(async()=>{
 const browser=await ({chromium,firefox})[engine].launch();
 try{
  const ctx=await browser.newContext({viewport:{width:380,height:820},reducedMotion:'reduce',acceptDownloads:true});
  const page=openHidden(await ctx.newPage()),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const q=s=>page.locator(s);
  const go=hash=>page.goto(origin+'/#'+hash);
  const saved=()=>q('[data-save=saved]').waitFor();
  async function title(value){
   await q('.tool-file summary').click();
   await q('#tool-project-title').fill(value);
   await q('.own-tool-bar form button').click();
   await saved();
   await q('.tool-file summary').click();
  }
  async function widths(){
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),380);
  }
  async function proof(name,width,height){
   if(!process.env.BAGYT_FAMILY_SHOTS)return;
   await page.setViewportSize({width,height});
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:path.join(process.env.BAGYT_FAMILY_SHOTS,name),animations:'disabled'});
   await page.setViewportSize({width:380,height:820});
  }
  const ru='Послушай, как вода меняет камень.';
  const kk='Судың тасты қалай өзгертетінін тыңда.';
  await go('workshop');
  await q('[data-v1-start-tool=guide]').click();
  await q('[data-guide-text=ru]').waitFor();
  assert.equal(await q('[data-start-work=guide]').count(),0,'A clean guest starts without an extra project choice');
  await q('nav [data-section=projects]').click();
  await q('[data-project-slot]').waitFor();assert.equal(await q('[data-project-slot]').count(),1);
  await go('guide');
  await q('[data-guide-text=ru]').waitFor();
  await title('Голоса реки');
  await q('[data-guide-title]').first().fill('Река');
  await q('[data-guide-text=ru]').first().fill(ru);
  await q('[data-guide-language=kk]').click();await q('[data-guide-text=kk]').first().fill(kk);await q('[data-guide-language=ru]').click();
  await q('[data-guide-add]').click();
  assert.equal(await q('[data-guide-stop]').count(),2);
  await q('[data-guide-title]').fill('Берег');
  await q('[data-guide-move=up]').click();
  assert.equal(await q('[data-guide-title]').inputValue(),'Берег');
  await q('[data-guide-save]').click();await saved();
  await q('[data-guide-stop="1"]').click();
  await proof('bagyt-guide.png',1366,900);
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Скачать проект',exact:true}).click();
  const chunks=[];
  for await(const chunk of await (await download).createReadStream())chunks.push(chunk);
  const copy=Buffer.concat(chunks);
  await widths();
  // Direct URL, reload and catalog entry never repurpose the current guide.
  await go('workshop');await q('[data-v1-start-tool=light]').click();
  await q('[data-light-save]').waitFor();
  await title('Сумерки над водой');
  await q('[data-light-add]').click();
  await q('[data-light-depth]').fill('49');
  await q('[data-light-save]').click();await saved();
  await proof('bagyt-light.png',1366,900);
  await widths();
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await ctx.setOffline(true);
  const off=openHidden(await ctx.newPage());
  off.on('pageerror',e=>errors.push(e.message));
  await off.goto(origin+'/#projects');
  await off.locator('[data-project-slot]').nth(1).waitFor();
  assert.equal(await off.locator('[data-project-slot]').count(),2);
  await off.locator('[data-project-slot]').filter({hasText:'Голоса реки'}).click();
  await off.locator('[data-guide-title]').waitFor();
  assert.equal(await off.locator('[data-guide-title]').inputValue(),'Берег');
  await off.locator('[data-guide-stop="1"]').click();
  assert.equal(await off.locator('[data-guide-text=ru]').inputValue(),ru);
  await off.locator('[data-guide-language=kk]').click();
  assert.equal(await off.locator('[data-guide-text=kk]').inputValue(),kk);
  await off.locator('nav [data-section=projects]').click();
  await off.locator('[data-project-slot]').filter({hasText:'Сумерки над водой'}).click();
  await off.locator('[data-light-depth]').waitFor();
  assert.equal(await off.locator('[data-light-depth]').inputValue(),'49');
  await off.goto(origin+'/#workshop');
  await off.locator('[data-v1-start-tool=guide]').waitFor();
  await off.locator('nav [data-section=projects]').click();
  await off.locator('[data-project-slot]').nth(1).waitFor();
  await off.locator('input[type=file]').setInputFiles({name:'guide.json',mimeType:'application/json',buffer:copy});
  await off.locator('[data-action=accept-import]').click();
  await off.locator('[data-guide-title]').waitFor();
  assert.equal(await off.locator('[data-guide-title]').inputValue(),'Берег');
  await off.locator('nav [data-section=projects]').click();
  await off.locator('[data-project-slot]').nth(2).waitFor();
  assert.equal(await off.locator('[data-project-slot]').filter({hasText:'Голоса реки'}).count(),2);
  const future=JSON.parse(copy);
  future.title='Формат будущей версии';
  future.extensions['bagyt-work-kind-v1']='future-science';
  const futureBytes=Buffer.from(JSON.stringify(future));
  await off.locator('input[type=file]').setInputFiles({name:'future.json',mimeType:'application/json',buffer:futureBytes});
  await off.locator('[data-action=accept-import]').click();
  await off.locator('[data-view=preserved]').waitFor();
  assert.equal(await off.locator('main h1').innerText(),future.title);
  assert.equal(await off.locator('#tool-project-title, [data-plan], [data-guide-save], [data-light-save]').count(),0);
  const futureDownload=off.waitForEvent('download');
  await off.getByRole('button',{name:'Скачать проект',exact:true}).click();
  const regenerated=[];
  for await(const chunk of await (await futureDownload).createReadStream())regenerated.push(chunk);
  assert.deepEqual(JSON.parse(Buffer.concat(regenerated)),future);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:browser.version(),independentProjects:2,authoringAndReorder:true,opticsState:true,offlineRestoredBoth:true,importAsSeparateCopy:true,viewport:380}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
