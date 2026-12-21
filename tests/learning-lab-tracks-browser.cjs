const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const openLessonSteps=require('./lesson-steps.cjs');
const u=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/lab-track-proof');
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const progress='bagyt.learning.progress.v1',active='bagyt-active-guest-project';
const specs=[
 {id:'engineering',first:'sorter-observation',firstTask:'trace',wrong:'style',right:'signal',final:'conveyor-motion',finalTask:'belt-distance',finalValue:'600 см', studio:'[data-sp-studio]', back:'[data-sp-return-lesson]'},
 {id:'space',first:'moon-phases',firstTask:'origin',wrong:'shadow',right:'view',final:'stellar-distance',finalTask:'twice-distance',finalValue:'quarter',studio:'[data-testid=photometry-workspace]',back:'[data-testid=astronomy-tool-lesson]'},
 {id:'intelligence',first:'logic-condition',firstTask:'boundary',wrong:'4',right:'5',final:'sample-variation',finalTask:'sample-result',finalValue:'rows',studio:'[data-int-study]',back:'[data-int-open-lesson]'},
];
const title={engineering:'Только заданная скорость ленты изменилась. Путь груза отдельно не измерен.',
 space:'Фон убран и светимость одинакова: при двойном расстоянии сигнал в четыре раза меньше.',
 intelligence:'Ключ изменил состав выборки; среднее всех строк осталось тем же.'};
