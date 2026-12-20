const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/legacy-playback');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const errors=[],outside=[];
const address=(p,lang,lab)=>p.goto(new URL('?lang='+lang+'#studio/'+lab,web).href);
const id=(p,k)=>p.getByTestId('lab-'+k);
const press=(p,k)=>id(p,k).press('Enter');
const revision=p=>p.evaluate(async()=>{
 const req=indexedDB.open('bagyt-learning-records-v1');
 const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
 try{
  const row=db.transaction('records','readonly').objectStore('records').get('bagyt.workbench.system.v1');
  return await new Promise((resolve,reject)=>{row.onsuccess=()=>resolve(JSON.parse(row.result??'null'));row.onerror=()=>reject(row.error);});
 }finally{db.close();}
});
const step=async p=>Number(await p.locator('[data-lab-trace-step]').getAttribute('data-lab-trace-step'));
const phase=(p,name)=>p.locator('[data-lab-transport='+name+']').waitFor();
const log=p=>p.locator('.bgl-history .bgl-log li');
const j=async p=>await log(p).allTextContents();
async function book(p){
 const folder=p.locator('.bgl-history .bgl-log');
 if(await folder.getAttribute('open')===null)await folder.locator('summary').press('Enter');
}
const stable=async p=>{const before=await step(p);await p.waitForTimeout(450);assert.equal(await step(p),before);return before;};
const saved=p=>p.locator('[data-testid=lab-save-state][data-state=saved]').waitFor();
const shot=(p,n)=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
async function open(dir,lang,width){
 const c=await chromium.launchPersistentContext(dir,{locale:lang,viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',
  args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 c.setDefaultTimeout(15500);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob'||u.protocol==='data:')return r.continue();
  outside.push(u.origin);return r.abort();});
 return c;
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const owned=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-own-legacy-transports-'));
 let c,p;
 try{
  c=await open(owned,'ru',1440);p=await c.newPage();
  await address(p,'ru','engineering');await phase(p,'edit');await book(p);
  assert(await id(p,'stop').isDisabled());
  await press(p,'run');await phase(p,'running');
  await p.waitForFunction(()=>+(document.querySelector('[data-lab-trace-step]')?.dataset.labTraceStep??0)>=3);
  await press(p,'run');await phase(p,'paused');const paused=await stable(p);
  const beforeStep=await j(p);assert.equal(beforeStep.length,paused);
  await press(p,'step');assert.equal(await step(p),paused+1);assert.deepEqual((await j(p)).slice(0,paused),beforeStep);
  const recorded=await j(p);await press(p,'save');await saved(p);
  const committed=await revision(p),original=committed.active;assert.equal(committed.positions[original],paused+1);
  await shot(p,'01-engineering-paused');

  await press(p,'reset');await phase(p,'paused');assert.equal(await step(p),0);assert.equal(await log(p).count(),0);
  await press(p,'step');assert.equal(await step(p),1);assert.equal((await j(p))[0],recorded[0]);
  await press(p,'stop');await phase(p,'edit');assert.equal(await step(p),0);
  assert.deepEqual(await revision(p),committed);
  await p.reload();await phase(p,'paused');await book(p);
  assert.equal(await step(p),paused+1);assert.deepEqual(await j(p),recorded);

  // A different working scene may rewind or be edited without affecting the
  // first scene or its saved position. A working calculation itself never saves.
  await press(p,'line');await saved(p);
  const other=(await revision(p)).active;assert.notEqual(other,original);
  await press(p,'step');await phase(p,'paused');assert.equal(await step(p),1);
  await id(p,'name').fill('Отдельная синтетическая схема');await saved(p);await phase(p,'edit');assert.equal(await step(p),0);
  await id(p,'notice').getByText('Опыт остановлен перед изменением схемы.',{exact:true}).waitFor();
  const alternate=await revision(p);
  assert.deepEqual(alternate.projects.find(x=>x.id===original),committed.projects.find(x=>x.id===original));
  assert.equal(alternate.positions[original],paused+1);
  await id(p,'project').selectOption(String(original));await saved(p);await phase(p,'paused');
  assert.equal(await step(p),paused+1);assert.deepEqual(await j(p),recorded);
  const final=await revision(p);
  await c.close();c=null;

  c=await open(owned,'kk',390);p=await c.newPage();
  await address(p,'kk','intelligence');await phase(p,'paused');await book(p);
  assert.equal(await id(p,'project').inputValue(),String(original));assert.equal(await step(p),paused+1);
  assert.equal(await log(p).count(),recorded.length);assert.deepEqual(await revision(p),final);
  await press(p,'reset');await phase(p,'paused');assert.equal(await step(p),0);
  await press(p,'step');assert.equal(await step(p),1);await stable(p);
  await press(p,'stop');await phase(p,'edit');assert.equal(await step(p),0);
  assert.deepEqual(await revision(p),final);
  await shot(p,'02-algorithms-stopped-kk');
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:web.href,browser:c.browser()?.version(),
   engineering:{paused,stepped:paused+1,reset:0,stop:'edit',firstRowReproduced:true},
   separateProjectEditStopsPlayback:true,priorProjectAndSavedCursorIdentical:true,
   algorithms:{coldChromiumKk390:true,savedCursor:paused+1,exactRecordCount:recorded.length,resetStepStop:true},externalRequests:0},null,2)+'\n');
 }catch(e){if(p)await shot(p,'failure').catch(()=>{});throw e;}
 finally{if(c)await c.close();await fs.rm(owned,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
