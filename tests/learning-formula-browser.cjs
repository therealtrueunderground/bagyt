// Exact loopback build, synthetic projects and numerics only; no third-party
// asset or source link is fetched. The shortage case affects only this test.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const openLessonSteps=require('./lesson-steps.cjs');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/learning-formula-browser');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const progress='bagyt.learning.progress.v1',slot=p=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
const goto=(p,lang,hash)=>p.goto(new URL('?lang='+lang+'#'+hash,web).href);
const lesson=p=>p.locator('[data-lesson]');
const formula=p=>p.locator('[data-learning-formula]');
const open=p=>formula(p).locator('[data-formula-open-project]').press('Enter');
const photoInput=(p,id)=>p.locator('[data-studio-field=photo-'+id+']');
const ratio=p=>p.getByTestId('photometry-ratio').getAttribute('data-value');
const point=p=>p.evaluate(()=>document.activeElement.dataset.learningPoint);
const snap=(p,name,sel)=>p.locator(sel).first().screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const dbCount=p=>p.evaluate(()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('bagyt:guest');req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{const db=req.result,tx=db.transaction('heads'),n=tx.objectStore('heads').count();
  tx.oncomplete=()=>{db.close();resolve(n.result)};
 };
}));
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const outside=[],errors=[];
 async function profile(lang,width){
  const ctx=await browser.newContext({viewport:{width,height:890},locale:lang,serviceWorkers:'block',reducedMotion:'reduce'});
  ctx.setDefaultTimeout(12500);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
   outside.push(u.origin);return r.abort();
  });
  return ctx;
 }
 const a=await profile('ru',1440),b=await profile('kk',390),neg=await profile('ru',1090);
 let result;
 try{
  const p=openLessonSteps(await a.newPage());
  await goto(p,'ru','learn/stellar-distance');await formula(p).waitFor();
  await formula(p).locator('[data-formula-unit]').filter({hasText:'Вт/м²'}).first().waitFor();
  assert.equal(await formula(p).locator('[data-formula-result]').getAttribute('data-formula-result'),'4');
  assert.match(await formula(p).locator('[data-formula-inputs]').innerText(),/r\/r₀[\s\S]+3[\s\S]+r\/r₀[\s\S]+6/);
  assert.equal(await slot(p),null);await snap(p,'01-formula-photo-ru','[data-learning-formula]');
  const before=await dbCount(p);
  await open(p);await p.getByTestId('photometry-workspace').waitFor();
  const first=await slot(p);assert(first);assert.equal(await dbCount(p),before+1);
  assert.equal(await photoInput(p,'a-distance').inputValue(),'3');assert.equal(await photoInput(p,'b-distance').inputValue(),'6');
  assert.equal(await photoInput(p,'a-luminosity').inputValue(),'2');assert.equal(await photoInput(p,'b-luminosity').inputValue(),'2');
  assert.equal(await photoInput(p,'background').inputValue(),'0.02');assert(await photoInput(p,'subtract').isChecked());
  assert.equal(await ratio(p),'4');
  await photoInput(p,'b-distance').fill('9');await photoInput(p,'b-distance').press('Enter');
  assert.equal(await ratio(p),'9');
  await p.getByTestId('photometry-question').fill('Синтетическая проверка закона расстояния.');
  await p.getByTestId('photometry-prediction').fill('Второй источник в три раза дальше: отношение 9.');
  await p.getByTestId('photometry-conclusion').fill('При одинаковой светимости проверка дала 9.');
  await p.getByTestId('photometry-record').press('Enter');
  await p.getByTestId('photometry-notice').getByText(/журнале/).waitFor();
  await p.getByTestId('astronomy-save').press('Enter');
  await p.getByTestId('astronomy-status').getByText('Проект сохранён.',{exact:true}).waitFor();
  await p.getByTestId('astronomy-tool-lesson').press('Enter');
  await formula(p).waitFor();await p.waitForFunction(()=>document.activeElement.dataset.learningPoint==='step:light-distance-formula');
  assert.equal(await point(p),'step:light-distance-formula');
  await open(p);await p.getByTestId('photometry-workspace').waitFor();
  const second=await slot(p);assert(second&&second!==first);assert.equal(await dbCount(p),before+2);
  assert.equal(await ratio(p),'4');
  await goto(p,'ru','projects');await p.locator('[data-project-slot="'+first+'"]').press('Enter');
  await p.getByTestId('astronomy-photometry-tab').press('Enter');
  await p.getByTestId('photometry-workspace').waitFor();
  assert.equal(await ratio(p),'9');await p.getByTestId('photometry-repeat-1').waitFor();
  await snap(p,'02-saved-different-conditions-ru','[data-testid=photometry-workspace]');

  const k=await b.newPage();await goto(k,'kk','learn/sample-variation');await formula(k).waitFor();
  assert.equal(await lesson(k).getAttribute('lang'),'kk');assert.equal(await formula(k).locator('[data-formula-result]').getAttribute('data-formula-result'),'6.375');
  assert.match(await formula(k).locator('[data-formula-inputs]').innerText(),/2 · 4 · 4 · 5 · 7 · 8 · 9 · 12/);
  assert.equal(await k.evaluate(()=>document.documentElement.scrollWidth),390);
  await snap(k,'03-formula-statistics-kk','[data-learning-formula]');
  await open(k);await k.locator('[data-int-study]').waitFor();
  const sample=await slot(k);assert(sample);
  assert.equal(await k.locator('[data-int-study-field=size]').inputValue(),'4');
  assert.equal(await k.locator('[data-int-study-field=seed]').inputValue(),'7');
  assert.equal(await k.locator('[data-int-study-full]').getAttribute('data-int-study-full'),'6.375');
  assert.equal(Number((await k.locator('[data-int-study-point]').innerText()).replace(',','.')),6.5);
  await k.locator('[data-int-study-snapshot]').press('Enter');
  await k.locator('[data-int-study-field=seed]').fill('9');
  await k.locator('[data-int-study-point]').getByText('7',{exact:true}).waitFor();
  assert.equal(await k.locator('[data-int-study-full]').getAttribute('data-int-study-full'),'6.375');
  await k.locator('[data-int-study-snapshot]').press('Enter');assert.equal(await k.locator('[data-int-study-saved]').count(),2);
  await k.locator('[data-int-save]').press('Enter');
  await k.locator('[data-int-save-status]').getByText('Сақталды',{exact:true}).waitFor();
  await snap(k,'04-working-sampling-kk','[data-int-study]');
  await k.locator('[data-int-open-lesson]').press('Enter');
  await formula(k).waitFor();await k.waitForFunction(()=>document.activeElement.dataset.learningPoint==='step:sampling-mean-formula');
  assert.equal(await slot(k),sample);

  await neg.addInitScript(()=>{
   const localOpen=IDBFactory.prototype.open;window.syntheticProjectDenied=0;
   IDBFactory.prototype.open=function(name,...args){
    if(name==='bagyt:guest'){window.syntheticProjectDenied++;throw new DOMException('Synthetic project store denied','SecurityError');}
    return localOpen.call(this,name,...args);
   };
  });
  const blocked=await neg.newPage();await goto(blocked,'ru','learn/stellar-distance');await formula(blocked).waitFor();
  await blocked.waitForFunction(()=>window.syntheticProjectDenied>0);
  await formula(blocked).locator('[data-formula-project-unavailable]').waitFor();
  const lock=await blocked.evaluate(k=>localStorage.getItem(k),progress);
  assert(lock);
  const action=formula(blocked).locator('[data-formula-open-project]');
  assert(await action.isDisabled());
  assert.equal(await action.evaluate(el=>el.disabled),true);
  await assert.rejects(action.click({trial:true,timeout:700}));
  assert.equal(await blocked.evaluate(k=>localStorage.getItem(k),progress),lock);
  assert.equal(await slot(blocked),null);assert.equal(await blocked.getByTestId('astronomy-workspace').count(),0);
  assert.equal(await formula(blocked).locator('[data-formula-result]').getAttribute('data-formula-result'),'4');
  assert.equal(await formula(blocked).locator('[data-formula-expression]').count(),1);
  await snap(blocked,'05-project-unavailable-lesson-still-usable','[data-learning-formula]');
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:web.href,browser:browser.version(),ru:{relativeInputs:[3,6,2,0.02],formula:4,actualInitial:4,changedDistance9:9,
    formulaReturnFocused:true,secondProjectSeparate:true,earlierSavedResultReopened:true},
   kk:{locale:390,size:4,values:[2,4,4,5,7,8,9,12],formulaMean:6.375,actualMean:6.375,twoSampleMeans:[6.5,7],
     twoExperimentSnapshots:true,formulaReturnFocused:true},
   negative:{projectStoreDenied:true,projectActionDisabled:true,noProjectCreated:true,progressUnchanged:true,formulaAndInputsStillVisible:true},
   externalRequests:0};
 }finally{await a.close();await b.close();await neg.close();await browser.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
