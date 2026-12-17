// Narrow and wide real Web Reader routes. Separate synthetic guest profiles.
// Run on the verified immutable local /app/ bundle, never the user's profile.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright'),{createHash}=require('node:crypto');
const url=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/reader-room');
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const previous=process.env.BAGYT_BEFORE?new URL(process.env.BAGYT_BEFORE):null;
assert(!previous||previous.protocol==='http:'&&previous.hostname==='127.0.0.1'&&previous.pathname==='/app/');
const rcases=[
 {lang:'ru',width:1440,height:900,book:'letter-ru',fragment:/зачеркнул строчку/u,chapter:/Ключ/,note:'Заметка для третьей главы.'},
 {lang:'kk',width:390,height:844,book:'letter-kk',fragment:/бірінші сыныптың/u,chapter:/Кілт/,note:'Үшінші тарауға арналған сынақ жазбасы.'},
];
const report={current:[],baseline:[],external:[],errors:[]};
const stage={label:''};
const shot=async(p,prefix,n)=>{
 const png=await p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
 const file=prefix+'-'+n+'.png';await fs.writeFile(path.join(out,file),png);
 return {file,sha256:createHash('sha256').update(png).digest('hex')};
};
async function storage(p){
 return p.evaluate(()=>new Promise((ok,fail)=>{
  const req=indexedDB.open('bagyt-learning-records-v1');
  req.onupgradeneeded=()=>req.transaction.abort();req.onerror=()=>fail(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('records'),get=tx.objectStore('records').get('bagyt.reading.v1.shelf');
   tx.oncomplete=()=>{db.close();ok(JSON.parse(get.result??'null'));};
   tx.onerror=()=>{db.close();fail(tx.error);};
  };
 }));
}
async function scenario(base,c,temp,phase){
 const token=phase+'-'+c.lang+'-'+c.width,isAfter=phase==='after';
 const result={lang:c.lang,width:c.width,height:c.height,phase,shots:{}};
 const labels=c.lang==='kk'?{night:'Түн',count:'Көрсетілді'}:{night:'Ночь',count:'Показано'};
 let ctx,p;
 const wrap=k=>p.getByTestId('reading-'+k);
 const choose=el=>c.width<600?el.tap():el.press('Enter');
 const click=k=>choose(wrap(k));
 const focus=k=>p.waitForFunction(id=>document.activeElement?.getAttribute('data-testid')==='reading-'+id,k);
 const saved=()=>p.getByTestId('reading-root').and(p.locator('[data-reading-save=saved]')).waitFor();
 const goto=async lang=>{
  ctx=await chromium.launchPersistentContext(path.join(temp,token),{locale:lang,
   viewport:{width:c.width,height:c.height},hasTouch:c.width<600,isMobile:c.width<600,
   deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block',args:['--disable-dev-shm-usage','--disable-background-networking']});
  ctx.setDefaultTimeout(12000);
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin===base.origin||['blob:','data:'].includes(u.protocol))return r.continue();
   report.external.push(u.origin);return r.abort();
  });
  p=ctx.pages()[0]??await ctx.newPage();
  p.on('pageerror',e=>report.errors.push(e.message));
  // #learn/reading explicitly auto-opens Tolstoy; the library is the separate #reading route.
  await p.goto(new URL('?lang='+lang+'#reading',base).href);
  await wrap('open-'+c.book).and(p.locator(':enabled')).waitFor();
 };
 const inspect=()=>p.evaluate(()=>{
  const surface=document.querySelector('[data-testid=reading-root]');
  const r=surface.getBoundingClientRect();
  return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,
   readerWidth:surface.scrollWidth,visibleWidth:r.width,readerLeft:r.left,readerRight:r.right,
   activeAnimations:surface.getAnimations({subtree:true}).filter(a=>a.playState==='running').length,
   reduce:matchMedia('(prefers-reduced-motion: reduce)').matches};
 });
 const screenshot=async key=>{
  await p.evaluate(()=>document.fonts.ready);result.shots[key]=await shot(p,token,key);
 };
 const openMore=async()=>{
  if(await wrap('more').getAttribute('aria-expanded')!=='true')await click('more');
 };
 const revealNote=async()=>{await openMore();await click('notes');await wrap('note').waitFor();};
 const markChapter=async()=>{
  await wrap('text').waitFor();
  await wrap('text').getByText(c.fragment).waitFor();await saved();
  assert.match(await wrap('chapter').locator('option:checked').innerText(),c.chapter);
 };
 try{
  stage.label=token+' entry';await goto(c.lang);
  await p.evaluate(()=>window.scrollTo(0,0));await screenshot('01-shelf');
  result.browser=ctx.browser()?.version()??await p.evaluate(()=>navigator.userAgent);
  result.openGeometry=await inspect();
  result.shelfAssets=await p.evaluate(()=>{
   const assets=performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname.includes('/app/assets/'));
   return {requests:assets.length,encodedBytes:assets.reduce((a,x)=>a+x.encodedBodySize,0),
    fullBookRequests:assets.filter(e=>new URL(e.name).pathname.includes('/reading-corpus-')).length};
  });
  assert.equal(result.shelfAssets.fullBookRequests,0,'Opening the shelf should not download the full novel');
  assert(result.openGeometry.readerWidth<=result.openGeometry.visibleWidth+1);
  if(isAfter){
   stage.label=token+' legitimate local shelf search and boundary';
   await click('focus-library-search');await focus('library-search');
   const filter=wrap('filter');
   const field=wrap('library-search');
   assert.equal(await field.getAttribute('type'),'search');
   await field.fill('BAĞYT');
   const items=p.locator('[data-reading-book]');
   assert.deepEqual(await items.evaluateAll(a=>a.map(x=>x.dataset.readingBook)),['letter-ru','letter-kk']);
   await field.fill('Мекенжайы');assert.equal(await items.count(),1);
   assert.equal(await items.first().getAttribute('data-reading-book'),'letter-kk');
   await filter.selectOption('school');
   await p.locator('[data-reading-library-empty]').waitFor();
   assert.match(await wrap('library-count').innerText(),new RegExp(labels.count+': 0'));
   await click('reset-library');await focus('library-search');
   assert.equal(await filter.inputValue(),'all');
   assert.equal(await field.inputValue(),'');
   assert.equal(await items.count(),3);
   await screenshot('02-search-clear');
   result.localMetadataSearch=true;
  }
  stage.label=token+' exact chapter and saved note';
  await click('open-'+c.book);await wrap('text').waitFor();await saved();
  if(isAfter){
   const prior=(await storage(p)).progress[c.book];
   await openMore();await click('contents');await focus('chapter-query');
   await wrap('chapter-query').fill('9999');
   assert.equal(await p.locator('[data-reading-chapter-destination]').count(),0);
   assert.deepEqual((await storage(p)).progress[c.book],prior,'Search preview must not move the saved pointer');
   await wrap('chapter-query').fill('3');
   const place=p.locator('[data-reading-chapter-destination="2"]');
   assert.equal(await place.count(),1);assert.match(await place.innerText(),c.chapter);
   assert.equal((await place.locator('[data-reading-chapter-label]').textContent()).trim().match(/^\d/u),null);
   assert.match(await place.getAttribute('aria-label'),/^3\. /u);
   await screenshot('03-chapter-finder');
   await choose(place);
   result.chapterSearch=true;
  }else await wrap('chapter').selectOption('2');
  await markChapter();
  const exact=await p.locator('[data-reading-edition]').getAttribute('data-reading-edition');
  assert.match(exact,/^pages-sha256:[0-9a-f]{64}$/);
  await screenshot('04-reading');
  await click('bookmark');await saved();await revealNote();
  await wrap('note').fill(c.note);
  assert.equal((await storage(p)).progress[c.book].notes[2],undefined);
  await click('save-note');await saved();
  const persisted=(await storage(p)).progress[c.book];
  assert.equal(persisted.edition,exact);assert.equal(persisted.index,2);
  assert.deepEqual(persisted.bookmarks,[2]);assert.equal(persisted.notes[2],c.note);
  await screenshot('05-note');
  await p.keyboard.press('Escape');await wrap('note').waitFor({state:'hidden'});await focus('more');
  if(isAfter){
   stage.label=token+' neutral typography and forced colors focus';
   await click('settings');await wrap('paper').selectOption('night');
   const rgb=await wrap('text').evaluate(el=>{
    const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number);
    const l=a=>a.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
     .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    const original=getComputedStyle(el),pair=[l(rgb(original.color)),l(rgb(original.backgroundColor))].sort((a,b)=>b-a);
    return (pair[0]+.05)/(pair[1]+.05);
   });
   assert(rgb>=7,'Night reading contrast '+rgb);result.nightContrast=rgb;
   await p.keyboard.press('Escape');await focus('settings');
   await p.emulateMedia({reducedMotion:'reduce',forcedColors:'active'});
   await openMore();await click('contents');await focus('chapter-query');
   assert((await wrap('chapter-query').evaluate(el=>getComputedStyle(el).outlineStyle))!=='none');
   await p.keyboard.press('Escape');await focus('more');
   await p.emulateMedia({reducedMotion:'reduce',forcedColors:'none'});
  }
  stage.label=token+' shelf and cold reopen';
  await click('library');await wrap('open-'+c.book).waitFor();
  if(isAfter){
   assert.equal(await p.locator('[data-reading-featured] [data-testid="reading-open-'+c.book+'"]').count(),1);
   await click('focus-import');await focus('import');
   const compact={format:'bagyt.reading/1',title:'Оригинальная проба '+c.lang,author:'Гость теста',language:c.lang,
    chapters:[{title:'1. Первая часть',text:'Учебное наблюдение. Ни внешней ссылки, ни настоящих данных.'}]};
   await wrap('import').setInputFiles({name:'reader-room-own.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(compact))});
   await wrap('text').getByText(/Учебное наблюдение/).waitFor();await saved();await click('library');
   await wrap('open-'+c.book).waitFor();
   assert.equal(await p.locator('[data-reading-book^="local-"]').count(),1);
   const art=await p.locator('[data-reading-book^="local-"] .bgr-book-illustration').getAttribute('data-kind');
   assert.equal(art,'personal');result.localImport=true;
  }
  await ctx.close();ctx=undefined;
  const cold=c.lang==='ru'?'kk':'ru';
  await goto(cold);await click('open-'+c.book);await markChapter();
  assert.equal(await p.locator('[data-reading-edition]').getAttribute('data-reading-edition'),exact);
  assert.deepEqual((await storage(p)).progress[c.book],persisted);await revealNote();
  assert.equal(await wrap('note').inputValue(),c.note);await p.keyboard.press('Escape');await focus('more');
  result.coldLocale=cold;
  if(isAfter){
   if(c.width===1440){
    stage.label=token+' explicit deep-entry original text';
    await p.goto(new URL('?lang='+c.lang+'#learn/reading',base).href);
    await p.locator('[data-reading-view] h1[title="Война и мир"]').waitFor();
    await saved();result.directReadingRetained=true;
    result.fullNovelLoaded=await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname.includes('/reading-corpus-')).length);
    assert(result.fullNovelLoaded>0);
    await click('library');
   }else await p.goto(new URL('?lang='+c.lang+'#reading',base).href);
   stage.label=token+' 320px and 200% text-only geometry';
   await wrap('open-'+c.book).and(p.locator(':enabled')).waitFor();
   await p.setViewportSize({width:320,height:800});
   await p.evaluate(()=>{document.documentElement.style.fontSize='200%';});
   const bounds=await inspect();
   result.compactTextScale=bounds;
   assert(bounds.readerWidth<=bounds.visibleWidth+1,'Reader contents overflow '+JSON.stringify(bounds));
   assert.equal(bounds.activeAnimations,0);
   await wrap('library-search').evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
   await p.waitForFunction(()=>{
    const field=document.querySelector('[data-testid=reading-library-search]'), b=field?.getBoundingClientRect();
    return b&&document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===field;
   });
   await screenshot('06-text-only-200');
   stage.label=token+' actual book toolbar at 320px and 200% text';
   await click('open-'+c.book);await markChapter();
   const dock=p.locator('.bgr-dock');
   await dock.evaluate(n=>n.scrollIntoView({block:'start',behavior:'instant'}));
   const controls=()=>dock.evaluate(n=>Object.fromEntries(['settings','more'].map(name=>{
    const b=n.querySelector('[data-testid=reading-'+name+']'),v=b.querySelector('svg');
    const r=b.getBoundingClientRect(),s=v?.getBoundingClientRect();
    return [name,{width:r.width,height:r.height,oneIcon:!!s&&s.width>0&&s.height>0&&s.left>=r.left&&s.right<=r.right&&s.top>=r.top&&s.bottom<=r.bottom,
     label:b.getAttribute('aria-label'),scrollWidth:b.scrollWidth,clientWidth:b.clientWidth}];
   })));
   const verifyToolbar=m=>{
    assert.match(m.settings.label,c.lang==='kk'?/Көрініс/u:/Вид/u);
    assert.match(m.more.label,c.lang==='kk'?/оқу құралдары/u:/инструменты чтения/u);
    for(const control of Object.values(m))assert(control.oneIcon&&control.width>=44&&control.height>=44&&control.height<=64&&control.scrollWidth<=control.clientWidth+1,JSON.stringify(m));
   };
   result.compactToolbar=await controls();verifyToolbar(result.compactToolbar);
   await click('settings');await wrap('paper').waitFor();await p.keyboard.press('Escape');await focus('settings');
   await openMore();await click('contents');await focus('chapter-query');await p.keyboard.press('Escape');await focus('more');
   await screenshot('07-book-toolbar-200');
   await p.emulateMedia({reducedMotion:'reduce',forcedColors:'active'});
   verifyToolbar(await controls());result.compactToolbarForcedColors=true;
   await screenshot('08-book-toolbar-forced');
  }
  return result;
 }catch(error){if(p)await screenshot('failure').catch(()=>{});throw error;}
 finally{if(ctx)await ctx.close();}
}
const write=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify({...report,stage:stage.label},null,2)+'\n');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const owned=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-reading-shelf-'));
 try{
  for(const c of rcases){
   if(process.env.BAGYT_READER_LOCALE&&process.env.BAGYT_READER_LOCALE!==c.lang)continue;
   if(previous){report.baseline.push(await scenario(previous,c,owned,'before'));await write();}
   report.current.push(await scenario(url,c,owned,'after'));await write();
   console.log(c.lang,c.width,'book, locator, note, keyboard focus and cold reopen survived');
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  stage.label='complete';await write();
 }finally{await fs.rm(owned,{recursive:true,force:true});}
})().catch(async e=>{await write();console.error(stage.label,e);process.exitCode=1;});
