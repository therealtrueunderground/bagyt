// Local and synthetic only. The persistent profile is owned and removed by this test.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const url=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/workbench-my-path');
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const legacy='{"v":1, "pins":[], "note":"Старая синтетическая заметка 390"}';
const key='bagyt-private-path-v1',section='[data-v1-path]',records='[data-path-entry]',note='#v1-path-note';
const seed=(p,raw)=>p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,raw]);
const saved=p=>p.evaluate(k=>localStorage.getItem(k),key);
const addr=(lang,fragment,topic)=>{
 const u=new URL(url);u.searchParams.set('lang',lang);if(topic)u.searchParams.set('topic',topic);u.hash=fragment;return u.href;
};
const item=(p,kind)=>p.locator(records+'[data-path-entry='+kind+']');
const text=(p,value)=>p.locator('[data-path-entry-text]').fill(value);
const write=p=>p.locator('[data-path-entry-save]').press('Enter');
const ok=p=>p.locator('[data-path-entry-status=saved]').waitFor();
const button=(p,s)=>p.locator(s).press('Enter');
const proof=(p,name,selector)=>p.locator(selector).screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-path-'));
 const opts={viewport:{width:1440,height:900},locale:'ru',serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true,args:['--disable-dev-shm-usage']};
 let current,browser,result;
 const outside=[],errors=[];
 async function configure(ctx){
  await ctx.route('**/*',route=>{
   const u=new URL(route.request().url());if(u.origin===url.origin||u.protocol==='blob:')return route.continue();
   outside.push(u.origin);return route.abort();
  });
  ctx.setDefaultTimeout(12000);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  return ctx;
 }
 try{
  current=await configure(await chromium.launchPersistentContext(temp,opts));
  const p=await current.newPage(),q=s=>p.locator(s);
  await p.goto(addr('ru','path'));await q(section).waitFor();
  assert.equal(await saved(p),null);assert.equal(await q(records).count(),0);
  await seed(p,legacy);await p.reload();await q(section).waitFor();
  assert.equal(await q(note).inputValue(),'Старая синтетическая заметка 390');assert.equal(await saved(p),legacy);
  assert.equal(await q('[data-path-entry-save]').isDisabled(),true);
  await p.goto(addr('ru','atlas','phenomenon:light'));
  const probe=q('[data-probe=light]');await probe.locator('[data-probe-distance]').fill('47');
  await probe.locator('[data-probe-continue]').click();await q('[data-save=saved]').waitFor();await q('[data-light-depth]').waitFor();
  await button(p,'[data-v1-pin-project]');await q('[data-v1-pin-project][aria-pressed=true]').waitFor();
  const work=await p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
  assert(work);await p.goto(addr('ru','path'));await q('[data-v1-path-project="'+work+'"]').waitFor();
  const beforeAdding=await saved(p);
  async function add(kind,value,link=false){
   await q('[data-path-entry-kind]').selectOption(kind);await text(p,value);
   if(link)await q('[data-path-entry-work]').selectOption(work);
   await write(p);await item(p,kind).getByText(value,{exact:true}).waitFor();await ok(p);
  }
  await text(p,'  ');assert(await q('[data-path-entry-save]').isDisabled());assert.equal(await saved(p),beforeAdding);
  await text(p,'Станет ли тень шире?');assert.equal(await saved(p),beforeAdding);await write(p);await ok(p);
  await add('interest','Масштаб и свет');
  await add('result','При 47 см край сменил положение.',true);
  await add('next','Изменить расстояние и сопоставить два измерения.',true);
  assert.equal(await q(records).count(),4);
  const withAll=JSON.parse(await saved(p));
  assert.equal(withAll.note,'Старая синтетическая заметка 390');assert.equal(withAll.noteRevision??0,0);
  assert.deepEqual(withAll.journal.map(r=>r.kind),['question','interest','result','next']);
  await proof(p,'01-voluntary-records-ru','[data-path-reflection]');
  const other=await current.newPage();await other.setViewportSize({width:360,height:800});
  await other.goto(addr('kk','path'));await other.locator(section).waitFor();
  const textbox=other.getByLabel('Жазба мәтіні',{exact:true});await textbox.waitFor();
  assert.equal(await other.locator('html').getAttribute('lang'),'kk');
  await item(other,'question').getByText('Менің сұрағым',{exact:true}).waitFor();
  await item(other,'interest').getByText('Менің қызығушылығым',{exact:true}).waitFor();
  await item(other,'result').getByText('Менің байқауым не нәтижем',{exact:true}).waitFor();
  await item(other,'next').getByText('Келесі қадамым',{exact:true}).waitFor();
  await other.addStyleTag({content:'html{font-size:200%!important}'});
  assert.equal(await other.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.equal(await textbox.evaluate(el=>el.labels.length),1);
  await proof(other,'02-reading-kk-360-text-200','[data-path-reflection]');
  // A concurrent explicit edit must not overwrite the other's saved result.
  await item(p,'result').locator('[data-path-entry-edit]').press('Enter');await text(p,'Устаревший черновик вкладки.');
  await item(other,'result').locator('[data-path-entry-edit]').press('Enter');await textbox.fill('47 см қашықтықта көлеңке шеті ығысты.');
  await write(other);await ok(other);
  await item(p,'result').getByText('47 см қашықтықта көлеңке шеті ығысты.',{exact:true}).waitFor();
  await write(p);await q('[data-path-entry-status=failed]').waitFor();
  assert.equal(await q('[data-path-entry-text]').inputValue(),'Устаревший черновик вкладки.');
  assert.equal(JSON.parse(await saved(p)).journal.find(e=>e.kind==='result').text,'47 см қашықтықта көлеңке шеті ығысты.');
  await button(p,'[data-path-entry-cancel]');
  const prior=await saved(p);
  await item(p,'interest').locator('[data-path-entry-remove]').press('Enter');
  assert.equal(await saved(p),prior);
  await item(p,'interest').locator('[data-path-entry-keep]').press('Enter');assert.equal(await saved(p),prior);
  await item(p,'interest').locator('[data-path-entry-remove]').press('Enter');
  await item(p,'interest').locator('[data-path-entry-confirm]').press('Enter');
  await q('[data-path-entry-status=removed]').waitFor();assert.equal(await item(p,'interest').count(),0);
  await add('interest','Жарық пен өлшем');
  await q(note).fill('Ещё не сохранённая заметка.');
  const pending=p.waitForEvent('download');await button(p,'[data-path-export]');const file=await pending;
  assert.equal(file.suggestedFilename(),'bagyt-my-path.json');
  const downloaded=await fs.readFile(await file.path(),'utf8'),data=JSON.parse(downloaded);
  assert.equal(data.format,'bagyt-my-path');assert.equal(data.note,'Старая синтетическая заметка 390');
  assert(!downloaded.includes(work)&&!downloaded.includes('Ещё не сохранённая заметка.'));
  assert.equal(data.records.length,4);assert.equal(data.works.length,1);
  assert.equal(data.records.find(r=>r.kind==='result').work,data.works[0]);
  await button(p,'[data-path-save]');
  await q(section).getByRole('status').filter({hasText:'Заметка сохранена.'}).waitFor();
  assert.equal(JSON.parse(await saved(p)).noteRevision,1);
  await current.close();current=null;
  current=await configure(await chromium.launchPersistentContext(temp,opts));
  const reopened=await current.newPage();await reopened.goto(addr('kk','path'));await reopened.locator(section).waitFor();
  assert.equal(await reopened.locator(note).inputValue(),'Ещё не сохранённая заметка.');
  assert.equal(await reopened.locator(records).count(),4);
  await item(reopened,'next').locator('[data-path-entry-open]').press('Enter');
  await reopened.locator('[data-light-depth]').waitFor();assert.equal(await reopened.locator('[data-light-depth]').inputValue(),'47');
  await reopened.goto(addr('kk','family'));await reopened.locator('[data-family-viewer]').waitFor();
  assert.equal(await reopened.locator(section+','+records+','+note).count(),0);
  browser=await chromium.launch({args:['--disable-dev-shm-usage']});
  const independent=await configure(await browser.newContext({viewport:{width:390,height:820},locale:'kk',serviceWorkers:'block'}));
  const newGuest=await independent.newPage();await newGuest.goto(addr('kk','path'));await newGuest.locator(section).waitFor();
  assert.equal(await saved(newGuest),null);assert.equal(await newGuest.locator(records).count(),0);assert.equal(await newGuest.locator(note).inputValue(),'');
  const malformed='{"v":1,"pins":[],"note":"future","journal":[{"id":"broken","kind":"rating","text":"None"}]}';
  await seed(newGuest,malformed);await newGuest.reload();
  await newGuest.getByRole('alert').filter({hasText:'Жеке жол ашылмады.'}).waitFor();
  assert.equal(await newGuest.locator('[data-path-export],[data-path-entry-save]').count(),0);assert.equal(await saved(newGuest),malformed);
  await independent.close();
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:url.href,browser:browser.version(),legacyV1VerbatimOnRead:true,legacyNotePreservedWhenAdding:true,
   fourVoluntaryRecordKinds:true,emptyAndWhitespaceNoWrite:true,explicitNoteAndRecordWritesIndependent:true,
   twoTabsDoNotOverwriteChangedRecord:true,deleteCancelledThenExplicit:true,guestExportCommittedOnlyNoIdentifiers:true,
   secondChromiumProcessKeepsNoteAndRecords:true,linkedSavedWorkRestored:true,isolatedProfileAndFamilyNoEntries:true,
   malformedPreservedAndBlocked:true,ui:{ru1440:true,kk360Text200NoOverflow:true,namedControlsAndKeyboard:true},externalRequests:0};
 }finally{if(current)await current.close();if(browser)await browser.close();await fs.rm(temp,{recursive:true,force:true});}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
