// Verifies what the product displays, independent of external service uptime.
// The imported book and all browser profiles are this test's own.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {gzipSync}=require('node:zlib');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/reading-publication-browser');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const id=(p,s)=>p.getByTestId('reading-'+s),key=(p,s)=>id(p,s).press('Enter');
const openShelf=p=>id(p,'import').waitFor();
const address=(p,lang)=>p.goto(new URL('?lang='+lang+'#reading',web).href);
const shelf=p=>p.locator('.bgr-library');
const rights=p=>id(p,'edition-details');
const done=p=>p.locator('[data-testid=reading-root][data-reading-save=saved]').waitFor();
const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const outside=[],errors=[],checks=[],sourceFailure=[],replacedSource=[];
const controls={
 ru:{details:'Издание и права',original:'в общественном достоянии в Казахстане',license:'CC BY-SA 4.0',
  complete:'Полный текст',excerpt:'Учебный отрывок',fullLink:'Полное издание в Викитеке',unverified:'права не проверены',letter:'Оригинальный рассказ BAĞYT'},
 kk:{details:'Басылым мен құқықтар',original:'Қазақстанда қоғамдық игілікке жатады',license:'CC BY-SA 4.0',
  complete:'Толық мәтін',excerpt:'Оқу үзіндісі',fullLink:'Викитекадағы толық басылым',unverified:'құқықтары тексерілмеген',letter:'BAĞYT-тың түпнұсқа әңгімесі'}
};
async function setup(dir,locale,width,sourceMode=null){
 const c=await chromium.launchPersistentContext(dir,{locale,viewport:{width,height:900},reducedMotion:'reduce',
  serviceWorkers:'block',args:['--disable-dev-shm-usage','--disable-background-networking']});
 c.setDefaultTimeout(14000);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{const u=new URL(r.request().url());
  if(sourceMode&&u.origin===web.origin&&/reading-corpus-5-[\w-]+\.js$/.test(u.pathname)){
   if(sourceMode==='missing'){sourceFailure.push(u.pathname);return r.abort('failed');}
   if(sourceMode==='changed'){
    replacedSource.push(u.pathname);
    const fixture=Array.from({length:28},(_,i)=>({title:'Эпилог из другой редакции '+(1+i),text:'Нейтральный текст тестового издания, не совпадающий со сверенным источником. '.repeat(4)}));
    const base64=gzipSync(JSON.stringify(fixture)).toString('base64');
    return r.fulfill({status:200,contentType:'text/javascript; charset=utf-8',body:'export default '+JSON.stringify(base64)+';'});
   }
  }
  if(u.origin===web.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
  outside.push(u.origin);return r.abort();});
 return c;
}
async function raw(p){
 return p.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('bagyt-learning-records-v1');
  req.onupgradeneeded=()=>req.transaction.abort();req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('records'),get=tx.objectStore('records').get('bagyt.reading.v1.shelf');
   tx.oncomplete=()=>{db.close();resolve(get.result??null);};tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }));
}
async function panel(p){
 const more=id(p,'more');if(await more.getAttribute('aria-expanded')!=='true')await key(p,'more');
 await key(p,'source');await rights(p).waitFor();
}
async function openDetails(p,bookId){
 const section=shelf(p).locator('[data-reading-book-source="'+bookId+'"]');
 await section.locator('summary').press('Enter');assert.equal(await section.getAttribute('open'),'');
 return section;
}
async function links(loc){
 return loc.locator('a[href]').evaluateAll(nodes=>nodes.map(n=>({url:n.href,rel:n.rel,target:n.target,caption:n.textContent?.trim()})));
}
const wikidomain='ru.wikisource.org';
const volumePins=['5138219','5138221','5138220','5138218','5138217'];
async function verifiedEdition(loc,lang,excerpt=false){
 const t=controls[lang];
 await loc.getByText(t.original,{exact:false}).waitFor();
 const text=await loc.innerText();assert.match(text,/9–12/);
 assert(text.includes(excerpt?t.excerpt:t.complete));
 const result=await links(loc);
 assert(result.some(x=>x.url.startsWith('https://creativecommons.org/licenses/by-sa/4.0/')&&x.rel.includes('license')));
 assert(result.some(x=>x.url.includes(lang==='ru'?'www.gov.kz/':'zan.gov.kz/')));
 assert(result.some(x=>x.url.startsWith('https://tolstoymuseum.ru/')));
 assert(result.every(x=>x.target==='_blank'&&x.rel.includes('noreferrer')));
 const wiki=result.filter(x=>new URL(x.url).hostname===wikidomain);
 assert.deepEqual(wiki.map(x=>new URL(x.url).searchParams.get('oldid')).filter(Boolean),excerpt?volumePins.slice(0,1):volumePins);
 if(excerpt)assert.equal(wiki.find(x=>!new URL(x.url).searchParams.has('oldid'))?.caption,t.fullLink);
 return result.map(x=>x.url);
}
async function readLocalRights(p,lang){
 const t=controls[lang];
 const header=p.locator('.bgr-title [data-reading-publication-label]');
 await header.getByText(t.unverified,{exact:false}).waitFor();
 assert.equal(await header.getAttribute('data-reading-publication-label'),'unknown');
 const before=await raw(p);await panel(p);
 const local=rights(p).locator('[data-reading-publication=local]');await local.waitFor();
 const body=await local.innerText();
 assert(body.includes(t.unverified));assert(!body.includes(t.license)&&!body.includes(t.complete));
 assert.equal(await local.locator('a').count(),0);assert.equal(await raw(p),before);
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const owner=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-publications-')),
  missing=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-publication-failed-'));
 let c,p;
 try{
  c=await setup(owner,'ru',1440);p=await c.newPage();const browser=c.browser()?.version();
  await address(p,'ru');await openShelf(p);
  const full=await openDetails(p,'tolstoy');const fullLinks=await verifiedEdition(full,'ru');
  await shot(p,'01-full-source-law-and-license-ru');
  const letter=await openDetails(p,'letter-ru');
  assert((await letter.innerText()).includes(controls.ru.letter));
  assert.equal((await links(letter)).length,0);
  assert.match(await letter.innerText(),/лицензия для переиздания не заявлена/);

  await key(p,'open-scene');await id(p,'text').getByText(/Князь Василий говорил/).waitFor();await done(p);
  const header=p.locator('.bgr-title [data-reading-publication-label]');
  assert.equal((await header.innerText()).trim(),controls.ru.excerpt);
  assert.equal(await p.locator('.bgr-reader progress').getAttribute('max'),'1');
  assert.equal(await id(p,'next').count(),0);
  const beforeExcerptRights=await raw(p);await panel(p);
  const excerptLinks=await verifiedEdition(rights(p),'ru',true);
  assert.equal(await raw(p),beforeExcerptRights);
  await shot(p,'02-excerpt-attribution-ru');
  await rights(p).getByRole('button',{name:'К тексту',exact:true}).press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'reading-more');
  await p.getByRole('button',{name:'К роману',exact:true}).press('Enter');
  await id(p,'text').getByText(/Eh bien, mon prince/).first().waitFor();await done(p);
  assert.equal((await header.innerText()).trim(),controls.ru.complete);
  assert.equal(await id(p,'chapter').locator('option').count(),360);
  const edition=await p.locator('[data-reading-edition]').getAttribute('data-reading-edition');
  assert(/^pages-sha256:[a-f0-9]{64}$/.test(edition));
  await key(p,'bookmark');await done(p);
  const original=JSON.parse(await raw(p)).progress.tolstoy;
  assert.equal(original.edition,edition);assert.deepEqual(original.bookmarks,[0]);

  await key(p,'library');await openShelf(p);
  const own={format:'bagyt.reading/1',id:'tolstoy',title:'Война и мир',author:'Лев Николаевич Толстой',language:'ru',
   licence:'CC BY-SA 4.0',source:'https://example.invalid/fake-authority',chapters:[{title:'Собственная глава',text:'Полностью синтетический локальный пример без внешнего источника.'}]};
  await id(p,'import').setInputFiles({name:'different-local-edition.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(own))});
  await id(p,'text').getByText(own.chapters[0].text,{exact:true}).waitFor();await done(p);
  const readingShelf=JSON.parse(await raw(p)),imported=readingShelf.imports[0].id;
  assert(/^local-[a-z0-9-]+$/.test(imported));
  assert.deepEqual(readingShelf.progress.tolstoy,original);
  assert.notEqual(readingShelf.progress[imported].edition,edition);
  await readLocalRights(p,'ru');await shot(p,'03-same-title-not-verified-ru');
  checks.push({fullLinks,excerptLinks,completeChapters:360,excerptPages:1,localIdSeparate:true,rightsViewReadOnly:true});

  await c.close();c=null;
  c=await setup(owner,'kk',320);p=await c.newPage();await address(p,'kk');await openShelf(p);
  const kkFull=await openDetails(p,'tolstoy');await verifiedEdition(kkFull,'kk');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await shot(p,'04-jurisdiction-kk-320');
  const kkLetter=await openDetails(p,'letter-kk');assert((await kkLetter.innerText()).includes(controls.kk.letter));
  assert.equal((await links(kkLetter)).length,0);
  const localCatalogue=await openDetails(p,imported);
  assert((await localCatalogue.innerText()).includes(controls.kk.unverified));
  assert.equal((await links(localCatalogue)).length,0);
  await key(p,'open-'+imported);await id(p,'text').getByText(own.chapters[0].text,{exact:true}).waitFor();await done(p);
  await readLocalRights(p,'kk');assert.deepEqual(JSON.parse(await raw(p)).progress.tolstoy,original);
  await shot(p,'05-local-edition-cold-kk-320');
  checks.push({coldKk:320,localOriginalUnchanged:true,noRightsBorrowing:true,letters:'original, no public republishing licence claimed'});
  await c.close();c=null;

  // The same ID with different actual text must not borrow the old passport or bookmark.
  c=await setup(owner,'ru',1440,'changed');p=await c.newPage();await address(p,'ru');await openShelf(p);
  const beforeChanged=await raw(p);
  await key(p,'open-tolstoy');await id(p,'notice').getByText('Встроенный текст не совпал с заявленным изданием',{exact:false}).waitFor();
  assert(replacedSource.length>0);assert.equal(await id(p,'text').count(),0);assert.equal(await raw(p),beforeChanged);
  checks.push({exactSameIdChangedBodyRefused:true,savedAnnotationsUnchanged:true});
  await shot(p,'06-underlying-edition-mismatch-ru');
  await c.close();c=null;

  // A missing real corpus chunk must not produce a false full reader.
  c=await setup(missing,'kk',390,'missing');p=await c.newPage();await address(p,'kk');await openShelf(p);
  await key(p,'open-tolstoy');await id(p,'notice').getByText('Кірістірілген томдар ашылмады',{exact:false}).waitFor();
  assert.equal(await id(p,'text').count(),0);
  assert(sourceFailure.some(url=>url.includes('reading-corpus-5-')));
  const available=await openDetails(p,'tolstoy');await verifiedEdition(available,'kk');
  await key(p,'open-scene');await id(p,'text').getByText(/Князь Василий говорил/).waitFor();await done(p);
  assert.equal(await p.locator('.bgr-reader progress').getAttribute('max'),'1');
  await panel(p);await verifiedEdition(rights(p),'kk',true);
  await shot(p,'07-failed-full-source-excerpt-kk-390');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  checks.push({missingBundledChunk:sourceFailure,fullReaderNotSubstituted:true,explicitExcerptAndVerifiedUrl:true});
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  const result={outcome:'PASS WEB',url:web.href,browser,checks,outsideRequests:outside,
   limits:['no claim for any other publication or jurisdiction','external links verified in UI and official public sources, not an uptime guarantee',
    'local press on internal full route; no actual external navigation from user profile']};
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
  console.log('PASS READ-01.05 Web',JSON.stringify(checks));
 }catch(e){
  if(p)await shot(p,'failure').catch(()=>{});
  await fs.writeFile(path.join(out,'result.failure.json'),JSON.stringify({checks,error:String(e.stack??e)},null,2)+'\n');
  throw e;
 }finally{await c?.close();for(const dir of [owner,missing])await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
