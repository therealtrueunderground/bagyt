// Faults below are synthetic changes to previously created test-owned book
// bodies, not a replacement of the user library or any real book file.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/reading-edition-browser');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const shelfKey='bagyt.reading.v1.shelf',body=id=>'bagyt.reading.v1.body.'+id,outside=[],errors=[];
const address=(p,lang)=>p.goto(new URL('?lang='+lang+'#reading',web).href);
const id=(p,s)=>p.getByTestId('reading-'+s),key=(p,s)=>id(p,s).press('Enter');
const library=p=>id(p,'import').waitFor();
const state=p=>p.locator('[data-testid=reading-root][data-reading-save=saved]').waitFor();
const text=p=>id(p,'text');
const edition=p=>p.locator('[data-reading-edition]').getAttribute('data-reading-edition');
const gate=(p,reason)=>p.locator('[data-reading-edition-gate='+reason+']');
const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
async function open(dir,locale,width){
 const c=await chromium.launchPersistentContext(dir,{locale,viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',
  acceptDownloads:true,args:['--disable-dev-shm-usage','--disable-background-networking']});
 c.setDefaultTimeout(14500);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
  outside.push(u.origin);return r.abort();});
 return c;
}
async function record(p,key,op='get',value=null,init=false){
 assert(key===shelfKey||key.startsWith('bagyt.reading.v1.body.local-'));
 return p.evaluate(({key,op,value,init})=>new Promise((resolve,reject)=>{
  const request=indexedDB.open('bagyt-learning-records-v1');
  request.onupgradeneeded=()=>{if(init)request.result.createObjectStore('records');else request.transaction.abort();};
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
   const db=request.result,tx=db.transaction('records',op==='get'?'readonly':'readwrite'),s=tx.objectStore('records');
   const x=op==='get'?s.get(key):op==='delete'?s.delete(key):s.put(value,key);
   tx.oncomplete=()=>{db.close();resolve(x.result??null);};tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }),{key,op,value,init});
}
const inventory=async p=>JSON.parse(await record(p,shelfKey));
const expectedId=/^local-[a-z0-9-]+$/;
const mock=(stem)=>({format:'bagyt.reading/1',title:'Синтетическая книга без внешних данных',author:'Автор примера',language:'ru',
 chapters:['Первый вход','Вторая глава','Третья глава','Финальная глава'].map((title,i)=>({title,text:stem+' '+(i+1)+' · Нейтральный материал проверки.'}))});
