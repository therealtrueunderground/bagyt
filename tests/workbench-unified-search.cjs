// Synthetic works and an origin-local search. No actual user or family profile is used.
const studioMenu=require('./studio-menu.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/workbench-unified-search');
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const old='Северная проба 197 прежняя',title='Северная проба 197 действующая',component='Опора синтетическая 462';
(async()=>{
 await fs.mkdir(out,{recursive:true});const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const outside=[],errors=[];
 async function profile(lang,width){
  const c=await b.newContext({viewport:{width,height:900},locale:lang,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>{const target=new URL(r.request().url());if(target.origin===u.origin||target.protocol==='blob:')return r.continue();outside.push(target.origin);return r.abort();});
  return c;
 }
 async function page(ctx,lang,fragment='studio'){
  const p=await ctx.newPage();p.setDefaultTimeout(12500);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(new URL('?lang='+lang+'#'+fragment,u).href);return p;
 }
 const A=await profile('ru',1440), B=await profile('kk',390);
 const a=await page(A,'ru'),q=s=>a.locator(s),other=await page(B,'kk','home'),foreign=s=>other.locator(s);
 const d=p=>p.locator('dialog.v1-search[open]'),rows=p=>d(p).locator('[data-match]');
 const one=(p,group,text)=>d(p).locator('[data-match-group='+group+']').filter({hasText:text});
 const slot=p=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
 const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const no=async(p,lang='ru')=>{
  await d(p).getByRole('status').filter({hasText:lang==='ru'?'Ничего не нашлось.':'Ештеңе табылмады.'}).waitFor();assert.equal(await rows(p).count(),0);
 };
 async function open(p,scope){
  if(!await d(p).isVisible())await p.keyboard.press('Control+k');await d(p).waitFor();
  await d(p).locator('[data-search-scope='+scope+']').click();
  await d(p).locator('[data-search-scope='+scope+'][aria-pressed=true]').waitFor();
 }
 const search=async(p,scope,term)=>{await open(p,scope);await d(p).getByRole('searchbox').fill(term);};
 async function rename(name){
  await studioMenu(a,'projectSettings');const f=q('.sp-dialog[open]');await f.locator('input').fill(name);await f.locator('button[type=submit]').click();
  await f.waitFor({state:'hidden'});await q('[data-sp-studio] h1').getByText(name,{exact:true}).waitFor();
 }
 async function initialSave(){await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor();}
 const close=async p=>{await p.keyboard.press('Escape');await d(p).waitFor({state:'hidden'});};
 let results;
 try{
  await q('[data-hub-action=engineering-empty]').click();await q('[data-sp-studio]').waitFor();
  await q('[data-sp-panel=library]').click();await q('[data-sp-insert=support]').click();
  await initialSave();await rename(old);await rename(title);await initialSave();const work=await slot(a);assert(work);
  await q('[data-sp-prefab]').click();const def=q('.sp-dialog[open]');await def.locator('input').fill(component);
  await def.locator('textarea').fill('Изолированный нейтральный компонент для теста поиска.');await def.locator('button[type=submit]').click();await def.waitFor({state:'hidden'});
  const ownedID=await q('[data-sp-component]').getAttribute('data-sp-component');assert(ownedID);
  await studioMenu(a,'open');await q('[data-project-slot="'+work+'"]').waitFor();
  await q('[data-history="'+work+'"]').click();await q('[data-copy-version]').filter({hasText:old}).waitFor();
  await search(a,'own','');assert.equal(await rows(a).count(),0);assert(!await d(a).getByText(title).isVisible());
  await search(a,'own','прежняя');await no(a);
  await search(a,'own','действующая');await one(a,'own',title).waitFor();assert.equal(await rows(a).count(),1);
  await one(a,'own',title).press('Enter');await d(a).waitFor({state:'hidden'});assert.equal(await slot(a),work);
  await q('[data-sp-studio]').waitFor();
  await search(other,'own','Северная проба 197');await no(other,'kk');assert.equal(await slot(other),null);await close(other);
  await search(other,'parts',component);await no(other,'kk');await close(other);
  await studioMenu(a,'open');await q('[data-project-slot="'+work+'"]').waitFor();
  await search(a,'parts',component);await one(a,'parts',component).press('Enter');
  await d(a).locator('[data-search-part-preview] [data-sp-preview=geometry]').waitFor();
  await d(a).getByText(/Изолированный нейтральный компонент/).waitFor();
  await shot(a,'01-owner-verified-component');await close(a);
  await search(other,'parts','Тірек');await one(other,'parts','Тірек').press('Enter');
  await d(other).locator('[data-search-part-preview] [data-sp-preview=geometry]').waitFor();
  assert(await d(other).evaluate(el=>el.scrollWidth<=el.clientWidth));assert.equal(await slot(other),null);
  await shot(other,'02-public-component-mobile-viewport');await close(other);
  await search(other,'materials','Конгресс кітапханасы');await one(other,'materials','Конгресс кітапханасы').press('Enter');
  await other.waitForURL(address=>address.hash==='#knowledge/source-trace');await foreign('h1').first().waitFor();
  await search(other,'knowledge','Контраст и визуальный порядок');
  await one(other,'knowledge','Контраст және назар кезегі').press('Enter');
  await other.waitForURL(address=>address.hash==='#knowledge/contrast-concept');
  await foreign('h1').getByText('Контраст және назар кезегі',{exact:true}).waitFor();
  await search(other,'knowledge','Көлеңке неге үлкейеді?');await one(other,'atlas','Көлеңке неге үлкейеді?').press('Enter');
  await other.waitForURL(address=>address.searchParams.get('topic')==='phenomenon:light');
  await foreign('[data-atlas-node="phenomenon:light"]').waitFor();
  await search(other,'roles','Конгресс кітапханасы');await no(other,'kk');
  await search(other,'roles','Мұражай экспозициясының редакторы');
  await one(other,'roles','Мұражай экспозициясының редакторы').press('Enter');
  await other.waitForURL(address=>address.hash==='#knowledge/museum-role');
  await foreign('h1').getByText('Мұражай экспозициясының редакторы',{exact:true}).waitFor();
  await search(other,'materials','Неліктен қашықтық артқанда жарық ағыны азаяды?');
  await one(other,'materials','Неліктен қашықтық артқанда жарық ағыны азаяды?').press('Enter');
  await other.waitForURL(address=>address.hash==='#learn/stellar-distance');
  await foreign('h1').getByText('Неліктен қашықтық артқанда жарық ағыны азаяды?',{exact:true}).waitFor();
  await search(other,'tools','Математика және деректер');await one(other,'tools','Математика және деректер').press('Enter');
  await other.waitForURL(address=>address.hash==='#studio/intelligence/data');assert.equal(await slot(other),null);
  // The old list is valid only in the first tab. A later trash event in the
  // same profile cannot turn that old hint into authority to open the work.
  await q('[data-project-slot="'+work+'"]').waitFor();
  await search(a,'own','действующая');await one(a,'own',title).waitFor();
  const sameProfile=await page(A,'ru','projects');const secondary=s=>sameProfile.locator(s);
  await secondary('[data-trash-project="'+work+'"]').click();await secondary('[data-trash-confirm]').press('Enter');
  await secondary('[data-project-slot="'+work+'"]').waitFor({state:'hidden'});
  const stale=one(a,'own',title);if(await stale.count())await stale.press('Enter');
  await d(a).waitFor();await d(a).locator('[data-match-group=own]').waitFor({state:'hidden'});
  await close(a);await search(a,'own','Северная проба 197');await no(a);
  await shot(a,'03-trash-is-not-indexed');await close(a);
  await secondary('[data-local-trash] summary').press('Enter');
  await secondary('[data-restore-project="'+work+'"]').press('Enter');await secondary('[data-project-slot="'+work+'"]').waitFor();
  await search(a,'own','действующая');await one(a,'own',title).waitFor();await close(a);
  await a.goto(new URL('?lang=ru#family',u).href);await q('[data-family-viewer]').waitFor();await a.keyboard.press('Control+k');assert.equal(await d(a).count(),0);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  results={build:u.href,browser:b.version(),syntheticProfiles:2,portfolio:{blankNoTitles:true,currentTitleOnly:true,
   historicalTitleExistedButUnindexed:true,noForeignWorkOrComponent:true,crossTabTrashDoesNotOpen:true,restoredWorkReturns:true,familyHasNoPrivateSearch:true},
   public:{attributedSourceOpensLocalKnowledge:true,toolDestinationVerified:true,stockPassportResponsive390:true,
    localizedConceptOpened:true,atlasPhenomenonOpened:true,professionOpened:true,courseLessonOpened:true,unrelatedRoleFilterEmpty:true},
   localComponent:{sourceUsesCurrentDefinition:true,realGeometryPreview:true,displayDoesNotCreateWork:true}};
 }catch(e){
  for(const p of [a,other]) console.error(await p.evaluate(()=>({url:location.href,lang:document.documentElement.lang,
   visible:document.querySelector('dialog[open]')?.innerText,query:document.querySelector('dialog[open] input')?.value,
   scope:document.querySelector('dialog[open] [data-search-scope][aria-pressed=true]')?.dataset.searchScope})).catch(()=>null));
  console.error({outside,errors});throw e;
 }finally{await A.close();await B.close();await b.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(results,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
