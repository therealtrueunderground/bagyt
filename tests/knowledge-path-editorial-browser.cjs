// Paired route outline and catalogue, on immutable Web bundles and synthetic guests.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const after=new URL(process.env.BAGYT_URL),before=process.env.BAGYT_BEFORE&&new URL(process.env.BAGYT_BEFORE);
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/knowledge-editorial');
assert([after,before].filter(Boolean).every(b=>b.protocol==='http:'&&b.hostname==='127.0.0.1'&&b.pathname==='/app/'));
assert(out.startsWith(path.resolve('.cache')+path.sep));
const cases=[['ru',1440,900,'Сбросить поиск'],['kk',390,844,'Іздеуді тазалау'],['ru',320,768,'Сбросить поиск']];
const rows=[],outside=[],errors=[];
const questions=['data-samples','lunar-light','motion-workshop','poster-focus','public-evidence','reader-date','reading-cover','time-return'];
let stage='opening';
const report=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify({rows,outside,errors,stage},null,2)+'\n');
async function run(b,base,[lang,width,height,reset],variant){
 const isAfter=variant==='after',prefix=variant+'-'+lang+'-'+width;
 const ctx=await b.newContext({locale:lang,viewport:{width,height},hasTouch:width<500,
  isMobile:width<500,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(9500);
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin||['data:','blob:'].includes(u.protocol))return r.continue();
  outside.push(u.origin);return r.abort();});
 p.on('pageerror',e=>errors.push(e.message));
 const q=s=>p.locator(s),activate=el=>width<500?el.tap():el.press('Enter');
 const act=s=>activate(q(s));
 const open=hash=>p.goto(new URL('?lang='+lang+hash,base).href);
 const shot=async n=>{
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,n+' overflow');
  await p.evaluate(()=>document.fonts.ready);
  await p.screenshot({path:path.join(out,prefix+'-'+n+'.png'),animations:'disabled',caret:'hide'});
 };
 const row={lang,width,variant};
 try{
  stage=prefix+' index';
  await open('#knowledge');await q('[data-study-page=index]').waitFor();
  const visibleQuestions=()=>q('[data-study-section]').evaluateAll(items=>items.map(x=>x.getAttribute('data-study-section')).sort());
  assert.deepEqual(await visibleQuestions(),questions);
  if(isAfter&&process.env.BAGYT_CHECK_COMPACT==='1'){
   const first=width>=1000?q('[data-study-section]').first():q('[data-knowledge-search]');
   const b=await first.boundingBox();
   assert(b&&b.y>=0&&b.y+12<height,'An actionable first result or search must be on the initial screen: '+JSON.stringify(b));
   row.firstActionAboveFold=true;
  }
  await shot('01-index');
  if(isAfter){
   await act('[data-knowledge-area=society]');
   const search=q('[data-knowledge-search]');
   await search.fill('qqqq fake unmatched');
   await q('[data-knowledge-empty]').waitFor();
   assert.equal(await q('[data-knowledge-node]').count(),0);
   assert.match(await q('[data-knowledge-count]').textContent(),/: 0/u);
   const resetButton=p.getByRole('button',{name:reset,exact:true});
   assert.equal(await resetButton.getAttribute('data-knowledge-reset'),'true');
   assert((await resetButton.boundingBox()).height>=44);
   await activate(resetButton);await p.waitForFunction(()=>document.activeElement?.hasAttribute('data-knowledge-search'));
   assert.equal(await search.inputValue(),'');assert.equal(await q('[data-knowledge-area=all]').getAttribute('aria-pressed'),'true');
   await act('[data-knowledge-professions]');await q('.klc-map').waitFor();
   assert(await q('.klc-map li').count()>=8);
   await search.fill('qqqq no profession');
   await q('[data-knowledge-empty]').waitFor();await activate(resetButton);
   assert.equal(await q('[data-knowledge-professions]').getAttribute('aria-pressed'),'false');
   await open('#knowledge/no-such-topic');await q('[data-study-page=missing]').waitFor();
   assert.deepEqual(await visibleQuestions(),questions);row.emptyRestores=true;
  }
  stage=prefix+' complete real four-stage path';
  await act('[data-study-path=reading-cover]');
  const route=q('[data-study-page=reading-cover]');await route.waitFor();
  assert.deepEqual(await q('[data-study-stage]').evaluateAll(a=>a.map(n=>n.dataset.studyStage)),['observe','theory','work','review']);
  await shot('02-route');
  if(isAfter){
   const trace=s=>q('[data-study-trace='+s+']'),theory=q('#study-stage-theory h2');
   assert.equal(await q('[data-study-trace]').count(),4);
   assert.equal(await trace('theory').getAttribute('aria-controls'),'study-stage-theory');
   await activate(trace('theory'));await theory.waitFor();
   assert.equal(await trace('theory').getAttribute('aria-current'),'step');
   assert(await theory.evaluate(node=>node===document.activeElement));
   assert.equal(await p.evaluate(()=>location.hash),'#knowledge/reading-cover');
   assert((await theory.boundingBox()).y>=0);
   if(width===320){await p.emulateMedia({reducedMotion:'reduce',forcedColors:'active'});await activate(trace('work'));
    const work=q('#study-stage-work h2');
    assert(await work.evaluate(node=>node===document.activeElement&&getComputedStyle(node).outlineStyle!=='none'));
    await shot('03-forced-colors');
    await p.emulateMedia({reducedMotion:'reduce',forcedColors:'none'});
   }else await shot('03-focused-theory');
   assert.equal(await route.evaluate(n=>n.getAnimations({subtree:true}).filter(a=>a.playState==='running').length),0);
   row.focusedTrace=true;
  }
  stage=prefix+' handoff to the lesson and actual notebook';
  await act('[data-study-action=theory]');await q('[data-lesson=reading-evidence]').waitFor();
  await act('[data-study-back=reading-cover]');await route.waitFor();
  await act('[data-study-action=work]');await q('[data-cover-play]').waitFor();
  const title=lang==='kk'?'Үзіндіге менің нобайым':'Мой эскиз к эпизоду';
  const tile=q('[data-print-cell="5"]'),previousTile=await tile.getAttribute('title');
  await q('[data-cover-title]').fill(title);await act('[data-print-cell="5"]');
  const chosenTile=await tile.getAttribute('title');assert.notEqual(chosenTile,previousTile);
  await act('[data-cover-save]');await q('.app-frame[data-view=print]').waitFor();
  const work=q('[data-print-mode]'),savedTitle=work.locator('[data-print-title]');
  await savedTitle.waitFor();assert.equal(await savedTitle.inputValue(),title);
  assert.equal(await work.locator('[data-print-cell="5"]').getAttribute('title'),chosenTile);
  await p.reload();await savedTitle.waitFor();assert.equal(await savedTitle.inputValue(),title);
  assert.equal(await work.locator('[data-print-cell="5"]').getAttribute('title'),chosenTile);
  await shot('04-saved-cover');
  row.existingWorkOpenedAndSaved=true;row.reopenedSavedTitleAndTile=true;rows.push(row);await report();
  console.log(prefix,'dictionary, all four stages, actual lesson and saved cover');
 }catch(error){await p.screenshot({path:path.join(out,prefix+'-failure.png'),animations:'disabled'}).catch(()=>{});throw error;}
 finally{await ctx.close();}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({headless:true,args:['--disable-dev-shm-usage','--disable-background-networking']});
 try{
  for(const c of cases){
   if(before&&c[1]!==320)await run(b,before,c,'before');
   await run(b,after,c,'after');
  }
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);stage='complete';
 }finally{await b.close();await report();}
})().catch(e=>{console.error(stage,e);process.exitCode=1;});