const outside=[],errors=[];
async function profile(dir,lang,width){
 const ctx=await chromium.launchPersistentContext(dir,{locale:lang,viewport:{width,height:940},serviceWorkers:'block',reducedMotion:'reduce',
  args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx.setDefaultTimeout(14500);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await ctx.route('**/*',r=>{const url=new URL(r.request().url());
  if(url.origin===u.origin||url.protocol==='data:'||url.protocol==='blob:')return r.continue();
  outside.push(url.origin);return r.abort();
 });
 return ctx;
}
const goto=(p,lang,route)=>p.goto(new URL('?lang='+lang+'#'+route,u).href);
const slot=p=>p.evaluate(name=>localStorage.getItem(name),active);
const raw=p=>p.evaluate(name=>localStorage.getItem(name),progress);
const head=(p,id)=>p.evaluate(id=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('bagyt:guest');req.onerror=()=>reject(req.error);req.onsuccess=()=>{
  const db=req.result,tx=db.transaction('heads'),entry=tx.objectStore('heads').get(id);
  tx.oncomplete=()=>{const row=entry.result;db.close();resolve(row??null);};
  tx.onabort=()=>{db.close();reject(tx.error);};
 };
}),id);
const key=(p,s)=>p.locator(s).press('Enter');
const track=(p,t)=>p.locator('[data-lab-track='+t.id+']');
const pathStep=(p,t,phase)=>track(p,t).locator('[data-track-step='+t[phase]+'] a');
const checkNotice=(p,tag)=>p.locator('[data-track-notice='+tag+']').waitFor();
const status=(p,t,lesson,value)=>track(p,t).locator('[data-track-step='+lesson+'][data-track-step-state='+value+']').waitFor();
async function answer(p,task,value,outcome='correct'){
 const form=p.locator('form[data-learning-point='+JSON.stringify('task:'+task)+']');
 const num=form.locator('input[type=text]');
 if(await num.count())await num.fill(value);
 else await form.locator('input[value='+JSON.stringify(value)+']').check();
 await form.locator('button[type=submit]').press('Enter');
 await form.locator('[data-status='+outcome+']').waitFor();
}
const shot=(locator,name)=>locator.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const enter=async(p,code,value)=>{const f=p.locator(code);await f.fill(String(value));await f.press('Enter');};
async function engineering(p){
 const root=p.locator('[data-sp-studio]');
 await root.waitFor();
 const belt=p.locator('[data-sp-object=conveyor]').first();
 await belt.press('Enter');
 await enter(p,'[data-sp-field=speed]',.3);
 const run=async(name)=>{
  for(let i=0;i<20;i++)await key(p,'[data-sp-step]');
  await p.locator('[data-sp-tick="20"]').waitFor();
  const fold=p.locator('[data-sp-panel=experiments]');
  if(await fold.getAttribute('aria-expanded')!=='true')await fold.press('Enter');
  await p.locator('[data-sp-prediction]').fill('Прогноз синтетического опыта '+name);
  await p.locator('[data-sp-conclusion]').fill('Синтетическая заметка из проекта '+name);
  await key(p,'[data-sp-keep-observation]');
  await key(p,'[data-sp-stop]');
 };
 await run('A');
 await belt.press('Enter');await enter(p,'[data-sp-field=speed]',.6);await run('B');
 return {save:async()=>{await key(p,'[data-sp-save]');await p.locator('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor();},
  expected:[.3,.6,20]};
}
async function space(p){
 await p.getByTestId('photometry-workspace').waitFor();
 await p.locator('[data-studio-field=photo-subtract]').check();
 assert.equal(await p.getByTestId('photometry-ratio').getAttribute('data-value'),'4');
 await p.getByTestId('photometry-question').fill('Вопрос синтетического проекта');
 await p.getByTestId('photometry-prediction').fill('Прогноз синтетического опыта');
 await p.getByTestId('photometry-conclusion').fill('Синтетическая заметка из проекта');
 await p.getByTestId('photometry-record').press('Enter');
 await p.getByTestId('photometry-notice').getByText(/журнале/).waitFor();
 return {save:async()=>{await p.getByTestId('astronomy-save').press('Enter');await p.getByTestId('astronomy-status').getByText('Проект сохранён.',{exact:true}).waitFor();},
  expected:[.25,.0625,4]};
}
async function intelligence(p){
 await p.locator('[data-int-study]').waitFor();
 await key(p,'[data-int-tab=data]');await key(p,'[data-int-import]');
 const values=[2,4,4,5,7,8,9,12],average=v=>v.reduce((a,b)=>a+b,0)/v.length;
 await p.locator('[data-int-csv]').fill('x,y\n'+values.map((v,i)=>v+','+(2*i+1)).join('\n'));
 await key(p,'[data-int-parse]');
 await key(p,'[data-int-tab=study]');await p.locator('[data-int-study]').waitFor();
 for(const [id,v] of [['size',4],['hypothesis',6.5],['seed',17]])await p.locator('[data-int-study-field='+id+']').fill(String(v));
 await p.locator('[data-int-study] details summary').press('Enter');
 const groups=p.locator('[data-int-study-values]');
 const measure=async()=>average((await groups.innerText()).split(' · ').map(Number));
 const points=[await measure()];await key(p,'[data-int-study-snapshot]');
 await p.locator('[data-int-study-field=seed]').fill('92');await p.locator('[data-int-study-field=seed]').blur();
 points.push(await measure());assert.notEqual(...points);
 await key(p,'[data-int-study-snapshot]');
 await p.locator('[data-int-study-saved]').nth(1).waitFor();
 return {save:async()=>{await key(p,'[data-int-save]');await p.locator('[data-int-save-status]').getByText('Сохранено',{exact:true}).waitFor();},
  expected:[...points,average(values)]};
}
const tools={engineering,space,intelligence};
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const owned=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-lab-tracks-'));
 let context,p,result,preCold;
 const completed=[];
 try{
  context=await profile(owned,'ru',1440);p=openLessonSteps(await context.newPage());
  const browser=await p.evaluate(()=>navigator.userAgent.match(/(?:Chrome|Chromium)\/([^ ]+)/)?.[1]);
  for(const t of specs){
   await goto(p,'ru','studio');
   await key(p,'[data-hub-learning='+t.id+']');
   await track(p,t).waitFor();await status(p,t,t.first,'todo');
   await answer(p,t.firstTask,t.wrong,'incorrect');
   await pathStep(p,t,'final').press('Enter');
   await p.locator('[data-lesson='+t.final+']').waitFor();
   await answer(p,t.finalTask,t.finalValue);
   await status(p,t,t.final,'checked');await status(p,t,t.first,'todo');
   await p.locator('[data-track-conclusion]').fill(title[t.id]);
   await key(p,'[data-track-save-result]');await checkNotice(p,'prerequisites');
   assert.equal(await p.locator('[data-track-result]').count(),0);
   assert.equal(JSON.parse(await raw(p)).labReports?.[t.id],undefined);
   await shot(track(p,t),t.id+'-01-skipped-step');
   await pathStep(p,t,'first').press('Enter');await p.locator('[data-lesson='+t.first+']').waitFor();
   await answer(p,t.firstTask,t.right);await status(p,t,t.first,'checked');
   await pathStep(p,t,'final').press('Enter');await p.locator('[data-lesson='+t.final+']').waitFor();
   await status(p,t,t.first,'checked');await status(p,t,t.final,'checked');
   await key(p,'[data-track-open-work]');await p.locator(t.studio).waitFor();
   const work=await slot(p);assert(work&&!completed.some(row=>row.work===work));
   const before=await head(p,work);
   const {save,expected}=await tools[t.id](p);
   assert.deepEqual(await head(p,work),before,'Experiment still only in the working copy');
   const other=await context.newPage();
   await goto(other,'ru','learn/'+t.final);await track(other,t).waitFor();
   await other.locator('[data-track-conclusion]').fill(title[t.id]);
   await key(other,'[data-track-save-result]');await checkNotice(other,'missing');
   assert.equal(await other.locator('[data-track-result]').count(),0);assert.deepEqual(await head(other,work),before);
   await other.close();

   await save();
   const committed=await head(p,work);assert.equal(committed.revision,before.revision+1);
   await key(p,t.back);await track(p,t).waitFor();assert.equal(await slot(p),work);
   await p.locator('[data-track-conclusion]').fill(title[t.id]);await key(p,'[data-track-save-result]');await checkNotice(p,'saved');
   const receipt=p.locator('[data-track-result]');await receipt.waitFor();
   const measurements=await receipt.locator('[data-track-value]').evaluateAll(rows=>rows.map(n=>Number(n.dataset.trackValue)));
   for(let i=0;i<expected.length;i++)assert(Math.abs(measurements[i]-expected[i])<1e-8,JSON.stringify([expected,measurements]));
   const report=JSON.parse(await raw(p)).labReports[t.id][0];
   assert.equal(report.revision,committed.revision);assert.equal(report.conclusion,title[t.id]);assert.equal(report.slot,work);
   assert(!JSON.stringify(report).includes('Синтетическая заметка'));
   assert.deepEqual(await head(p,work),committed,'Attachment never saves the project');
   const previous=await raw(p);
   await p.locator('[data-track-conclusion]').fill('Другая попытка переписать прежний вывод');
   await key(p,'[data-track-save-result]');await checkNotice(p,'already');
   assert.equal(await raw(p),previous);
   await shot(receipt,t.id+'-02-attached');
   completed.push({track:t.id,work,measurements,committed,report});
  }
  preCold=JSON.parse(await raw(p)).labReports;
  await context.close();context=null;

  context=await profile(owned,'kk',390);p=await context.newPage();
  for(const t of specs){
   const row=completed.find(x=>x.track===t.id);
   await goto(p,'kk','learn/'+t.final);await p.locator('[data-track-result]').waitFor();
   assert.equal(await p.locator('[data-lesson]').getAttribute('lang'),'kk');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
   assert.deepEqual(JSON.parse(await raw(p)).labReports[t.id],[row.report]);
   await key(p,'[data-track-open-saved]');await p.locator(t.studio).waitFor();
   assert.equal(await slot(p),row.work);assert.deepEqual(await head(p,row.work),row.committed);
   await key(p,t.back);await p.locator('[data-track-result]').waitFor();
   assert.deepEqual(JSON.parse(await raw(p)).labReports,preCold);
   await shot(p.locator('[data-track-result]'),t.id+'-03-cold-kk');
  }
  const t=specs[0],lost=completed[0].work;
  await goto(p,'kk','projects');
  await key(p,'[data-trash-project='+JSON.stringify(lost)+']'); await key(p,'[data-trash-confirm]');
  await p.locator('[data-project-slot='+JSON.stringify(lost)+']').waitFor({state:'hidden'});
  await goto(p,'kk','learn/'+t.final);await p.locator('[data-track-result]').waitFor();
  const remaining=await slot(p);
  await key(p,'[data-track-open-saved]');await checkNotice(p,'unavailable');assert.equal(await slot(p),remaining);
  assert.deepEqual(JSON.parse(await raw(p)).labReports,preCold);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:u.href,browser,
   paths:completed.map(x=>({track:x.track,values:x.measurements,revision:x.committed.revision,
    projectIdentityVerified:true,skippedStepRefused:true,unfinishedDraftRefused:true,existingRecordUnchanged:true})),
   coldChromiumKk390:true,trashedSourceDoesNotSubstituteCurrentWork:true,reportSha256:createHash('sha256').update(JSON.stringify(preCold)).digest('hex'),
   externalRequests:0};
 }catch(e){
  if(p)await p.screenshot({path:path.join(out,'failure.png'),animations:'disabled',timeout:3000}).catch(()=>{});
  throw e;
 }finally{if(context)await context.close();await fs.rm(owned,{recursive:true,force:true});}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
