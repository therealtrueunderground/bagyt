// Actual Chromium UI against the exact loopback build; only test-owned projects and profiles.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const openLessonSteps=require('./lesson-steps.cjs');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/learning-evidence-browser');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const activeKey='bagyt-active-guest-project',progressKey='bagyt.learning.progress.v1',lesson='stellar-distance',task='saved-distance-study';
const firstTitle='Синтетический опыт 1: двойное расстояние',secondTitle='Синтетический опыт 2: тройное расстояние';
const raw=p=>p.evaluate(k=>localStorage.getItem(k),progressKey);
const attempts=progress=>JSON.parse(progress).lessons[lesson]?.tasks[task]?.attempts??[];
const slot=p=>p.evaluate(k=>localStorage.getItem(k),activeKey);
const goto=(p,lang,route='learn/'+lesson)=>p.goto(new URL('?lang='+lang+'#'+route,web).href);
const evidence=p=>p.locator('[data-learning-point="task:'+task+'"]');
const receipt=p=>evidence(p).locator('[data-learning-evidence-receipt]');
const revisions=p=>evidence(p).locator('[data-learning-evidence-version]');
const records=p=>evidence(p).locator('[data-learning-evidence-record]');
const list=p=>evidence(p).locator('[data-learning-list-evidence]');
const submit=p=>evidence(p).locator('[data-learning-submit-evidence]');
const select=async(p,r,title)=>{await revisions(p).selectOption(r);await records(p).selectOption({label:title});};
const snap=(p,name)=>evidence(p).screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const ratio=p=>p.getByTestId('photometry-ratio').getAttribute('data-value');
const distance=p=>p.locator('[data-studio-field=photo-b-distance]');
async function record(p,title){
 await p.getByTestId('photometry-question').fill(title);
 await p.getByTestId('photometry-prediction').fill('Синтетический прогноз; он не должен копироваться в попытку.');
 await p.getByTestId('photometry-conclusion').fill('Синтетическая частная заметка; она остаётся только в проекте.');
 await p.getByTestId('photometry-record').press('Enter');
 await p.getByTestId('photometry-notice').getByText(/журнале/).waitFor();
}
async function persist(p){
 await p.getByTestId('astronomy-save').press('Enter');
 await p.getByTestId('astronomy-status').getByText('Проект сохранён.',{exact:true}).waitFor();
}
const outside=[],errors=[];
async function profile(dir,locale,width){
 const ctx=await chromium.launchPersistentContext(dir,{locale,viewport:{width,height:890},serviceWorkers:'block',reducedMotion:'reduce',
  args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 ctx.setDefaultTimeout(12500);ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 await ctx.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin===web.origin||url.protocol==='blob:'||url.protocol==='data:')return route.continue();
  outside.push(url.origin);return route.abort();
 });
 return ctx;
}
const head=(page,key)=>page.evaluate(key=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('bagyt:guest');req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{
  const db=req.result,tx=db.transaction('heads'),entry=tx.objectStore('heads').get(key);
  tx.oncomplete=()=>{const row=entry.result;db.close();resolve(row?{revision:row.revision}:null);};
  tx.onabort=()=>{db.close();reject(tx.error);};
 };
}),key);
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const own=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-learning-evidence-'));
 const foreign=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-learning-foreign-'));
 let ctx,beforeCold,projectSlot,firstRev,secondRev,result;
 try{
  ctx=await profile(own,'ru',1440);
  const author=openLessonSteps(await ctx.newPage());await goto(author,'ru');
  const version=await author.evaluate(()=>navigator.userAgent.match(/(?:Chrome|Chromium)\/([^ ]+)/)?.[1]);
  await author.locator('[data-formula-open-project]').press('Enter');
  await author.getByTestId('photometry-workspace').waitFor();
  projectSlot=await slot(author);assert(projectSlot);assert.equal(await ratio(author),'4');
  await record(author,firstTitle);
  const learner=await ctx.newPage();await goto(learner,'ru');
  await evidence(learner).waitFor();
  await list(learner).press('Enter');
  await evidence(learner).locator('[data-learning-evidence-empty]').waitFor();
  assert.equal(await revisions(learner).count(),0);
  assert.equal(await receipt(learner).count(),0);assert.deepEqual(attempts(await raw(learner)),[]);
  await snap(learner,'01-draft-refused');

  await persist(author);
  firstRev=String((await head(author,projectSlot)).revision);
  assert(/^[1-9]\d*$/.test(firstRev));
  await list(learner).press('Enter');await revisions(learner).waitFor();
  assert.equal(await revisions(learner).inputValue(),'');assert(await records(learner).isDisabled());
  await revisions(learner).selectOption(firstRev);
  assert.equal(await records(learner).inputValue(),'');assert(await submit(learner).isDisabled());
  await records(learner).selectOption({label:firstTitle});
  assert.deepEqual(attempts(await raw(learner)),[]);

  await distance(author).fill('9');await distance(author).press('Enter');assert.equal(await ratio(author),'9');
  await record(author,secondTitle);await persist(author);
  secondRev=String((await head(author,projectSlot)).revision);
  assert.equal(Number(secondRev),Number(firstRev)+1);
  await submit(learner).press('Enter');
  await evidence(learner).locator('[data-learning-evidence-outcome=controlled]').waitFor();
  const first=attempts(await raw(learner))[0];
  assert.equal(first.evidence.revision,Number(firstRev));
  assert.equal(first.evidence.distanceA,3);
  assert.equal(first.evidence.distanceB,6);
  assert.equal(first.evidence.signalA/first.evidence.signalB,4);
  assert.equal(first.status,'correct');assert.equal(await receipt(learner).count(),1);
  assert.equal(await receipt(learner).first().getAttribute('data-version'),'1');

  await list(learner).press('Enter');await revisions(learner).waitFor();
  await select(learner,secondRev,secondTitle);await submit(learner).press('Enter');
  await evidence(learner).locator('[data-learning-evidence-outcome=distance]').waitFor();
  beforeCold=await raw(learner);
  const saved=attempts(beforeCold);assert.equal(saved.length,2);assert.deepEqual(saved[0],first);
  const second=saved[1];
  assert.equal(second.evidence.revision,Number(secondRev));
  assert.equal(second.evidence.project,first.evidence.project);
  assert.equal(second.evidence.distanceB,9);
  assert.equal(second.evidence.signalA/second.evidence.signalB,9);
  assert.equal(second.status,'incorrect');assert.equal(await receipt(learner).count(),2);
  assert(!beforeCold.includes(firstTitle)&&!beforeCold.includes(secondTitle)&&!beforeCold.includes('частная заметка'));
  await snap(learner,'02-two-explicit-versions-ru');

  await distance(author).fill('12');await distance(author).press('Enter');assert.equal(await ratio(author),'16');
  assert.deepEqual(await head(author,projectSlot),{revision:Number(secondRev)});
  assert.equal(await raw(learner),beforeCold);
  await ctx.close();ctx=null;

  ctx=await profile(own,'kk',390);
  const reopened=await ctx.newPage();await goto(reopened,'kk');await receipt(reopened).nth(1).waitFor();
  assert.equal(await reopened.locator('[data-lesson]').getAttribute('lang'),'kk');
  assert.equal(await reopened.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(await raw(reopened),beforeCold);
  assert.deepEqual(await receipt(reopened).evaluateAll(rows=>rows.map(r=>Number(r.dataset.revision))),[Number(firstRev),Number(secondRev)]);
  await receipt(reopened).nth(0).getByText(/A\/B = 4/).waitFor();
  await receipt(reopened).nth(1).getByText(/A\/B = 9/).waitFor();
  await snap(reopened,'03-cold-receipts-kk');
  await list(reopened).press('Enter');await revisions(reopened).waitFor();await select(reopened,firstRev,firstTitle);
  const another=await ctx.newPage();await goto(another,'ru','projects');
  await another.locator('[data-trash-project='+JSON.stringify(projectSlot)+']').press('Enter');
  await another.locator('[data-trash-confirm]').press('Enter');
  await another.locator('[data-project-slot='+JSON.stringify(projectSlot)+']').waitFor({state:'hidden'});
  await submit(reopened).press('Enter');await evidence(reopened).locator('[data-learning-evidence-stale]').waitFor();
  assert.equal(await raw(reopened),beforeCold);
  assert.equal(await receipt(reopened).count(),2);await snap(reopened,'04-removed-source-refused');
  await ctx.close();ctx=null;

  ctx=await profile(foreign,'kk',390);
  await ctx.addInitScript(({origin,key,value})=>{if(location.origin===origin)localStorage.setItem(key,value);},
   {origin:web.origin,key:activeKey,value:projectSlot});
  const outsider=await ctx.newPage();await goto(outsider,'kk');
  await list(outsider).press('Enter');await evidence(outsider).locator('[data-learning-evidence-empty]').waitFor();
  assert.equal(await revisions(outsider).count(),0);assert.equal(await receipt(outsider).count(),0);
  assert.deepEqual(attempts(await raw(outsider)),[]);assert.equal(await head(outsider,projectSlot),null);
  assert(!(await evidence(outsider).innerText()).includes(firstTitle));
  await snap(outsider,'05-other-profile-no-access');
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:web.href,browser:version,source:'authored photometry, never a live input or foreign work',initialDraftRefused:true,
   versionNotPreselected:true,recordNotPreselected:true,versions:[
    {revision:Number(firstRev),distanceB:6,ratio:4,status:'correct',choseBeforeNewSave:true},
    {revision:Number(secondRev),distanceB:9,ratio:9,status:'incorrect',specificFeedback:true}],
   externalMutableEditAndNewRevisionDoNotChangeReceipt:true,progressSHA256:createHash('sha256').update(beforeCold).digest('hex'),
   coldChromiumProcess:{width:390,locale:'kk',exactBytes:true,bothReceipts:true},
   crossTabTrashRefusesPreviouslySelectedRevision:true,independentProfileHintRefused:true,privateExperimentTextNotCopied:true,externalRequests:0};
 }finally{
  if(ctx)await ctx.close();
  await fs.rm(own,{recursive:true,force:true});await fs.rm(foreign,{recursive:true,force:true});
 }
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
