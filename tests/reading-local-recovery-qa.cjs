const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const fillActualTmpfs=require('./chromium-private-fill-a10.cjs');
const u=new URL(process.env.BAGYT_URL);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/reading-local-recovery-qa');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const shelf='bagyt.reading.v1.shelf', receipt='bagyt.reading.receipt.v1', body=id=>'bagyt.reading.v1.body.'+id;
const initial='Первоначальная собственная заметка 020';
const draft='Локальный черновик после отказа 021. '.repeat(98);
assert(draft.length<=4000);

async function record(p,key,value,make=false){
 return p.evaluate(({key,value,make})=>new Promise((resolve,reject)=>{
  const r=indexedDB.open('bagyt-learning-records-v1');
  r.onupgradeneeded=()=>{if(make)r.result.createObjectStore('records');else r.transaction.abort()};r.onerror=()=>reject(r.error);
  r.onsuccess=()=>{
   const db=r.result,tx=db.transaction('records',value===undefined?'readonly':'readwrite'),s=tx.objectStore('records');
   const result=value===undefined?s.get(key):s.put(value,key);
   tx.oncomplete=()=>{db.close();resolve({value:result.result});};
   tx.onabort=()=>{db.close();resolve({error:tx.error?.name??'aborted'});};
  };
 }),{key,value,make});
}
async function open(dir,lang,width){
 const c=await chromium.launchPersistentContext(dir,{viewport:{width,height:900},locale:lang,
  acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage','--disable-background-networking','--disk-cache-size=1048576']});
 const outside=[],errors=[],p=c.pages()[0]??await c.newPage();p.setDefaultTimeout(13000);
 // A runtime download starts from a synthetic document's blob, not the network.
 await c.route('**/*',r=>{
  const origin=new URL(r.request().url()).origin;if(origin===u.origin)return r.continue();outside.push(origin);return r.abort();
 });
 p.on('pageerror',e=>errors.push(e.message));
 await c.addInitScript(()=>{
  const put=IDBObjectStore.prototype.put;
  globalThis.bagytTestReadingWriteErrors=[];globalThis.bagytTestReadingWrites=0;
  IDBObjectStore.prototype.put=function(...args){
   const request=put.apply(this,args);
   if(this.name==='records'&&args[1]==='bagyt.reading.v1.shelf'){
    globalThis.bagytTestReadingWrites++;
    request.addEventListener('error',()=>globalThis.bagytTestReadingWriteErrors.push(request.error?.name));
    request.transaction.addEventListener('abort',()=>globalThis.bagytTestReadingWriteErrors.push(request.transaction.error?.name));
   }
   return request;
  };
 });
 const by=id=>p.getByTestId('reading-'+id),q=s=>p.locator(s);
 const go=()=>p.goto(new URL('?lang='+lang+'#learn/reading',u).href);
 const ready=()=>by('text').waitFor();
 const notePanel=async()=>{
  if(await by('note').isVisible())return;
  await by('more').press('Enter');await by('notes').press('Enter');await by('note').waitFor();
 };
 const saveState=(state='saved')=>q('[data-testid=reading-root][data-reading-save='+state+']').waitFor();
 const note=async(text)=>{await notePanel();await by('note').fill(text);await by('save-note').press('Enter');};
 const readShelf=async()=>JSON.parse((await record(p,shelf)).value);
 const shot=n=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
 async function exportProgress(name){
  const preview=q('dialog.project-transfer[open]');
  await by('copy-progress').first().press('Enter');await preview.waitFor();
  const plain=await preview.locator('[data-transfer-json]').inputValue();
  assert(plain.length>20);
  const [download]=await Promise.all([p.waitForEvent('download'),
   preview.getByRole('button',{name:lang==='ru'?'Скачать файл':'Файлды жүктеу',exact:true}).press('Enter')]);
  const target=path.join(out,name+'.json');await download.saveAs(target);
  assert.equal(await fs.readFile(target,'utf8'),plain);
  await p.keyboard.press('Escape');await preview.waitFor({state:'detached'});
  return JSON.parse(plain);
 }
 async function close(){assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);await c.close();}
 return {c,p,by,q,go,ready,notePanel,saveState,note,readShelf,shot,exportProgress,close};
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const profile=process.env.BAGYT_READER_PRIVATE_PROFILE;
 assert(profile&&profile.startsWith(path.resolve('.cache')+path.sep)&&profile.endsWith('/profile'));
 assert.equal(await fs.realpath(profile),profile);
 let qa=await open(profile,'ru',1440), quota,result,revision,duplicate,race,edition;
 try{
  await qa.go();await qa.ready();await qa.saveState();
  await qa.by('next').press('Enter');await qa.saveState();
  await qa.by('bookmark').press('Enter');await qa.saveState();
  await qa.note(initial);await qa.saveState();
  const before=await qa.readShelf(),index=before.progress.tolstoy.index;edition=before.progress.tolstoy.edition;
  assert.deepEqual(before.progress.tolstoy.bookmarks,[index]);assert.equal(before.progress.tolstoy.notes[index],initial);
  await qa.close();qa=await open(profile,'ru',1440);
  const control=await qa.p.goto(new URL('/workspaces/ru-atlas.png',u).href);
  assert.equal(control.status(),200);
  assert.equal(await qa.p.evaluate(()=>location.origin),u.origin);
  assert.deepEqual(await qa.readShelf(),before,'Controlled browser restart on the same tmpfs must work before the fault');
  await qa.go();await qa.ready();await qa.notePanel();
  assert.equal(await qa.by('note').inputValue(),initial);await qa.saveState();
  await fs.writeFile(path.join(out,'control.json'),JSON.stringify({beforeFaultColdRestart:true,index},null,2));
  // The old CDP approach reported a quota of 1 but still committed a
  // real IndexedDB write on this Chromium. Use physical ENOSPC instead, in
  // the verified private 64 MiB mount used only by this synthetic browser.
  const fill=await fillActualTmpfs(profile);
  try{
   await qa.note(draft);await qa.saveState('warning');
   const errors=await qa.p.evaluate(()=>bagytTestReadingWriteErrors.filter(Boolean));
   assert(errors.length>0);
   assert.equal(await qa.by('note').inputValue(),draft);
   await qa.shot('01-real-capacity-warning');
   await qa.c.setOffline(true);
   const recovery=await qa.exportProgress('02-capacity-reading-copy');
   await qa.c.setOffline(false);
   assert.equal(recovery.format,'bagyt.reading-progress/1');
   assert.equal(recovery.saved.progress.tolstoy.notes[index],initial);
   assert.equal(recovery.working.progress.tolstoy.notes[index],draft.trim());
   assert.equal(recovery.draft.text,draft);
   assert.deepEqual(recovery.saved.progress.tolstoy.bookmarks,[index]);
   if(edition){
    assert.equal(recovery.saved.progress.tolstoy.edition,edition);
    assert.equal(recovery.working.progress.tolstoy.edition,edition);
   }
   assert.ok(['storage','last-verified'].includes(recovery.savedSource));
   quota={fault:'kernel ENOSPC in private synthetic browser filesystem',mount:fill.proof,actualIndexedDBErrors:errors,
    productionWriteRejected:true,offlineExportNoImplicitCommit:true,savedSource:recovery.savedSource};
  }finally{await fill.release();}
  assert.deepEqual(await qa.readShelf(),before);
  await qa.q('[data-reading-retry]').press('Enter');await qa.saveState();
  const saved=await qa.readShelf();
  assert.equal(saved.progress.tolstoy.notes[index],draft.trim());
  assert.deepEqual(saved.progress.tolstoy.bookmarks,[index]);assert.equal(saved.progress.tolstoy.index,index);
  await qa.close();qa=await open(profile,'ru',1440);
  // Observe the stored record before any application code can write after
  // the new browser process starts.
  const shell=await qa.p.goto(new URL('/workspaces/ru-atlas.png',u).href);
  assert.equal(shell.status(),200);
  const reopenedOrigin=await qa.p.evaluate(()=>location.origin);
  assert.equal(reopenedOrigin,u.origin);
  const storageFiles=await fs.readdir(path.join(profile,'Default','IndexedDB'),{recursive:true}).catch(()=>[]);
  await fs.writeFile(path.join(out,'reopen-before-app.json'),JSON.stringify({status:shell.status(),origin:reopenedOrigin,files:storageFiles.sort()},null,2));
  const browserReceipt=await qa.p.evaluate(k=>JSON.parse(localStorage.getItem(k)),receipt);
  assert.deepEqual(browserReceipt,saved,'Backup metadata must survive a new browser on the independent store');
  let probeBeforeRender='not-present',recoveredBeforeRender;
  try{
   const exists=await qa.p.evaluate(async()=> (await indexedDB.databases()).some(x=>x.name==='bagyt-learning-records-v1'));
   if(exists)recoveredBeforeRender=(await record(qa.p,shelf)).value;
  }catch{probeBeforeRender='backing-store-unreadable';}
  if(recoveredBeforeRender!==undefined){assert.deepEqual(JSON.parse(recoveredBeforeRender),saved);probeBeforeRender='primary-intact';}
  await qa.go();await qa.ready();await qa.notePanel();
  const visibleText=await qa.by('note').inputValue();
  const shown=await qa.q('.bgr-title small').innerText();
  assert.equal(visibleText,draft.trim());assert.equal(await qa.by('bookmark').getAttribute('aria-pressed'),'true');
  const fromReceipt=recoveredBeforeRender===undefined;
  if(fromReceipt){
   await qa.q('[data-reading-receipt]').waitFor();
   assert.equal(await qa.p.evaluate(()=>bagytTestReadingWrites),0,'Displaying a backup must not write it implicitly');
   await qa.shot('03-cold-start-with-protected-receipt');
   const restore=qa.q('[data-reading-restore-receipt]');
   await restore.press('Enter');
   const wasSaved=await Promise.race([qa.saveState().then(()=>true),
    qa.q('[role=alert]').filter({hasText:/Не удалось восстановить копию/u}).waitFor().then(()=>false)]);
   if(!wasSaved){await restore.press('Enter');await qa.saveState();}
   await qa.q('[data-reading-receipt]').waitFor({state:'detached'});
  }
  assert.deepEqual(await qa.readShelf(),saved);
  await qa.close();qa=await open(profile,'ru',1440);
  await qa.go();await qa.ready();await qa.notePanel();
  assert.equal(await qa.q('[data-reading-receipt]').count(),0);
  assert.equal(await qa.by('note').inputValue(),draft.trim());
  assert.equal(await qa.by('bookmark').getAttribute('aria-pressed'),'true');
  assert.equal((await qa.readShelf()).progress.tolstoy.index,index);
  result={realBrowserProcessRestart:true,bookmarkRetained:true,noteRetained:true,positionRetained:true,index,shown,
   restoredFromSeparateLocalReceipt:fromReceipt,probeBeforeRender,noAutomaticReplacement:true,normalRestartAfterRestore:true};
  await qa.p.keyboard.press('Escape');await qa.by('library').press('Enter');await qa.by('import').waitFor();
  async function importVersion(marker){
   await qa.by('import').setInputFiles({name:'synthetic-reading.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({format:'bagyt.reading/1',title:'Синтетическая книга 020',language:'ru',chapters:[{title:'Глава',text:marker}]}))});
   await qa.ready();await qa.saveState();return (await qa.readShelf()).imports[0].id;
  }
  const markerA='КОМПОЗИЦИЯ_СИНТЕТИЧЕСКОГО_ТЕКСТА_A',markerB='ИНОЕ_СОДЕРЖАНИЕ_СИНТЕТИЧЕСКОГО_ТЕКСТА_B';
  const first=await importVersion(markerA);
  await qa.note('Собственная запись только к первой версии');await qa.saveState();
  await qa.p.keyboard.press('Escape');await qa.by('library').press('Enter');await qa.by('import').waitFor();
  const second=await importVersion(markerA);
  assert.notEqual(first,second);assert.equal((await record(qa.p,body(first))).value,(await record(qa.p,body(second))).value);
  assert.deepEqual((await qa.readShelf()).progress[second].notes,{});
  await qa.by('library').press('Enter');await qa.by('import').waitFor();
  const third=await importVersion(markerB);
  assert(![first,second].includes(third));assert.notEqual((await record(qa.p,body(third))).value,(await record(qa.p,body(first))).value);
  await qa.by('library').press('Enter');await qa.by('import').waitFor();
  assert.equal(await qa.q('[data-reading-copy-id]').count(),3);
  const portable=await qa.exportProgress('03-versions-reading-copy');
  assert.equal(portable.draft,null);assert(!JSON.stringify(portable).includes(markerA)&&!JSON.stringify(portable).includes(markerB));
  assert.deepEqual(Object.keys(portable.saved.progress[second].notes),[]);
  assert.equal(portable.saved.progress[first].notes[0],'Собственная запись только к первой версии');
  await qa.by('open-'+first).press('Enter');await qa.ready();
  assert((await qa.by('text').innerText()).includes(markerA));
  duplicate={separateImportedCopies:true,sameTitleShowsIdentity:true,independentBodies:true,notesBoundToOriginal:true,exportExcludesBookContents:true};
 }finally{await qa.c.close();}

 const brokenProfile=await fs.mkdtemp(path.join(out,'temporary-corrupt-profile-'));
 qa=await open(brokenProfile,'kk',1100);
 try{
  await qa.p.goto(new URL('/workspaces/ru-atlas.png',u).href);
  const malformed={imports:[],recent:'tolstoy',progress:{tolstoy:{index:0,bookmarks:[0],notes:{0:'Бұрынғы дерек','1':920}}}};
  const corrupt=JSON.stringify(malformed);
  assert.equal((await record(qa.p,shelf,corrupt,true)).error,undefined);
  await qa.go();await qa.ready();
  assert(await qa.q('[role=alert]').filter({hasText:/Бұрынғы деректер/u}).isVisible());
  await qa.note('Құрылғыда сақталмаған бөлек жазба');
  const backup=await qa.exportProgress('04-corrupt-reading-copy');
  assert.equal(backup.saved,null);assert.equal(backup.savedSource,'unreadable');assert.equal(backup.draft.text,'Құрылғыда сақталмаған бөлек жазба');
  assert.equal((await record(qa.p,shelf)).value,corrupt);
  await qa.shot('05-damaged-record-remains-read-only');
  revision={invalidNoteProtectedOriginal:true,copyStatusDistinguishesUnreadableSource:true};
  await qa.close();
 }finally{await qa.c.close().catch(()=>{});}
 const competingProfile=await fs.mkdtemp(path.join(out,'temporary-competing-profile-'));
 qa=await open(competingProfile,'ru',1440);
 try{
  await qa.p.goto(new URL('/workspaces/ru-atlas.png',u).href);
  const old={imports:[],recent:'tolstoy',progress:{tolstoy:{index:0,bookmarks:[],notes:{0:'Локальная копия 032'}}}};
  await qa.p.evaluate(({receipt,old})=>localStorage.setItem(receipt,JSON.stringify(old)),{receipt,old});
  await qa.go();await qa.q('[data-reading-receipt]').waitFor();
  if(edition){
   // This competition fixture is deliberately from before edition IDs.
   // Do not show old annotations beside unverified text to reach this test.
   await qa.q('[data-reading-edition-gate=legacy]').waitFor();
   assert.equal(await qa.by('text').count(),0);
  }else await qa.ready();
  assert.equal((await record(qa.p,shelf)).value,undefined);
  const newer=JSON.stringify({...old,progress:{tolstoy:{index:0,bookmarks:[0],notes:{0:'Новая запись другой вкладки'}}}});
  const other=await qa.c.newPage();await other.goto(new URL('/workspaces/ru-atlas.png',u).href);
  assert.equal((await record(other,shelf,newer)).error,undefined);
  await qa.q('[data-reading-restore-receipt]').press('Enter');
  await qa.q('[role=alert]').filter({hasText:/Текущая запись не заменена/}).waitFor();
  assert.equal((await record(other,shelf)).value,newer);
  race={restorationDoesNotReplaceAConcurrentRecord:true,copyStillDisplayed:true,legacyReceiptNotAttachedToUnverifiedText:Boolean(edition)};await qa.close();
 }finally{await qa.c.close().catch(()=>{});}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:u.href,quota,result,duplicate,revision,race},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
