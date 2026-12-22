// Versioned data-only editorial fixtures, on one loopback origin. Each reopen
// starts a new Chromium process using only the test-owned persistent profile.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const cache=path.resolve('.cache')+path.sep,web=new URL(process.env.BAGYT_URL);
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');
const output=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/learning-references');
const variants=Object.fromEntries(Object.entries({original:process.env.BAGYT_WEB_DIST,revised:process.env.BAGYT_REVISED_DIST,
 removed:process.env.BAGYT_REMOVED_SOURCE_DIST}).map(([key,dir])=>[key,path.resolve(dir)]));
assert(output.startsWith(cache)&&Object.values(variants).every(dir=>dir.startsWith(cache)));
assert.equal(new Set(Object.values(variants)).size,3);
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.svg':'image/svg+xml'};
const key='bagyt.learning.progress.v1',lesson='history-label',point='step:compare-claims';
const recorded=p=>p.locator('[data-learning-reference-history]');
const revisions=p=>recorded(p).locator('[data-reference-edition]');
const mark=(p,point)=>p.locator('[data-learning-mark-step='+JSON.stringify(point)+']');
const raw=p=>p.evaluate(k=>localStorage.getItem(k),key);
const digest=x=>createHash('sha256').update(x).digest('hex');
const old='https://www.loc.gov/resource/mal.4356600/?st=text';
const updated='https://www.loc.gov/exhibits/gettysburg-address/exhibition-items.html#obj4';
const current=p=>p.locator('[data-learning-point='+JSON.stringify(point)+']');
const comparison=p=>current(p).locator('[data-learning-source-select]');
const activeSource=p=>current(p).locator('.learning-source-compare a');
const refs=bytes=>JSON.parse(bytes).lessons[lesson].references;
const historical=(p,n)=>recorded(p).locator('[data-reference-edition='+JSON.stringify(String(n))+']');
const source=(record,id)=>record.locator('[data-reference-source='+id+']');
const outside=[],errors=[];

