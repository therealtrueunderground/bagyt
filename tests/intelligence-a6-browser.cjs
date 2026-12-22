const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
let base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4179/');const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a6/intelligence';
assert.equal(base.hostname,'127.0.0.1');
(async()=>{fs.mkdirSync(out,{recursive:true});
let server;
if(process.env.BAGYT_PROD_DIR){
 const {preview}=await import('vite');
 server=await preview({configFile:false,root:process.cwd(),build:{outDir:process.env.BAGYT_PROD_DIR},preview:{host:'127.0.0.1',port:0,strictPort:true}});
 base=new URL('http://127.0.0.1:'+server.httpServer.address().port+'/');
}
const b=await chromium.launch(),results=[];
try{for(const [lang,width,height] of [['ru',1440,900],['kk',390,844]]){
 const p=openHidden(await b.newPage({viewport:{width,height}})),q=s=>p.locator(s),external=[],errors=[];
 const t=(ru,kk)=>lang==='ru'?ru:kk;
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==base.origin)external.push(r.url());});
 const row={lang,width,external};
 const field=async(s,v)=>{await q(s).fill(String(v));await q(s).press('Tab');};
 const click=s=>q(s).click(),tab=s=>click('[data-int-tab='+s+']');
 const value=async(s)=>Number((await q(s).innerText()).replace(',','.'));
 const shot=async s=>{assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);await p.screenshot({path:out+'/'+lang+'-'+s+'.png'});};
 const train=async epochs=>{
  await field('[data-int-field=epochs]',epochs);
  await click('[data-int-run]');
  await q('[data-int-snapshot]:enabled').waitFor({timeout:20000});
  const r=await q('[data-int-results]').innerText();
  await click('[data-int-snapshot]');
  return r;
 };
 let saved;
 try{
 const u=new URL(base);u.searchParams.set('lang',lang);u.hash='#studio';await p.goto(u.href);
 await click('[data-hub-action=intelligence]');await q('[data-int-workspace]').waitFor();
 await field('[data-int-expression]','3*cos(x)-1');
 await tab('circle');await click('[data-int-circle-at="90"]');
 assert.equal(await value('[data-int-circle-sin]'),1);assert.equal(await value('[data-int-circle-cos]'),0);
 await q('[data-int-circle-undefined]').waitFor();
 await q('[data-int-circle-unit]').selectOption('rad');
 assert(Math.abs(Number(await q('[data-int-circle-angle]').inputValue())-Math.PI/2)<1e-8);
 await shot('tan-undefined');
 const svg=q('[data-int-circle-graph]');await svg.scrollIntoViewIfNeeded();const box=await svg.boundingBox();
 await p.mouse.move(box.x+box.width*.49,box.y+box.height*.16);await p.mouse.down();await p.mouse.move(box.x+box.width*.20,box.y+box.height*.33,{steps:5});await p.mouse.up();
 assert((await value('[data-int-circle-cos]'))<0);assert((await value('[data-int-circle-sin]'))>0);
 await click('[data-int-circle-at="45"]');await shot('circle');
 await tab('data');
 await q('.int-extra').filter({has:q('[data-int-generate-band]')}).locator('summary').click();
 await field('[data-int-field=cal-center]',1);await click('[data-int-generate-band]');
 const shifted=await q('.int-table tbody tr').evaluateAll(es=>es.map(e=>Array.from(e.querySelectorAll('input')).map(x=>x.value)));
 await field('[data-int-field=cal-center]',0);await click('[data-int-generate-band]');
 const original=await q('.int-table tbody tr').evaluateAll(es=>es.map(e=>Array.from(e.querySelectorAll('input')).map(x=>x.value)));
 assert.equal(original.length,14);assert.notDeepEqual(original,shifted);
 await q('[data-int-model]').selectOption('hidden3');
 await field('[data-int-field=seed]',13);
 row.early=await train(12);
 row.late=await train(80);
 await field('[data-int-field=seed]',9);row.negative=await train(12);
 const pair=async second=>{
  await tab('journal');const inputs=q('[data-int-attempt] input');
  assert.equal(await inputs.count(),3);
  for(let i=0;i<3;i++)await inputs.nth(i).setChecked(i===0||i===second);
 };
 await pair(1);await q('[data-int-controlled=matched]').waitFor();await q('[data-int-overfit]').waitFor();
 row.deltaTrain=await value('[data-int-delta-train]');row.deltaValidation=await value('[data-int-delta-validation]');
 assert(row.deltaTrain<0&&row.deltaValidation>0);
 assert.equal(await q('[data-int-controlled] canvas').count(),1);
 await shot('matched-overfit');
 await pair(2);
 await q('[data-int-controlled=rejected]').waitFor();
 assert.match(await q('[data-int-compare-incompatible]').innerText(),t(/ключи разбиения разные/i,/Бөлу кілттері әртүрлі/i));
 assert.equal(await q('[data-int-controlled] canvas').count(),0);
 await shot('rejected-different-split');
 await click('[data-int-save]');
 await q('[data-int-save-status]').getByText(t('Сохранено','Сақталды'),{exact:true}).waitFor();
 await p.reload();await q('[data-int-workspace]').waitFor();
 assert.equal(await q('[data-int-expression]').inputValue(),'3*cos(x)-1');
 await tab('circle');assert.equal(await q('[data-int-circle-unit]').inputValue(),'rad');
 assert(Math.abs(Number(await q('[data-int-circle-angle]').inputValue())-Math.PI/4)<1e-8);
 await pair(1);await q('[data-int-overfit]').waitFor();assert.equal(await q('[data-int-controlled] canvas').count(),1);
 if(process.env.BAGYT_VERIFY_NOTEBOOK==='1'){
  const notebook=q('[data-studio-notebook]');
  await notebook.locator('..').locator('summary').click();
  assert.equal(await notebook.locator('[data-studio-notebook-item]').count(),3);
  const download=p.waitForEvent('download');
  await notebook.locator('[data-studio-notebook-export]').click();
  const file=out+'/'+lang+'-observations.csv';
  await (await download).saveAs(file);
  const data=fs.readFileSync(file,'utf8');
  assert.match(data,/"test · n",3/);assert.match(data,/"validation · loss",/);
  assert.match(data,/"Опыт 2 · Log loss"|"Тәжірибе 2 · Log loss"/);
  assert.match(data,/"Опыт 3 · Log loss"|"Тәжірибе 3 · Log loss"/);
  row.sharedNotebookCsv=true;
 }
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);row.status='PASS';
 }catch(e){row.status='FAIL';row.error=e.message;row.url=p.url();row.errors=errors;await p.screenshot({path:out+'/'+lang+'-failed.png'}).catch(()=>{});}
 finally{results.push(row);await p.close();}
}}finally{fs.writeFileSync(out+'/result.json',JSON.stringify(results,null,2));await b.close();await server?.close();}
console.log(results);assert(results.every(v=>v.status==='PASS'));
})().catch(e=>{console.error(e);process.exit(1)});
