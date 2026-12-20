// A measured Studio interaction against the built application. Only the two
// fresh synthetic Chromium profiles created here may be modified.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/study-playback');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const outside=[],errors=[];
const active='bagyt-active-guest-project';
const goto=(page,lang,route)=>page.goto(new URL('?lang='+lang+'#'+route,web).href);
const key=(p,s)=>p.locator(s).press('Enter');
const at=(p,k)=>p.getByTestId(k);
const shot=(p,n)=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
const slot=p=>p.evaluate(k=>localStorage.getItem(k),active);
const head=(p,id)=>p.evaluate(id=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('bagyt:guest');req.onerror=()=>reject(req.error);req.onsuccess=()=>{
  const db=req.result,tx=db.transaction('heads'),entry=tx.objectStore('heads').get(id);
  tx.oncomplete=()=>{const h=entry.result;db.close();resolve(h??null);};tx.onabort=()=>{db.close();reject(tx.error);};
 };
}),id);
async function profile(dir,lang,width){
 const c=await chromium.launchPersistentContext(dir,{locale:lang,viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',
  args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 c.setDefaultTimeout(14000);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  outside.push(u.origin);return r.abort();});
 return c;
}
async function exported(p,moduleKey){
 await key(p,'[data-studio-command-strip] [data-studio-palette-open]');
 await key(p,'[data-studio-command-pick=export]');
 const dialog=p.locator('dialog[open] [data-transfer-json]');await dialog.waitFor();
 const doc=JSON.parse(await dialog.inputValue());
 await p.keyboard.press('Escape');
 assert(doc.extensions?.[moduleKey]);
 return doc.extensions[moduleKey];
}
const epoch=async p=>+((await p.locator('[data-int-epoch]').innerText()).split('/')[0]);
const frame=async p=>{
 const node=at(p,'astronomy-series-position');return {
  step:+(await node.getAttribute('data-step')),angle:+(await node.getAttribute('data-angle')),fraction:+(await node.getAttribute('data-fraction')),
 };
};
const verifyPause=async(p,get)=>{
 const before=await get(p);await p.waitForTimeout(420);assert.deepEqual(await get(p),before);return before;
};
const waitInt=(p,phase)=>p.locator('[data-int-training='+phase+']').waitFor();
const waitSpace=(p,phase)=>p.locator('[data-testid=astronomy-series][data-series-state='+phase+']').waitFor();
const intKey='bagyt-intelligence-study-v1',spaceKey='bagyt-astronomy-study-v1';
async function train(p){
 await goto(p,'ru','studio');await key(p,'[data-hub-action=intelligence]:enabled');await key(p,'[data-int-tab=data]');await waitInt(p,'edit');
 const id=await slot(p);assert(id);const rootHead=await head(p,id);
 const count=p.locator('[data-int-field=epochs]');
 await count.fill('80');await count.blur();
 const importRows=async csv=>{
  if(!await p.locator('[data-int-csv]').isVisible())await key(p,'[data-int-import]');
  await p.locator('[data-int-csv]').fill(csv);await key(p,'[data-int-parse]');
 };
 const csv='x,y\n'+Array.from({length:14},(_,i)=>i+','+(2*i+1)).join('\n');
 await importRows(csv);await p.locator('[data-int-prediction]').fill('При одинаковых данных ожидаю воспроизводимость.');
 await key(p,'[data-int-step]');await waitInt(p,'paused');assert.equal(await epoch(p),1);
 const firstMetrics=await p.locator('[data-int-results]').innerText();
 assert.equal(await p.locator('[data-int-test]').innerText(),'—');
 assert(await p.locator('[data-int-model]').isDisabled());
 assert(await count.isDisabled());
 assert(await p.locator('[data-int-prediction]').isDisabled());
 assert(await p.locator('[data-int-conclusion]').isEnabled());
 assert(await p.locator('[data-int-snapshot]').isDisabled());
 await p.locator('[data-int-conclusion]').fill('В паузе записываю заметку, но не меняю данные.');

 await key(p,'[data-int-run]');await waitInt(p,'running');
 await p.waitForFunction(()=>+(document.querySelector('[data-int-epoch]')?.textContent?.split('/')[0]??0)>=4);
 await key(p,'[data-int-pause]');await waitInt(p,'paused');const paused=await verifyPause(p,epoch);
 assert(paused>=4&&paused<80);
 // The common Studio menu uses the same Step, not a separate side effect.
 await key(p,'[data-studio-menu=simulation]');await key(p,'[data-studio-command=step]');
 assert.equal(await epoch(p),paused+1);await verifyPause(p,epoch);
 await shot(p,'01-intelligence-one-epoch-paused');

 await key(p,'[data-int-reset]');await waitInt(p,'paused');assert.equal(await epoch(p),0);
 assert.equal(await p.locator('[data-int-results]').count(),0);
 await key(p,'[data-int-step]');assert.equal(await epoch(p),1);
 assert.equal(await p.locator('[data-int-results]').innerText(),firstMetrics);
 assert.deepEqual(await head(p,id),rootHead,'Runtime and allowed draft notes do not write the project');
 await key(p,'[data-int-run]');await waitInt(p,'complete');assert.equal(await epoch(p),80);
 const finalTest=await p.locator('[data-int-test]').innerText();assert.notEqual(finalTest,'—');
 await key(p,'[data-int-snapshot]');await key(p,'[data-int-save]');
 await p.locator('[data-int-save-status]').getByText('Сохранено',{exact:true}).waitFor();
 const source=await exported(p,intKey),savedHead=await head(p,id);
 assert.equal(source.attempts.length,1);assert.equal(source.attempts[0].curve.length,80);
 assert.equal(savedHead.revision,rootHead.revision+1);
 const old=JSON.stringify(source.attempts);

 // A bad new experiment and Cancel must not replace the previous receipt.
 await importRows('x,y\n1,3\n2,5\n3,7');
 await key(p,'[data-int-step]');await waitInt(p,'edit');
 await p.locator('[data-int-error]').getByText(/не менее 8/).waitFor();
 assert.equal(await epoch(p),0);
 assert.equal(JSON.stringify((await exported(p,intKey)).attempts),old);
 await importRows(csv);await key(p,'[data-int-step]');await waitInt(p,'paused');
 await key(p,'[data-int-cancel]');await waitInt(p,'edit');
 assert(await count.isEnabled());assert.equal(await epoch(p),0);
 assert.equal(JSON.stringify((await exported(p,intKey)).attempts),old);
 assert.deepEqual(await head(p,id),savedHead);
 return {id,old,savedHead,initialEpoch:1,paused,oneStep:paused+1,reset:0,finishEpoch:80,finalTest,invalidRowsRefused:true};
}
async function moon(p){
 await goto(p,'ru','studio');await key(p,'[data-hub-action=space]:enabled');await waitSpace(p,'edit');
 const id=await slot(p);assert(id);
 const a=n=>at(p,'astronomy-angle-a-'+n).press('Enter'),b=n=>at(p,'astronomy-angle-b-'+n).press('Enter');
 const fillNotes=async tag=>{
  await at(p,'astronomy-question').fill('Синтетическое наблюдение: '+tag);
  await at(p,'astronomy-prediction').fill('При большем угле до 180° видна более светлая доля.');
  await at(p,'astronomy-conclusion').fill('Это геометрическая модель, не календарь и не реальный полёт.');
 };
 const save=async()=>{await at(p,'astronomy-save').press('Enter');await at(p,'astronomy-status').getByText('Проект сохранён.',{exact:true}).waitFor();};
 await a(0);await b(90);await fillNotes('прежнее сравнение');await at(p,'astronomy-record').press('Enter');
 await at(p,'astronomy-record-open').waitFor();await save();
 const initial=await head(p,id),old=JSON.stringify((await exported(p,spaceKey)).records[0]);
 await at(p,'astronomy-live').press('Enter');await a(90);await b(90);await at(p,'astronomy-series-step').press('Enter');
 await at(p,'astronomy-series-error').getByText(/разные углы/).waitFor();await waitSpace(p,'edit');

 await a(0);await b(180);await fillNotes('угловой ряд');
 await at(p,'astronomy-series-step').press('Enter');await waitSpace(p,'paused');
 const first=await frame(p);assert.equal(first.step,1);assert.equal(first.angle,15);
 assert(Math.abs(first.fraction-(1-Math.cos(Math.PI/12))/2)<1e-12);
 assert(await at(p,'astronomy-angle-a').isDisabled());assert(await at(p,'astronomy-angle-b').isDisabled());
 assert(await at(p,'astronomy-prediction').isEnabled());assert(await at(p,'astronomy-record').isDisabled());
 await at(p,'astronomy-series-run').press('Enter');await waitSpace(p,'running');
 await p.waitForFunction(()=>+(document.querySelector('[data-testid=astronomy-series-position]')?.getAttribute('data-step')??0)>=3);
 await at(p,'astronomy-series-pause').press('Enter');await waitSpace(p,'paused');
 const paused=await verifyPause(p,frame);assert(paused.step>=3&&paused.step<12);
 await at(p,'astronomy-series-step').press('Enter');
 const one=await frame(p);assert.equal(one.step,paused.step+1);assert.equal(one.angle,paused.angle+15);
 await shot(p,'02-space-one-angle-paused');
 await at(p,'astronomy-series-reset').press('Enter');
 assert.deepEqual(await frame(p),{step:0,angle:0,fraction:0});await verifyPause(p,frame);
 await at(p,'astronomy-series-step').press('Enter');assert.deepEqual(await frame(p),first);
 assert.deepEqual(await head(p,id),initial);
 await at(p,'astronomy-series-stop').press('Enter');await waitSpace(p,'edit');
 assert(await at(p,'astronomy-angle-a').isEnabled());assert.equal(await at(p,'astronomy-angle-a').inputValue(),'0');
 assert.equal(await at(p,'astronomy-angle-b').inputValue(),'180');assert.equal(await at(p,'astronomy-series-position').count(),0);

 await at(p,'astronomy-series-run').press('Enter');await waitSpace(p,'complete');
 assert.deepEqual(await frame(p),{step:12,angle:180,fraction:1});
 await at(p,'astronomy-record').press('Enter');await waitSpace(p,'archived');
 assert.equal(await at(p,'astronomy-series').locator('table tbody tr').count(),13);
 await save();const next=await exported(p,spaceKey);assert.equal(next.records.length,2);
 assert.equal(JSON.stringify(next.records[1]),old);assert.deepEqual(next.records[0].series.points[1],first);
 const savedHead=await head(p,id);assert.equal(savedHead.revision,initial.revision+1);
 return {id,old,latest:JSON.stringify(next.records[0]),savedHead,initialStep:first,paused,oneStep:one,reset:0,archivedPoints:13,identicalAngleRefused:true};
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 let c,p;
 const intelDir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-own-model-run-'));
 const moonDir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-own-moon-run-'));
 try{
  c=await profile(intelDir,'ru',1440);p=await c.newPage();const browser=(await c.browser()?.version())??'Chromium';
  const intelligence=await train(p);await c.close();c=null;
  c=await profile(intelDir,'kk',1100);p=await c.newPage();
  await goto(p,'kk','studio/intelligence/data');await key(p,'[data-int-tab=data]');await waitInt(p,'edit');
  assert.equal(await slot(p),intelligence.id);assert.deepEqual(await head(p,intelligence.id),intelligence.savedHead);
  assert.equal(await epoch(p),0);assert.equal(JSON.stringify((await exported(p,intKey)).attempts),intelligence.old);
  await key(p,'[data-int-tab=journal]');await p.locator('[data-int-attempt]').waitFor();await shot(p,'03-intelligence-cold-kk');
  await c.close();c=null;

  c=await profile(moonDir,'ru',1440);p=await c.newPage();const space=await moon(p);await c.close();c=null;
  c=await profile(moonDir,'kk',1100);p=await c.newPage();await goto(p,'kk','studio/space/observations');await waitSpace(p,'edit');
  assert.equal(await slot(p),space.id);assert.deepEqual(await head(p,space.id),space.savedHead);
  const exact=await exported(p,spaceKey);assert.equal(JSON.stringify(exact.records[0]),space.latest);assert.equal(JSON.stringify(exact.records[1]),space.old);
  await at(p,'astronomy-snapshot').first().press('Enter');await waitSpace(p,'archived');
  assert.deepEqual(await frame(p),{step:12,angle:180,fraction:1});
  await at(p,'astronomy-series').locator('details summary').press('Enter');
  assert.equal(await at(p,'astronomy-series').locator('table tbody tr').count(),13);
  await shot(p,'04-space-cold-kk');
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  for(const item of [intelligence,space])for(const key of ['id','old','latest','savedHead'])delete item[key];
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:web.href,browser,intelligence,space,coldChromiumKkProcesses:2,priorSavedRecordsUnchanged:true,externalRequests:0},null,2)+'\n');
 }catch(e){if(p)await shot(p,'failure').catch(()=>{});throw e;}
 finally{if(c)await c.close();await fs.rm(intelDir,{recursive:true,force:true});await fs.rm(moonDir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
