// Local-only product QA: all works and capability codes are synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const url=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/workbench-family-choice');
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));

function pixels(locator){
 return locator.evaluate(async el=>{
  const canvas=document.createElement('canvas');
  if(el instanceof HTMLImageElement){
   await el.decode();const u=new URL(el.src);
   if(u.protocol!=='blob:'||u.origin!==location.origin||(await fetch(el.src)).headers.get('content-type')!=='image/png')throw Error('Not a local PNG');
   canvas.width=el.naturalWidth;canvas.height=el.naturalHeight;
  }else{canvas.width=el.width;canvas.height=el.height;}
  const c=canvas.getContext('2d');c.drawImage(el,0,0);
  const pixels=c.getImageData(0,0,canvas.width,canvas.height).data;
  if(!pixels.some((v,i)=>v!==pixels[i%4]))throw Error('Blank image');
  return {width:canvas.width,height:canvas.height,sha:[...new Uint8Array(await crypto.subtle.digest('SHA-256',pixels))].map(b=>b.toString(16).padStart(2,'0')).join('')};
 });
}
async function grantCount(p){
 return p.evaluate(async()=>{
  const name='bagyt:family:1';
  if(!(await indexedDB.databases()).some(db=>db.name===name))return 0;
  return new Promise((resolve,reject)=>{
   const o=indexedDB.open(name);
   o.onerror=()=>reject(o.error);o.onsuccess=()=>{
    const db=o.result,tx=db.transaction('grants','readonly'),count=tx.objectStore('grants').count();
    tx.oncomplete=()=>resolve(count.result);tx.onabort=()=>reject(tx.error);db.close();
   };
  });
 });
}
const owner='[data-family-owner]',viewer='[data-family-viewer]',code='[data-family-code]',preview=owner+' img',seen='[data-family-result] img';
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage']});
 const outside=[],errors=[];
 async function profile(locale){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale,serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());if(u.origin===url.origin||u.protocol==='blob:')return r.continue();
   outside.push(u.origin);return r.abort();
  });
  ctx.on('page',p=>{p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));});return ctx;
 }
 const local=await profile('ru'),isolated=await profile('kk'),author=await local.newPage(),q=s=>author.locator(s);
 const active=p=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
 const shot=(p,name,selector)=>p.locator(selector).screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 function route(p,lang,fragment,topic){
  const u=new URL(url);
  u.searchParams.set('lang',lang);if(topic)u.searchParams.set('topic',topic);u.hash=fragment;return p.goto(u.href);
 }
 async function start(tool,topic){
  await route(author,'ru','atlas',topic);
  const probe=q('[data-probe='+tool+']');await probe.waitFor();
  if(tool==='light')await probe.locator('[data-probe-distance]').fill('43');
  else{
   await probe.locator('[data-probe-text=ru]').fill('Сравни две отметки старого здания на карте.');
  }
  await probe.locator('[data-probe-continue]').click();await q(tool==='light'?'[data-light-studio]':'[data-guide-mode]').waitFor();
  await q('[data-save=saved]').waitFor();await q('[data-family-prepare]').waitFor();
  const key=await active(author);assert(key);return key;
 }
 async function show(p,key,ok){
  const field=p.locator('[data-family-input]');
  await field.fill(key);await p.locator('[data-family-open]').press('Enter');
  if(ok)await p.locator(seen).waitFor();else{
   await p.locator(viewer+' [role=alert]').waitFor();assert.equal(await field.inputValue(),'');assert.equal(await p.locator(seen).count(),0);
  }
  assert(!p.url().includes(key));
  assert.equal(await p.locator('.v1-nav,[data-project-slot],[data-family-owner],[data-match],[data-guide-text],[data-light-depth]').count(),0);
 }
 let result;
 try{
  const light=await start('light','phenomenon:light');
  await q('[data-light-depth]').fill('49');
  assert.equal(await q('[data-family-prepare]').count(),0,'dirty work must not be shareable');
  assert.equal(await grantCount(author),0);
  await q('[data-light-save]').press('Enter');await q('[data-save=saved]').waitFor();
  const lightRaster=await pixels(q('canvas[data-light-canvas=live]'));
  await q('[data-family-prepare]').press('Enter');
  assert.deepEqual(await pixels(q(preview)),lightRaster);
  assert.equal(await q(code).count(),0);assert.equal(await grantCount(author),0);
  await shot(author,'01-review-before-consent',owner);
  await q(owner).getByRole('button',{name:'Отмена',exact:true}).press('Enter');
  await q(preview).waitFor({state:'hidden'});assert.equal(await grantCount(author),0);assert.equal(await active(author),light);
  await author.reload();await q('[data-family-prepare]').waitFor();assert.equal(await q(code+','+preview).count(),0);
  // Choose a different saved work and its Kazakh reading page. The earlier
  // review must not follow the author or silently create any family snapshot.
  const guide=await start('guide','profession:guide');assert.notEqual(guide,light);
  if(await q('[data-guide-language=kk]').count())await q('[data-guide-language=kk]').press('Enter');
  const kkPages=['Бірінші бет белгісі.', 'Картаға қайта қара.', 'Ғимараттың орнын белгіле.', 'Ескі суретті салыстыр.',
   'Көшенің бағытын сипатта.', 'Екі деректі жазып ал.', 'Өз байқауыңды айт.', 'Жауабыңды кейін тексер.',
   'Екінші бет белгісі.', 'Осы бетте бір ғана қорытынды бар.'].join('\n');
  await q('[data-guide-text=kk]').fill(kkPages);
  await q('[data-guide-save]').press('Enter');await q('[data-save=saved]').waitFor();
  const readingPanel=q(owner+' .vf-reading');
  await readingPanel.locator('select').first().selectOption('kk');
  const chosenCanvas=q(owner+' canvas[data-guide-canvas=live][lang=kk]');
  const firstPage=await pixels(chosenCanvas);
  assert.match(await chosenCanvas.getAttribute('aria-label'),/Бірінші бет белгісі/);
  await readingPanel.getByRole('button',{name:'Дальше',exact:true}).press('Enter');
  await readingPanel.getByText('Страница 2 / 2',{exact:true}).waitFor();
  const reading=await pixels(chosenCanvas);
  const pageText=await chosenCanvas.getAttribute('aria-label');
  assert.match(pageText,/Екінші бет белгісі/);assert(!pageText.includes('Бірінші бет белгісі')&&!pageText.includes('Сравни две отметки'));
  assert.notDeepEqual(reading,firstPage);assert.notDeepEqual(reading,lightRaster);assert.equal(await grantCount(author),0);
  await q('[data-family-prepare]').press('Enter');assert.deepEqual(await pixels(q(preview)),reading);
  assert.equal(await grantCount(author),0);
  await q('[data-family-share]').press('Enter');await q(code).waitFor();
  const cap=(await q(code).innerText()).trim();assert(/^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/.test(cap));assert(!author.url().includes(cap));
  assert.equal(await grantCount(author),1);
  const consumer=await local.newPage();await consumer.setViewportSize({width:390,height:840});await route(consumer,'kk','family');
  const outsider=await isolated.newPage();await route(outsider,'kk','family');
  await show(outsider,cap,false);assert.equal(await active(outsider),null);assert.equal(await grantCount(outsider),0);
  await consumer.bringToFront();
  await show(consumer,(cap[0]==='A'?'B':'A')+cap.slice(1),false);
  await show(consumer,cap,true);assert.deepEqual(await pixels(consumer.locator(seen)),reading);
  assert.notDeepEqual(await pixels(consumer.locator(seen)),firstPage);
  assert.notDeepEqual(await pixels(consumer.locator(seen)),lightRaster);
  assert.equal(await consumer.locator(viewer).evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  await consumer.waitForFunction(()=>document.activeElement?.matches('[data-family-result] button'));
  await consumer.keyboard.press('Escape');await consumer.locator(seen).waitFor({state:'detached'});
  await consumer.waitForFunction(()=>document.activeElement?.hasAttribute('data-family-input'));
  assert.equal(await consumer.locator('[data-family-input]').inputValue(),'');
  await show(consumer,cap,true);assert.deepEqual(await pixels(consumer.locator(seen)),reading);
  await shot(consumer,'02-only-selected-reading-page',viewer); // viewer never renders the code
  await route(author,'ru','projects');await q('[data-project-slot="'+light+'"]').click();
  await q('[data-family-prepare]').waitFor();assert.equal(await q(code+',[data-family-revoke]').count(),0);
  assert.equal(await grantCount(author),1);assert.deepEqual(await pixels(q('canvas[data-light-canvas=live]')),lightRaster);
  await route(author,'ru','projects');await q('[data-project-slot="'+guide+'"]').click();
  await q('[data-family-revoke]').waitFor();assert.equal(await q(code).count(),0,'code only displayed once');
  await q('[data-family-revoke]').press('Enter');await q('[data-family-prepare]').waitFor();assert.equal(await grantCount(author),0);
  await consumer.bringToFront();await consumer.reload();await show(consumer,cap,false);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:url.href,browser:browser.version(),syntheticWorks:2,syntheticProfiles:2,images:{cancelledLight:lightRaster,unsharedFirstGuidePage:firstPage,confirmedGuidePage:reading},
   unsavedWorkRejected:true,previewWithoutGrant:true,cancelAndReloadZeroGrants:true,onlyChosenReadingPage:true,openedSecondKazakhPageOnly:true,escapeReturnsCodeFocus:true,
   independentProfileDenied:true,wrongCodeDenied:true,noProjectEditorOrSearchInView:true,validSameProfile:true,
   originalLightUnchangedAndUnshared:true,codeShownOnce:true,revokedReloadDenied:true,externalRequests:outside.length,uncaughtUIErrors:errors.length};
 }finally{await local.close();await isolated.close();await browser.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
