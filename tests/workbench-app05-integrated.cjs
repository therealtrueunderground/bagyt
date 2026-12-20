// A single end-to-end APP-05 route on purposely synthetic, local data only.
// Candidate for desktop Web acceptance; never a substitute for physical Mobile or a screen reader.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const app=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/workbench-app05-integrated');
assert(app.protocol==='http:'&&app.hostname==='127.0.0.1'&&app.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const details={question:'Почему тень меняется при перемещении экрана?',interest:'Своё наблюдение о свете',
 result:'На отметке 49 см у моей модели сместилась граница.',next:'Изменить расстояние один раз и сравнить отметки.'};
const notes='Сохранённая синтетическая записка только для владельца.';
const draft='Личный черновик, который нельзя увидеть в снимке или выгрузке.';
const dialog=p=>p.locator('dialog.v1-search[open]'),searchBox=p=>dialog(p).getByRole('searchbox');
const opened=(p,id)=>p.locator('[data-atlas-node="'+id+'"]');
const ownSlot=p=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
const paths=p=>p.locator('[data-v1-path]');
const capture=p=>p.locator('[data-family-result] img');
const family=p=>p.locator('[data-family-viewer]');
const q=(p,x)=>p.locator(x);
const shot=(p,name,l)=>l?l.screenshot({path:path.join(out,name+'.png'),animations:'disabled'}):
 p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const checks=[],outside=[],errors=[];
const visit=(p,lang,hash)=>p.goto(new URL('?lang='+lang+'#'+hash,app).href);
async function strict(ctx){
 await ctx.route('**/*',r=>{const url=new URL(r.request().url());
  if(url.origin===app.origin||url.protocol==='blob:'||url.protocol==='data:')return r.continue();
  outside.push(url.origin);return r.abort();
 });
 ctx.setDefaultTimeout(13000);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 return ctx;
}
async function openSearch(p,scope,term){
 if(!await dialog(p).isVisible())await p.keyboard.press('Control+k');
 await dialog(p).waitFor();
 const filter=dialog(p).locator('[data-search-scope="'+scope+'"]');
 await filter.press('Enter');assert.equal(await filter.getAttribute('aria-pressed'),'true');
 await searchBox(p).fill(term);
}
async function openFamily(p,code,expect){
 await q(p,'[data-family-input]').fill(code);
 await q(p,'[data-family-open]').press('Enter');
 if(expect)await capture(p).waitFor();
 else{await family(p).getByRole('alert').waitFor();assert.equal(await capture(p).count(),0);}
 assert(!p.url().includes(code));
 assert.equal(await q(p,'[data-v1-path],[data-guide-text],[data-light-depth],.v1-nav,[data-match]').count(),0);
}
async function raster(l){
 return l.evaluate(async el=>{
  if(el instanceof HTMLImageElement)await el.decode();
  const canvas=document.createElement('canvas');canvas.width=el.naturalWidth??el.width;canvas.height=el.naturalHeight??el.height;
  const context=canvas.getContext('2d');context.drawImage(el,0,0);
  const bytes=context.getImageData(0,0,canvas.width,canvas.height).data;
  if(!bytes.some((value,i)=>value!==bytes[i%4]))throw new Error('Blank image');
  return {w:canvas.width,h:canvas.height,sha:[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))]
   .map(v=>v.toString(16).padStart(2,'0')).join('')};
 });
}
async function reflection(p,kind,text,slot){
 const row=q(p,'[data-path-entry-kind]');await row.selectOption(kind);
 await q(p,'[data-path-entry-text]').fill(text);
 if(slot)await q(p,'[data-path-entry-work]').selectOption(slot);
 await q(p,'[data-path-entry-save]').press('Enter');
 await q(p,'[data-path-entry="'+kind+'"]').getByText(text,{exact:true}).waitFor();
 await q(p,'[data-path-entry-status=saved]').waitFor();
}

