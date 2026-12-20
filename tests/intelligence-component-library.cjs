// Local production Chromium: tools use the same working project and local library.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),dir=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/intelligence-component-library');
assert(web.origin==='http://127.0.0.1:'+web.port&&web.pathname==='/app/'&&dir.startsWith(path.resolve('.cache')+path.sep));
const external=[],errors=[],checks=[];
let c,p,version;
const q=s=>p.locator(s),int=name=>q('[data-int-'+name+']'),tab=name=>q('[data-int-tab='+name+']').press('Enter');
const shelf=()=>q('[data-component-shelf=intelligence]'),ctrl=k=>shelf().locator('[data-component-'+k+']');
const row=ref=>shelf().locator('[data-component-catalog-ref="'+ref+'"]');
const act=(k,ref)=>row(ref).locator('[data-component-'+k+'="'+ref+'"]');
const details=ref=>row(ref).locator(':scope > button');
const state=(ref,s)=>row(ref).and(q('[data-component-state='+s+']')).waitFor();
const number=async loc=>Number((await loc.innerText()).replace(',','.'));
async function open(profile,lang,width,start=web.href){
 c=await chromium.launchPersistentContext(profile,{locale:lang,viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',
  acceptDownloads:true,args:['--disable-dev-shm-usage','--disable-background-networking']});
 version??=c.browser()?.version();c.setDefaultTimeout(11500);
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  external.push(u.href);return r.abort();});
 p=c.pages()[0]??await c.newPage();p.on('pageerror',e=>errors.push(String(e)));
 const u=new URL(start);u.searchParams.set('lang',lang);u.hash||='studio';await p.goto(u.href);
 version??=await p.evaluate(()=>navigator.userAgent);
 const enter=q('[data-hub-action=intelligence]');await enter.or(int('workspace')).first().waitFor();
 if(await enter.count())await enter.press('Enter');
 await int('workspace').waitFor();assert.equal(await int('workspace').getAttribute('lang'),lang);
}
async function catalog(){
 if(await ctrl('shelf-open').getAttribute('aria-expanded')!=='true')await ctrl('shelf-open').press('Enter');
 await ctrl('import').and(q(':enabled')).waitFor();
}
async function reveal(ref){if(await details(ref).getAttribute('aria-expanded')!=='true')await details(ref).press('Enter');}
async function put(ref,k){
 await reveal(ref);await act('insert',ref).press('Enter');
 await shelf().getByRole('status').filter({hasText:/Условия изменены в черновике|Нобайдағы шарттар өзгерді/}).waitFor();
 await int('tab='+k).and(q('[aria-pressed=true]')).waitFor();
 await int('component-origin').filter({hasText:ref}).waitFor();
}
async function create(title,n=1){
 await ctrl('title').fill(title);await ctrl('publish-local').press('Enter');
 const item=ctrl('catalog-ref').locator(':scope > button').filter({hasText:title+' · v'+n+' · '});
 return item.locator('xpath=..').getAttribute('data-component-catalog-ref');
}
const edit=async(name,v)=>{const l=q('[data-int-field='+name+']');await l.fill(String(v));await l.press('Tab');};
async function backup(ref,name){
 await reveal(ref);const event=p.waitForEvent('download');await act('download',ref).click();
 const file=path.join(dir,name+'.json');await (await event).saveAs(file);return fs.readFile(file);
}
async function input(name,bytes){
 await ctrl('import').setInputFiles({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(bytes)});
}
async function journal(downloadName){
 await tab('journal');await int('attempt').waitFor();
 const notebook=q('[data-studio-notebook]'),section=notebook.locator('xpath=..');
 if(await section.getAttribute('open')===null)await section.locator(':scope > summary').press('Enter');
 await notebook.locator('[data-studio-notebook-json]:enabled').click();
 const report=q('dialog[open].project-transfer'),exportWindow=report.locator('[data-transfer-json]');
 const raw=await exportWindow.inputValue(),result=JSON.parse(raw);
 if(downloadName){
  const next=p.waitForEvent('download');await report.getByRole('button',{name:/Скачать файл|Файлды жүктеу/}).click();
  const dl=await next;assert.equal(dl.suggestedFilename(),'bagyt-ml-observations.json');
  const file=path.join(dir,downloadName+'.json');await dl.saveAs(file);assert.equal(await fs.readFile(file,'utf8'),raw);
 }
 await p.keyboard.press('Escape');await report.waitFor({state:'hidden'});return result.entries;
}
async function recordModel(){
 await int('prediction').fill('На исходном учебном наборе ожидается снижение ошибки.');
 await int('run').press('Enter');await int('snapshot').and(q(':enabled')).waitFor();
 assert.match(await int('epoch').innerText(),/12\s*\/\s*12/);
 await int('conclusion').fill('Наблюдение сохранено с исходным разбиением.');
 await int('snapshot').click();
 await int('snapshot').filter({hasText:/\(1\/8\)/}).waitFor();
}
const branches=[
 {key:'circle',id:'stock:circle-right-angle@1',tab:'circle',title:'Собственная окружность',change:()=>q('[data-int-circle-at="180"]').click(),
  exercise:async()=>[await number(int('circle-cos')),await number(int('circle-sin'))],v1:[0,1],v2:[-1,0]},
 {key:'sample',id:'stock:sample-threshold@1',tab:'study',title:'Собственная выборка',change:async()=>{
  const field=q('[data-int-study-field=threshold]');await field.fill('3');await field.press('Tab');},
  exercise:()=>number(int('study-point')),v1:.625,v2:.25},
 {key:'algorithm',id:'stock:algorithm-first-match@1',tab:'algorithms',title:'Собственный поиск',change:async()=>{
  await int('search-key').fill('-4');await int('search-key').press('Tab');},
  exercise:async()=>{
   const details=int('algorithms').locator('details');
   if(await details.getAttribute('open')===null)await details.locator('summary').press('Enter');
   return Number((await int('search-result').innerText()).split(':').at(-1));
  },v1:0,v2:3},
 {key:'training',id:'stock:model-regression@1',tab:'data',title:'Собственная скорость обучения',change:()=>edit('epochs',5),
  exercise:async()=>{
   await int('run').press('Enter');await int('snapshot').and(q(':enabled')).waitFor();
   const actual=Number((await int('epoch').innerText()).split('/')[0]);
   assert(Number.isFinite(await number(int('test'))));
   return actual;
  },v1:12,v2:5},
];
async function authoredVariants(first,second){
 const portable=[];
 for(const b of branches){
  await ctrl('source').selectOption('stock');await put(b.id,b.tab);await ctrl('source').selectOption('local');
  const first=await create(b.title),one=await backup(first,b.key+'-v1');
  await b.change();await ctrl('base').selectOption(first);
  const second=await create(b.title,2),two=await backup(second,b.key+'-v2');
  assert.equal(second,first.replace('@1','@2'));
  assert.notDeepEqual(JSON.parse(one).payload.settings,JSON.parse(two).payload.settings);
  assert.deepEqual(await backup(first,b.key+'-unchanged-v1'),one);
  await reveal(second);await act('enable',second).press('Enter');await state(second,'disabled');await state(first,'ready');
  await put(first,b.tab);assert.deepEqual(await b.exercise(),b.v1);
  await reveal(second);assert.equal(await act('insert',second).isDisabled(),true);
  await act('enable',second).press('Enter');await state(second,'ready');await put(second,b.tab);assert.deepEqual(await b.exercise(),b.v2);
  portable.push({branch:b,first,second,one,two});
 }
 await int('save').press('Enter');await int('save-status').getByText('Сохранено',{exact:true}).waitFor();
 const saved=p.url();await c.close();c=null;
 await open(first,'kk',390,saved);await catalog();await ctrl('source').selectOption('local');
 for(const data of portable){await state(data.first,'ready');await state(data.second,'ready');}
 await tab('data');assert.equal(await q('[data-int-field=epochs]').inputValue(),'5');
 await c.close();c=null;

 await open(second,'kk',390);await catalog();await ctrl('source').selectOption('local');
 for(const {branch,first,second,one,two} of portable){
  assert.equal(await row(first).count(),0);
  await input('portable-v2',two);await state(second,'ready');await put(second,branch.tab);assert.deepEqual(await branch.exercise(),branch.v2);
  await input('portable-v1',one);await state(first,'ready');assert.deepEqual(await backup(first,branch.key+'-restored-v1'),one);
  await put(first,branch.tab);assert.deepEqual(await branch.exercise(),branch.v1);
 }
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 const result={outcome:'PASS Web authored variants',url:web.href,browser:version,checks:portable.map(p=>({kind:p.branch.key,
  observedV1:p.branch.v1,observedV2:p.branch.v2,exactDisabledRestored:true,bothImportedIndependently:true,immutableOriginal:true})),
  coldKK390:true,errors,external};
 await fs.writeFile(path.join(dir,'result.json'),JSON.stringify(result,null,2)+'\n');
 console.log(result);
}
const picture=async(name,target)=>target?target.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'}):
 p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
