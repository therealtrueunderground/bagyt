// Local production Web. All sources and records in this test are synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/astronomy-observation-library');
assert(web.origin==='http://127.0.0.1:'+web.port&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const errors=[],outer=[],checks=[];
let context,page,browser;
const q=s=>page.locator(s),id=(tool,name)=>page.getByTestId(tool+'-'+name),a=k=>id('astronomy',k),m=k=>id('mission',k),f=k=>id('photometry',k);
const shelf=()=>q('[data-component-shelf=observations]'),ctl=name=>shelf().locator('[data-component-'+name+']');
const row=ref=>shelf().locator('[data-component-catalog-ref="'+ref+'"]');
const action=(name,ref)=>row(ref).locator('[data-component-'+name+'="'+ref+'"]');
const details=ref=>row(ref).locator(':scope > button');
const state=(ref,s)=>row(ref).and(q('[data-component-state='+s+']')).waitFor();
const tab=name=>a(name+'-tab').press('Enter');
const ratio=async()=>Number(await f('ratio').getAttribute('data-value'));
const phase=async spot=>Number(await a('fraction-'+spot).getAttribute('data-value'));
async function open(folder,locale,w,route=web.href){
 context=await chromium.launchPersistentContext(folder,{locale,viewport:{width:w,height:900},hasTouch:w<500,
  serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true,args:['--disable-background-networking','--disable-dev-shm-usage']});
 context.setDefaultTimeout(11500);browser??=context.browser()?.version();
 await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  outer.push(u.href);return r.abort();});
 page=context.pages()[0]??await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
 const u=new URL(route);u.searchParams.set('lang',locale);u.hash||='studio/space/observations';await page.goto(u.href);
 browser??=await page.evaluate(()=>navigator.userAgent);
 await a('workspace').waitFor();assert.equal(await a('workspace').getAttribute('lang'),locale);await tab('moon');
}
async function catalog(){
 if(await ctl('shelf-open').getAttribute('aria-expanded')!=='true')await ctl('shelf-open').press('Enter');
 await ctl('import').and(q(':enabled')).waitFor();
}
async function reveal(ref){if(await details(ref).getAttribute('aria-expanded')!=='true')await details(ref).press('Enter');}
async function apply(ref,tool){
 await reveal(ref);await action('insert',ref).press('Enter');
 await shelf().getByRole('status').filter({hasText:/Условия изменены в черновике|Нобайдағы шарттар өзгерді/}).waitFor();
 await a(tool+'-tab').and(q('[aria-pressed=true]')).waitFor();
 await q('[data-astro-template-origin]').filter({hasText:ref}).waitFor();
}
async function define(title,revision=1){
 await ctl('title').fill(title);await ctl('publish-local').press('Enter');
 const entry=ctl('catalog-ref').locator(':scope > button').filter({hasText:title+' · v'+revision+' · '});
 return entry.locator('xpath=..').getAttribute('data-component-catalog-ref');
}
async function file(ref,name){
 await reveal(ref);const next=page.waitForEvent('download');await action('download',ref).click();
 const dl=await next, filename=path.join(out,name+'.json');await dl.saveAs(filename);
 return fs.readFile(filename);
}
async function importFile(name,content){await ctl('import').setInputFiles({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(content)});}
const shot=(name,loc)=>loc?loc.screenshot({path:path.join(out,name+'.png'),animations:'disabled'}):
 page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
