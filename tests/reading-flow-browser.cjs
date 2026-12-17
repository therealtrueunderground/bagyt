// All books, notes and browser processes in this acceptance test are test-owned.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/reading-flow-browser');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const shelfKey='bagyt.reading.v1.shelf',outside=[],errors=[],checks=[];
const id=(p,s)=>p.getByTestId('reading-'+s),press=(p,s)=>id(p,s).press('Enter');
const frame=p=>p.locator('[data-reading-flow]'),reader=p=>p.locator('[data-reading-view]');
const persisted=p=>p.locator('[data-testid=reading-root][data-reading-save=saved]').waitFor();
const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const marker=i=>'СТРАНИЦА-'+String(i+1).padStart(3,'0');
const anchor=(p,i)=>id(p,'text').getByText(marker(i)+' · Вымышленный текст.',{exact:true}).waitFor();
const address=(p,lang)=>p.goto(new URL('?lang='+lang+'#reading',web).href);
const note='Синтетическая заметка · привязана к третьей странице и её редакции.';
const draft='Черновик, который прокрутка и смена режима не должны сохранить.';
const book={format:'bagyt.reading/1',title:'Синтетическое чтение в 120 главах',author:'Автор учебной проверки',language:'ru',
 chapters:Array.from({length:120},(_,i)=>({
  title:'Глава '+(i+1),text:marker(i)+' · Вымышленный текст.'+(i>=68&&i<=91?'':'\n'+['Запись показывает только учебный пример.',
   'Книга создана для проверки локального интерфейса.', 'Три строки помогают увидеть смещение.',
   'Это независимая нейтральная история.', 'Ни одного реального участника.', 'Следующая строка не меняет номер страницы.'].join('\n'))
 }))};
