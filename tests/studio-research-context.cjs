const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-research-context');
assert(u.hostname==='127.0.0.1'&&u.protocol==='http:'&&u.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const same=(a,b)=>assert.deepEqual(a,b);
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} vs ${b}`);
const {verifyCareer}=require('./studio-career-helper.cjs');
const idSelector=id=>'[data-testid="'+id+'"]';
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const results=[];
 try{for(const [lang,width,depth] of [['ru',1440,'guided'],['kk',1100,'studio']]){
  const c=await b.newContext({viewport:{width,height:900},locale:lang,reducedMotion:'reduce',serviceWorkers:'block'});
  const outside=[],errors=[];
  await c.route('**/*',r=>{const target=new URL(r.request().url());if(target.origin===u.origin)return r.continue();outside.push(target.origin);return r.abort();});
  await c.addInitScript(mode=>{if(!localStorage.getItem('bagyt-help-mode'))localStorage.setItem('bagyt-help-mode',mode);},depth);
  const p=await c.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(12500);p.on('pageerror',e=>errors.push(e.message));
  const station=id=>q(idSelector('station-'+id)),astro=id=>q(idSelector('astronomy-'+id));
  const locate=(key)=>q('[data-int-'+key+']');
  const shot=name=>p.screenshot({path:path.join(out,lang+'-'+name+'.png'),animations:'disabled'});
  const sw=(key)=>q('[data-int-tab='+key+']').press('Enter');
  const beforeSave=async()=>p.evaluate(()=>new Promise((resolve,reject)=>{
   const lookup=indexedDB.open('bagyt:guest');lookup.onupgradeneeded=()=>lookup.transaction.abort();lookup.onerror=()=>reject(lookup.error);
   lookup.onsuccess=()=>{const db=lookup.result,txn=db.transaction(['heads','snapshots'],'readonly');
    const slots=txn.objectStore('heads').getAll(),versions=txn.objectStore('snapshots').getAllKeys();
    txn.oncomplete=()=>{const state={slots:slots.result,versions:versions.result};db.close();resolve(state);};
    txn.onerror=()=>{db.close();reject(txn.error);};
   };
  }));
  const slot=()=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
  const openHub=()=>p.goto(new URL('?lang='+lang+'#studio',u).href);
  const number=async(locator,v)=>{await locator.fill(String(v));await locator.press('Enter');};
  const dialog=(kind)=>q('dialog[data-sp-study='+kind+'][open]');
  async function study(button,kind,expected){
   await button.press('Enter');const d=dialog(kind);await d.waitFor();
   await d.locator('[data-sp-study-binding='+expected+']').waitFor();
   assert.equal(await d.locator('h2:focus').count(),1);
   for(const level of ['plain','cause','math','research']){
    await d.locator('[data-sp-study-level='+level+']').press('Enter');
    await d.locator('[data-sp-study-topic='+level+']').waitFor();
   }
   return d;
  }
  async function back(d,button,keys=false){
   if(keys)await p.keyboard.press('Escape');else await d.locator('[data-sp-study-return]').press('Enter');
   await d.waitFor({state:'hidden'});assert.equal(await button.evaluate(el=>el===document.activeElement),true);
  }
  async function simulate(d,key,value){
   await d.locator('[data-sp-study-level=math]').press('Enter');
   if(value!==undefined)await number(d.locator('[data-sp-study-input='+key+']'),value);
   return Number(await d.locator('[data-sp-study-trial-value]').getAttribute('data-sp-study-trial-value'));
  }
  async function measure(room){await station('measure').press('Enter');const r=station('result');await r.waitFor();assert.equal(await r.getAttribute('data-result'),room);return r;}
  const names=lang==='ru'?{sample:'Контрольный образец',prediction:'Увеличение выдержки не заменяет питание.',conclusion:'Панель вернула измеримый сигнал.'}:{sample:'Бақылау үлгісі',prediction:'Ұзақ экспозиция қоректі алмастырмайды.',conclusion:'Панель өлшенетін сигналды қайтарды.'};
  try{
   await openHub();await q('[data-hub-action=space]').click();await astro('station-tab').click();const spaceSlot=await slot();assert(spaceSlot);
   assert.equal(await station('select-sample').count(),0);
   await station('add-optics').press('Enter');await number(station('x'),-1.15);
   await station('add-sample').press('Enter');await number(station('x'),.65);await number(station('y'),.85);
   await station('select-sample').press('Enter');
   await q('.station-properties input').first().fill(names.sample);
   await station('prediction').fill(names.prediction);await station('top').press('Enter');
   const fault=await measure('unpowered');await fault.locator('[data-station-no-reading]').waitFor();assert.equal(await fault.locator('[data-station-signal]').count(),0);
   const priorSpace=await beforeSave(),spaceAddress=p.url(),sampleBtn=station('select-sample');
   const errHelp=station('study-result');let d=await study(errHelp,'station','diagnostic');
   assert((await d.locator('[data-sp-study-subject]').innerText()).includes(names.sample));
   await d.locator('[data-sp-study-original-error]').waitFor();assert.equal(await simulate(d,'exposure',8),0);
   await shot('01-station-no-power');
   const blockedCareer=process.env.BAGYT_CAREER_TRIALS==='1'?await verifyCareer(p,d,{
    cases:[{value:8,guess:'blocked',outcome:'blocked',number:null}],lesson:'stellar-distance',shot:()=>shot('01b-astronomer-no-signal')
   }):null;
   await back(d,errHelp,true);
   same(await beforeSave(),priorSpace);assert.equal(await slot(),spaceSlot);assert.equal(p.url(),spaceAddress);
   assert.equal(await sampleBtn.getAttribute('aria-pressed'),'true');assert.equal(await station('y').inputValue(),'0.85');
   assert.equal(await station('top').getAttribute('aria-pressed'),'true');await fault.waitFor();
   assert.equal(await fault.getAttribute('data-result'),'unpowered');assert.equal(await station('snapshot').count(),0);
   await station('add-panel').press('Enter');await sampleBtn.press('Enter');
   const good=await measure('clear'),signal=Number(await good.locator('[data-station-signal]').getAttribute('data-station-signal'));assert(signal>20);
   const localHelp=station('study-object');d=await study(localHelp,'station','inspector');
   near(await simulate(d,'exposure'),signal);const increased=await simulate(d,'exposure',6);assert(increased>signal);
   const spaceCareer=process.env.BAGYT_CAREER_TRIALS==='1'?await verifyCareer(p,d,{
    cases:[{value:6,guess:'more',outcome:'more',number:increased}],lesson:'stellar-distance',shot:()=>shot('01c-astronomer-comparison')
   }):null;
   await back(d,localHelp);same(await beforeSave(),priorSpace);assert.equal(await sampleBtn.getAttribute('aria-pressed'),'true');
   assert.equal(await station('exposure').inputValue(),'4');
   await station('conclusion').fill(names.conclusion);await station('record').press('Enter');assert.equal(await station('snapshot').count(),1);
   same(await beforeSave(),priorSpace);await astro('save').press('Enter');
   await astro('status').getByText(lang==='ru'?'Проект сохранён.':'Жоба сақталды.',{exact:true}).waitFor();
   const savedSpace=await beforeSave();assert.equal(savedSpace.versions.length,priorSpace.versions.length+1);
   await p.reload();await astro('station-tab').click();assert.equal(await slot(),spaceSlot);
   await station('snapshot').waitFor();await station('snapshot').press('Enter');await station('opened').filter({hasText:names.conclusion}).waitFor();
   assert.equal(await station('select-sample').innerText(),names.sample);
   await openHub();await q('[data-hub-action=intelligence]').click();await sw('data');
   const intSlot=await slot();assert(intSlot&&intSlot!==spaceSlot);const intAddress=p.url();
   const type=lang==='ru'?'regression':'classification';await q('[data-int-model]').selectOption(type);
   const startRows=await q('.int-table tbody tr').count(),priorInt=await beforeSave();
   await locate('import').press('Enter');const bad='x,y\n2,abc\n3,1';await locate('csv').fill(bad);await locate('parse').press('Enter');
   await locate('error').waitFor();const msg=await locate('error').innerText();assert(msg.includes('1'));
   const issue=locate('study-error');d=await study(issue,'data-model','diagnostic');
   assert.equal(await d.locator('[data-sp-study-original-error]').innerText(),msg);
   const expected=type==='regression'?2.5:Math.log(4),firstMath=await simulate(d,'loss');near(firstMath,expected);
   await back(d,issue,true);same(await beforeSave(),priorInt);assert.equal(await slot(),intSlot);assert.equal(p.url(),intAddress);
   assert.equal(await q('.int-table tbody tr').count(),startRows);assert.equal(await locate('csv').inputValue(),bad);
   assert.equal(await locate('error').innerText(),msg);
   const csv='x,y\n'+Array.from({length:16},(_,i)=>(i-7)+','+(type==='regression'?3*i-4:i%2)).join('\n');
   await locate('csv').fill(csv);await locate('parse').press('Enter');await locate('error').waitFor({state:'hidden'});
   await number(q('[data-int-field=seed]'),31);await number(q('[data-int-field=epochs]'),12);
   await locate('prediction').fill(lang==='ru'?'Проверю ошибку на тех же строках.':'Қатені сол жолдарда тексеремін.');
   await locate('run').press('Enter');await q('[data-int-snapshot]:enabled').waitFor();
   const testScore=await locate('test').innerText(),epoch=await locate('epoch').innerText();assert.notEqual(testScore,'—');
   const help=locate('study-data');d=await study(help,'data-model','inspector');
   assert.match(await d.locator('[data-sp-study-binding]').innerText(),/16.*seed 31/);
   const math=await simulate(d,'loss',type==='regression'?4:.8);near(math,type==='regression'?8.5:-(Math.log(.8)+Math.log(.25))/2);
   await shot('02-intelligence-working-data');
   const dataCareer=process.env.BAGYT_CAREER_TRIALS==='1'?await verifyCareer(p,d,{
    cases:[{value:type==='regression'?4:.8,guess:type==='regression'?'more':'less',outcome:type==='regression'?'more':'less',number:math}],
    lesson:'sample-variation',shot:()=>shot('02b-data-analyst-comparison')
   }):null;
   await back(d,help);
   same(await beforeSave(),priorInt);assert.equal(await locate('test').innerText(),testScore);assert.equal(await locate('epoch').innerText(),epoch);
   assert.equal(await q('[data-int-field=seed]').inputValue(),'31');assert.equal(await q('.int-table tbody tr').count(),16);
   assert(await q('[data-int-snapshot]').isEnabled());
   const finalNote=lang==='ru'?'Метрика сохранилась после пояснения.':'Түсіндірмеден кейін метрика сақталды.';
   await locate('conclusion').fill(finalNote);await locate('snapshot').press('Enter');same(await beforeSave(),priorInt);
   await locate('save').press('Enter');await locate('save-status').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
   assert.equal((await beforeSave()).versions.length,priorInt.versions.length+1);
   await p.reload();await sw('journal');await locate('attempt').waitFor();assert.equal(await slot(),intSlot);
   await locate('attempt').locator('input').check();await q('.int-compare').getByText(finalNote,{exact:true}).waitFor();
   await sw('data');assert.equal(await q('[data-int-field=seed]').inputValue(),'31');assert.equal(await q('.int-table tbody tr').count(),16);
   same(outside,[]);same(errors,[]);
   results.push({lang,width,depth,space:{returnedSameSlot:true,actualSampleFocusAndSettings:true,noPowerDerived:0,explicitCorrectionSignal:signal,
    readOnlyExercisePreservesScene:true,onlyExplicitSaveOneRevision:true,reopenedObservation:true,...(spaceCareer?{spaceCareer,blockedCareer}:{})},
    intelligence:{type,datasetRows:16,seed:31,negativeRawCsvRetained:true,negativeMessageKept:msg,exercises:2,relevantTestScore:testScore,epoch,
     noRetrainNoDataReplacement:true,onlyExplicitSaveOneRevision:true,reopenedConclusion:true,...(dataCareer?{dataCareer}:{})}});
  }finally{await c.close();}
 }}finally{await b.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:u.href,browser:b.version(),scope:'Web Space station and Intelligence dataset contexts; not every Studio module, task or native client',results},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
