const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const origin=new URL(process.env.BAGYT_URL);
assert(origin.hostname==='127.0.0.1'&&origin.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/knowledge-measurement-browser');
assert(out.startsWith(path.resolve('.cache')+path.sep));
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage']});
 const report=[];
 try{
  for(const [language,width] of [['ru',1440],['kk',390]]){
   const c=await b.newContext({viewport:{width,height:900},serviceWorkers:'block',locale:language});
   await c.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort());
   const p=await c.newPage(),q=s=>p.locator(s),field=k=>q('[data-field="'+k+'"]'),err=[];
   p.on('pageerror',e=>err.push(e.message));p.setDefaultTimeout(8000);
   const a=language==='ru'?'Библиотека будет быстрее':'Кітапхана арқылы жол жылдамырақ болады';
   const bPred=language==='ru'?'Ни один маршрут не подойдёт':'Ешбір маршрут жарамайды';
   const output=()=>q('[data-practice-result]');
   const memo=async name=>{
    await field('snapshot-title').fill(name);
    await q('[data-practice-save]').click();
    await q('[data-practice-snapshot]').filter({hasText:name}).waitFor();
   }
   try{
    await p.goto(new URL('?lang='+language+'#knowledge/fair-route',origin).href);
    await q('[data-knowledge-jump]').click();
    await q('[data-practice=fair-route]').waitFor();
    await field('prediction').fill(a);
    await q('[data-route-choice=b]').check();await q('[data-practice-check]').click();
    await q('[data-result=ok]').waitFor();
    await field('note').fill(language==='ru'?'Пока библиотека доступна.':'Әзірше кітапханаға баруға болады.');
    assert.equal(await output().getAttribute('data-result'),'ok','Writing conclusion must not hide an already checked condition');
    await memo('Trial 1');
    await field('delay').fill('8');await field('budget').fill('17');
    assert.equal(await output().getAttribute('data-result'),null,'Changing conditions invalidates previous live review');
    await field('prediction').fill(bPred);
    await q('[data-route-choice=none]').check();await q('[data-practice-check]').click();
    await q('[data-result=ok]').waitFor();
    await memo('Trial 2');
    await q('[data-knowledge-save]').click();
    await q('[data-knowledge-save-status]').filter({hasText:/Проект сохранён|Жоба сақталды/}).waitFor();
    await p.reload();await q('[data-practice=fair-route]').waitFor();
    assert.equal(await field('prediction').inputValue(),bPred);
    const snapshots=q('[data-practice-snapshot]');
    assert.equal(await snapshots.count(),2);
    for(let j=0;j<2;j++)await snapshots.nth(j).locator('input').check();
    const compare=q('[data-practice-compare] article');
    assert.equal(await compare.count(),2);
    assert.match(await compare.nth(0).locator('[data-practice-recorded]').innerText(),/16/);
    assert.match(await compare.nth(1).locator('[data-practice-recorded]').innerText(),/24/);
    assert((await compare.nth(0).innerText()).includes(a));assert((await compare.nth(1).innerText()).includes(bPred));
    if(await q('[data-knowledge-actions]').getAttribute('open')===null)await q('[data-knowledge-actions] summary').click();
    await q('[data-knowledge-export]').click();
    const json=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());
    const closed=q('dialog[open]');await closed.press('Escape');
    const records=json.extensions['bagyt-knowledge-notebook-v1'].pages['fair-route'].snapshots;
    assert.deepEqual(records.map(r=>r.schema),[2,2]);
    assert.deepEqual(records.map(r=>r.measurement.model),['route-eligibility-v1','route-eligibility-v1']);
    assert.deepEqual(records.map(r=>r.measurement.rows[1].total),[16,24]);
    assert.deepEqual(records.map(r=>r.measurement.reviewed),[true,true]);
    assert.deepEqual(records.map(r=>r.draft.prediction),[a,bPred]);
    assert.deepEqual(err,[]);
    await compare.first().scrollIntoViewIfNeeded();
    await p.screenshot({path:path.join(out,language+'-'+width+'-recorded-comparison.png'),animations:'disabled'});
    report.push({language,width,trial1:16,trial2:24,callerPredictionsRestored:true,storedOutcomeMatches:true,localExport:true});
   }finally{await c.close();}
  }
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),report},null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
