const openHidden=require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a3/learning/handoff';
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46338/app/');
assert.equal(base.hostname,'127.0.0.1');
(async()=>{fs.mkdirSync(out,{recursive:true});const b=await chromium.launch(),results=[];
try{for(const width of [390,1440])for(const lang of ['ru','kk']){
const p=openHidden(await b.newPage({viewport:{width,height:width===390?844:900}})),external=[];
p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==base.origin)external.push(r.url());});
const check=async(name)=>{const size=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);assert.deepEqual(size,[width,width],name);await p.screenshot({path:out+'/'+lang+'-'+width+'-'+name+'.png'});};
try{
await p.goto(new URL('?lang='+lang+'#learn/conveyor-motion',base).href);
const lesson=p.locator('[data-lesson=conveyor-motion]'),form=lesson.locator('form').filter({has:p.locator('input[type=text]')}).first();
await form.locator('input[type=text]').fill(lang==='ru'?'6 м':'600 см');
await form.locator('[type=submit]').click();await form.locator('[data-status=correct]').waitFor();
await lesson.locator('[data-learning-step=project]').click();await check('lesson');
await lesson.locator('[data-learning-open-studio]').click();
const studio=p.locator('[data-sp-studio]'),belts=studio.locator('[data-sp-object=conveyor]');await studio.waitFor();await belts.first().waitFor();
assert.equal(await belts.count(),2);
const ids=await belts.evaluateAll(es=>es.map(e=>e.dataset.id));assert.equal(new Set(ids).size,2);
const views=await studio.locator('[data-sp-view] option').allInnerTexts();
assert(views.length>=6&&new Set(views).size===views.length&&views.every(x=>x.trim()),views.join(', '));
await check('studio');
await studio.locator('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor({timeout:4000});
await studio.locator('[data-sp-return-lesson]').click();
await lesson.waitFor();await form.locator('[data-status=correct]').waitFor();assert.equal(await form.locator('input[type=text]').inputValue(),lang==='ru'?'6 м':'600 см');
await lesson.locator('[data-learning-open-studio]').click();await studio.waitFor();await belts.first().waitFor();
assert.deepEqual(await belts.evaluateAll(es=>es.map(e=>e.dataset.id)),ids);
await studio.locator('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor({timeout:4000});
assert.deepEqual(external,[]);results.push({lang,width,ids,views,external,result:'PASS'});
}catch(e){results.push({lang,width,result:'FAIL',url:p.url(),error:e.message,external});await p.screenshot({path:out+'/'+lang+'-'+width+'-failed.png'}).catch(()=>{});}
finally{await p.close()}
}}finally{fs.writeFileSync(out+'/result.json',JSON.stringify(results,null,2));await b.close();}
console.log(results);assert(results.every(x=>x.result==='PASS'));
})().catch(e=>{console.error(e);process.exit(1)});