(async()=>{
 await fs.mkdir(out,{recursive:true});
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-app05-'));
 const options={viewport:{width:1440,height:900},locale:'ru',serviceWorkers:'block',reducedMotion:'reduce',
  acceptDownloads:true,args:['--disable-dev-shm-usage','--disable-background-networking']};
 let ctx,p,otherBrowser;
 try{
  ctx=await strict(await chromium.launchPersistentContext(temp,options));const version=ctx.browser()?.version();
  p=await ctx.newPage();
  await visit(p,'ru','home');await p.locator('.v1-nav').waitFor();
  await openSearch(p,'own','');assert.equal(await dialog(p).locator('[data-match]').count(),0);
  await openSearch(p,'knowledge','Көлеңке неге үлкейеді?');
  const result=dialog(p).locator('[data-match-group="atlas"]').filter({hasText:/тень/i});
  await result.first().waitFor();await result.first().press('Enter');await opened(p,'phenomenon:light').waitFor();
  assert.equal(await ownSlot(p),null);
  const probe=q(p,'[data-probe=light]');
  await probe.locator('[data-probe-distance]').fill('49');await probe.locator('[data-probe-continue]').press('Enter');
  await q(p,'[data-save=saved]').waitFor();assert.equal(await q(p,'[data-light-depth]').inputValue(),'49');
  const slot=await ownSlot(p);assert(slot);
  await q(p,'[data-v1-pin-project]').press('Enter');await q(p,'[data-v1-pin-project][aria-pressed=true]').waitFor();
  checks.push({newGuestNoAccount:true,queryLanguage:'kk',uiLanguage:'ru',routedTo:'phenomenon:light',resultDepth:49});

  await visit(p,'ru','path');const linked=paths(p).locator('[data-v1-path-project="'+slot+'"]');
  await linked.waitFor();
  const authoredTitle=(await linked.locator('strong').innerText()).trim();assert(authoredTitle);
  await reflection(p,'question',details.question);
  await reflection(p,'interest',details.interest);
  await reflection(p,'result',details.result,slot);
  await reflection(p,'next',details.next,slot);
  await q(p,'#v1-path-note').fill(notes);await q(p,'[data-path-save]').press('Enter');
  await paths(p).getByRole('status').filter({hasText:'Заметка сохранена.'}).waitFor();
  await q(p,'#v1-path-note').fill(draft);
  const [dl]=await Promise.all([p.waitForEvent('download'),q(p,'[data-path-export]').press('Enter')]);
  assert.equal(dl.suggestedFilename(),'bagyt-my-path.json');
  const raw=await fs.readFile(await dl.path(),'utf8'),exported=JSON.parse(raw);
  assert.equal(exported.note,notes);assert.deepEqual(exported.works,[authoredTitle]);
  assert.deepEqual(exported.records.map(x=>x.kind),['question','interest','result','next']);
  assert.equal(exported.records.find(x=>x.kind==='result').work,authoredTitle);
  assert(!raw.includes(slot)&&!raw.includes(draft));
  await shot(p,'01-owner-path-and-authored-result',paths(p));
  await q(p,'#v1-path-note').fill(notes); // discard only this synthetic draft, not a real profile
  await q(p,'[data-path-entry="result"] [data-path-entry-open]').press('Enter');
  await q(p,'[data-light-depth]').waitFor();assert.equal(await ownSlot(p),slot);
  await openSearch(p,'own',authoredTitle);
  await dialog(p).locator('[data-match-group="own"]').getByText(authoredTitle,{exact:true}).waitFor();
  await dialog(p).locator('[data-match-group="own"]').first().press('Enter');
  await q(p,'[data-light-depth]').waitFor();assert.equal(await ownSlot(p),slot);
  checks.push({voluntaryItems:4,actualExportNoAccount:true,exportUsesTitleNotId:true,privateDraftExcluded:true,returnsToSameWork:true});

  const prepare=q(p,'[data-family-prepare]'),image=q(p,'[data-family-owner] img');
  const original=await raster(q(p,'canvas[data-light-canvas=live]'));
  await prepare.press('Enter');await image.waitFor();assert.deepEqual(await raster(image),original);
  assert.equal(await q(p,'[data-family-code]').count(),0);
  await q(p,'[data-family-owner]').getByRole('button',{name:'Отмена',exact:true}).press('Enter');
  await image.waitFor({state:'detached'});assert.equal(await q(p,'[data-family-code]').count(),0);
  await prepare.press('Enter');await image.waitFor();
  await q(p,'[data-family-share]').press('Enter');
  const codeView=q(p,'[data-family-code]');await codeView.waitFor();
  const code=(await codeView.innerText()).trim();
  assert(/^[0-9A-F-]{39}$/.test(code));
  const consumer=await ctx.newPage();await consumer.setViewportSize({width:390,height:900});await visit(consumer,'kk','family');
  otherBrowser=await chromium.launch({args:['--disable-dev-shm-usage']});
  const other=await strict(await otherBrowser.newContext({viewport:{width:390,height:900},locale:'kk',serviceWorkers:'block'}));
  const guest=await other.newPage();await visit(guest,'kk','home');
  await openSearch(guest,'own',authoredTitle);
  await dialog(guest).getByRole('status').getByText('Ештеңе табылмады.',{exact:false}).waitFor();
  assert.equal(await dialog(guest).locator('[data-match-group=own]').count(),0);
  await visit(guest,'kk','family');await openFamily(guest,code,false);
  await otherBrowser.close();otherBrowser=null;
  await consumer.bringToFront();await openFamily(consumer,code,true);
  assert.deepEqual(await raster(capture(consumer)),original);
  assert(!(await family(consumer).innerText()).includes(notes));
  assert(!(await family(consumer).innerText()).includes(details.result));
  assert.equal(await consumer.evaluate(()=>document.documentElement.scrollWidth),390);
  await shot(consumer,'02-family-sees-only-chosen-canvas',family(consumer));
  const closeAction=consumer.locator('[data-family-result] button');
  await consumer.waitForFunction(()=>document.activeElement?.matches('[data-family-result] button'));
  await closeAction.press('Escape');
  await capture(consumer).waitFor({state:'detached'});
  await consumer.waitForFunction(()=>document.activeElement?.hasAttribute('data-family-input'));
  assert.equal(await q(consumer,'[data-family-input]').inputValue(),'');
  await openFamily(consumer,code,true);
  // The consumer stays visible while a separate owner page revokes its access.
  await consumer.waitForFunction(()=>document.activeElement?.matches('[data-family-result] button'));
  assert.equal(await consumer.evaluate(()=>document.visibilityState),'visible');
  await q(p,'[data-family-revoke]').press('Enter');
  await capture(consumer).waitFor({state:'detached'});
  await family(consumer).getByRole('alert').getByText('Суретті көруге берілген рұқсат тоқтады.',{exact:true}).waitFor();
  assert.equal(await consumer.evaluate(()=>document.visibilityState),'visible');
  await consumer.waitForFunction(()=>document.activeElement?.hasAttribute('data-family-input'));
  assert.equal(await q(consumer,'[data-family-input]').inputValue(),'');
  await shot(consumer,'03-live-revocation-without-reload',family(consumer));
  await consumer.reload();await openFamily(consumer,code,false);
  assert.equal(await ownSlot(p),slot);assert.deepEqual(await raster(q(p,'canvas[data-light-canvas=live]')),original);
  checks.push({explicitSnapshotPixels:true,cancelledFirstReview:true,wrongProfileDenied:true,
   ownerPathInvisibleInViewer:true,liveRevocation:true,reloadAfterRevokedDenied:true,manualKeyboardClose:true,focusReturnedToInput:true});

  await ctx.close();ctx=null;
  ctx=await strict(await chromium.launchPersistentContext(temp,options));p=await ctx.newPage();await p.setViewportSize({width:320,height:900});
  await visit(p,'kk','path');await paths(p).waitFor();
  assert.equal(await q(p,'#v1-path-note').inputValue(),notes);
  await q(p,'[data-path-entry="result"] [data-path-entry-open]').press('Enter');
  await q(p,'[data-light-depth]').waitFor();assert.equal(await ownSlot(p),slot);
  assert.equal(await q(p,'[data-light-depth]').inputValue(),'49');
  checks.push({coldBrowserSameWorkAndNotes:true,narrowKk:320});
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({outcome:'PASS WEB scenario',url:app.href,browser:version,checks,outside,errors,
   limits:['Web, not native or screen reader','same-device same-profile family snapshot only, no external recipient','no network sync feature']},null,2)+'\n');
  console.log('PASS APP-05 integrated Web',JSON.stringify(checks));
 }catch(e){
  if(p)await shot(p,'failure').catch(()=>{});
  await fs.writeFile(path.join(out,'result.failure.json'),JSON.stringify({checks,error:String(e.stack??e)},null,2)+'\n');
  throw e;
 }finally{await otherBrowser?.close();await ctx?.close();await fs.rm(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
