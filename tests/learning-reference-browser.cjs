// The record of sources a learner relied on: it is added only on request, it says when the lesson has
// since moved to another edition or dropped a source, and a record of an unknown format is left alone.
// Earlier editions are put into the owned profile by hand; the rules themselves are unit-tested.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const origin=(process.env.BAGYT_URL||'http://127.0.0.1:4179').replace(/\/$/,'');
const key='bagyt.learning.progress.v1',lesson='history-label',point='step:compare-claims';
const old='https://www.loc.gov/exhibits/gettysburg-address/exhibition-items.html#obj4';

(async()=>{
 const browser=await chromium.launch();
 try{for(const [lang,width] of [['ru',1440],['kk',390]]){
  const ctx=await browser.newContext({viewport:{width,height:890},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];
  const p=openHidden(await ctx.newPage());p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  const open=async id=>{await p.goto(origin+'/?lang='+lang+'#learn/'+id);await p.locator('[data-lesson='+id+']').waitFor();};
  const raw=()=>p.evaluate(k=>localStorage.getItem(k),key),refs=text=>JSON.parse(text).lessons[lesson].references;
  const panel=p.locator('[data-learning-reference-history]'),mark=p.locator('[data-learning-mark-step="'+point+'"]');
  const show=async()=>{await panel.waitFor({state:'attached'});if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();};
  const rows=()=>panel.locator('[data-learning-reference]').evaluateAll(a=>a.map(e=>e.dataset.learningReference));

  await open(lesson);assert.equal(await panel.count(),0,'nothing is recorded by reading');
  await mark.click();await show();
  assert.deepEqual(await rows(),['current']);
  const [now]=refs(await raw());assert.equal(now.links.length,2);

  // The same step in an earlier edition: one link has moved since, one source is gone.
  const moved={...now,edition:now.edition+1,links:now.links.map(l=>l.id==='loc-hay'?{...l,href:old}:l)};
  const dropped={...now,edition:now.edition+2,links:[...now.links,{...now.links[0],id:'loc-withdrawn'}]};
  await p.evaluate(({key,lesson,list})=>{const v=JSON.parse(localStorage.getItem(key));v.lessons[lesson].references=list;localStorage.setItem(key,JSON.stringify(v));},{key,lesson,list:[moved,dropped]});
  await p.reload();await show();
  assert.deepEqual(await rows(),['source-removed','previous']);
  assert.equal(await panel.locator('[data-reference-edition="'+moved.edition+'"] [data-reference-source=loc-hay]').getAttribute('href'),old,'the old link stays the old link');
  assert.equal(refs(await raw()).length,2,'looking adds nothing');
  await mark.click();
  await p.waitForFunction(({key,lesson})=>JSON.parse(localStorage.getItem(key)).lessons[lesson].references.length===3,{key,lesson});
  assert.deepEqual(refs(await raw()).slice(0,2),[moved,dropped],'a new record never replaces an earlier one');
  await show();assert.deepEqual(await rows(),['current','source-removed','previous']);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);

  await p.evaluate(({key,lesson})=>{const v=JSON.parse(localStorage.getItem(key));v.lessons[lesson].references=[{schema:14,opaque:'later version'}];localStorage.setItem(key,JSON.stringify(v));},{key,lesson});
  await p.reload();await p.locator('[data-learning-reference-unsupported]').waitFor();
  await mark.click();assert.deepEqual(refs(await raw()),[{schema:14,opaque:'later version'}]);
  assert.deepEqual(errors,[]);
  console.log(lang,width,'current, moved, withdrawn, unknown OK');
  await ctx.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
