const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-component-passports');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const width1=1.25,width2=2.725,baseTitle='Проверка 046', description='Деталь FOLDING-DECK, учебный вымысел';
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[],foreign=[];
 async function open(lang,viewport){
  const c=await b.newContext({viewport,locale:lang,acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce'});
  await c.route('**/*',r=>{
   const origin=new URL(r.request().url()).origin;
   if(origin===u.origin)return r.continue();foreign.push(origin);return r.abort();
  });
  const p=await c.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  const library=q('[data-sp-panel=library]'), filter=q('[data-sp-component-filter]'), search=q('[data-sp-component-query]');
  const inserted=kind=>q('[data-sp-object='+kind+']'),entry=ref=>q('[data-sp-component="'+ref+'"]'),
   action=ref=>entry(ref).locator('[data-sp-insert-component]'),count=q('[data-sp-component-results]');
  async function start(){
   await p.goto(new URL('?lang='+lang+'#studio',u).href);
   await q('[data-hub-action=engineering]').click();
   await show();
  }
  async function show(){
   await q('[data-sp-studio]').waitFor();
   if(await library.getAttribute('aria-expanded')!=='true')await library.click();
   await filter.waitFor();
  }
  async function edit(value){
   const field=q('[data-sp-field=sizeX]');
   await field.fill(String(value));await field.press('Enter');
  }
  async function make(){
   const dialog=q('.sp-dialog[open]');await dialog.waitFor();
   await dialog.locator('input').fill(baseTitle);
   await dialog.locator('textarea').fill(description);
   await dialog.locator('button[type=submit]').click();await dialog.waitFor({state:'detached'});
  }
  async function details(ref){
   const control=entry(ref).locator('[data-sp-component-details]');
   if(await control.getAttribute('aria-expanded')!=='true')await control.press('Enter');
   const area=entry(ref).locator('[data-sp-passport]');await area.waitFor();return area;
  }
  async function download(ref,name){
   await details(ref);
   const file=p.waitForEvent('download');
   await entry(ref).locator('[data-sp-component-export]').click();
   const saved=await file;
   const dest=path.join(out,name+'.json');await saved.saveAs(dest);return JSON.parse(await fs.readFile(dest,'utf8'));
  }
  const upload=(entry,name='component.json')=>q('[data-sp-component-file]').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(entry))});
  const save=async()=>{await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();};
  return {c,p,q,filter,search,inserted,entry,action,count,start,show,edit,make,details,download,upload,save};
 }
 async function preview(area){
  const canvas=area.locator('[data-sp-preview=geometry] canvas');
  await canvas.waitFor();
  const seen=await canvas.evaluate(el=>{
   const pixels=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
   let coloured=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]!==20||pixels[i+1]!==34||pixels[i+2]!==45)coloured++;
   return {pixels:coloured,png:el.toDataURL(),label:el.getAttribute('aria-label')};
  });
  assert(seen.pixels>600,seen.pixels);assert(seen.label?.length>12);
  return hash(seen.png);
 }
 try{
  const source=await open('ru',{width:1440,height:900});let one,two,stock,first,second;
  try{
   await source.start();
   await source.p.getByTestId('lab-resize-bottom').press('End');
   await source.filter.selectOption('stock');assert((await source.q('[data-sp-insert]').count())>12);
   const boxName=(await source.q('[data-sp-insert=box]').innerText()).trim();
   const conveyor=source.q('[data-sp-part-details=conveyor]');
   await conveyor.press('Enter');const area=source.q('[data-sp-passport=stock]');
   stock=await preview(area);assert.equal(await area.locator('[data-sp-component-license]').innerText(),'LicenseRef-BAGYT-Local');
   await area.screenshot({path:path.join(out,'01-stock-geometry-and-passport.png'),animations:'disabled'});
   assert.equal(await source.inserted('conveyor').count(),0);
   await source.search.fill('контактная поверхность');
   assert.equal(await source.q('[data-sp-insert]').count(),2);
   assert.equal(await source.search.evaluate(e=>e===document.activeElement),true);
   await source.search.fill('no such part 891');assert.equal(await source.count.getAttribute('data-sp-component-results'),'0');
   await source.search.fill('');
   await source.q('[data-sp-insert=support]').click();await source.edit(width1);
   await source.q('[data-sp-prefab]').click();await source.make();
   await source.filter.selectOption('authored');assert.equal(await source.q('[data-sp-insert]').count(),0);
   const ref1=await source.q('[data-sp-component]').getAttribute('data-sp-component');
   const area1=await source.details(ref1);first=await preview(area1);
   assert.match(await area1.locator('[data-sp-nominal-size]').innerText(),/1,25/);
   one=await source.download(ref1,'authored-v1');assert.equal(one.payload[0].size[0],width1);
   await source.edit(width2);
   await source.entry(ref1).locator('[data-sp-component-revision]').click();await source.make();
   const ref2=one.id+'@2';
   const area2=await source.details(ref2);second=await preview(area2);
   assert.match(await area2.locator('[data-sp-nominal-size]').innerText(),/2,725/);
   await area2.screenshot({path:path.join(out,'02-author-version-passport.png'),animations:'disabled'});
   two=await source.download(ref2,'authored-v2');assert.equal(two.payload[0].size[0],width2);
   assert.notEqual(first,second);assert.notEqual(stock,first);
   assert.equal(await preview(await source.details(ref1)),first);
   await source.filter.selectOption('all');
   const both=Number(await source.count.getAttribute('data-sp-component-results'));assert(both>14);
   await source.search.fill('folding-deck');assert.equal(await source.count.getAttribute('data-sp-component-results'),'2');
   assert.equal(await source.q('[data-sp-component]').count(),2);
   await source.filter.selectOption('stock');assert.equal(await source.count.getAttribute('data-sp-component-results'),'0');
   await source.search.fill(boxName);assert(await source.q('[data-sp-insert=box]').count()===1);
  }finally{await source.c.close();}
  const other=await open('kk',{width:1100,height:900});
  let restored=0;
  try{
   await other.start();
   await other.p.getByTestId('lab-resize-bottom').press('End');
   // Portable child authored for this test using the genuine exported file.
   const dependent={...structuredClone(two),id:'test-dependent-046',revision:1,title:'Тірек модулі',dependencies:[one.id+'@1']};
   const ref='test-dependent-046@1', prerequisite=one.id+'@1',wrong=two.id+'@2';
   await other.upload(dependent);await other.entry(ref).waitFor();
   await other.p.getByRole('searchbox',{name:'Компоненттерді іздеу'}).fill('модулі');
   assert.equal(await other.count.getAttribute('data-sp-component-results'),'1');
   await other.filter.selectOption('stock');assert.equal(await other.count.getAttribute('data-sp-component-results'),'0');
   await other.filter.selectOption('all');await other.search.fill('');
   let area=await other.details(ref);
   assert.equal(await area.getAttribute('data-sp-passport'),'missing');
   assert.equal(await other.action(ref).isDisabled(),true);
   assert.equal(await area.locator('[data-sp-dependency]').getAttribute('data-sp-dependency'),prerequisite);
   assert.equal(await area.locator('[data-sp-dependency]').getAttribute('data-state'),'absent');
   await area.screenshot({path:path.join(out,'03-missing-exact-dependency-kk.png'),animations:'disabled'});
   await other.upload(two,'other-version.json');await other.entry(wrong).waitFor();
   assert.equal(await other.action(ref).isDisabled(),true,'v2 cannot satisfy v1 dependency');
   await other.upload(one,'correct-version.json');await other.entry(prerequisite).waitFor();
   await other.action(ref).waitFor();
   await other.p.waitForFunction(ref=>!document.querySelector('[data-sp-insert-component="'+ref+'"]').disabled,ref);
   area=await other.details(ref);
   assert.equal(await area.locator('[data-sp-dependency]').getAttribute('data-state'),'ready');
   await area.screenshot({path:path.join(out,'04-relinked-exact-dependency-kk.png'),animations:'disabled'});
   await other.action(ref).click();assert.equal(await other.inserted('support').count(),1);
   await other.details(prerequisite);await other.entry(prerequisite).locator('[data-sp-component-enable]').click();
   await other.p.waitForFunction(ref=>document.querySelector('[data-sp-insert-component="'+ref+'"]').disabled,ref);
   area=await other.details(ref);assert.equal(await area.locator('[data-sp-dependency]').getAttribute('data-state'),'disabled');
   assert.equal(await other.q('[data-sp-field=sizeX]').inputValue(),String(width2));
   await other.details(prerequisite);await other.entry(prerequisite).locator('[data-sp-component-enable]').click();
   await other.p.waitForFunction(ref=>!document.querySelector('[data-sp-insert-component="'+ref+'"]').disabled,ref);
   const conflict=structuredClone(one);conflict.payload[0].size[0]=3.1;
   await other.upload(conflict,'incompatible-version.json');
   await other.q('.sp-status [role=alert]').waitFor();
   assert.deepEqual((await other.download(prerequisite,'unchanged-conflict-v1')).payload,one.payload);
   await other.save();
   await other.p.reload();await other.show();
   await other.inserted('support').click();
   assert.equal(await other.q('[data-sp-field=sizeX]').inputValue(),String(width2));
   assert.equal(await other.action(ref).isEnabled(),true);
   restored=await other.inserted('support').count();
  }finally{await other.c.close();}
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),build:u.href,
   mixedQueryTypes:['name','description','empty','no-result','source'],stockAndAuthoredPreviews:{stock,first,second,width1,width2},
   exactDependencyWaitsForV1:true,disableAndRestore:true,conflictRejectedWithoutMutation:true,localColdReopen:restored===1,errors,foreign},null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
