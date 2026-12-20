const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {verifyCareer}=require('./studio-career-helper.cjs');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-career-notebook');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const heads=p=>p.evaluate(()=>new Promise((resolve,reject)=>{
 const request=indexedDB.open('bagyt:guest');request.onupgradeneeded=()=>request.transaction.abort();request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{
  const db=request.result,txn=db.transaction(['heads','snapshots'],'readonly');
  const a=txn.objectStore('heads').getAll(),b=txn.objectStore('snapshots').getAll();
  txn.oncomplete=()=>{db.close();resolve({heads:a.result,contents:b.result});};txn.onabort=()=>{db.close();reject(txn.error);};
 };
}));
const slot=p=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
(async()=>{
 await fs.mkdir(out,{recursive:true});const browser=await chromium.launch();
 const results=[];
 try{
  for(const [lang,width] of [['ru',1440],['kk',390]]){
   const ctx=await browser.newContext({locale:lang,viewport:{width,height:890},serviceWorkers:'block',reducedMotion:'reduce'});
   const outside=[],errors=[];const p=await ctx.newPage();p.setDefaultTimeout(12500);p.on('pageerror',e=>errors.push(e.message));
   await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='data:'||u.protocol==='blob:')return r.continue();
    outside.push(u.origin);return r.abort();
   });
   const field=id=>p.locator('[data-field='+id+']');
   const proofs=[];
   try{
    let project;
    for(const [activity,trial] of [
     ['source-trace',{cases:[{value:2,guess:'more',outcome:'more',number:1}],lesson:'history-label'}],
     ['fair-route',{cases:[{value:8,guess:'less',outcome:'blocked',number:null}],lesson:'conveyor-motion'}],
     ['poster-lab',{cases:[{value:100,guess:'more',outcome:'more',number:21}],lesson:'cover-contrast',openLesson:true}],
    ]){
     await p.goto(new URL('?lang='+lang+'#knowledge/'+activity,web).href);await p.locator('[data-knowledge-jump]').press('Enter');
     const pane=p.locator('[data-practice='+activity+']');await pane.waitFor();
     const current=await slot(p);assert(current);
     if(project)assert.equal(current,project);else project=current;
     if(activity==='source-trace'){
      await p.locator('[data-date="1976"]').check();
      await p.locator('[data-source-choice="D1"]').check();
      await field('line').fill('Учебная подпись / Оқу жазбасы');
     }else if(activity==='fair-route'){
      await field('budget').fill('17');await p.locator('[data-route-choice=b]').check();
      assert.equal(await p.locator('[data-route-total=b]').innerText(),'16');
     }else{
      await field('headline').fill('Авторская афиша / Авторлық афиша');
      assert.match(await p.locator('[data-contrast]').getAttribute('data-contrast'),/^4\.478/);
     }
     const priorNote=lang==='kk'?'Алдыңғы қорытынды':'Первый вывод';
     await field('note').fill(priorNote);await field('snapshot-title').fill(lang==='kk'?'Расталған нұсқа':'Подтверждённая версия');
     await p.locator('[data-practice-save]').press('Enter');
     await p.locator('[data-knowledge-save]').press('Enter');
     await p.locator('[data-knowledge-save-status]').getByText(lang==='kk'?'Жоба сақталды.':'Проект сохранён.',{exact:true}).waitFor();
     const before=await heads(p),draft=lang==='kk'?'Сақталмаған авторлық қорытынды':'Несохранённый авторский вывод';
     await field('note').fill(draft);const route=p.url(),trigger=p.locator('[data-knowledge-explain]');
     await trigger.press('Enter');
     const dialog=p.locator('dialog[data-sp-study=notebook][open]');await dialog.waitFor();
     const levels=[];
     for(const level of ['plain','cause','math','research']){
      await dialog.locator('[data-sp-study-level='+level+']').press('Enter');
      levels.push(await dialog.locator('[data-sp-study-topic='+level+']').innerText());
     }
     assert.equal(new Set(levels).size,4);
     const career=await verifyCareer(p,dialog,{...trial,shot:()=>dialog.screenshot({path:path.join(out,lang+'-'+activity+'.png'),animations:'disabled'})});
     await dialog.locator('[data-sp-study-return]').press('Enter');await dialog.waitFor({state:'hidden'});
     assert(await trigger.evaluate(e=>e===document.activeElement));
     assert.equal(await field('note').inputValue(),draft);
     assert.equal(p.url(),route);assert.equal(await slot(p),project);
     assert.deepEqual(await heads(p),before);
     assert.equal(await pane.locator('[data-practice-snapshot]').count(),1);
     if(activity==='source-trace')assert(await p.locator('[data-source-choice="D1"]').isChecked());
     if(activity==='fair-route')assert.equal(await field('delay').inputValue(),'0');
     if(activity==='poster-lab')assert.equal(await field('foreground').inputValue(),'#777777');
     await p.locator('[data-knowledge-save]').press('Enter');
     await p.locator('[data-knowledge-save-status]').getByText(lang==='kk'?'Жоба сақталды.':'Проект сохранён.',{exact:true}).waitFor();
     const after=await heads(p);assert.equal(after.heads[0].revision,before.heads[0].revision+1);
     proofs.push({activity,distinctLevels:4,sameAuthorDraftAndProject:true,untouchedOriginalInputs:true,
      exactIndexedDBBeforeSave:true,exactOneExplicitRevision:true,career});
    }
    await p.reload();await p.locator('[data-practice=poster-lab]').waitFor();
    assert.equal(await field('note').inputValue(),lang==='kk'?'Сақталмаған авторлық қорытынды':'Несохранённый авторский вывод');
    assert.equal(await slot(p),project);assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
    results.push({lang,width,proofs,explicitResultReopens:true,externalRequests:0});
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:web.href,results},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