async function addBook(p,book,marker){
 await id(p,'import').setInputFiles({name:'same-filename.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(book))});
 await text(p).getByText(marker,{exact:false}).waitFor();await state(p);
 const chosen=(await inventory(p)).imports[0]?.id;
 assert(expectedId.test(chosen));
 return chosen;
}
async function notes(p){
 if(!await id(p,'note').isVisible()){await key(p,'more');await key(p,'notes');await id(p,'note').waitFor();}
}
async function progressCopy(p){
 await id(p,'copy-progress').first().press('Enter');const dialog=p.locator('dialog.project-transfer[open]');
 await dialog.waitFor();const result=JSON.parse(await dialog.locator('[data-transfer-json]').inputValue());
 await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'reading-copy-progress');
 return result;
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const owner=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-reader-editions-'));
 const old=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-reader-old-'));
 let c,p;
 try{
  c=await open(owner,'ru',1440);p=await c.newPage();const browser=c.browser()?.version();
  await address(p,'ru');await library(p);
  const first=await addBook(p,mock('ОРИГИНАЛ'), 'ОРИГИНАЛ 1');
  const firstEdition=await edition(p);assert(/^pages-sha256:[a-f0-9]{64}$/.test(firstEdition));
  await id(p,'chapter').selectOption('2');await text(p).getByText('ОРИГИНАЛ 3',{exact:false}).waitFor();await state(p);
  await key(p,'bookmark');await notes(p);
  await id(p,'note').fill('Отдельная синтетическая заметка к исходной третьей странице.');
  await key(p,'save-note');await state(p);
  const aProgress=(await inventory(p)).progress[first];assert.equal(aProgress.index,2);
  assert.deepEqual(aProgress.bookmarks,[2]);assert.equal(aProgress.edition,firstEdition);assert(aProgress.notes[2]);
  await p.keyboard.press('Escape');await key(p,'library');await library(p);
  const second=await addBook(p,mock('ИЗМЕНЁННЫЙ ТЕКСТ'),'ИЗМЕНЁННЫЙ ТЕКСТ 1');
  const secondEdition=await edition(p);
  assert.notEqual(second,first);assert.notEqual(firstEdition,secondEdition);
  await id(p,'chapter').selectOption('1');await text(p).getByText('ИЗМЕНЁННЫЙ ТЕКСТ 2',{exact:false}).waitFor();await state(p);
  const bProgress=(await inventory(p)).progress[second];assert.equal(bProgress.index,1);
  assert.deepEqual(bProgress.notes,{});assert.deepEqual((await inventory(p)).progress[first],aProgress);
  const shelfBefore=await inventory(p),bodyA=await record(p,body(first)),bodyB=await record(p,body(second));
  await c.close();c=null;

  c=await open(owner,'kk',390);p=await c.newPage();await address(p,'kk');await library(p);
  await record(p,body(first),'put',bodyB);
  const beforeCheck=(await record(p,shelfKey));
  await key(p,'open-'+first);await gate(p,'changed').waitFor();
  assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-reading-edition-gate')),'changed');
  assert.equal(await text(p).count(),0);assert.equal(await id(p,'note').count(),0);
  assert.equal(await record(p,shelfKey),beforeCheck);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await shot(p,'01-changed-edition-kk');
  const backup=await progressCopy(p);
  assert.deepEqual(backup.saved.progress[first],aProgress);
  assert(!JSON.stringify(backup).includes('ОРИГИНАЛ 3')&&!JSON.stringify(backup).includes('ИЗМЕНЁННЫЙ ТЕКСТ 1'));
  await p.locator('[data-reading-new-edition-copy]').press('Enter');
  await text(p).getByText('ИЗМЕНЁННЫЙ ТЕКСТ 1',{exact:false}).waitFor();await state(p);
  assert.equal(await edition(p),secondEdition);assert.equal(await id(p,'bookmark').getAttribute('aria-pressed'),'false');
  const separate=(await inventory(p)).imports[0].id;assert(![first,second].includes(separate));
  assert.deepEqual((await inventory(p)).progress[separate].notes,{});
  assert.deepEqual((await inventory(p)).progress[first],aProgress);
  assert.deepEqual((await inventory(p)).progress[second],bProgress);
  await key(p,'library');await library(p);
  await record(p,body(first),'delete');
  const removedBefore=await record(p,shelfKey);
  await key(p,'open-'+first);await id(p,'notice').getByText('Дәл осы басылым табылмады',{exact:false}).waitFor();
  assert.equal(await text(p).count(),0);assert.equal(await record(p,shelfKey),removedBefore);
  await shot(p,'02-removed-edition-kk');
  // Restore the original synthetic file bytes, then verify a real new process.
  await record(p,body(first),'put',bodyA);await c.close();c=null;

  c=await open(owner,'kk',390);p=await c.newPage();await address(p,'kk');await library(p);
  await key(p,'open-'+first);await text(p).getByText('ОРИГИНАЛ 3',{exact:false}).waitFor();await state(p);
  assert.equal(await edition(p),firstEdition);assert.equal(await id(p,'bookmark').getAttribute('aria-pressed'),'true');
  await notes(p);assert.equal(await id(p,'note').inputValue(),aProgress.notes[2]);
  assert.deepEqual((await inventory(p)).progress[first],aProgress);assert.deepEqual((await inventory(p)).progress[second],bProgress);
  await shot(p,'03-exact-page-cold-kk');await c.close();c=null;

  // Create an isolated schema-1 shelf exactly as the older client wrote it.
  c=await open(old,'ru',1440);p=await c.newPage();
  await p.goto(new URL('/workspaces/ru-atlas.png',web).href);
  const legacy=structuredClone(shelfBefore),legacyNote=legacy.progress[first];delete legacyNote.edition;
  legacy.imports=legacy.imports.filter(book=>book.id===first);legacy.recent=first;legacy.progress={[first]:legacyNote};
  await record(p,body(first),'put',bodyA,true);await record(p,shelfKey,'put',JSON.stringify(legacy));
  await address(p,'ru');await library(p);await key(p,'open-'+first);await gate(p,'legacy').waitFor();
  assert.equal(await text(p).count(),0);assert.deepEqual(await inventory(p),legacy);
  await shot(p,'04-legacy-needs-confirmation');
  await record(p,body(first),'put',bodyB);
  await p.locator('[data-reading-confirm-edition]').press('Enter');
  await id(p,'notice').getByText('Текст или отметки изменились',{exact:false}).waitFor();
  await gate(p,'changed').waitFor();assert.equal(await p.locator('[data-reading-confirm-edition]').count(),0);
  assert.deepEqual(await inventory(p),legacy);
  await record(p,body(first),'put',bodyA);
  await p.locator('[data-reading-cancel-edition]').press('Enter');
  await key(p,'open-'+first);await gate(p,'legacy').waitFor();
  await p.locator('[data-reading-confirm-edition]').press('Enter');
  await text(p).getByText('ОРИГИНАЛ 3',{exact:false}).waitFor();await state(p);
  assert.equal(await edition(p),firstEdition);assert.deepEqual((await inventory(p)).progress[first],aProgress);
  await c.close();c=null;

  c=await open(old,'kk',390);p=await c.newPage();await address(p,'kk');await library(p);
  await key(p,'open-'+first);await text(p).getByText('ОРИГИНАЛ 3',{exact:false}).waitFor();assert.equal(await edition(p),firstEdition);
  await notes(p);assert.equal(await id(p,'note').inputValue(),aProgress.notes[2]);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:web.href,browser,
   matchedEdition:{zeroBasedPage:aProgress.index,otherEditionPage:bProgress.index,bookmark:true,ownNote:true,coldProcessKk390:true},
   changedContentSameId:{differentFingerprint:true,noOldNotesShown:true,exportRetainsOldNoteWithoutBody:true,
    explicitSeparateCopyStartsFresh:true,originalProgressUnchanged:true},
   removedEdition:{noOtherBookSubstituted:true,priorProgressUnchanged:true,exactTextReappearanceRestoresOldPage:true},
   legacy:{requiresExplicitBinding:true,changedBetweenPreviewAndConfirmationRejected:true,successfulBindingPreservesPageAndNote:true,coldAgain:true},
   externalRequests:0},null,2)+'\n');
 }catch(e){if(p)await shot(p,'failure').catch(()=>{});throw e;}
 finally{if(c)await c.close();await fs.rm(owner,{recursive:true,force:true});await fs.rm(old,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
