const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/reading-typography-browser');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const id=(p,s)=>p.getByTestId('reading-'+s),key=(p,s)=>id(p,s).press('Enter');
const root=p=>id(p,'root'),article=p=>id(p,'text'),saved=p=>root(p).and(p.locator('[data-reading-save=saved]')).waitFor();
const book='letter-ru',checks=[],attemptedRequests=[],errors=[];
const within=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const note='Заметка к третьей главе до работы со шрифтом.';
const draft='Черновик в редакторе, ещё не подтверждён.';
async function setup(dir,locale,width){
 const c=await chromium.launchPersistentContext(dir,{locale,viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',
  args:['--disable-dev-shm-usage','--disable-background-networking']});
 c.setDefaultTimeout(13000);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
  attemptedRequests.push(u.href);return r.abort();});
 return c;
}
async function inventory(p){
 return JSON.parse(await p.evaluate(()=>new Promise((resolve,reject)=>{
  const x=indexedDB.open('bagyt-learning-records-v1');x.onupgradeneeded=()=>x.transaction.abort();x.onerror=()=>reject(x.error);
  x.onsuccess=()=>{const db=x.result,tx=db.transaction('records'),r=tx.objectStore('records').get('bagyt.reading.v1.shelf');
   tx.oncomplete=()=>{db.close();resolve(r.result);};tx.onabort=()=>{db.close();reject(tx.error);};};
 })));
}
async function styles(p){
 return article(p).evaluate(el=>{
  const s=getComputedStyle(el),body=el.querySelector('.bgr-prose');
  return {family:s.fontFamily,size:Number.parseFloat(s.fontSize),leading:Number.parseFloat(s.lineHeight),
   declaredMeasure:body.style.maxWidth,bodyWidth:body.getBoundingClientRect().width,
   paper:s.backgroundColor,ink:s.color,overflow:document.documentElement.scrollWidth};
 });
}
async function notes(p){
 const more=id(p,'more');if(await more.getAttribute('aria-expanded')!=='true')await key(p,'more');
 await key(p,'notes');await id(p,'note').waitFor();
}
async function closeNotes(p,locale='ru'){
 await id(p,'note').locator('xpath=ancestor::aside').getByRole('button',{name:locale==='kk'?'Мәтінге':'К тексту',exact:true}).press('Enter');
}
async function closeSettings(p,locale='ru'){
 await p.getByRole('button',{name:locale==='kk'?'Дайын':'Готово',exact:true}).press('Enter');
 assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'reading-settings');
 await saved(p);
}
(async()=>{
 await fs.mkdir(out,{recursive:true});const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-reader-typography-'));
 let c,p;
 try{
  c=await setup(dir,'ru',1440);p=await c.newPage();const browser=c.browser()?.version();
  await p.goto(new URL('?lang=ru#reading',web).href);await id(p,'import').waitFor();
  await key(p,'open-'+book);await article(p).waitFor();await saved(p);
  await id(p,'chapter').selectOption('2');await article(p).getByText(/зачеркнул строчку/).waitFor();await saved(p);
  await key(p,'bookmark');await notes(p);await id(p,'note').fill(note);await key(p,'save-note');await saved(p);
  const confirmed=(await inventory(p)).progress[book];
  assert.deepEqual(confirmed.bookmarks,[2]);assert.deepEqual(confirmed.notes,{2:note});
  const baseline=await styles(p);assert.match(baseline.family,/Georgia/);await closeNotes(p);
  await within(p,'01-before-serif-ru');
  await notes(p);await id(p,'note').fill(draft);await closeNotes(p);await key(p,'settings');
  const font=id(p,'typeface');assert.equal(await font.inputValue(),'serif');
  await font.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'reading-size');
  await font.selectOption('sans');await id(p,'size').selectOption('32');await id(p,'spacing').selectOption('2.1');
  await id(p,'width').selectOption('44');await id(p,'paper').selectOption('night');
  await closeSettings(p);
  assert.equal(await root(p).getAttribute('data-reading-typeface'),'sans');
  assert.deepEqual((await inventory(p)).progress[book],confirmed);
  const larger=await styles(p);assert.notEqual(larger.family,baseline.family);assert.match(larger.family,/system-ui/);
  assert.equal(larger.size,32);assert.equal(larger.declaredMeasure,'44ch');assert.equal(larger.leading,67.2);
  assert.equal(larger.paper,'rgb(22, 33, 45)');
  await within(p,'02-after-sans-night-ru');
  await notes(p);assert.equal(await id(p,'note').inputValue(),draft);
  assert.deepEqual((await inventory(p)).progress[book],confirmed);
  await id(p,'note').fill(note);await closeNotes(p);
  await key(p,'settings');await id(p,'view-mode').selectOption('continuous');await closeSettings(p);
  assert.equal(await p.locator('[data-reading-view]').getAttribute('data-reading-view'),'continuous');
  assert.equal(await p.locator('[data-reading-edition]').getAttribute('data-reading-edition'),confirmed.edition);
  assert.deepEqual((await inventory(p)).progress[book],confirmed);
  checks.push({defaultStyle:baseline,changedStyle:larger,keyboardFocusReturns:true,unsavedDraftNotRecorded:true,exactEditionAndMarks:true});
  await c.close();c=null;

  c=await setup(dir,'kk',320);p=await c.newPage();
  await p.goto(new URL('?lang=kk#reading',web).href);await id(p,'import').waitFor();
  await key(p,'open-'+book);await article(p).getByText(/зачеркнул строчку/).waitFor();await saved(p);
  assert.equal(await p.locator('[data-reading-view]').getAttribute('data-reading-view'),'continuous');
  const restored=await styles(p);assert.equal(restored.family,larger.family);assert.equal(restored.size,32);assert.equal(restored.overflow,320);
  assert.equal(restored.paper,larger.paper);assert.equal(await id(p,'bookmark').getAttribute('aria-pressed'),'true');
  await notes(p);assert.equal(await id(p,'note').inputValue(),note);
  await within(p,'03-cold-kk-320');
  await closeNotes(p,'kk');await key(p,'settings');assert.equal(await id(p,'typeface').inputValue(),'sans');
  await id(p,'typeface').selectOption('serif');await id(p,'size').selectOption('16');await closeSettings(p,'kk');
  const smaller=await styles(p);assert.match(smaller.family,/Georgia/);assert.equal(smaller.size,16);assert.equal(smaller.overflow,320);
  assert.deepEqual((await inventory(p)).progress[book],confirmed);
  await within(p,'04-kk-serif-16px');
  checks.push({coldBrowser:true,ui:'kk',width:320,maxTypeSize:32,minTypeSize:16,sameEditionAndPage:true,bookmarkAndNote:true});
  assert.deepEqual(attemptedRequests,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({outcome:'PASS WEB',url:web.href,browser,checks,attemptedRequests,errors,
   limits:['Web viewport, not physical device','actual 16–32px reader type range; no full browser text-only zoom or assistive tech claim','uses local system typefaces only']},null,2)+'\n');
  console.log('PASS reader typography Web',JSON.stringify(checks));
 }catch(e){
  if(p)await within(p,'failure').catch(()=>{});
  await fs.writeFile(path.join(out,'result.failure.json'),JSON.stringify({checks,error:String(e.stack??e)},null,2)+'\n');
  throw e;
 }finally{await c?.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
