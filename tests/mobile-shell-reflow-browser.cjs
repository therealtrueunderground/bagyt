// Real destinations and native modal focus in synthetic profiles, not a phone claim.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const builds=[['before',process.env.BAGYT_BEFORE],['after',process.env.BAGYT_URL]]
 .filter(([,url])=>url).map(([stage,url])=>[stage,new URL(url)]);
assert(builds.every(([,u])=>u.hostname==='127.0.0.1'&&u.protocol==='http:'&&u.pathname==='/app/')&&builds.length);
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/mobile-shell-reflow');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const navIds=['home','atlas','workshop','projects','learn','studio','path','community'];
const locales={ru:{menu:'Разделы',search:'Поиск'},kk:{menu:'Бөлімдер',search:'Іздеу'}};
const specs=[
 ['ru',320,650,200,'none'],['kk',320,650,200,'none'],
 ['kk',320,650,200,'active'],['kk',390,844,100,'none'],['ru',1440,900,100,'none'],
];
const rounds=[],outside=[],errors=[];
const key=spec=>spec.join('-');
const waitFocused=async loc=>{await loc.evaluate(e=>new Promise((resolve,reject)=>{
 const start=performance.now();
 function check(){if(document.activeElement===e)resolve(true);
  else if(performance.now()-start>1300)reject(Error('No restored focus: '+e.outerHTML.slice(0,135)));
  else requestAnimationFrame(check);}
 check();
}));};
async function run(b,stage,base,[lang,width,height,scale,colors]){
 const touch=width<500, locale=locales[lang], enlarged=scale===200;
 const c=await b.newContext({viewport:{width,height},deviceScaleFactor:1,locale:lang,serviceWorkers:'block',
  hasTouch:touch,isMobile:touch,reducedMotion:'reduce',forcedColors:colors});
 await c.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin===base.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  outside.push(u.origin);return r.abort();
 });
 const p=await c.newPage(),q=s=>p.locator(s),site=hash=>new URL('?lang='+lang+hash,base).href;
 p.setDefaultTimeout(8300);p.on('pageerror',e=>errors.push(e.message));
 const shotPrefix=[stage,lang,width,scale,colors].join('-'),frames={};
 async function shot(name) {
  const file=shotPrefix+'-'+name+'.png';
  await p.evaluate(()=>document.fonts.ready);
  const bytes=await p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
  await fs.writeFile(path.join(out,file),bytes);
  frames[name]={file,sha256:createHash('sha256').update(bytes).digest('hex')};
 }
 const reader=q('.bgr-reader'),record=()=>reader.getAttribute('data-reading-edition');
 const menu=q('#v1-more-dialog'),more=q('[data-v1-more]'),nav=q('.v1-nav');
 const tap=touch?'tap':'click';
 const beforeMeasures=await (async()=>{
  try{
   if(enlarged)await c.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
    document.documentElement.style.fontSize='200%';
   },{once:true}));
   await p.goto(site('#learn/reading'));
   await reader.waitFor();
   await p.getByTestId('guide-toggle').waitFor();
   if(stage==='after'&&enlarged)await q('.v1-touch-nav[data-packed=true]').waitFor();
   await p.evaluate(()=>new Promise(resolve=>{
    window.scrollTo(0,0);requestAnimationFrame(()=>requestAnimationFrame(resolve));
   }));
   const dims=()=>p.evaluate(()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect();
    const root=document.documentElement,top=box('.v1-top'),bottom=box('.v1-nav'),main=box('#main');
    return {width:innerWidth,height:innerHeight,scrollWidth:root.scrollWidth,
     header:top.height,bar:bottom.height,navTop:bottom.top,mainTop:main.top,
     topFont:parseFloat(getComputedStyle(root).fontSize),
     visibleDocument:getComputedStyle(document.querySelector('.v1-nav')).position==='fixed'?
      Math.max(0,Math.min(innerHeight,bottom.top)-Math.max(main.top,0)):null};
   });
   const geometry=await dims();assert.equal(geometry.width,width);assert(geometry.scrollWidth<=width+1);
   assert.equal(geometry.topFont,enlarged?32:16);
   await shot('reader');
   if(stage==='before'){
    if(enlarged){assert(geometry.header+geometry.bar>290,'baseline did not reproduce crowded chrome');}
    return {geometry,frames};
   }
   if(!enlarged){
    assert.equal(await nav.getAttribute('data-packed'),null);
    for(const id of ['home','atlas','workshop','projects'])assert(await nav.locator('[data-section='+id+']').isVisible(),id);
    if(touch)assert.equal(await nav.locator(':scope > button:visible').count(),5);
    else assert(await nav.locator(':scope > [data-section=studio]').isVisible());
    assert.equal(await q('header.v1-top [data-v1-utility]:visible').count(),2);
    return {geometry,frames,normalChrome:true};
   }
   assert(geometry.header<=85&&geometry.bar<=85,JSON.stringify(geometry));
   assert(geometry.visibleDocument>=height*.68,JSON.stringify(geometry));
   assert.equal(await nav.locator(':scope > button:visible').count(),1);
   assert.equal(await q('header.v1-top [data-v1-utility]').count(),0);
   assert.equal(await more.getAttribute('aria-expanded'),'false');
   await nav.getByRole('button',{name:locale.menu,exact:true}).waitFor();
   assert((await more.boundingBox()).height>=44);
   const chapter=p.getByTestId('reading-chapter'),edition=await record(),originalChapter=await chapter.inputValue();
   await more[tap]();
   await menu.waitFor();
   assert.equal(await more.getAttribute('aria-expanded'),'true');
   assert.deepEqual(await menu.locator(':scope > button[data-section]').evaluateAll(e=>e.map(el=>el.dataset.section)),navIds);
   assert.deepEqual(await menu.locator(':scope > button[data-v1-utility]').evaluateAll(e=>e.map(el=>el.dataset.v1Utility)),['family','settings']);
   assert.equal(await menu.locator('[aria-current=page]').getAttribute('data-section'),'learn');
   assert(await menu.evaluate(el=>el.contains(document.activeElement)));
   const name=menu.getByRole('heading',{name:locale.menu,exact:true});
   await name.waitFor();
   const menuLayout=await menu.evaluate(el=>{
    const h=el.querySelector('h2'),b=el.getBoundingClientRect(),range=document.createRange();
    range.selectNodeContents(h);
    const r=range.getBoundingClientRect();
    return {width:el.clientWidth,scrollWidth:el.scrollWidth,heading:r.width,
     contained:r.left>=b.left-1&&r.right<=b.right+1};
   });
   assert(menuLayout.contained&&menuLayout.scrollWidth<=menuLayout.width+1,JSON.stringify(menuLayout));
   await shot('sections');
   await p.keyboard.press('Escape');await menu.waitFor({state:'hidden'});await waitFocused(more);
   assert.equal(await more.getAttribute('aria-expanded'),'false');
   assert.equal(await record(),edition);assert.equal(await chapter.inputValue(),originalChapter);
   const search=q('.v1-top').getByRole('button',{name:locale.search,exact:true});
   await search[tap]();await q('.v1-search[open] input').waitFor();
   assert(await q('.v1-search[open] input').evaluate(e=>e===document.activeElement));
   await p.keyboard.press('Escape');await q('.v1-search').waitFor({state:'hidden'});await waitFocused(search);
   const guide=p.getByTestId('guide-toggle');
   await guide[tap]();await p.getByTestId('guide-panel').waitFor();
   await p.getByTestId('guide-close').click();await p.getByTestId('guide-panel').waitFor({state:'hidden'});await waitFocused(guide);
   await more.press('Enter');await menu.waitFor();
   await menu.locator('[data-v1-utility=settings]')[tap]();
   await q('.preferences-dialog[open]').waitFor();
   await p.keyboard.press('Escape');await q('.preferences-dialog').waitFor({state:'hidden'});await waitFocused(more);
   assert.equal(await chapter.inputValue(),originalChapter);
   assert.equal(await record(),edition);
   const mark=p.getByTestId('reading-bookmark');
   await mark.focus();await waitFocused(mark);
   await mark.scrollIntoViewIfNeeded();
   assert(await mark.evaluate(e=>{
    const r=e.getBoundingClientRect(),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return (target===e||e.contains(target))&&r.bottom<document.querySelector('.v1-nav').getBoundingClientRect().top;
   }),'focused Reader control is under the bottom bar');
   await mark[tap]();assert.equal(await mark.getAttribute('aria-pressed'),'true');
   await q('[data-testid=reading-root][data-reading-save=saved]').waitFor();
   // Switching font scale in the same document must keep focus on a real control.
   await more.press('Enter');await menu.waitFor();
   await p.evaluate(()=>document.documentElement.style.fontSize='100%');
   await q('.v1-touch-nav:not([data-packed])').waitFor();await menu.waitFor({state:'hidden'});await waitFocused(more);
   assert.equal(await mark.getAttribute('aria-pressed'),'true');assert.equal(await record(),edition);
   const atlas=nav.locator(':scope > [data-section=atlas]');await atlas.focus();
   await p.evaluate(()=>document.documentElement.style.fontSize='200%');
   await q('.v1-touch-nav[data-packed]').waitFor();await waitFocused(more);
   // Real links and real Family screen (no external share or testimony).
   async function go(id,selector){
    await more[tap]();await menu.waitFor();
    await menu.locator('[data-section='+id+']')[tap]();await q(selector).waitFor();
   }
   await go('atlas','[data-atlas-catalog=interest]');
   await go('projects','main .vp-import-tools');
   await go('learn','[data-lesson]');
   await p.goBack();await q('.v1-shell[data-section=projects]').waitFor();
   await more[tap]();await menu.locator('[data-v1-utility=family]')[tap]();
   await q('[data-family-viewer]').waitFor();
   assert.equal(await q('.v1-nav').count(),0);
   await p.goto(site('#learn/reading'));await reader.waitFor();
   const saved=p.getByTestId('reading-bookmark');
   await q('[data-testid=reading-bookmark][aria-pressed=true]').waitFor();
   assert.equal(await record(),edition);assert.equal(await saved.getAttribute('aria-pressed'),'true');
   await shot('reader-return');
   return {geometry,frames,menuLayout,allDestinations:navIds.length,settingsPreservedEdition:true,
    dialogDismissalRestoredFocus:true,fontTransitionRestoredFocus:true,searchAndGuideUsable:true,
    realAtlasProjectsLessonFamily:true,restoredBookmarkAfterNewDocument:true};
  }catch(e){await shot('failure').catch(()=>{});throw e;}
 })().finally(()=>c.close());
 return {stage,base:base.href,lang,width,height,scale,colors,...beforeMeasures};
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const [stage,base] of builds)for(const spec of specs){
   if(stage==='before'&&(spec[4]==='active'||spec[3]===100))continue;
   if(process.env.BAGYT_PROFILE&&key(spec)!==process.env.BAGYT_PROFILE)continue;
   const r=await run(b,stage,base,spec);rounds.push(r);
   console.log(stage,key(spec),r.geometry,!!r.restoredBookmarkAfterNewDocument);
  }
  assert(rounds.length>0);assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
 }finally{
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),rounds,outside,errors},null,2)+'\n');
  await b.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
