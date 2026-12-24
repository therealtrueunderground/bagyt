// Synthetic only: private text must stay in "My Path", never the home or family shell.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const url=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/workbench-home-resume');
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const local='bagyt-private-path-v1',legacy='{"v":1, "pins":[], "note":"Синтетическая заметка исходного формата 747"}';
const privateTexts=['Проверь старый стоп-кадр 701?','Как изменится новая отметка 946?','История циркуля 852'];
const resume='[data-home-path-resume]',target='[data-path-resume-target]',row='[data-path-entry]';
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage']});
 const external=[],errors=[];
 async function profile(lang,width){
  const c=await browser.newContext({viewport:{width,height:850},locale:lang,serviceWorkers:'block',reducedMotion:'reduce'});
  c.setDefaultTimeout(11000);
  c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  await c.route('**/*',r=>{
   const v=new URL(r.request().url());if(v.origin===url.origin||v.protocol==='blob:')return r.continue();
   external.push(v.origin);return r.abort();
  });
  return c;
 }
 function visit(p,lang,hash,topic){
  const u=new URL(url);u.searchParams.set('lang',lang);if(topic)u.searchParams.set('topic',topic);u.hash=hash;return p.goto(u.href);
 }
 const snap=(p,name,sel)=>p.locator(sel).screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const existing=p=>p.evaluate(key=>localStorage.getItem(key),local);
 const active=p=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
 const open=(p,kind)=>p.locator(resume+'[data-home-path-resume='+kind+']').press('Enter');
 const noPrivate=async p=>{
  const text=await p.locator('body').innerText();
  for(const v of [...privateTexts,'Синтетическая заметка исходного формата'])assert(!text.includes(v));
 };
 async function focused(p,text,hash){
  await p.waitForURL(u=>u.hash===hash);
  await p.locator(target).getByText(text,{exact:true}).waitFor();
  await p.waitForFunction(s=>document.activeElement===document.querySelector(s),target);
 }
 const own=await profile('ru',1440),foreign=await profile('kk',360);
 const a=await own.newPage(),q=s=>a.locator(s),b=await foreign.newPage();
 let results;
 try{
  await visit(a,'ru','home');await q('.hl').waitFor();
  assert.equal(await existing(a),null);assert.equal(await q(resume+',.entry-resume').count(),0);
  await a.evaluate(([key,old])=>localStorage.setItem(key,old),[local,legacy]);
  await a.reload();await q('.hl').waitFor();assert.equal(await existing(a),legacy);assert.equal(await q(resume).count(),0);
  await noPrivate(a);
  await visit(a,'ru','atlas','phenomenon:light');
  await q('[data-probe-distance]').fill('48');await q('[data-probe-continue]').press('Enter');
  await q('[data-save=saved]').waitFor();assert.equal(await q('[data-light-depth]').inputValue(),'48');
  const work=await active(a);assert(work);
  await visit(a,'ru','path');await q('[data-v1-path]').waitFor();
  assert.equal(await q('#v1-path-note').inputValue(),'Синтетическая заметка исходного формата 747');
  for(const [kind,text] of [['question',privateTexts[0]],['question',privateTexts[1]],['interest',privateTexts[2]]]){
   await q('[data-path-entry-kind]').selectOption(kind);
   await q('[data-path-entry-text]').fill(text);await q('[data-path-entry-save]').press('Enter');
   await q(row).getByText(text,{exact:true}).waitFor();
  }
  await visit(a,'ru','home');await q(resume).first().waitFor();assert.equal(await q(resume).count(),2);await noPrivate(a);
  assert.deepEqual(await q(resume).evaluateAll(all=>all.map(e=>e.getAttribute('href'))),['#path/question','#path/interest']);
  await snap(a,'01-home-return-without-private-text','.hl');
  // The winter wire hangs over the first line of the page: the way back to one's work stays readable under it.
  const cold=await own.newPage();await cold.addInitScript(()=>localStorage.setItem('bagyt-winter','on'));
  for(const width of [1440,390,320]){
   await cold.setViewportSize({width,height:800});await visit(cold,'ru','home');await cold.reload();await cold.locator('.hl-resume button').waitFor();
   const room=await cold.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();return {wire:box('.wn-garland').bottom,line:box('.hl-resume button').top,wide:document.documentElement.scrollWidth};});
   assert(room.wire>0&&room.line>=room.wire-6,JSON.stringify({width,...room}));assert.equal(room.wide,width);
   await cold.screenshot({path:path.join(out,'winter-'+width+'.png')});
  }
  await cold.evaluate(()=>localStorage.removeItem('bagyt-winter'));await cold.close();
  await open(a,'question');await focused(a,privateTexts[1],'#path/question');
  assert(!decodeURI(a.url()).includes(privateTexts[1]));
  await a.goBack();await q('.hl').waitFor();await noPrivate(a);
  await a.goForward();await focused(a,privateTexts[1],'#path/question');
  const kk=await own.newPage();await kk.setViewportSize({width:360,height:740});await visit(kk,'kk','home');
  await kk.getByRole('link',{name:/Соңғы қызыққан тақырыбыма оралу/}).waitFor();await noPrivate(kk);
  await open(kk,'interest');await focused(kk,privateTexts[2],'#path/interest');
  assert.equal(await kk.evaluate(()=>document.documentElement.scrollWidth),360);
  await snap(kk,'02-real-saved-interest-kk',target);
  // Deleting the newest question can only reveal another currently saved
  // question; neither history traversal nor the home link can resurrect it.
  const remove=async(p,label)=>{
   const entry=p.locator(row).filter({hasText:label});
   await entry.locator('[data-path-entry-remove]').press('Enter');
   await entry.locator('[data-path-entry-confirm]').press('Enter');await entry.waitFor({state:'hidden'});
  };
  await remove(a,privateTexts[1]);
  await visit(a,'ru','home');await open(a,'question');await focused(a,privateTexts[0],'#path/question');
  assert.equal(await q(row).getByText(privateTexts[1],{exact:true}).count(),0);
  await remove(a,privateTexts[0]);
  await visit(a,'ru','home');await q(resume+'[data-home-path-resume=interest]').waitFor();
  assert.equal(await q(resume+'[data-home-path-resume=question]').count(),0);await noPrivate(a);
  await visit(a,'ru','path/question');await q('[data-path-resume-empty]').waitFor();
  assert.equal(await q(target).count(),0);
  await visit(a,'ru','home');await q('.hl-resume button').press('Enter');await q('[data-light-depth]').waitFor();
  assert.equal(await active(a),work);assert.equal(await q('[data-light-depth]').inputValue(),'48');
  await visit(a,'ru','projects');await q('[data-trash-project="'+work+'"]').click();await q('[data-trash-confirm]').press('Enter');
  await q('[data-project-slot="'+work+'"]').waitFor({state:'hidden'});
  await visit(a,'ru','home');await q(resume+'[data-home-path-resume=interest]').waitFor();
  assert.equal(await q('.hl-resume button').count(),0);
  await visit(a,'ru','family');await q('[data-family-viewer]').waitFor();await noPrivate(a);assert.equal(await q(row+','+resume).count(),0);
  await visit(b,'kk','home');await b.locator('.hl').waitFor();await noPrivate(b);assert.equal(await b.locator(resume+',.entry-resume').count(),0);
  await visit(b,'kk','path/interest');await b.locator('[data-path-resume-empty]').waitFor();await noPrivate(b);
  assert.equal(await existing(b),null);assert.equal(await active(b),null);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  results={build:url.href,browser:browser.version(),newGuestNoPrivatePreview:true,legacyNoteOnlyNotPromoted:true,
   latestActualEntryFocusedRU:true,savedInterestFocusedKK360:true,backForwardRestoresKind:true,
   earlierRemainingRecordAfterDelete:true,missingKindHasHonestEmpty:true,
   exactSavedWorkResumed:true,trashedWorkNoResume:true,independentProfileAndFamilyHidden:true,externalRequests:0};
 }finally{await own.close();await foreign.close();await browser.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(results,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
