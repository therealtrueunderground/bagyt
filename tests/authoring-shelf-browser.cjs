// Existing BAĞYT workflow, two separately built loopback sites, own synthetic profiles.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const builds=[['before',process.env.BAGYT_BEFORE],['after',process.env.BAGYT_URL]].filter(([,u])=>u)
 .map(([stage,u])=>[stage,new URL(u)]);
assert(builds.length&&builds.every(([,u])=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/'));
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/authoring-shelf');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const profiles=[['ru',1440,900,100],['kk',390,844,100],['ru',320,650,200],['kk',320,650,200]];
const sha=value=>createHash('sha256').update(value).digest('hex');
const bounds=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
async function sourceRecord(p,slot){
 return p.evaluate(slot=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('bagyt:guest');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   const tx=db.transaction(['heads','snapshots']);
   const top=tx.objectStore('heads').get(slot);
   const versions=tx.objectStore('snapshots').getAll(IDBKeyRange.bound([slot,1],[slot,Number.MAX_SAFE_INTEGER]));
   tx.oncomplete=()=>{db.close();resolve({top:top.result,versions:versions.result});};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }),slot);
}
async function run(stage,base,[lang,w,h,text]){
 const dir=await fs.mkdtemp(path.join(out,'test-profile-'));
 const tag=[stage,lang,w,text].join('-'),shots={},errors=[],foreign=[];
 const mobile=w<=390,other=lang==='ru'?'kk':'ru';
 let ctx,p,method=mobile?'tap':'click',browser;
 async function start(locale){
  ctx=await chromium.launchPersistentContext(dir,{viewport:{width:w,height:h},deviceScaleFactor:1,
   locale,hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block',args:['--disable-dev-shm-usage']});
  browser=ctx.browser()?.version()||'Chromium persistent';
  ctx.setDefaultTimeout(9000);
  if(text===200)await ctx.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
   document.documentElement.style.fontSize='200%';
  },{once:true}));
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin===base.origin||['blob:','data:'].includes(u.protocol))return r.continue();
   foreign.push(u.origin);return r.abort();
  });
  p=ctx.pages()[0]||await ctx.newPage();
  p.on('pageerror',e=>errors.push(e.message));
 }
 const q=s=>p.locator(s), url=(locale,hash)=>new URL('?lang='+locale+hash,base).href;
 const hit=async s=>q(s)[method]();
 async function scrollTop(){
  await p.evaluate(()=>new Promise(resolve=>{
   window.scrollTo(0,0);requestAnimationFrame(()=>requestAnimationFrame(resolve));
  }));
 }
 async function snap(k,repeat=false){
  const b=tag+'-'+k+'.png';await p.evaluate(()=>document.fonts.ready);
  const frame=()=>p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
  const image=await frame();
  await fs.writeFile(path.join(out,b),image);shots[k]={file:b,sha256:sha(image)};
  if(repeat){const two=await frame();shots[k].sameOnRepeat=image.equals(two);}
 }
 async function fits(){
  const g=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.equal(g[0],w);assert(g[1]<=g[0]+1,'horizontal overflow: '+g);
 }
 async function to(id){
  const nav=q('.v1-nav [data-section='+id+']');
  if(!(await nav.isVisible()))await hit('[data-v1-more]');
  await nav[method]();
  await q('.v1-shell[data-section='+id+']').waitFor();
 }
 try{
  await start(lang);
  await p.goto(url(lang,'#workshop'));
  const launch=q('[data-workshop-cover]'),spec=q('[data-workshop-specimen]');
  await launch.waitFor();await q('[data-v1-start-tool=light]:enabled').waitFor();await fits();await scrollTop();await snap('01-workshop',true);
  const shown=await launch.evaluate(bounds);
  assert(shown.h>=40&&shown.y+shown.h<h);
  let sample=null;
  if(stage==='after'){
   assert(shown.h>=44&&shown.w>=44);
   const genuineHit=await launch.evaluate(e=>{
    const box=e.getBoundingClientRect(),hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
    return hit===e||e.contains(hit);
   });
   assert(genuineHit,'primary action is physically covered despite fitting the window');
   if(w===320)assert.equal(await q('#workshop-title').evaluate(e=>{
    const r=document.createRange();r.selectNodeContents(e);return [...r.getClientRects()].length;
   }),1,'one-word Workshop title was broken');
   const lineCount=await launch.evaluate(e=>{
    const r=document.createRange();r.selectNodeContents(e);
    return new Set([...r.getClientRects()].map(b=>Math.round(b.top))).size;
   });
   if(text===100)assert.equal(lineCount,1,'short Workshop action wraps at ordinary size');
   sample=await spec.evaluate(e=>e.toDataURL());
   assert(sample.length>1500,'specimen is not real artwork');
   assert.deepEqual(await q('.v1-tool-list [data-v1-start-tool]').evaluateAll(e=>e.map(b=>b.dataset.v1StartTool)),
    ['light','guide','plan','lunar']);
  }
  await to('projects');
  if(stage==='after')await q('.vp-file-mast').waitFor();
  await q('.vp-empty').waitFor();
  assert.equal(await q('[data-project-slot]').count(),0,'preview silently created a project');
  await scrollTop();await snap('02-empty',true);await fits();
  if(stage==='after'){
   const pos=(a,b)=>q(a).evaluate((e,b)=>!!(e.compareDocumentPosition(document.querySelector(b))&Node.DOCUMENT_POSITION_FOLLOWING),b);
   assert(await pos('#shelf-create','[data-first-steps]'),'help must not precede the work controls');
   assert.equal(await q('#shelf-create ~ .vp-launch [data-projects-try-cover]').count(),1);
  }
  await to('workshop');await hit('[data-workshop-cover]');
  const title=q('[data-cover-title]'),canvas=q('[data-cover-play] [data-print-canvas]');
  await title.waitFor();await canvas.waitFor();
  const sampleAtEditor=await canvas.evaluate(e=>e.toDataURL());
  if(sample!==null)assert.equal(sampleAtEditor,sample,'preview differs from the actual initial work');
  await title.fill(' ');
  assert(await q('[data-cover-save]').isDisabled(),'unnamed art cannot use the ordinary save action');
  if(stage==='after'){
   const alternative=q('[data-cover-save-without-heading]');
   await alternative.waitFor();assert(await alternative.isEnabled());
   const description=await alternative.getAttribute('aria-describedby');
   assert(description&&await p.locator('[id='+JSON.stringify(description)+'] strong').innerText());
   assert.equal(await p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project')),null);
  }
  const name=lang==='ru'?'Проба BAĞYT · Геометрия':'BAĞYT сынағы · Геометрия';
  const note=lang==='ru'?'Первая версия: сравнить цвет и форму.':'Бірінші нұсқа: түс пен пішінді салыстыр.';
  const revised=lang==='ru'?'Вторая версия: оставляю контур.':'Екінші нұсқа: жиек қалады.';
  await title.fill(name);await q('[data-cover-observation]').fill(note);
  await hit('[data-cover-swap]');const made=await canvas.evaluate(e=>e.toDataURL());
  assert.notEqual(made,sampleAtEditor);
  await hit('[data-cover-save]');
  await q('[data-print-note]').waitFor();await q('[data-save=saved]').waitFor();
  assert.equal(await q('[data-print-note]').inputValue(),note);
  assert.equal(await q('[data-print-canvas]:visible').evaluate(e=>e.toDataURL()),made);
  await q('[data-print-note]').fill(revised);await hit('[data-print-save]');
  await q('[data-save=saved]').waitFor();
  await to('projects');
  const open=q('[data-project-slot]').filter({hasText:name});
  await open.waitFor();const slot=await open.getAttribute('data-project-slot');
  const witness=await sourceRecord(p,slot);assert.equal(witness.top.revision,2);assert.equal(witness.versions.length,2);
  await scrollTop();await snap('03-saved',true);await fits();
  const shelfTop=await open.evaluate(bounds);
  if(stage==='after'){
   if(text===100)assert(shelfTop.y+shelfTop.h<=h,'saved work buried below the first viewport');
   const trigger=q('[data-projects-to-create]');
   const createPosition=await trigger.evaluate(el=>{
    const box=el.getBoundingClientRect(),nav=document.querySelector('.v1-touch-nav')?.getBoundingClientRect();
    return {height:box.height,bottom:box.bottom,available:nav?.top??innerHeight};
   });
   assert(createPosition.height>=44&&createPosition.bottom<=createPosition.available,JSON.stringify(createPosition));
   await trigger[method]();
   assert(await q('#shelf-create').evaluate(e=>document.activeElement===e));
   assert.equal(new URL(p.url()).hash,'#projects','focus jump changed the route');
  }
  const search=q('[data-v1-project-search]');await search.fill('synthetic-work-not-present');
  await q('.vp-files .vp-empty').waitFor();assert.equal(await open.count(),0);
  await q('.vp-files .vp-empty button')[method]();await open.waitFor();
  assert(await search.evaluate(e=>document.activeElement===e));
  await hit('[data-history='+JSON.stringify(slot)+']');await q('[data-copy-version="1"]').waitFor();
  await snap('04-versions');
  await hit('[data-copy-version="1"]');
  const copied=q('[data-project-slot]').filter({hasText:' · v1 '});
  await copied.waitFor();const copy=await copied.getAttribute('data-project-slot');assert(copy&&copy!==slot);
  await copied[method]();await q('[data-print-note]').waitFor();await q('[data-save=saved]').waitFor();
  assert.equal(await q('[data-print-note]').inputValue(),note);
  assert.deepEqual(await sourceRecord(p,slot),witness,'creating a copy changed the original');
  await ctx.close();ctx=null;
  await start(other);await p.goto(url(other,'#projects'));
  const cell=id=>q('[data-project-slot='+JSON.stringify(id)+']');
  await cell(slot).waitFor();await cell(copy).waitFor();await cell(slot)[method]();
  await q('[data-print-note]').waitFor();assert.equal(await q('[data-print-note]').inputValue(),revised);
  assert.deepEqual(await sourceRecord(p,slot),witness);
  assert.equal(await q('html').getAttribute('lang'),other);
  await fits();await snap('05-cold-reopen');
  if(stage==='after'){
   await p.goto(url(other,'#create/cover'));await q('[data-cover-title]').waitFor();await q('[data-cover-title]').fill('');
   const action=q('[data-cover-save-without-heading]'),description=await action.getAttribute('aria-describedby');
   const expected=await q('[id='+JSON.stringify(description)+'] strong').innerText();
   assert(await q('[data-cover-save]').isDisabled());await action[method]();
   await q('[data-print-title]').waitFor();await q('[data-save=saved]').waitFor();
   assert.equal(await q('[data-print-title]').inputValue(),'','title was inserted into artwork');
   await to('projects');
   const actual=q('[data-project-slot]').filter({hasText:expected});await actual.waitFor();assert.equal(await actual.count(),1);
   assert.deepEqual(await sourceRecord(p,slot),witness,'separate unnamed work changed the original');
  }
  assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);
  return {stage,base:base.href,lang,w,h,text,browser,shown,shelfTop,shots,realCoverMatchesSample:sample!==null,
   versionHistory:true,separateCopy:true,coldLanguage:other,originalPreserved:true};
 }catch(e){await snap('failure').catch(()=>{});throw e;}
 finally{
  if(ctx)await ctx.close();
  if(path.dirname(dir)===out&&path.basename(dir).startsWith('test-profile-'))await fs.rm(dir,{recursive:true,force:true});
 }
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const runs=[];
 try{for(const [stage,base] of builds)for(const spec of profiles){
  if(stage==='before'&&spec[3]===200)continue;
  if(process.env.BAGYT_AUTHOR_PROFILE&&spec[0]+'-'+spec[1]!==process.env.BAGYT_AUTHOR_PROFILE)continue;
  const r=await run(stage,base,spec);runs.push(r);console.log(stage,r.lang,r.w,r.text,r.originalPreserved);
 }}
 finally{await fs.writeFile(path.join(out,'result.json'),JSON.stringify({runs},null,2)+'\n');}
 assert(runs.length>0);
})().catch(e=>{console.error(e);process.exitCode=1});
