// Production Space workspace; test-owned profiles, no outside requests or user data.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/station-component-library');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const title='Учебная панель A',optic='Оптика с точной зависимостью',errors=[],external=[],steps=[];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
let page,context,browser;
const q=id=>page.getByTestId('station-'+id),a=id=>page.getByTestId('astronomy-'+id);
const shelf=()=>page.locator('[data-component-shelf=station]');
const row=ref=>shelf().locator(`[data-component-catalog-ref="${ref}"]`);
const details=ref=>row(ref).locator(':scope > button');
const action=(type,ref)=>row(ref).locator(`[data-component-${type}="${ref}"]`);
const control=name=>shelf().locator(`[data-component-${name}]`);
const snap=async(name,anchor)=>{
 if(anchor)await anchor.scrollIntoViewIfNeeded();
 await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
};
const waitState=(ref,state)=>row(ref).and(page.locator(`[data-component-state=${state}]`)).waitFor();
const readyFocus=async ref=>{if(await details(ref).getAttribute('aria-expanded')!=='true')await details(ref).press('Enter');};
const angle=async n=>{await q('angle').fill(String(n));await q('angle').press('Enter');};
const items=()=>q('workspace').locator('.station-inspector .station-list button').allTextContents();
const paper=async(name,ref)=>{
 await readyFocus(ref);
 const pending=page.waitForEvent('download');await action('download',ref).click();
 const download=await pending;assert.equal(download.suggestedFilename(),`bagyt-component-${ref.replace('@','-v')}.json`);
 const dest=path.join(out,name+'.json');await download.saveAs(dest);return fs.readFile(dest);
};
const applyFile=async(name,file)=>control('import').setInputFiles({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(file)});
const saveDefinition=async(name,revision=1)=>{
 await control('title').fill(name);await control('publish-local').press('Enter');
 const item=shelf().locator('li[data-component-catalog-ref] > button').filter({hasText:`${name} · v${revision} · `});
 await item.waitFor();return item.locator('xpath=..').getAttribute('data-component-catalog-ref');
};
const number=async()=>{
 await q('measure').press('Enter');
 assert.equal(await q('result').getAttribute('data-result'),'clear');
 const signal=Number(await q('result').locator('[data-station-signal]').getAttribute('data-station-signal'));
 assert(signal>0);return signal;
};
async function open(dir,lang,width){
 context=await chromium.launchPersistentContext(dir,{locale:lang,viewport:{width,height:900},hasTouch:width<500,
  reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true,args:['--disable-background-networking']});
 browser??=context.browser()?.version();
 context.setDefaultTimeout(11000);
 await context.route('**/*',r=>{const u=new URL(r.request().url());
  if(u.origin===web.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  external.push(u.href);return r.abort();
 });
 page=context.pages()[0]??await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(new URL(`?lang=${lang}#studio/space/observations`,web).href);
 browser??=await page.evaluate(()=>navigator.userAgent);
 await a('station-tab').click();await q('workspace').waitFor();assert.equal(await a('workspace').getAttribute('lang'),lang);
 await control('shelf-open').press('Enter');await control('query').waitFor();
}
const originAfterChoosing=async(locator,ref)=>{
 await locator.click();assert((await q('component-origin').innerText()).endsWith(ref.replace('@',' · v')));
};
(async()=>{
 await fs.mkdir(out,{recursive:true});const first=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-station-'));
 const second=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-station-restore-'));
 try{
  await open(first,'ru',1440);assert.equal((await items()).length,0);
  await control('source').selectOption('stock');await control('query').fill('Панель питания');
  assert.equal(await row('stock:panel@1').count(),1);assert.equal(await shelf().locator('[data-component-catalog-ref]').count(),1);
  await readyFocus('stock:panel@1');await row('stock:panel@1').getByText('LicenseRef-BAGYT-Local',{exact:true}).waitFor();
  await page.waitForFunction(()=>{
   const c=document.querySelector('[data-testid=station-component-preview]');
   if(!c||c.width<15)return false;
   const px=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   for(let n=0;n<px.length;n+=4)if(px[n]===86&&px[n+1]===136&&px[n+2]===117&&px[n+3]===255)return true;
   return false;
  });
  await snap('01-stock-preview',row('stock:panel@1'));
  await control('query').fill('Не может быть — контроль 7081');
  assert.equal(await shelf().locator('[data-component-result-count]').getAttribute('data-component-result-count'),'0');
  await control('query').fill('');await control('source').selectOption('local');
  await q('example').click();await q('select-panel').click();assert.equal(await q('angle').inputValue(),'0');
  const r1=await saveDefinition(title);await waitState(r1,'ready');
  const v1=await paper('panel-v1',r1);assert.equal(JSON.parse(v1).payload.angle,0);
  await angle(140);await control('base').selectOption(r1);const r2=await saveDefinition(title,2);assert.equal(r2,r1.replace('@1','@2'));
  const v2=await paper('panel-v2',r2);assert.equal(JSON.parse(v2).payload.angle,140);
  assert.deepEqual(await paper('panel-v1-after-v2',r1),v1);
  await q('select-optics').click();await control('requires').selectOption(r1);const child=await saveDefinition(optic);
  const childBytes=await paper('optic-leaf',child);assert.deepEqual(JSON.parse(childBytes).dependencies,[r1]);
  await row(child).getByText('Не заявлена. Не публикуется.',{exact:true}).waitFor();
  const before=await items();await readyFocus(r1);await action('enable',r1).press('Enter');
  await waitState(r1,'disabled');await waitState(r2,'ready');await waitState(child,'missing');
  await readyFocus(child);assert.equal(await action('insert',child).isDisabled(),true);
  assert.equal(await row(child).getByText('Восстанови точную версию.',{exact:false}).count(),1);
  assert.deepEqual(await items(),before);await q('select-panel').click();assert.equal(await q('angle').inputValue(),'140');
  await snap('02-only-pinned-v1-disabled',row(child));
  await readyFocus(r1);await action('enable',r1).press('Enter');await waitState(r1,'ready');await waitState(child,'ready');
  steps.push({stockSearch:true,renderedActualGeometry:true,distinctRevisionAngles:[0,140],archiveBytesEqual:true,
   versionDisableLeavesSiblingReady:true,dependentUnavailableWithoutExactV1:true,disabledExistingSceneUnaffected:true,v1ExplicitRestore:true});

  page.once('dialog',d=>d.accept());await q('empty').click();assert.deepEqual(await items(),[]);
  await q('add-sample').click();await readyFocus(r2);await action('insert',r2).press('Enter');await q('select-panel').waitFor();
  await originAfterChoosing(q('select-panel'),r2);assert.equal(await q('angle').inputValue(),'140');
  await readyFocus(child);await action('insert',child).press('Enter');await q('select-optics').waitFor();
  assert.equal((await items()).length,4);assert.equal(await q('select-panel').count(),2);
  await originAfterChoosing(q('select-panel').last(),r1);assert.equal(await q('angle').inputValue(),'0');
  await originAfterChoosing(q('select-optics'),child);
  await q('prediction').fill('Свет даст ненулевой сигнал только с точной рабочей редакцией панели.');
  const signal=await number();await q('conclusion').fill('Пара установлена из точных редакций; сигнал различим.');
  await q('record').press('Enter');await q('snapshot').waitFor();
  await a('save').click();await a('status').getByText('Проект сохранён.',{exact:true}).waitFor();
  await snap('03-real-parts-and-reading',q('opened'));
  await context.close();context=null;

  await open(first,'kk',390);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await control('source').selectOption('local');await waitState(r1,'ready');await waitState(r2,'ready');await waitState(child,'ready');
  await row(child).getByRole('button',{name:/Қолжетімді/}).waitFor();
  await originAfterChoosing(q('select-panel').first(),r2);await originAfterChoosing(q('select-panel').last(),r1);
  await originAfterChoosing(q('select-optics'),child);
  assert.equal(await number(),signal);await q('snapshot').press('Enter');await q('opened').getByText(/Пара установлена из точных редакций/).waitFor();
  assert.equal(await q('snapshot').count(),1);await snap('04-cold-exact-project-kk-390',q('opened'));
  steps.push({draftPartsWereApplied:4,measurement:signal,coldBrowserReopenedExactProject:true,sameSignalAndSavedNotebook:true,ui:'ru→kk',widthAfterRestart:390});
  await context.close();context=null;

  await open(second,'kk',390);await control('source').selectOption('local');assert.equal(await row(r1).count(),0);
  const sample={...JSON.parse(v1),id:'unsupported-optic-port',ports:[{id:'DISPLAY_READY',direction:'input',signal:'boolean'}]};
  await applyFile('unsupported-port-proposal',JSON.stringify(sample));
  await shelf().locator('[data-component-shelf-issue=unsupported-ports]').waitFor();
  assert.equal(await row('unsupported-optic-port@1').count(),0);assert.deepEqual(await items(),[]);
  await applyFile('optics-from-local',childBytes);await waitState(child,'missing');
  await applyFile('panel-newer-is-not-substitute',v2);await waitState(r2,'ready');await waitState(child,'missing');
  await readyFocus(child);assert.equal(await action('insert',child).isDisabled(),true);
  assert.equal(await row(child).locator('[data-studio-port-scope=none]').isVisible(),true);
  assert.equal(await row(child).locator('[data-component-required="'+r1+'"] code').innerText(),r1);
  await applyFile('bad-exact-payload',JSON.stringify({...JSON.parse(v1),payload:{...JSON.parse(v1).payload,angle:999}}));
  await shelf().locator('[data-component-shelf-issue=invalid]').waitFor();assert.equal(await row(r1).count(),0);
  await waitState(child,'missing');assert.deepEqual(await items(),[]);
  await applyFile('panel-restore-exact-v1',v1);await waitState(r1,'ready');await waitState(child,'ready');
  await applyFile('same-id-different-payload',JSON.stringify({...JSON.parse(v1),payload:{...JSON.parse(v1).payload,angle:21}}));
  await shelf().locator('[data-component-shelf-issue=invalid]').waitFor();
  assert.deepEqual(await paper('restored-panel-identical-after-conflict',r1),v1);await waitState(r2,'ready');
  await q('add-sample').press('Enter');await readyFocus(child);await action('insert',child).press('Enter');await q('select-optics').waitFor();
  assert.equal((await items()).length,3);await originAfterChoosing(q('select-panel'),r1);assert.equal(await number(),signal);
  await snap('05-portable-exact-dependency-kk-390',q('result'));
  steps.push({independentLocalProfile:true,v2AloneDoesNotHealV1Dependency:true,malformedFileDoesNotAlterProject:true,
   validConflictingVersionPreservesBytes:true,unusedVirtualPortsRejected:true,exactDependencyVisible:true,importV1RecoversDependentGeometryAndMeasurement:true,backupSHA256:digest(v1)});
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({outcome:'PASS Web station subset',browser,url:web.href,steps,external,errors,
   notCovered:['other Space / Intelligence / Logic catalogues','native and physical devices','public SDK or accounts']},null,2)+'\n');
  console.log('PASS station local component catalogue Web',JSON.stringify(steps));
 }catch(error){
  await snap('failure').catch(()=>{});
  await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({url:web.href,steps,error:String(error.stack??error),external,errors},null,2)+'\n');
  throw error;
 }finally{await context?.close();for(const dir of [first,second])await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
