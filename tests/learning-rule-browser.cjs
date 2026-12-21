// Browser QA uses the production Web bundle. Faults are test-local inert workers;
// no network targets, user data, executable user input, or production debug switch.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {performance}=require('node:perf_hooks'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const openLessonSteps=require('./lesson-steps.cjs');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/learning-rule');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const {setTimeout:wait}=require('node:timers/promises');
const key='bagyt.learning.progress.v1',task='threshold-code',lesson='logic-condition';
const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).lessons['logic-condition']?.tasks['threshold-code'],key);
const editor=p=>p.locator('[data-learning-code]');
const form=p=>p.locator('form[data-learning-point="task:'+task+'"]');
const run=p=>form(p).locator('button[type=submit]');
const result=(p,k)=>form(p).locator('[data-status='+k+']');
const notice=(p,k)=>form(p).locator('[data-learning-runtime-status='+k+']');
const goto=(p,lang)=>p.goto(new URL('?lang='+lang+'#learn/'+lesson,web).href);
const shot=(p,file)=>form(p).screenshot({path:path.join(out,file+'.png'),animations:'disabled'});
const workerScript=/\/assets\/learning-code-worker-[\w-]+\.js$/;
const clean=(p)=>p.workers().every(w=>!workerScript.test(new URL(w.url()).pathname));
async function workerStopped(p){
 const end=performance.now()+3000;
 while(!clean(p)&&performance.now()<end)await wait(25);
 assert(clean(p),'a teaching worker kept running');
}
const outside=[],errors=[],workerLoads=[];
let fault='none',ctx;
async function launch(dir,lang,width){
 ctx=await chromium.launchPersistentContext(dir,{locale:lang,viewport:{width,height:885},serviceWorkers:'block',reducedMotion:'reduce',
  args:['--disable-dev-shm-usage']});
 ctx.setDefaultTimeout(10000);
 ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url());
  if(url.origin!==web.origin){if(url.protocol==='blob:'||url.protocol==='data:')return r.continue();
   outside.push(url.origin);return r.abort();}
  if(!workerScript.test(url.pathname))return r.continue();
  workerLoads.push(fault);
  if(fault==='stall')return r.fulfill({contentType:'text/javascript',body:'self.postMessage({type:"ready"}); self.addEventListener("message",()=>{}, {once:true});'});
  if(fault==='missing')return r.fulfill({status:404,contentType:'text/plain',body:'Test-only worker not available'});
  return r.continue();
 });
 return openLessonSteps(await ctx.newPage());
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-rule-'));
 let report;
 try{
  const p=await launch(dir,'ru',1440);await goto(p,'ru');
  const version=await p.evaluate(()=>navigator.userAgent.match(/(?:Chrome|Chromium)\/([^ ]+)/)?.[1]);
  await editor(p).fill('x > 5');
  assert.equal(workerLoads.length,0);
  await run(p).press('Enter');await result(p,'incorrect').waitFor();
  assert.match(await form(p).locator('tbody tr').nth(1).innerText(),/5\s+true\s+false/);
  assert.equal((await state(p)).attempts[0].rule.steps,3);
  await workerStopped(p);await shot(p,'01-boundary-counterexample-ru');
  const exact='x'+' '.repeat(116)+'>=5';
  await editor(p).fill(exact);await run(p).press('Enter');await result(p,'correct').waitFor();await workerStopped(p);
  const earlier=(await state(p)).attempts;
  assert.equal(earlier.length,2);assert.equal(earlier[1].value.length,120);assert.equal(earlier[1].rule.steps,8);
  assert.deepEqual(workerLoads,['none','none']);

  const long=exact+' ';
  await editor(p).fill(long);await run(p).press('Enter');await notice(p,'limit').waitFor();
  assert.equal(await editor(p).inputValue(),long);assert.deepEqual((await state(p)).attempts,earlier);
  assert.equal((await state(p)).draft,long);assert.deepEqual(workerLoads,['none','none']);
  await form(p).locator('[data-learning-last-rule=correct]').waitFor();await shot(p,'02-limit-keeps-editor');

  fault='stall';
  await editor(p).fill('x > 4');
  const start=performance.now();await run(p).press('Enter');
  await notice(p,'timeout').waitFor();
  const elapsed=performance.now()-start;
  assert(elapsed>=300);assert.equal(workerLoads.at(-1),'stall');
  assert.equal(await editor(p).inputValue(),'x > 4');assert.deepEqual((await state(p)).attempts,earlier);
  assert.equal((await state(p)).draft,'x > 4');await workerStopped(p);
  await form(p).locator('[data-learning-last-rule=correct]').waitFor();await shot(p,'03-deadline-keeps-earlier-attempt');

  fault='missing';
  await run(p).press('Enter');await notice(p,'unavailable').waitFor();
  assert.equal(workerLoads.at(-1),'missing');assert.deepEqual((await state(p)).attempts,earlier);
  await workerStopped(p);

  fault='stall';
  await run(p).press('Enter');await notice(p,'running').waitFor();
  await editor(p).fill('x >= 5');await workerStopped(p);
  assert.deepEqual((await state(p)).attempts,earlier);
  assert.equal(await notice(p,'timeout').count(),0);
  assert.equal(await editor(p).inputValue(),'x >= 5');

  fault='none';
  await run(p).press('Enter');await result(p,'correct').waitFor();await workerStopped(p);
  const recovered=await state(p);assert.equal(recovered.attempts.length,3);
  assert.deepEqual(recovered.attempts.slice(0,2),earlier);
  assert.equal(recovered.attempts[2].rule.steps,8);assert.equal(recovered.draft,'x >= 5');
  await ctx.close();ctx=null;

  const k=await launch(dir,'kk',390);await goto(k,'kk');await result(k,'correct').waitFor();
  assert.equal(await k.locator('[data-lesson]').getAttribute('lang'),'kk');
  assert.equal(await k.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(await editor(k).inputValue(),'x >= 5');
  assert.deepEqual(await state(k),recovered);
  assert.equal(await form(k).locator('tbody tr').count(),3);
  assert.match(await form(k).locator('tbody tr').nth(1).innerText(),/5\s+true\s+true/);
  assert(clean(k));await shot(k,'04-cold-kk-retains-actual-output');
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  report={build:web.href,browser:version,programs:['x > 5','x >= 5'],oversizedTextPreserved:true,
   unsupportedWorkerNoFalseResult:true,editCancelsWorker:true,timeout:{
    test:'local inert worker signals ready then never sends a result',limitMs:350,observedUiMs:Math.round(elapsed),
    workerTerminated:true,editorAndEarlierAttemptsUnchanged:true},
   limits:{sourceAt120Accepted:true,sourceAt121NotDispatched:true,maxTestComparisons:8,maxSerializedRows:4},
   recovery:{correctedInputAndExactPriorResults:true,coldChromiumKK390:true},
   externalRequests:0,workerLoads};
 }finally{
  if(ctx)await ctx.close();await fs.rm(dir,{recursive:true,force:true});
 }
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