async function matrix(){
 const panel=q('details.int-extra').filter({has:int('matrix-result')});
 if(await panel.getAttribute('open')===null)await panel.locator('summary').press('Enter');
 return int('matrix-result').innerText();
}
async function rows(){
 await tab('data');
 return p.locator('.int-table tbody input').evaluateAll(all=>all.map(x=>x.value));
}
(async()=>{
 await fs.mkdir(dir,{recursive:true});const first=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-int-lib-'));
 const second=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-int-import-'));
 try{
  await open(first,'ru',1440);await catalog();
  if(process.argv.includes('--authored-remaining')){await authoredVariants(first,second);return;}
  if(process.argv.includes('--journal-only')){
   await put('stock:model-regression@1','data');await recordModel();
   const before=await journal('recorded-observation');
   assert.equal(before.length,1);assert.equal(before[0].evidence.attachment.parameters.find(p=>p[0]==='epochs')[1],12);
   await put('stock:parabola@1','plot');assert.deepEqual(await journal(),before);
   assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
   const focused={outcome:'PASS focused Web journal export',url:web.href,browser:version,actualModelEpochs:12,
    openedCollapsedNotebookByKeyboard:true,downloadAndPreviewExact:true,previousRecordUnchanged:true,external,errors};
   await fs.writeFile(path.join(dir,'result.json'),JSON.stringify(focused,null,2)+'\n');console.log(focused);
   return;
  }
  const values=await rows();assert.equal(values.length,60);await tab('plot');
  await ctrl('source').selectOption('stock');await ctrl('query').fill('Парабола площадь');
  assert.equal(await ctrl('catalog-ref').count(),1);
  await reveal('stock:parabola@1');
  const canvas=row('stock:parabola@1').locator('[data-math-preview=function] canvas');
  await canvas.waitFor();
  await p.waitForFunction(()=>{const c=document.querySelector('[data-math-preview=function] canvas');if(!c||c.width<100)return false;
   const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   for(let i=0;i<a.length;i+=4)if(a[i]===21&&a[i+1]===94&&a[i+2]===194)return true;return false;});
  await picture('01-function-preview-real-samples',canvas);
  await put('stock:parabola@1','plot');
  assert.equal(await number(int('value')),9);assert.equal(await number(int('derivative')),8);
  assert(Math.abs(await number(int('integral'))-22/3)<.0001);
  await ctrl('query').fill('');await ctrl('source').selectOption('local');
  const exact1=await create('Парабола моей работы'),one=await backup(exact1,'function-v1');
  await edit('a',3);assert.equal(await number(int('value')),13);
  await ctrl('base').selectOption(exact1);const exact2=await create('Парабола моей работы',2);
  const two=await backup(exact2,'function-v2');assert.equal(JSON.parse(two).payload.settings.a,3);
  assert.deepEqual(await backup(exact1,'function-v1-after-v2'),one);
  await ctrl('source').selectOption('stock');await put('stock:matrix-shear@1','plot');
  assert.match(await matrix(),/\(3; 1\)/);assert.equal(await int('component-family').inputValue(),'matrix');
  await ctrl('source').selectOption('local');await ctrl('requires').selectOption(exact1);
  const bundle=await create('Матрица и точная кривая'),bundleBytes=await backup(bundle,'matrix-requires-function-v1');
  assert.deepEqual(JSON.parse(bundleBytes).dependencies,[exact1]);
  await reveal(exact1);await act('enable',exact1).press('Enter');await state(exact1,'disabled');await state(exact2,'ready');await state(bundle,'missing');
  await reveal(bundle);assert.equal(await act('insert',bundle).isDisabled(),true);assert.equal(await number(int('value')),13);
  await reveal(exact1);await act('enable',exact1).press('Enter');await state(bundle,'ready');await put(bundle,'plot');
  assert.equal(await number(int('value')),9);assert.match(await matrix(),/\(3; 1\)/);
  await q('[data-studio-history-action=undo]').press('Enter');assert.equal(await number(int('value')),13);
  await q('[data-studio-history-action=redo]').press('Enter');assert.equal(await number(int('value')),9);
  checks.push({point:9,derivative:8,area:'22/3',matrix:[3,1],versions:[9,13],refusedDisabledExactVersion:true,
   preservedOtherRevision:true,undoRedo:true,pinnedPackage:true});

  await ctrl('source').selectOption('stock');await put('stock:circle-right-angle@1','circle');
  assert.equal(await number(int('circle-sin')),1);assert.equal(await number(int('circle-cos')),0);
  assert.equal(await int('circle-tan').innerText(),'—');assert.match(await int('circle-xy').innerText(),/\(0; 2\)/);
  await put('stock:sample-threshold@1','study');assert.equal(await number(int('study-point')),.625);
  await int('study-snapshot').press('Enter');await int('study-saved').waitFor();
  await put('stock:algorithm-first-match@1','algorithms');assert.equal(await int('search-key').inputValue(),'-5');
  await int('algorithms').locator('summary').press('Enter');assert.match(await int('search-result').innerText(),/: 0$/);
  await int('sort-next').press('Enter');assert.match(await int('sort-step').innerText(),/^1\s*\//);
  await reveal('stock:model-three-neurons@1');
  await row('stock:model-three-neurons@1').locator('[data-component-placement-reason]').filter({hasText:'только метки 0 и 1'}).waitFor();
  assert.equal(await act('insert','stock:model-three-neurons@1').isDisabled(),true);
  await put('stock:model-regression@1','data');assert.deepEqual(await rows(),values);
  assert.equal(await q('[data-int-field=epochs]').inputValue(),'12');
  await recordModel();const original=await journal('recorded-observation');
  assert.equal(original.length,1);assert.equal(original[0].evidence.attachment.parameters.find(a=>a[0]==='epochs')[1],12);
  await put('stock:parabola@1','plot');assert.deepEqual(await journal(),original);
  await int('save').press('Enter');await int('save-status').getByText('Сохранено',{exact:true}).waitFor();
  const savedURL=p.url();await c.close();c=null;

  await open(first,'kk',390,savedURL);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(await number(int('value')),9);assert.match(await matrix(),/\(3; 1\)/);
  await tab('circle');assert.equal(await int('circle-tan').innerText(),'—');
  await tab('study');assert.equal(await number(int('study-point')),.625);await int('study-saved').waitFor();
  await tab('algorithms');assert.equal(await int('search-key').inputValue(),'-5');
  await int('algorithms').locator('summary').press('Enter');assert.match(await int('search-result').innerText(),/: 0$/);
  assert.deepEqual(await rows(),values);
  const reopened=await journal();
  assert.deepEqual(reopened.map(r=>r.evidence),original.map(r=>r.evidence));
  assert.deepEqual(reopened.map(r=>r.id),original.map(r=>r.id));
  await catalog();await ctrl('source').selectOption('local');await state(exact1,'ready');await state(exact2,'ready');
  await picture('02-cold-kk-390-old-observation',int('attempt'));
  checks.push({circle:[0,2],tangentUndefined:true,sample:5/8,searchIndex:0,oneSortComparison:true,training12Epochs:true,
   incompatibleLabelsBlocked:true,coldBrowser:'kk390',oldDataAndMeasurementUnchanged:true});
  await c.close();c=null;

  await open(second,'kk',390);const untouchedPlot=await number(int('value'));await catalog();await ctrl('source').selectOption('local');
  await input('dependency-without-v1',bundleBytes);await state(bundle,'missing');
  await input('only-v2',two);await state(exact2,'ready');await state(bundle,'missing');
  await reveal(bundle);assert.equal(await act('insert',bundle).isDisabled(),true);
  const damaged=JSON.parse(one);damaged.payload.settings.a='2';
  await input('invalid-data-type',JSON.stringify(damaged));await q('[data-component-shelf-issue=invalid]').waitFor();
  assert.equal(await row(exact1).count(),0);assert.equal(await number(int('value')),untouchedPlot);
  await input('exact-v1',one);await state(exact1,'ready');await state(bundle,'ready');await put(bundle,'plot');
  assert.equal(await number(int('value')),9);assert.match(await matrix(),/\(3; 1\)/);
  assert.deepEqual(await backup(exact1,'restored-original-definition'),one);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  checks.push({v2DoesNotReplaceMissingV1:true,wrongNumberTypeRejectedWithoutChangingPlot:true,exactRecoveryChangesBothIntendedTools:true});
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({outcome:'PASS Web Intelligence catalogue subset',url:web.href,browser:version,checks,external,errors,
   notCovered:['native or physical device','all disciplines','publishing components or running arbitrary code']},null,2)+'\n');
  console.log('PASS Intelligence local components',JSON.stringify(checks));
 }catch(error){if(p)await picture('failure').catch(()=>{});await fs.writeFile(path.join(dir,'failure.json'),
  JSON.stringify({checks,error:String(error.stack??error),external,errors},null,2)+'\n');throw error;}
 finally{await c?.close();for(const profile of [first,second])await fs.rm(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