(async()=>{
 await fs.mkdir(output,{recursive:true});
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-source-history-'));
 const fixture2=JSON.parse(await fs.readFile(path.join(variants.revised,'fixture.json'),'utf8'));
 const fixture3=JSON.parse(await fs.readFile(path.join(variants.removed,'fixture.json'),'utf8'));
 assert.equal(fixture2.mode,'source-revised');assert.equal(fixture3.mode,'source-removed');
 assert.deepEqual([fixture2.version,fixture3.version],[2,3]);assert.equal(fixture2.lesson,lesson);assert.equal(fixture3.lesson,lesson);
 let mode='original',ctx;
 const server=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://127.0.0.1');
   if(req.method!=='GET'||!/^\/app\/[a-zA-Z0-9/._-]*$/.test(u.pathname))throw Error('unsupported');
   const stage=variants[mode],name=path.resolve(stage,u.pathname.slice(5)||'index.html');
   if(!name.startsWith(stage+path.sep))throw Error('outside');
   const body=await fs.readFile(name);res.writeHead(200,{'Content-Type':types[path.extname(name)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);
  }catch{res.writeHead(404);res.end();}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base=new URL('http://127.0.0.1:'+server.address().port+'/app/');
 const address=(lang,id=lesson)=>new URL('?lang='+lang+'#learn/'+id,base).href;
 async function boot(change,lang,initial=lesson){
  if(ctx){await ctx.close();ctx=null;}
  mode=change;ctx=await chromium.launchPersistentContext(profile,{locale:lang,viewport:{width:lang==='kk'?390:1440,height:890},
   serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage']});
  ctx.setDefaultTimeout(10000);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());if(u.origin===base.origin||u.protocol==='data:'||u.protocol==='blob:')return r.continue();
   outside.push(u.origin);return r.abort();
  });
  const p=openHidden(await ctx.newPage());await p.goto(address(lang,initial));
  await p.locator('[data-lesson='+initial+']').waitFor();return p;
 }
 async function openHistory(p){
  const panel=recorded(p);await panel.waitFor();
  if(!await panel.evaluate(el=>el.open))await panel.locator('summary').press('Enter');
 }
 const snap=(p,name)=>recorded(p).screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
 let result;
 try{
  let p=await boot('original','ru','moon-phases');
  await mark(p,'step:lroc-surface').press('Enter');await openHistory(p);
  assert.equal(await historical(p,1).getAttribute('data-learning-reference'),'current');
  assert.equal(await source(historical(p,1),'nasa-lroc-map').getAttribute('href'),'https://svs.gsfc.nasa.gov/4720/');
  const moon=JSON.parse(await raw(p)).lessons['moon-phases'].references;
  assert.equal(moon[0].kind,'figure');
  await snap(p,'01-mixed-media-figure-reference');

  await p.goto(address('ru'));
  const answer=p.locator('[data-learning-point="task:source-match"]');
  await answer.locator('select').nth(0).selectOption('overview');await answer.locator('select').nth(1).selectOption('manuscript');
  await answer.locator('button[type=submit]').press('Enter');await answer.locator('[data-status=correct]').waitFor();
  await comparison(p).selectOption({index:1});assert.equal(await activeSource(p).getAttribute('href'),old);
  await mark(p,point).press('Enter');await openHistory(p);assert.equal(await revisions(p).count(),1);
  const before=await raw(p),v1=refs(before)[0];
  assert.equal(v1.edition,1);assert.equal(v1.kind,'compare-sources');assert.equal(v1.links.length,2);
  assert.equal(await historical(p,1).getAttribute('data-learning-reference'),'current');
  await snap(p,'02-original-archive-provenance');

  p=await boot('revised','ru');
  await comparison(p).selectOption({index:1});assert.equal(await activeSource(p).getAttribute('href'),updated);
  await openHistory(p);assert.equal(await historical(p,1).getAttribute('data-learning-reference'),'previous');
  assert.equal(await source(historical(p,1),'loc-hay').getAttribute('href'),old);
  await p.locator('[data-learning-resume-step]').press('Enter');
  assert.equal(await raw(p),before);
  await snap(p,'03-updated-source-does-not-replace-old');
  await mark(p,point).press('Enter');await historical(p,2).waitFor();
  const after=await raw(p),[unchanged,v2]=refs(after);
  assert.deepEqual(unchanged,v1);assert.equal(v2.edition,2);assert.equal(await historical(p,2).getAttribute('data-learning-reference'),'current');
  assert.equal(await source(historical(p,2),'loc-hay').getAttribute('href'),updated);
  await mark(p,point).press('Enter');assert.equal(await raw(p),after);

  p=await boot('removed','kk');await openHistory(p);
  await comparison(p).selectOption({index:1});
  assert.equal(await activeSource(p).getAttribute('href'),'https://www.loc.gov/item/2021689291/');
  for(const item of [[1,old],[2,updated]]){
   assert.equal(await historical(p,item[0]).getAttribute('data-learning-reference'),'source-removed');
   assert.equal(await source(historical(p,item[0]),'loc-hay').getAttribute('href'),item[1]);
  }
  assert.equal(await raw(p),after);
  assert.equal(await p.locator('[data-learning-point="task:source-match"]').count(),0);
  await snap(p,'04-removed-source-previous-receipts-intact');
  await mark(p,point).press('Enter');await historical(p,3).waitFor();
  const newest=await raw(p);assert.deepEqual(refs(newest).slice(0,2),[v1,v2]);
  assert.equal(await historical(p,3).getAttribute('data-learning-reference'),'current');
  assert.equal(await source(historical(p,3),'loc-hay').count(),0);
  assert.equal(await source(historical(p,3),'loc-nicolay').count(),1);
  assert.deepEqual(JSON.parse(newest).lessons[lesson].tasks['source-match'],JSON.parse(before).lessons[lesson].tasks['source-match']);
  assert.deepEqual(JSON.parse(newest).lessons['moon-phases'].references,moon);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await snap(p,'05-current-receipt-is-appended');

  p=await boot('removed','kk');await openHistory(p);
  assert.equal(await revisions(p).count(),3);assert.equal(await raw(p),newest);
  assert.equal(await historical(p,3).getAttribute('data-learning-reference'),'current');
  const future=JSON.parse(newest);future.lessons[lesson].references=[{schema:14,opaque:'synthetic future receipt'}];
  await p.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value:JSON.stringify(future)});
  await p.reload();await p.locator('[data-learning-reference-unsupported]').waitFor();
  const later=await raw(p);await mark(p,point).press('Enter');assert.equal(await raw(p),later);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:web.href,profiles:'one owned profile, four distinct browser processes',buildVersions:[1,2,3],
   currentReferenceWithRealImage:true,oldArchiveSourcePinned:true,laterLinkDoesNotRespecifyOld:true,
   handbook:{v1:v1.edition,v2:v2.edition,countOnColdReopen:3,correctExistingAttemptRetained:true,hash:digest(newest)},
   explicitAppendNoReplacement:true,removedSourceIdentifiedWithoutErasingHistory:true,newSourceOnlyAfterExplicitSelection:true,
   unknownFutureRecordsUntouched:true,externalRequests:0};
 }catch(error){
  for(const p of ctx?.pages()??[])if(p.url().startsWith(base.origin))console.error(await p.evaluate(()=>({url:location.href,text:document.body?.innerText?.slice(0,400)})).catch(()=>null));
  console.error({mode,errors,outside});throw error;
 }finally{
  if(ctx)await ctx.close();await fs.rm(profile,{recursive:true,force:true});await new Promise(r=>server.close(r));
 }
 await fs.writeFile(path.join(output,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
