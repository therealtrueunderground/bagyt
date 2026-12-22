const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),dir=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-module-lifecycle');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&dir.startsWith(path.resolve('.cache')+path.sep));
const modules=[
 ['spatial','[data-hub-action=engineering-empty]','[data-sp-studio]',/^spatial-studio-.+\.(?:js|css)$/],
 ['astro-research','[data-hub-action=space]','[data-testid=astronomy-workspace]',/^astronomy-workspace-.+\.(?:js|css)$/],
 ['int-research','[data-hub-action=intelligence]','[data-int-workspace]',/^intelligence-workspace-.+\.(?:js|css)$/],
 ['motion-lab','[data-hub-action=geometry]','[data-geo-workspace]',/^geometry-workspace-.+\.(?:js|css)$/],
 ['knowledge-notebook',null,'[data-knowledge-workspace]',/^knowledge-notebook-workspace-.+\.js$/],
];
const tracked=['pagehide','pageshow','visibilitychange','focus','blur'];
const seen=[],foreign=[],errors=[],cycles=[];
const workerOnly=process.argv.includes('--worker-only'),baseline=process.argv.includes('--worker-baseline'),warm=process.argv.includes('--warm-reopen');
const savedTitles=['Инженерная сцена','Астрономическое исследование','Математика и данные','Геометрия движения','Рабочая тетрадь'];
const instrument=({tracked})=>{
 const counts={workers:0,workerStarts:0,workerStops:0,canvasStarts:0,canvasLosses:0};
 const actions=new Map(tracked.map(name=>[name,new Set()]));
 const observers=new Map();
 let nextObserver=0;
 const originalAdd=EventTarget.prototype.addEventListener,originalRemove=EventTarget.prototype.removeEventListener;
 EventTarget.prototype.addEventListener=function(type,listener,options){
  if((this===window||this===document)&&listener&&actions.has(type))actions.get(type).add(listener);
  return originalAdd.call(this,type,listener,options);
 };
 EventTarget.prototype.removeEventListener=function(type,listener,options){
  if(this===window||this===document)actions.get(type)?.delete(listener);
  return originalRemove.call(this,type,listener,options);
 };
 const worker=window.Worker,nativeTerminate=worker.prototype.terminate,active=new WeakSet();
 window.Worker=class extends worker{
  constructor(...args){super(...args);active.add(this);counts.workers++;counts.workerStarts++;}
  terminate(){if(active.delete(this)){counts.workers--;counts.workerStops++;}return nativeTerminate.call(this);}
 };
 const resize=window.ResizeObserver;
 window.ResizeObserver=class extends resize{
  #key=++nextObserver;#targets=new Set();
  observe(target,options){super.observe(target,options);this.#targets.add(target);observers.set(this.#key,this.#targets.size);}
  unobserve(target){super.unobserve(target);this.#targets.delete(target);if(this.#targets.size)observers.set(this.#key,this.#targets.size);else observers.delete(this.#key);}
  disconnect(){super.disconnect();this.#targets.clear();observers.delete(this.#key);}
 };
 const ctx=HTMLCanvasElement.prototype.getContext,observed=new WeakSet();
 HTMLCanvasElement.prototype.getContext=function(name,...args){
  const gl=ctx.call(this,name,...args);
  if(gl&&name.startsWith('webgl')&&!observed.has(gl)){
   observed.add(gl);counts.canvasStarts++;
   originalAdd.call(this,'webglcontextlost',()=>{counts.canvasLosses++;},{once:true});
  }
  return gl;
 };
 window.sampleStudioResources=()=>({...counts,observers:observers.size,
  trackedListeners:Object.fromEntries(Array.from(actions,([name,set])=>[name,set.size]))});
};
(async()=>{
 await fs.mkdir(dir,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const c=await browser.newContext({viewport:{width:1366,height:850},locale:'ru',serviceWorkers:'block',reducedMotion:'reduce'});
 await c.addInitScript(instrument,{tracked});
 await c.route('**/*',r=>{const u=new URL(r.request().url());
  if(u.origin===web.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  foreign.push(u.href);return r.abort();
 });
 const p=openHidden(await c.newPage()),q=s=>p.locator(s);p.setDefaultTimeout(11500);
 p.on('pageerror',e=>errors.push(String(e)));
 p.on('request',r=>{
  const name=new URL(r.url()).pathname.split('/').at(-1);
  if(name)seen.push(name);
 });
 const hub=q('.studio-hub'),live=id=>q('[data-studio-module="'+id+'"][data-studio-phase=active]');
 const snapshot=()=>p.evaluate(()=>window.sampleStudioResources());
 const screenshot=name=>p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
 const waitResources=(condition,param)=>p.waitForFunction(condition,param,{polling:50,timeout:3500});
 async function closePlan(){
  const studio=q('nav.v1-nav button[data-section=studio]');
  if(!await studio.isVisible())await q('[data-v1-more]').click();
  await studio.click();
  await hub.waitFor();
 }
 const savedId='8d8f41a5-813a-4406-8643-741938c67213';
 async function exercisePlan(leaveBaseline=false){
  const owned={v:1,id:savedId,title:'Тестовый зал · 48 объектов',room:{width:1600,depth:1050},
   items:Array.from({length:48},(_,i)=>({id:'sample-'+i,kind:'table',label:'Стол '+(i+1),x:35+i%8*140,y:35+Math.floor(i/8)*130,width:45,depth:40}))};
  const file=p.waitForEvent('filechooser');
  await q('[data-hub-action=import]').press('Enter');
  await (await file).setFiles({name:'isolated-room.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(owned))});
  await q('dialog[open] [data-action=accept-import]').press('Enter');
  await q('[data-passage]').waitFor();await waitResources(()=>window.sampleStudioResources().workers===1);
  const passage=await q('[data-passage]').getAttribute('data-passage');
  assert(passage!==null&&Number.isFinite(Number(passage)));
  const working=await snapshot();
  await closePlan();
  if(!leaveBaseline)await waitResources(()=>window.sampleStudioResources().workers===0);
  const closed=await snapshot();
  if(leaveBaseline)assert.equal(closed.workers,1,'the old loaded plan worker should still be present after closing the tool');
  if(leaveBaseline)return {passage,working,closed,knownBaselineLeak:true};
  assert.equal(closed.workerStops,working.workerStops+1);
  assert.equal(closed.workerStarts,working.workerStarts);
  await q('[data-hub-action=projects]').click();
  await q('button[data-project-slot]').filter({hasText:owned.title}).press('Enter');
  await q('[data-passage]').waitFor();await waitResources(()=>window.sampleStudioResources().workers===1);
  assert.equal(await q('[data-passage]').getAttribute('data-passage'),passage);
  const reopened=await snapshot();
  await closePlan();
  await waitResources(()=>window.sampleStudioResources().workers===0);
  return {passage,reopened,working,closed,afterSecondClose:await snapshot()};
 }
 let failure='';
 try{
  await p.goto(new URL('?lang=ru#studio',web).href);await hub.waitFor();
  assert.equal((await snapshot()).workers,0);
  const initialChunks=seen.filter(name=>modules.some(([,,,re])=>re.test(name)));
  assert.deepEqual(initialChunks,[]);
  assert(!seen.some(name=>/^analysis\.worker-/.test(name)));
  const starting=await snapshot();
  const plan=await exercisePlan(baseline);
  if(workerOnly||baseline){
   const result={url:web.href,browser:browser.version(),plan,starting,errors,foreign,lifecycleCycles:0};
   assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
   await fs.writeFile(path.join(dir,'result.json'),JSON.stringify(result,null,2)+'\n');console.log(result);return;
  }
  const cdp=await c.newCDPSession(p);await cdp.send('Performance.enable');
  const memory=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics
   .filter(m=>['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents','JSEventListeners'].includes(m.name)).map(m=>[m.name,m.value]));
  const sampleMemory=async()=>{
   // Collect only in the controlled profile. This measures retained resources,
   // not memory policy during normal application use or the GPU's allocation.
   if(warm){
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await cdp.send('HeapProfiler.collectGarbage');
   }
   return memory();
  };
  let before=await sampleMemory(),closedHub=await snapshot(),visibility;
  const sweeps=[],ownedUrls=new Map(),firstRound=warm?-1:0;
  for(let repetition=firstRound;repetition<4;repetition++){
   for(const [i,[id,button,screen,file]] of modules.entries()){
    const begin=performance.now(),prior=await snapshot(),seenPrior=seen.length;
    if(warm&&repetition>=0){
     await q('[data-hub-recent]').filter({hasText:new RegExp('^'+savedTitles[i]+'$')}).click();
    }else if(button)await q(button).press('Enter');
    else{
     await p.evaluate(()=>{location.hash='studio/knowledge/notebook';});
     await q('[data-start-work=knowledge-notebook]').press('Enter');
    }
    await q(screen).waitFor();await live(id).waitFor({state:'attached'});
    const elapsed=performance.now()-begin,entered=await snapshot(),chunks=seen.slice(seenPrior).filter(name=>file.test(name));
    if(repetition===firstRound){
     assert(chunks.some(name=>name.endsWith('.js')),id+' renderer script was not fetched on first open');
     ownedUrls.set(id,p.url());
    }else if(warm){
     assert.equal(p.url(),ownedUrls.get(id),id+' did not reopen the same project ID and route');
     assert.deepEqual(chunks,[],id+' unexpectedly refetched its renderer between warm opens');
    }
    if(id==='spatial'){
     await q('.sp-graphics[data-sp-webgl=ready] canvas').waitFor();
     await waitResources(start=>window.sampleStudioResources().canvasStarts>start,prior.canvasStarts);
     if(visibility===undefined){
      const lib=q('[data-sp-panel=library]');
      if(await lib.getAttribute('aria-expanded')!=='true')await lib.click();
      await q('[data-sp-insert=box]').click();
      await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor();
      if(warm)ownedUrls.set(id,p.url());
      await q('[data-sp-play]').click();
      await p.waitForFunction(()=>Number(document.querySelector('[data-sp-tick]')?.dataset.spTick)>=5);
      const beforeFocus=await p.evaluate(()=>({focused:document.hasFocus(),visibility:document.visibilityState}));
      const other=openHidden(await c.newPage());await other.goto('about:blank');await other.bringToFront();
      const state=await p.waitForFunction(original=>document.visibilityState!==original.visibility||(original.focused&&!document.hasFocus())
       ?{focused:document.hasFocus(),visibility:document.visibilityState}:null,beforeFocus,{polling:50,timeout:1000}).then(x=>x.jsonValue(),()=>null);
      const suspended=q('[data-studio-module=spatial][data-studio-phase=suspended]');
      if(state)await suspended.waitFor({state:'attached'});
      else{
       // Do not count a synthetic lifecycle event as OS/window focus.
       await p.bringToFront();
       await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
       await suspended.waitFor({state:'attached'});
      }
      await q('[data-sp-phase=paused]').waitFor();
      const frozen=await q('[data-sp-tick]').getAttribute('data-sp-tick');
      await p.waitForTimeout(140);
      assert.equal(await q('[data-sp-tick]').getAttribute('data-sp-tick'),frozen);
      await p.bringToFront();
      if(!state)await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
      await live(id).waitFor({state:'attached'});
      // Returning focus is not permission to start a calculation again.
      assert.equal(await q('[data-sp-phase]').getAttribute('data-sp-phase'),'paused');
      await q('[data-sp-stop]').click();
      visibility={method:state?'actual Chromium tab transition':'synthetic window blur/focus events',before:beforeFocus,
       changed:state,releasedOnReturn:true,pausedTick:Number(frozen),noImplicitResume:true};
      await other.close();
     }
    }
    const active=await snapshot();
    await q('[data-studio-menu=file]').click();
    await q('[data-studio-command=close]').press('Enter');await q(screen).waitFor({state:'detached'});await hub.waitFor();
    await waitResources(listeners=>Object.entries(listeners).every(([name,count])=>window.sampleStudioResources().trackedListeners[name]===count),closedHub.trackedListeners);
    if(active.canvasStarts>prior.canvasStarts){
     await waitResources(expected=>window.sampleStudioResources().canvasLosses>=expected,
      prior.canvasLosses+active.canvasStarts-prior.canvasStarts);
    }
    const end=await snapshot();
    assert.equal(end.workers,0);
    assert(end.observers<=Math.max(prior.observers,closedHub.observers)+1,'resize observers grew after close');
    if(repetition>=0)cycles.push({open:repetition+1,id,elapsedMilliseconds:Number(elapsed.toFixed(1)),newModuleFiles:chunks,
     before:prior,inModule:entered,afterClose:end});
   }
   if(warm){
    const measurement=await sampleMemory();
    if(repetition===-1){before=measurement;closedHub=await snapshot();}
    else sweeps.push({cycles:(repetition+1)*5,...measurement});
   }
  }
  assert.equal(cycles.length,20);assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  const after=warm?sweeps.at(-1):await memory();
  await screenshot('hub-after-20-module-open-close-cycles');
  const result={url:web.href,browser:browser.version(),initialChunks,visibility,plan,cycles,before,after,errors,foreign,
   ...(warm?{sweeps,controlledGC:true,sameSavedWorkPerModule:true}:{}),
   limits:['Web headless Chromium, SwiftShader','CPU and GPU used resources are not inferred from process RSS or animation callback rate',
    'ES modules are cached after first load; disposing a view is not unloading the JavaScript module',
    'other Web engines and native clients not tested']};
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({cycles:cycles.length,visibility,workers:[plan.closed.workers,plan.afterSecondClose.workers],canvas:[cycles.at(-1).afterClose.canvasStarts,cycles.at(-1).afterClose.canvasLosses],before,after}));
 }catch(e){
  failure=String(e.stack??e);
  await screenshot('failure').catch(()=>{});
  await fs.writeFile(path.join(dir,'failure.json'),JSON.stringify({failure,url:web.href,seen,cycles,errors,foreign,resources:await snapshot().catch(()=>null)},null,2)+'\n');
  throw e;
 }finally{await c.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