async function notebook(){
 const panel=q('[data-studio-notebook]');
 await panel.waitFor({state:'attached'});
 if(!await panel.isVisible())await panel.locator('xpath=..').locator(':scope > summary').press('Enter');
 await panel.locator('[data-studio-notebook-json]:enabled').click();
 const exportDialog=q('dialog[open].project-transfer');
 const report=JSON.parse(await exportDialog.locator('[data-transfer-json]').inputValue());
 await page.keyboard.press('Escape');await exportDialog.waitFor({state:'hidden'});return report.entries;
}
async function spectrumRecord(source,expectedBudget){
 await m('goal').fill('Сравнить две условные цветовые полосы.');
 await m('prediction').fill('Сравниваю показания двух условных полос.');
 await m('target').selectOption(source);await m('band').selectOption('blue');await m('measure').click();
 await m('band').selectOption('red');await m('measure').click();
 assert.equal(await m('reading').count(),2);
 assert.equal(await m('remaining').getAttribute('data-value'),String(expectedBudget-6));
 await m('assessment').selectOption(source);
 await m('conclusion').fill('Сравниваются наблюдения вымышленного источника.');
 await m('record').click();await m('history').first().waitFor();
 const reports=await notebook();
 const selected=reports.find(row=>row.evidence.attachment.parameters.some(([name])=>name.includes('.'+source+'.')));
 assert(selected);
 assert.equal(selected.evidence.attachment.parameters.find(([name])=>name==='budget')[1],expectedBudget);
 return selected;
}
async function spectrumAuthors(primary,other){
 await catalog();await ctl('source').selectOption('stock');await apply('stock:spectrum-colour-bands@1','mission');
 await ctl('source').selectOption('local');const v1=await define('Авторский спектральный план'),one=await file(v1,'spectral-v1');
 assert.equal(JSON.parse(one).payload.settings.budget,12);
 await m('budget').press('ArrowRight');await m('budget').press('ArrowRight');
 await m('source-V-04').uncheck();await m('source-S-29').check();
 await ctl('base').selectOption(v1);const v2=await define('Авторский спектральный план',2),two=await file(v2,'spectral-v2');
 assert.deepEqual(JSON.parse(two).payload.settings,{sources:['L-17','S-29'],budget:14});
 assert.deepEqual(await file(v1,'spectral-v1-untouched'),one);
 await reveal(v2);await action('enable',v2).press('Enter');await state(v2,'disabled');await state(v1,'ready');
 await apply(v1,'mission');const earlier=await spectrumRecord('V-04',12);await reveal(v2);
 assert.equal(await action('insert',v2).isDisabled(),true);
 await action('enable',v2).press('Enter');await state(v2,'ready');
 assert.equal(await action('insert',v2).isDisabled(),true); // No replacing a live measured plan.
 page.once('dialog',dialog=>dialog.accept());await m('new').click();
 await m('reading').first().waitFor({state:'detached'});assert.equal(await m('history').count(),1);
 await apply(v2,'mission');const recent=await spectrumRecord('S-29',14);
 const savedReports=await notebook();
 assert(savedReports.some(r=>r.id===earlier.id)&&savedReports.some(r=>r.id===recent.id));
 assert.deepEqual(savedReports.find(r=>r.id===earlier.id).evidence,earlier.evidence);
 await a('save').click();await a('status').getByText('Проект сохранён.',{exact:true}).waitFor();
 const route=page.url();await context.close();context=null;
 await open(primary,'kk',390,route);await tab('mission');
 await q('[data-astro-template-origin]').filter({hasText:v2}).waitFor();const cold=await notebook();
 assert.deepEqual(cold.map(r=>r.evidence),savedReports.map(r=>r.evidence));
 await context.close();context=null;
 await open(other,'kk',390);await catalog();await ctl('source').selectOption('local');assert.equal(await row(v1).count(),0);
 await importFile('spectrum-v2',two);await state(v2,'ready');await apply(v2,'mission');
 assert.equal(await m('budget').inputValue(),'14');assert.equal(await m('source-S-29').isChecked(),true);assert.equal(await m('reading').count(),0);
 await importFile('spectrum-v1',one);await state(v1,'ready');await apply(v1,'mission');
 assert.equal(await m('budget').inputValue(),'12');assert.equal(await m('source-V-04').isChecked(),true);assert.equal(await m('reading').count(),0);
 assert.deepEqual(await file(v1,'spectral-restored-v1'),one);
 assert.deepEqual(outer,[]);assert.deepEqual(errors,[]);
 const result={outcome:'PASS two authored spectrum versions in Web',url:web.href,browser,conditions:['V-04 at 12','S-29 at 14'],
  originalPackageUnchanged:true,existingMeasurementsProtected:true,coldKK390BothReportsUnchanged:true,bothPortable:true,outer,errors};
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
 console.log(result);
}
async function addMoonRecord(){
 await a('question').fill('Будет ли диск полностью освещён?');
 await a('prediction').fill('В условии B ожидаю полный диск.');
 await a('conclusion').fill('Наблюдения сравнивают две доли, а не календарные даты.');
 await a('record').click();await a('live').waitFor();await a('live').click();
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const primary=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-observation-components-'));
 const other=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-observation-restore-'));
 try{
  await open(primary,'ru',1440);await catalog();
  if(process.argv.includes('--authored-spectrum')){await spectrumAuthors(primary,other);return;}
  await ctl('source').selectOption('stock');await ctl('query').fill('четверти полнолунию');
  assert.equal(await ctl('catalog-ref').count(),1);
  await reveal('stock:moon-quarter-full@1');
  const moon=row('stock:moon-quarter-full@1').locator('[data-astro-preview=moon]');
  await moon.locator('canvas').last().waitFor();assert.equal(await moon.locator('canvas').count(),2);
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-astro-preview=moon] canvas')).every(c=>{
   const {width:w,height:h}=c;if(w<10||h<10)return false;
   return c.getContext('2d').getImageData(Math.floor(w/2),Math.floor(h/2),1,1).data[3]===255;
  }));
  await shot('01-actual-discs',moon);
  await apply('stock:moon-quarter-full@1','moon');assert.equal(await phase('a'),.5);assert.equal(await phase('b'),1);
  await ctl('query').fill('');await ctl('source').selectOption('local');
  const v1=await define('Два положения Луны'),one=await file(v1,'moon-v1');
  await apply(v1,'moon');await addMoonRecord();assert.equal(await phase('b'),1);
  await a('angle-b-270').press('Enter');
  // The number follows the button a moment later; a lost press still fails here.
  await a('fraction-b').and(q('[data-value="0.500000"]')).waitFor();assert.equal(await phase('b'),.5);
  await ctl('base').selectOption(v1);const v2=await define('Два положения Луны',2),two=await file(v2,'moon-v2');
  assert.equal(JSON.parse(two).payload.settings.b.angle,270);
  assert.deepEqual(await file(v1,'moon-v1-unchanged'),one);
  assert.deepEqual(Object.keys(JSON.parse(one).payload.settings).sort(),['a','b']);
  checks.push({realMoonDiscs:true,oldFraction:1,newFraction:.5,previousDefinitionNotOverwritten:true});

  await ctl('source').selectOption('stock');await apply('stock:photometry-background@1','photometry');
  assert.equal(await ratio(),4);
  await f('question').fill('Что меняется с расстоянием?');await f('prediction').fill('Поток уменьшается.');
  await f('conclusion').fill('При настройках исходного опыта отношение равно четырём.');await f('record').click();
  const firstPhotometry=await notebook();assert.equal(firstPhotometry.length,1);
  assert.equal(firstPhotometry[0].evidence.attachment.results.at(-1)[1],4);
  const b=q('[data-studio-field=photo-b-distance]');await b.fill('6');await b.press('Enter');assert.equal(await ratio(),9);
  await ctl('source').selectOption('local');await ctl('requires').selectOption(v1);
  const pair=await define('Фотометрия и исходная Луна'),bundle=await file(pair,'photometry-with-exact-moon');
  assert.deepEqual(JSON.parse(bundle).dependencies,[v1]);
  await reveal(v1);await action('enable',v1).press('Enter');await state(v1,'disabled');await state(v2,'ready');await state(pair,'missing');
  await reveal(pair);assert.equal(await action('insert',pair).isDisabled(),true);assert.equal(await ratio(),9);
  await reveal(v1);await action('enable',v1).press('Enter');await state(pair,'ready');await apply(pair,'photometry');assert.equal(await ratio(),9);
  assert.deepEqual(await notebook(),firstPhotometry);
  await tab('moon');assert.equal(await phase('b'),1);await q('[data-astro-template-origin]').filter({hasText:v1}).waitFor();
  checks.push({firstOutput:4,secondOutput:9,afterRecoveryMoonFraction:1,dependsOnExactV1:true,oldPhotometryUnchanged:true});

  await ctl('source').selectOption('stock');await reveal('stock:spectrum-colour-bands@1');
  const sketch=row('stock:spectrum-colour-bands@1').locator('[data-astro-preview=spectrum]');
  assert.deepEqual(await sketch.locator('[data-preview-source] h5').allTextContents(),['L-17','V-04']);
  assert.equal(await sketch.locator('.mission-bar').count(),4);await shot('02-actual-spectral-preview',sketch);
  await apply('stock:spectrum-colour-bands@1','mission');
  assert.equal(await m('reading').count(),0);
  assert.equal(await m('source-L-17').isChecked(),true);assert.equal(await m('source-V-04').isChecked(),true);
  await m('goal').fill('Сравнить две полосы вымышленного источника.');await m('prediction').fill('Синяя полоса будет больше красной.');
  await m('target').selectOption('L-17');await m('band').selectOption('blue');await m('measure').click();
  await m('band').selectOption('red');await m('measure').click();
  const raw=await m('reading').allTextContents();assert.equal(raw.length,2);
  await reveal('stock:spectrum-colour-bands@1');assert.equal(await action('insert','stock:spectrum-colour-bands@1').isDisabled(),true);
  await row('stock:spectrum-colour-bands@1').locator('[data-component-placement-reason]').filter({hasText:'уже есть измерения'}).waitFor();
  assert.deepEqual(await m('reading').allTextContents(),raw);
  await m('conclusion').fill('Получены две цветовые полосы вымышленного источника.');
  await m('assessment').selectOption('L-17');await m('classify').selectOption('blue');await m('record').click();
  await m('history').waitFor();const spectrum=await notebook();assert.equal(spectrum.length,1);
  await a('save').click();await a('status').getByText('Проект сохранён.',{exact:true}).waitFor();
  const current=page.url();await context.close();context=null;

  await open(primary,'kk',390,current);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(await phase('b'),1);await q('[data-astro-template-origin]').filter({hasText:v1}).waitFor();
  await tab('photometry');assert.equal(await ratio(),9);await q('[data-astro-template-origin]').filter({hasText:pair}).waitFor();
  const reopenedPhoto=await notebook();assert.deepEqual(reopenedPhoto.map(r=>r.evidence),firstPhotometry.map(r=>r.evidence));
  await tab('mission');await m('history').waitFor();assert.equal(await m('reading').count(),2);
  assert.deepEqual((await notebook()).map(r=>r.evidence),spectrum.map(r=>r.evidence));await shot('03-saved-spectrum-kk-390',m('history'));
  checks.push({workingSeriesUnaffectedByDeniedReplacement:true,spectrumReadings:2,recordedSpectralReport:true,coldKK390Identical:true});
  await context.close();context=null;

  await open(other,'kk',390);const untouched=await phase('b');await catalog();await ctl('source').selectOption('local');
  await importFile('photometry-bundle',bundle);await state(pair,'missing');await importFile('only-newer-v2',two);await state(v2,'ready');await state(pair,'missing');
  await reveal(pair);assert.equal(await action('insert',pair).isDisabled(),true);
  const json=JSON.parse(one);json.payload.settings.a.angle=450;
  await importFile('wrong-value',JSON.stringify(json));await shelf().locator('[data-component-shelf-issue=invalid]').waitFor();
  assert.equal(await row(v1).count(),0);assert.equal(await phase('b'),untouched);
  await importFile('exact-v1',one);await state(pair,'ready');await apply(pair,'photometry');assert.equal(await ratio(),9);await tab('moon');assert.equal(await phase('b'),1);
  checks.push({otherProfile:true,wrongAngleNoMutation:true,exactRestorationByFile:true});
  assert.deepEqual(outer,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({outcome:'PASS Web astronomy observation catalogue',url:web.href,browser,checks,outer,errors,
   notCovered:['native and physical clients','absolute telescope calibration','other astronomical domains']},null,2)+'\n');
  console.log('PASS safe astronomy observation templates',JSON.stringify(checks));
 }catch(error){if(page)await shot('failure').catch(()=>{});await fs.writeFile(path.join(out,'failure.json'),
  JSON.stringify({checks,error:String(error.stack??error),outer,errors},null,2)+'\n');throw error;}
 finally{await context?.close();for(const p of [primary,other])await fs.rm(p,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
