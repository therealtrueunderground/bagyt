const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-simulation-lifecycle');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const isScene=ext=>ext&&ext.version===1&&Array.isArray(ext.nodes)&&Array.isArray(ext.program?.nodes);

(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const completed=[];
 try{
  for(const {lang,width,withBelt} of [{lang:'ru',width:1440,withBelt:false},{lang:'kk',width:1100,withBelt:true}]){
   const c=await b.newContext({viewport:{width,height:900},locale:lang,acceptDownloads:true,reducedMotion:'reduce',serviceWorkers:'block'});
   const outside=[],errors=[];
   await c.route('**/*',r=>{
    const origin=new URL(r.request().url()).origin;
    if(origin===u.origin)return r.continue();outside.push(origin);return r.abort();
   });
   const p=await c.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(12500);p.on('pageerror',e=>errors.push(e.message));
   const root=q('[data-sp-studio]'),tick=q('[data-sp-tick]'),phase=q('[data-sp-phase]'),graph=q('[data-studio-notebook-graph]'),
    run=q('[data-sp-play]'),pause=q('[data-sp-pause]'),stop=q('[data-sp-stop]'),step=q('[data-sp-step]'),reset=q('[data-sp-reset]');
   const box=q('[data-sp-object=box]'),belt=q('[data-sp-object=conveyor]'), height=q('[data-sp-field=positionY]'),speed=q('[data-sp-field=speed]');
   const caption='Экспорт';
   const countTick=async()=>Number(await tick.getAttribute('data-sp-tick'));
   const waitTick=async(n)=>p.waitForFunction(n=>+(document.querySelector('[data-sp-tick]')?.getAttribute('data-sp-tick')??'-1')>=n,n);
   const enter=async(field,value)=>{await field.fill(String(value));await field.press('Enter');};
   const panel=async name=>{
    const btn=q('[data-sp-panel='+name+']');
    if(await btn.getAttribute('aria-expanded')!=='true')await btn.click();
   };
   const shot=name=>p.screenshot({path:path.join(out,lang+'-'+name+'.png'),animations:'disabled'});
   const read=async()=>{
    await root.locator('.sp-document').getByRole('button',{name:caption,exact:true}).click();
    const raw=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());
    await p.keyboard.press('Escape');
    const scene=Object.values(raw.extensions).find(isScene);
    assert(scene);return scene;
   };
   const notes=q('[data-sp-conclusion]'),pred=q('[data-sp-prediction]'),record=q('[data-sp-keep-observation]');
   const frozen=async()=>{const t=await countTick();await p.waitForTimeout(150);assert.equal(await countTick(),t);return t;};
   const goToStart=async()=>{
    await reset.press('Enter');
    await q('[data-sp-run=paused]').waitFor();
    assert.equal(await countTick(),0);
    assert.equal(await frozen(),0);
    assert.equal(await height.isDisabled(),true);
   };
   const steps=async n=>{for(let i=0;i<n;i++)await step.click();assert.equal(await countTick(),n);};
   const keep=async(name)=>{
    await panel('experiments');
    await pred.fill('Прогноз · '+name);await notes.fill('Вывод · '+name);
    await record.click();return (await read()).experiments.at(-1);
   };
   try{
    await p.goto(new URL('?lang='+lang+'#studio',u).href);
    await q('[data-hub-action=engineering]').click();await root.waitFor();
    assert.equal(await phase.getAttribute('data-sp-phase'),'stopped');
    assert.equal(await reset.isDisabled(),true);
    await run.click();assert.equal(await countTick(),0);await q('.sp-status [role=alert]').waitFor();
    await panel('library');
    await q('[data-sp-insert=plane]').click();
    if(withBelt){await q('[data-sp-insert=conveyor]').click();await enter(speed,.6);}
    await q('[data-sp-insert=switch]').click();
    await q('[data-sp-insert=box]').click();await enter(height,3);
    const ids=(await read()).nodes.map(n=>n.id);
    assert.equal(await height.inputValue(),'3');

    await run.click();await waitTick(10);assert.equal(await phase.getAttribute('data-sp-phase'),'running');
    await pause.press('Enter');await q('[data-sp-run=paused]').waitFor();
    const tickAfterPause=await frozen();assert(tickAfterPause>=10);
    await panel('console');assert.equal(await q('[data-sp-field=gravity]').isDisabled(),true);
    assert.equal(await height.isDisabled(),true);assert.equal(await q('[data-sp-run-policy]').isVisible(),true);
    const manual=q('[data-sp-manual]').first();
    assert.equal(await manual.getAttribute('aria-pressed'),'false');
    await manual.click();assert.equal(await countTick(),tickAfterPause+1);
    assert.equal(await manual.getAttribute('aria-pressed'),'true');
    await goToStart();
    assert.equal(await manual.getAttribute('aria-pressed'),'false','Reset must clear transient input overrides');
    await panel('experiments');await notes.fill('Такт 0');assert.equal(await record.isDisabled(),true);
    await steps(31);
    const first=await keep('1');
    assert.equal(first.endTick,31);assert.equal(first.samples.at(-1)[0],31);
    assert.equal(first.gravity,9.81);assert.equal(!!first.tracks.belt,withBelt);
    assert.deepEqual((await read()).nodes.map(n=>n.id),ids);
    await stop.click();assert.equal(await phase.getAttribute('data-sp-phase'),'stopped');
    assert.equal(await height.inputValue(),'3');assert.equal(await height.isEnabled(),true);
    await panel('console');const gravity=q('[data-sp-field=gravity]');
    await enter(gravity,30);assert.equal(await gravity.getAttribute('aria-invalid'),'true');
    assert.equal((await read()).gravity,9.81);
    await gravity.press('Escape');await enter(gravity,4);
    assert.equal((await read()).gravity,4);
    if(withBelt){await belt.click();await enter(speed,2.75);await box.click();}

    await goToStart();await steps(31);
    const second=await keep('2');
    assert.equal(second.endTick,31);assert.equal(second.samples.at(-1)[0],31);
    assert.equal(second.gravity,4);assert.equal((await read()).nodes.find(n=>n.kind==='box').position[1],3);
    assert(second.samples.at(-1)[3]>first.samples.at(-1)[3]+.3,'different gravity must produce distinct heights');
    if(withBelt)assert(second.samples.at(-1)[1]>first.samples.at(-1)[1], 'new belt setting not reflected');
    assert.notEqual(first.id,second.id);
    assert.deepEqual((await read()).experiments,[first,second]);
    assert.equal(await graph.locator('polyline').count(),2);
    assert.match(await graph.getAttribute('aria-label'),withBelt?/жылдамдығы/u:/Высота/u);
    const expectedSeries=withBelt?'Таспа жылдамдығы':'Высота тела';
    const downloaded=p.waitForEvent('download');
    await q('[data-studio-notebook-export]').click();
    const file=await downloaded;await file.saveAs(path.join(out,lang+'-comparisons.csv'));
    const csv=await fs.readFile(path.join(out,lang+'-comparisons.csv'),'utf8');
    assert(csv.includes(expectedSeries));assert(csv.includes(first.id)&&csv.includes(second.id));
    const exactEnd=csv.split(/\r?\n/).filter(line=>/,"s"$/.test(line))
     .map(line=>Number(line.split(',').at(-2))).filter(seconds=>Math.abs(seconds-31/60)<1e-12);
    assert.equal(exactEnd.length,2);
    await graph.scrollIntoViewIfNeeded();await shot('01-compared');
    await reset.click();assert.equal(await countTick(),0);
    await step.click();assert.equal(await countTick(),1);
    assert.deepEqual((await read()).experiments,[first,second],'reset and replay must not alter old recordings');
    await stop.click();
    await q('[data-sp-save]').click();
    await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
    await p.reload();await root.waitFor();await panel('experiments');
    assert.deepEqual((await read()).experiments,[first,second],'cold reopen must retain complete records');
    assert.equal(await graph.locator('polyline').count(),2);
    await graph.scrollIntoViewIfNeeded();await shot('02-reopened');
    assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
    completed.push({lang,width,withBelt,tickAfterPause,resetAndStep:[0,1],fixedEndTick:31,
     heights:[first.samples.at(-1)[3],second.samples.at(-1)[3]],
     speeds:withBelt?[first.samples.at(-1)[1],second.samples.at(-1)[1]]:undefined,
     sceneIdsStable:true,pausedPhysicalFieldsBlocked:true,manualVirtualInputCleared:true,
     invalidGravityRejected:true,oldRecordsUnchanged:true,graphMatchesFixture:true,
     comparedCsv:true,localColdReopen:true});
   }catch(e){await shot('failure').catch(()=>{});throw e;}finally{await c.close();}
  }
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),build:u.href,completed},null,2));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
