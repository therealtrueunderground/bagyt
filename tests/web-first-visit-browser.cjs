// The first visit from a phone: how much the home page downloads before it can be used,
// how much is kept for later, and whether the site then opens with no network at all.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:47440/app/');
assert.equal(base.hostname,'127.0.0.1');
const limits={page:3500,total:11000}; // KiB before packing; the public server sends about a third of it
(async()=>{
 const browser=await chromium.launch();
 try{
  const context=await browser.newContext({viewport:{width:360,height:740},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  const errors=[],foreign=[],sizes=[],pending=[];
  context.on('response',r=>{
   if(!/^https?:/.test(r.url()))return;
   if(new URL(r.url()).origin!==base.origin){foreign.push(r.url());return;}
   const worker=!!r.request().serviceWorker();
   pending.push(r.body().then(b=>sizes.push({worker,bytes:b.length,name:path.basename(new URL(r.url()).pathname)}),()=>{}));
  });
  const open=async()=>{const p=await context.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));return p;};
  let p=await open();
  await p.goto(new URL('?lang=kk#home',base).href);await p.locator('[data-home-trial=sorting] [data-home-run]').waitFor();
  await p.waitForLoadState('networkidle');await Promise.all(pending);
  const kib=list=>Math.round(list.reduce((n,x)=>n+x.bytes,0)/1024);
  const page=kib(sizes.filter(x=>!x.worker)),heavy=sizes.filter(x=>!x.worker).sort((a,b)=>b.bytes-a.bytes).slice(0,8).map(x=>x.name+' '+Math.round(x.bytes/1024));
  await p.waitForFunction(()=>Boolean(navigator.serviceWorker?.controller));
  const stored=await p.evaluate(async()=>{let n=0,bytes=0;for(const name of await caches.keys())for(const r of await (await caches.open(name)).matchAll()){n++;bytes+=(await r.blob()).size;}return {n,kib:Math.round(bytes/1024)};});
  const result={page,heavy,stored};console.log(JSON.stringify(result));
  if(process.env.BAGYT_EVIDENCE)fs.writeFileSync(path.join(process.env.BAGYT_EVIDENCE,'first-visit.json'),JSON.stringify(result,null,2));
  assert(page<=limits.page,'the home page downloads '+page+' KiB');
  assert(stored.n>10&&stored.kib<=limits.total,'kept for later: '+stored.kib+' KiB');

  await p.close();await context.setOffline(true);p=await open();
  const answer=await p.goto(new URL('?lang=kk#learn',base).href,{waitUntil:'domcontentloaded'});
  assert.equal(answer.fromServiceWorker(),true);await p.locator('main a[href^="#learn/"]').first().waitFor();
  await p.goto(new URL('?lang=kk#learn/moon-phases',base).href);await p.locator('[data-lesson=moon-phases]').waitFor();
  await p.goto(new URL('?lang=kk#home',base).href);await p.locator('[data-home-trial=sorting] [data-home-run]').waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
