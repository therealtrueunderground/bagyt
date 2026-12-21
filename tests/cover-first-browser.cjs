// Tests the actual creative entry on production Web over loopback only.
const assert=require('node:assert/strict');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const path=require('node:path');
const {performance}=require('node:perf_hooks');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const root=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4248/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(root.hostname));
const out=process.env.BAGYT_EVIDENCE||'.cache/cover-first';
mkdirSync(out,{recursive:true});
const slow={offline:false,latency:150,downloadThroughput:200000,uploadThroughput:64000,connectionType:'cellular3g'};
const cases=[
  {lang:'ru',width:1366,height:768},
  {lang:'kk',width:360,height:740,slow:true},
  {lang:'ru',width:320,height:650,forcedColors:'active'},
];
async function check(browser,s) {
 const touch=s.width<500, context=await browser.newContext({acceptDownloads:true,viewport:{width:s.width,height:s.height},
   hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1,forcedColors:s.forcedColors});
 const errors=[],outbound=[],shots=[];
 const watch=p=>p.on('pageerror',e=>errors.push(e.message));
 context.on('request',r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol)&&u.origin!==root.origin)outbound.push(u.hostname);});
 const p=await context.newPage();watch(p);p.setDefaultTimeout(30000);
 if(s.slow){
  const cdp=await context.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',slow);
 }
 const local=fragment=>new URL('?lang='+s.lang+fragment,root).href;
 const q=selector=>p.locator(selector);
 const img=()=>q('[data-print-canvas]').evaluate(c=>c.toDataURL('image/png'));
 const tap=async selector=>{const control=q(selector); if(touch)await control.tap();else await control.press('Enter');};
 const photo=async name=>{
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page without horizontal overflow');
   const file=s.lang+'-'+s.width+'-'+name+'.png';
   await p.screenshot({path:path.join(out,file),animations:'disabled'});
   shots.push(file);
 };
 try {
  const start=performance.now();
  await p.goto(local('#home'),{waitUntil:'domcontentloaded',timeout:60000});
  const entry=q('[data-create-entry=cover]');
  await entry.waitFor();
  const homeReadyMs=Math.round(performance.now()-start);
  // The first screen belongs to the sorting puzzle; the cover is one of the ways on.
  const first=await q('[data-home-run]').boundingBox();
  assert(first.y>=0&&first.y+first.height<=s.height,'the first action is above fold');
  await entry.scrollIntoViewIfNeeded();
  const edge=await entry.boundingBox();
  assert(edge.y>=0&&edge.y+edge.height<=s.height,'creative call to action is reachable');
  assert.equal(await q('input[type=password]').count(),0);
  assert.equal(await q('[data-entry-trial]').count(),2);
  await photo('01-home');
  const opened=performance.now();
  await tap('[data-create-entry=cover]');
  assert.equal(new URL(p.url()).hash,'#create/cover');
  await q('[data-print-png]').waitFor({timeout:45000});
  const coverReadyMs=Math.round(performance.now()-opened);
  const bounds=await q('[data-print-cell="0"]').boundingBox();
  assert(bounds.width>=44&&bounds.height>=44,'touch target at least 44 CSS pixels');
  assert(bounds.y>=0&&bounds.y+bounds.height<=s.height,'first drawing action initially visible');
  assert.equal(await q('[data-print-total]').count(),0,'no print quote on creative path');
  const draft=await q('[data-cover-draft]').boundingBox();
  const exit=await q('[data-cover-exit]').boundingBox();
  assert(draft.y>=0&&draft.y+draft.height<=s.height&&exit.height>=44,'draft warning and usable exit visible on first screen');
  await photo('02-first-canvas');
  const initial=await img();
  const labels=()=>q('[data-print-cell]').evaluateAll(items=>items.map(x=>x.getAttribute('aria-label')));
  const labelsInitial=await labels();
  await tap('[data-print-cell="0"]');
  const changed=await img();
  assert.notEqual(changed,initial);
  const afterFirst=await labels();
  assert.notEqual(afterFirst[0],labelsInitial[0]);
  assert.deepEqual(afterFirst.slice(1),labelsInitial.slice(1),'one tap changes one cell');
  const announcement=await q('[data-cover-edited]').innerText();
  assert.match(announcement,s.lang==='ru'?/Клетка/:/Торкөз/);
  if(!touch)assert.equal(await q('[data-print-cell="0"]:focus').count(),1,'keyboard focus stays on edited cell');
  await q('[data-cover-undo]').click(); assert.equal(await img(),initial);
  if(!s.slow) {
    for(let i=0;i<9;i++)await q('[data-print-cell="0"]').click();
    assert.equal(await img(),initial,'all nine pattern states cycle back');
  }
  await tap('[data-print-cell="5"]');
  const modified=await img();
  await q('[data-cover-palette]').click();
  assert.notEqual(await img(),modified);
  const stillVisible=await q('[data-print-cell="0"]').boundingBox();
  assert(stillVisible.y>=0&&stillVisible.y+stillVisible.height<=s.height,'first row of the artwork stays visible after changing palette');
  await q('[data-cover-swap]').click();
  assert.notEqual(await img(),modified);
  const title=s.lang==='kk'?'Менің өрнегім':'Новый ритм';
  await q('[data-cover-title]').fill(title);
  if(!touch){
    const beforeLanguage=await img();
    await p.getByRole('button',{name:'Настройки',exact:true}).click();
    await q('.preferences-dialog select').selectOption('kk');
    await p.getByRole('button',{name:'Дайын',exact:true}).click();
    await q('html[lang=kk]').waitFor();
    assert.equal(await q('[data-cover-title]').inputValue(),title);
    assert.equal(await img(),beforeLanguage,'language change preserves drawing');
  }
  await q('[data-cover-knowledge] summary').click();
  await q('[data-cover-outside] summary').click();
  await photo('03-own-work');
  const [download]=await Promise.all([p.waitForEvent('download'),q('[data-print-png]').click()]);
  const bytes=readFileSync(await download.path());
  assert.equal(download.suggestedFilename(),'bagyt-cover.png');
  assert.deepEqual(bytes,Buffer.from((await img()).split(',')[1],'base64'));
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[800,1000]);
  if(s.width===360) {
    await p.waitForFunction(()=>Boolean(navigator.serviceWorker?.controller),{},{timeout:90000});
    await context.setOffline(true);
    const second=await context.newPage();watch(second);
    const response=await second.goto(local('#create/cover'),{waitUntil:'domcontentloaded'});
    assert.equal(response.fromServiceWorker(),true);
    await second.locator('[data-print-cell="3"]').waitFor();
    await second.locator('[data-print-cell="3"]').tap();
    const [offlineDownload]=await Promise.all([second.waitForEvent('download'),second.locator('[data-print-png]').tap()]);
    assert.ok((await offlineDownload.path()));
    await second.close(); await context.setOffline(false);
  }
  await q('[data-cover-exit]').click();
  await entry.waitFor();
  await p.goto(local('#projects'),{waitUntil:'domcontentloaded'});
  await q('[data-view=projects]').waitFor();
  await q('.vp-empty').first().waitFor();
  assert.equal(await q('[data-project-slot]').count(),0,'no silent project creation');
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
  return {...s,homeReadyMs,coverReadyMs,network:s.slow?slow:null,firstTileCss:[bounds.width,bounds.height],pngBytes:bytes.length,offlineExport:!!s.slow,errors:0,outbound:0,shots};
 } finally {await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
 try{
   const results=[];
   for(const s of cases){const result=await check(browser,s);results.push(result);console.log(s.lang,s.width,'PASS',JSON.stringify(result));}
   writeFileSync(path.join(out,'result.json'),JSON.stringify({browser:browser.version(),results},null,2)+'\n');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