async function open(dir,locale,width){
 const c=await chromium.launchPersistentContext(dir,{locale,viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',
  args:['--disable-dev-shm-usage','--disable-background-networking']});
 c.setDefaultTimeout(13500);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
  outside.push(u.origin);return r.abort();});
 return c;
}
async function raw(p){
 return p.evaluate(key=>new Promise((resolve,reject)=>{
  const x=indexedDB.open('bagyt-learning-records-v1');
  x.onupgradeneeded=()=>x.transaction.abort();
  x.onerror=()=>reject(x.error);
  x.onsuccess=()=>{const db=x.result,tx=db.transaction('records'),r=tx.objectStore('records').get(key);
   tx.oncomplete=()=>{db.close();resolve(r.result??null);};tx.onabort=()=>{db.close();reject(tx.error);};};
 }),shelfKey);
}
const store=async p=>JSON.parse(await raw(p));
async function toggle(p,target,lang='ru'){
 await press(p,'settings');
 const select=id(p,'view-mode');await select.selectOption(target);
 await p.waitForFunction(v=>document.querySelector('[data-reading-view]')?.dataset.readingView===v,target);
 await p.getByRole('button',{name:lang==='kk'?'Дайын':'Готово',exact:true}).press('Enter');
 assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'reading-settings');
 await persisted(p);
 assert.equal((await store(p)).readerView,target);
}
async function notes(p){
 if(await id(p,'note').isVisible())return;
 const more=id(p,'more');if(await more.getAttribute('aria-expanded')!=='true')await more.press('Enter');
 await press(p,'notes');await id(p,'note').waitFor();
}
async function closeNote(p,lang='ru'){
 await id(p,'note').locator('xpath=ancestor::aside').getByRole('button',{name:lang==='kk'?'Мәтінге':'К тексту',exact:true}).press('Enter');
 await id(p,'note').waitFor({state:'detached'});
}
async function observe(p){
 await frame(p).evaluate(el=>{
  const active=()=>el.querySelectorAll('[data-reading-flow-page]').length;
  window.flowSample={peak:active(),windows:[]};
  new MutationObserver(()=>{
   window.flowSample.peak=Math.max(window.flowSample.peak,active());
   const start=Number(el.dataset.flowStart);
   if(window.flowSample.windows.at(-1)!==start)window.flowSample.windows.push(start);
  }).observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['data-flow-start']});
 });
}
async function viewport(p){
 return frame(p).evaluate(el=>{
  const edge=el.getBoundingClientRect().top+el.clientTop;
  const pages=[...el.querySelectorAll('[data-reading-flow-page]')];
  const visible=pages.find(n=>n.getBoundingClientRect().bottom>edge+Math.min(28,el.clientHeight*.15))??pages.at(-1);
  const active=el.querySelector('[data-testid=reading-text]')?.closest('[data-reading-flow-page]');
  return {start:Number(el.dataset.flowStart),end:Number(el.dataset.flowEnd),count:pages.length,visible:Number(visible.dataset.readingFlowPage),
   indexed:Number(active?.dataset.readingFlowPage??-1),scroll:el.scrollTop,maxScroll:el.scrollHeight-el.clientHeight,
   focused:document.activeElement===el};
 });
}
async function sync(p){
 await p.waitForFunction(()=>{
  const el=document.querySelector('[data-reading-flow]');if(!el)return false;
  const pages=[...el.querySelectorAll('[data-reading-flow-page]')],edge=el.getBoundingClientRect().top+el.clientTop;
  const first=pages.find(n=>n.getBoundingClientRect().bottom>edge+Math.min(28,el.clientHeight*.15))??pages.at(-1);
  return first?.querySelector('[data-testid=reading-text]');
 });
 await persisted(p);
 return viewport(p);
}
async function wheel(p,delta){
 const f=frame(p);await f.scrollIntoViewIfNeeded();
 const rect=await f.boundingBox();
 const box=p.viewportSize();
 await p.mouse.move(Math.max(2,Math.min(box.width-2,rect.x+rect.width*.45)),Math.max(2,Math.min(box.height-2,rect.y+rect.height*.5)));
 const prior=await viewport(p);
 await p.mouse.wheel(0,delta);
 // Wait for the browser to apply the input before testing React's coalesced position.
 await p.waitForFunction(({before,windowStart})=>{
  const el=document.querySelector('[data-reading-flow]');return el&&(el.scrollTop!==before||Number(el.dataset.flowStart)!==windowStart);
 },{before:prior.scroll,windowStart:prior.start},{timeout:4000});
 return sync(p);
}
(async()=>{
 await fs.mkdir(out,{recursive:true});const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-reading-flow-'));
 let c,p;
 try{
  c=await open(dir,'ru',1440);p=await c.newPage();const browser=c.browser()?.version();
  await address(p,'ru');await id(p,'import').waitFor();
  await id(p,'import').setInputFiles({name:'long-synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(book))});
  await anchor(p,0);await persisted(p);assert.equal(await reader(p).getAttribute('data-reading-view'),'pages');
  const work=(await store(p)).imports[0].id;
  assert(/^local-[a-z0-9-]+$/.test(work));
  const edition=await reader(p).getAttribute('data-reading-edition');
  assert(/^pages-sha256:[a-f0-9]{64}$/.test(edition));
  await id(p,'chapter').selectOption('2');await anchor(p,2);await persisted(p);
  await press(p,'bookmark');await notes(p);await id(p,'note').fill(note);await press(p,'save-note');await persisted(p);
  const confirmed=(await store(p)).progress[work];
  assert.deepEqual(confirmed,{index:2,bookmarks:[2],notes:{2:note},edition});
  await closeNote(p);
  await toggle(p,'continuous');await anchor(p,2);assert.deepEqual((await store(p)).progress[work],confirmed);
  await observe(p);
  await shot(p,'01-continuous-desktop-ru');
  const f=frame(p);assert.equal(await f.getAttribute('role'),'region');assert.equal(await f.getAttribute('aria-label'),'Непрерывный текст книги');
  const start=await viewport(p);await f.press('PageDown');
  await p.waitForFunction(before=>{
   const a=document.querySelector('[data-testid=reading-text]')?.closest('[data-reading-flow-page]');
   return a&&Number(a.dataset.readingFlowPage)>before;
  },start.indexed);
  let now=await sync(p);
  assert(now.indexed>start.indexed&&now.focused);
  assert.equal((await store(p)).progress[work].index,now.indexed);
  const keyPage=now.indexed;
  for(let i=0;i<12&&now.start===0;i++){
   const after=await wheel(p,530);assert(after.visible>=now.visible);now=after;
  }
  assert(now.start>0&&now.indexed>keyPage);
  const firstShift=now.start;
  await id(p,'text').press('ArrowRight');await anchor(p,now.indexed+1);
  await p.keyboard.press('ArrowRight');await anchor(p,now.indexed+2);
  await p.keyboard.press('ArrowLeft');await anchor(p,now.indexed+1);
  assert((await viewport(p)).focused);
  checks.push({keyboardPageDown:{before:start.indexed,after:keyPage},firstWheelWindow:firstShift,repeatedArrows:true});

  // Dense tail: many pages are visible together, so an index-only threshold
  // can strand the viewport short of either edge of its current DOM window.
  await id(p,'chapter').selectOption('69');await anchor(p,69);await sync(p);
  const shortInitial=await viewport(p);let shortView=shortInitial;
  for(let i=0;i<20&&shortView.start<shortInitial.start+5;i++){
   const after=await wheel(p,260);assert(after.visible>=shortView.visible);shortView=after;
  }
  assert(shortView.start>=shortInitial.start+5&&shortView.visible>shortInitial.visible);
  const shortEnd=shortView;
  for(let i=0;i<14&&shortView.start>=shortEnd.start;i++){
   const after=await wheel(p,-260);assert(after.visible<=shortView.visible);shortView=after;
  }
  assert(shortView.start<shortEnd.start&&shortView.visible<shortEnd.visible);
  const samples=await p.evaluate(()=>window.flowSample);
  assert.equal(samples.peak,9);assert(samples.windows.length>=4);
  checks.push({shortPageWindow:{initial:shortInitial.start,down:shortEnd.start,back:shortView.start},
   maxRendered:samples.peak,bookPages:120,repeatedWindows:samples.windows.length});
  await shot(p,'02-continuous-short-chapters');
  await id(p,'chapter').selectOption('119');await anchor(p,119);await sync(p);
  assert.deepEqual([(await viewport(p)).end,(await viewport(p)).visible],[120,119]);
  assert.match(await f.innerText(),/Конец текста/);
  await id(p,'chapter').selectOption('0');await anchor(p,0);await sync(p);
  assert.deepEqual([(await viewport(p)).start,(await viewport(p)).visible],[0,0]);
  assert(await id(p,'prev').isDisabled());

  await id(p,'chapter').selectOption('2');await anchor(p,2);await sync(p);
  await notes(p);assert.equal(await id(p,'note').inputValue(),note);
  await id(p,'note').fill(draft);
  const beforeLocked=await raw(p),oldScroll=(await viewport(p)).scroll;
  await f.scrollIntoViewIfNeeded();
  const rect=await f.boundingBox();
  await p.mouse.move(rect.x+rect.width/2,Math.max(10,Math.min(889,rect.y+rect.height/2)));
  await p.mouse.wheel(0,770);
  await p.waitForFunction(old=>document.querySelector('[data-reading-flow]')?.scrollTop!==old,oldScroll);
  const locked=await viewport(p);
  assert(locked.visible>2&&locked.indexed===2);
  assert.match(await p.locator('[data-flow-note-anchor]').innerText(),/3\./);
  assert.equal(await id(p,'note').inputValue(),draft);
  await shot(p,'03-note-keeps-page');
  await closeNote(p);await toggle(p,'pages');await anchor(p,2);
  assert.equal(await frame(p).count(),0);
  await notes(p);assert.equal(await id(p,'note').inputValue(),draft);
  assert.equal(JSON.stringify((await store(p)).progress[work]),JSON.stringify(JSON.parse(beforeLocked).progress[work]));
  await id(p,'note').fill(note);await closeNote(p);
  await toggle(p,'continuous');await anchor(p,2);
  assert.equal(await reader(p).getAttribute('data-reading-edition'),edition);
  assert.deepEqual((await store(p)).progress[work],confirmed);
  checks.push({terminalPages:[0,119],pinnedNoteAfterWheel:locked.indexed,visibleWhilePinned:locked.visible,
   draftNotSavedDuringToggle:true,modeAndMarksIndependent:true});
  await c.close();c=null;

  // Restart *browser* completely and reopen the same local ID in another language.
  c=await open(dir,'kk',390);p=await c.newPage();await address(p,'kk');await id(p,'import').waitFor();
  await press(p,'open-'+work);await anchor(p,2);await sync(p);
  assert.equal(await reader(p).getAttribute('data-reading-edition'),edition);
  assert.equal(await reader(p).getAttribute('data-reading-view'),'continuous');
  assert.equal(await frame(p).getAttribute('aria-label'),'Кітаптың үздіксіз мәтіні');
  assert.equal(await id(p,'bookmark').getAttribute('aria-pressed'),'true');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await notes(p);assert.equal(await id(p,'note').inputValue(),note);
  assert.match(await id(p,'note').locator('xpath=ancestor::aside').innerText(),/Бетке жазба 3/);
  await shot(p,'04-cold-same-note-kk-390');
  await closeNote(p,'kk');await id(p,'chapter').selectOption('3');await anchor(p,3);await sync(p);
  await notes(p);assert.equal(await id(p,'note').inputValue(),'');
  assert.equal(await id(p,'bookmark').getAttribute('aria-pressed'),'false');
  assert.deepEqual((await store(p)).progress[work].notes,{2:note});assert.deepEqual((await store(p)).progress[work].bookmarks,[2]);
  assert((await viewport(p)).count<=9);
  checks.push({coldProcess:true,lang:'kk',width:390,bookId:work,edition,existingNoteCorrect:true,adjacentPageNoNote:true});

  // Also check the real bundled corpus, independently of the synthetic fixture.
  await closeNote(p,'kk');await press(p,'library');await id(p,'import').waitFor();
  await press(p,'open-tolstoy');await id(p,'text').getByText(/Eh bien, mon prince/).first().waitFor();await sync(p);
  const totalKnown=Number(await reader(p).locator('progress').getAttribute('max'));
  assert(totalKnown>1000);
  assert.equal(await id(p,'chapter').locator('option').count(),360);
  assert.equal((await viewport(p)).count,9);
  await id(p,'chapter').selectOption('359');await sync(p);
  const epilogue=await viewport(p);
  assert(epilogue.indexed>totalKnown-10&&epilogue.count===9);
  assert.match(await id(p,'text').locator('h3').innerText(),/Эпилог/);
  await shot(p,'05-bundled-360-chapters-kk');
  assert.deepEqual((await store(p)).progress[work].notes,{2:note});
  checks.push({bundledChapters:360,bundledPages:totalKnown,maxMounted:epilogue.count,openedEpilogue:true});
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({outcome:'PASS WEB',url:web.href,browser,
   checks,externalRequests:outside,errors,notCovered:['Arch/Wry','physical Mobile','HTML/EPUB/PDF','browser screen reader','RAM limit']},null,2)+'\n');
  console.log('PASS READ-01.04 Web',JSON.stringify(checks));
 }catch(e){
  if(p)await shot(p,'failure').catch(()=>{});
  if(p&&await frame(p).count().catch(()=>0))console.error('Reading viewport:',await viewport(p).catch(()=>null));
  await fs.writeFile(path.join(out,'result.failure.json'),JSON.stringify({checks,error:String(e.stack??e)},null,2)+'\n');
  throw e;
 }finally{await c?.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
