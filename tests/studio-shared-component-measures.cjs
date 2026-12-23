// Product-facing dimensional values across three tools; all records are synthetic and local.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-component-measures');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const results=[],errors=[],external=[];
let c,p,browser,lang;
const q=s=>p.locator(s),sp=k=>q('[data-sp-'+k+']'),testid=k=>p.getByTestId(k),int=k=>q('[data-int-'+k+']');
const near=(a,b)=>assert(Math.abs(Number(a)-b)<1e-8,`${a} != ${b}`);
const field=(name,value)=>name.fill(String(value)).then(()=>name.press('Enter'));
const code=(scope,key)=>scope.locator('[data-component-'+key+']');
const catalog=scope=>q('[data-component-shelf='+scope+']');
const ref=(scope,id)=>scope.locator('[data-component-catalog-ref="'+id+'"]');
const getMeasure=(target,unit,source=unit)=>target.locator('[data-studio-measurement][data-studio-unit='+unit+'][data-studio-source-unit='+source+']');
const shot=(target,name)=>target.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const readMeasure=async target=>{
 await target.first().waitFor();
 return target.evaluateAll(all=>all.map(el=>({
  text:el.textContent,stored:el.dataset.studioStored.split(',').map(Number),
  shown:el.dataset.studioDisplayed.split(',').map(Number),
 })));
};
async function open(profile,locale,width,address=new URL('?lang=ru#studio',web).href){
 lang=locale;
 c=await chromium.launchPersistentContext(profile,{locale,viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:true,
  reducedMotion:'reduce',args:['--disable-dev-shm-usage','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 c.setDefaultTimeout(11000);browser??=c.browser()?.version();
 p=c.pages()[0]??await c.newPage();p.on('pageerror',e=>errors.push(e.message));
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  external.push(u.href);return r.abort();});
 const addr=new URL(address);addr.searchParams.set('lang',lang);await p.goto(addr.href);
}
async function openPanel(name){
 const button=q('[data-sp-panel='+name+']');
 if(await button.getAttribute('aria-expanded')!=='true')await button.click();
}
async function engineeringPassport(scope,id){
 const row=scope.locator('[data-sp-component="'+id+'"]'),button=row.locator('[data-sp-component-details]');
 if(await button.getAttribute('aria-expanded')!=='true')await button.press('Enter');
 return row;
}
async function download(control,name){
 const next=p.waitForEvent('download');await control.click();
 const dest=path.join(out,name+'.json');await (await next).saveAs(dest);
 return fs.readFile(dest);
}
async function saveEngineering(){
 await sp('save').click();await sp('save-status').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
}
async function beginShelf(scope){
 const button=code(scope,'shelf-open');
 if(await button.getAttribute('aria-expanded')!=='true')await button.press('Enter');
 await code(scope,'import').and(q(':enabled')).waitFor();
}
async function show(scope,id){
 const box=ref(scope,id);
 const button=box.locator(':scope > button');
 if(await button.getAttribute('aria-expanded')!=='true')await button.press('Enter');
 return box;
}
async function author(scope,title){
 await code(scope,'title').fill(title);await code(scope,'publish-local').press('Enter');
 const record=code(scope,'catalog-ref').locator(':scope > button').filter({hasText:title+' · v1 · '}).locator('xpath=..');
 await record.waitFor();
 return record.getAttribute('data-component-catalog-ref');
}
async function startEngineering(){
 await q('[data-hub-action=engineering-empty]').click();await sp('studio').waitFor();
 await openPanel('library');await q('[data-sp-insert=support]').click();
 await sp('length-unit').selectOption('metre');
 await field(q('[data-sp-field=sizeX]'),1.25);
 await sp('prefab').click();
 const dialog=q('dialog.sp-dialog[open]');await dialog.waitFor();
 await dialog.locator('input').fill('Контроль единиц 125');
 await dialog.locator('button[type=submit]').click();await dialog.waitFor({state:'detached'});
 await sp('component-filter').selectOption('authored');
 await sp('component').waitFor();
 const id=await sp('component').getAttribute('data-sp-component');
 const entry=await engineeringPassport(sp('studio'),id);
 const number=entry.locator('[data-sp-nominal-size]');
 const base=(await readMeasure(getMeasure(number,'metre')))[0];
 assert.equal(base.stored[0],1.25);
 const original=await download(entry.locator('[data-sp-component-export]'),'engineering-v1');
 await saveEngineering();const saved=p.url();
 for(const [unit,value] of [['centimetre',125],['millimetre',1250]]){
  await sp('length-unit').selectOption(unit);
  const valueField=q('[data-sp-field=sizeX]');
  assert.equal(await valueField.getAttribute('data-studio-unit'),unit);
  near(await valueField.inputValue(),value);
  const actual=(await readMeasure(getMeasure(number,unit,'metre')))[0];
  assert.deepEqual(actual.stored,base.stored);near(actual.shown[0],value);
 }
 assert.deepEqual(await download(entry.locator('[data-sp-component-export]'),'engineering-after-display'),original);
 assert.equal(JSON.parse(original).payload[0].size[0],1.25);
 assert.equal(await entry.locator('[data-sp-component-license]').count(),1);
 await shot(number,'engineering-mm-as-presentation');
 return {saved,id,original};
}
async function startStation(){
 await q('[data-hub-action=space]').click();await testid('astronomy-workspace').waitFor();
 await testid('astronomy-station-tab').click();await testid('station-workspace').waitFor();
 await testid('station-example').click();await testid('station-select-panel').click();
 for(const [axis,value] of [['angle',140],['tilt',20],['roll',-7.25]]){
  const input=testid('station-'+axis);assert.equal(await input.getAttribute('data-studio-unit'),'degree');await field(input,value);
 }
 const x=testid('station-x');assert.equal(await x.getAttribute('data-studio-unit'),'grid');
 const station=catalog('station');await beginShelf(station);await code(station,'source').selectOption('local');
 const id=await author(station,'Панель учебная 140');
 const entry=await show(station,id);
 const amounts=await readMeasure(getMeasure(entry,'degree'));
 assert.deepEqual(amounts.map(x=>x.stored[0]),[140,20,-7.25]);
 assert.equal((await readMeasure(getMeasure(entry,'grid')))[0].stored.length,3);
 const original=await download(entry.locator('[data-component-download]'),'station-v1');
 assert.equal(JSON.parse(original).payload.tilt,20);
 assert.equal(JSON.parse(original).license,'unspecified-local');
 const tilt=testid('station-tilt');await field(tilt,91);
 await tilt.and(q('[aria-invalid=true]')).waitFor();
 await tilt.press('Escape');assert.equal(await tilt.inputValue(),'20');
 assert.deepEqual(await download(entry.locator('[data-component-download]'),'station-after-invalid-tilt'),original);
 await shot(entry,'station-typed-grid-and-angles');
 await testid('astronomy-save').click();
 await testid('astronomy-status').getByText('Проект сохранён.',{exact:true}).waitFor();
 return {saved:p.url(),id,original};
}
async function startMath(){
 await q('[data-hub-action=intelligence]').click();await int('workspace').waitFor();
 const math=catalog('intelligence');await beginShelf(math);await code(math,'source').selectOption('stock');
 const stock=await show(math,'stock:circle-right-angle@1');
 await stock.locator('[data-component-insert]').press('Enter');
 await int('tab=circle').and(q('[aria-pressed=true]')).waitFor();
 const angle=int('circle-angle');
 assert.equal(await angle.inputValue(),'90');assert.equal(await angle.getAttribute('data-studio-unit'),'degree');
 await angle.fill('3600');await angle.press('Tab');
 await int('circle-unit').selectOption('rad');
 near(await angle.inputValue(),20*Math.PI);
 assert.equal(await angle.evaluate(el=>el.validity.rangeOverflow),false);
 await angle.fill(String(20*Math.PI+1));await int('circle-input-error').waitFor();
 assert.equal(await angle.getAttribute('aria-invalid'),'true');
 // The typed value stays with its explanation until it is corrected or the unit changes.
 await angle.press('Tab');await int('circle-input-error').waitFor();
 await int('circle-unit').selectOption('deg');assert.equal(await angle.inputValue(),'3600');
 await angle.fill('90');await angle.press('Tab');
 await int('circle-unit').selectOption('rad');near(await angle.inputValue(),Math.PI/2);
 assert.equal(await angle.getAttribute('data-studio-unit'),'radian');
 await code(math,'source').selectOption('local');
 const id=await author(math,'Окружность с радианами');
 const entry=await show(math,id),preview=entry.locator('[data-math-preview=circle]');
 const value=(await readMeasure(getMeasure(preview,'radian','degree')))[0];
 assert.deepEqual(value.stored,[90]);near(value.shown[0],Math.PI/2);
 const radius=(await readMeasure(getMeasure(preview,'grid')))[0];assert.deepEqual(radius.stored,[2]);
 assert.equal(await int('circle-sin').innerText(),'1');assert.equal(await int('circle-cos').innerText(),'0');
 const original=await download(entry.locator('[data-component-download]'),'math-v1-radians');
 assert.deepEqual(JSON.parse(original).payload.settings,{angle:90,radius:2,unit:'rad'});
 await int('circle-unit').selectOption('deg');
 assert.equal(await angle.inputValue(),'90');
 assert.deepEqual(await download(entry.locator('[data-component-download]'),'math-after-degrees'),original);
 await int('circle-unit').selectOption('rad');
 await int('save').click();await int('save-status').getByText('Сохранено',{exact:true}).waitFor();
 await shot(preview,'math-radians-canonical-degrees');
 return {saved:p.url(),id,original};
}
const close=async()=>{await c.close();c=null;};
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-shared-measures-'));
 try{
  for(const [label,start] of [['engineering',startEngineering],['station',startStation],['math',startMath]]){
   const profile=path.join(dir,label);await open(profile,'ru',1420);const previous=await start();await close();
   await open(profile,'kk',label==='engineering'?1120:390,previous.saved);
   let newBytes,property;
   if(label==='engineering'){
    await sp('studio').waitFor();await openPanel('library');await sp('component-filter').selectOption('authored');
    const box=await engineeringPassport(sp('studio'),previous.id);
    property=(await readMeasure(getMeasure(box.locator('[data-sp-nominal-size]'),'millimetre','metre')))[0].stored[0];
    assert.equal(property,1.25);
    newBytes=await download(box.locator('[data-sp-component-export]'),'engineering-cold');
   }else if(label==='station'){
    await testid('astronomy-station-tab').click();await testid('station-workspace').waitFor();
    await testid('station-select-panel').click();assert.equal(await testid('station-tilt').inputValue(),'20');
    const scope=catalog('station');await beginShelf(scope);await code(scope,'source').selectOption('local');
    const box=await show(scope,previous.id);
    property=(await readMeasure(getMeasure(box,'degree'))).map(x=>x.stored[0]);assert.deepEqual(property,[140,20,-7.25]);
    newBytes=await download(box.locator('[data-component-download]'),'station-cold');
   }else{
    await int('tab=circle').press('Enter');near(await int('circle-angle').inputValue(),Math.PI/2);
    assert.equal(await int('circle-angle').getAttribute('data-studio-unit'),'radian');
    const scope=catalog('intelligence');await beginShelf(scope);await code(scope,'source').selectOption('local');
    const box=await show(scope,previous.id);
    property=(await readMeasure(getMeasure(box,'radian','degree')))[0].stored[0];assert.equal(property,90);
    newBytes=await download(box.locator('[data-component-download]'),'math-cold');
   }
   assert.deepEqual(newBytes,previous.original);
   results.push({tool:label,stored:property,coldKK:true,componentBytesUnchanged:true});
   await close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({url:web.href,browser,results,errors,external},null,2)+'\n');
 }catch(e){await shot(p,'failure').catch(()=>{});await fs.writeFile(path.join(out,'failure.txt'),String(e.stack??e));throw e;}
 finally{await c?.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
