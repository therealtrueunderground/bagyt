// GUIDE-02.04: compares the helper against a real saved report, then switches
// projects through product controls without reloading the tab.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/guide-saved-context-browser');
assert(web.origin==='http://127.0.0.1:'+web.port&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const errors=[],external=[],checks=[];
const marker='PRIVATE-PREDICTION-6214',conclusion='PRIVATE-CONCLUSION-5703';
let context,p,browser;
const q=s=>p.locator(s),guide=name=>p.getByTestId('guide-'+name);
const engineering=()=>q('[data-sp-studio]'),intelligence=()=>q('[data-int-workspace]');
const shot=name=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
const emptyRE=/(пока нет записей|әзірге жазба жоқ)/i;
const recordRE=/(контактов на последнем шаге|соңғы қадамдағы жанасулар|точек в тестовой части|тексеру бөлігіндегі нүктелер)/i;
async function open(profile,locale,width,href){
 context=await chromium.launchPersistentContext(profile,{locale,viewport:{width,height:900},hasTouch:width<500,
  serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true,
  args:['--disable-dev-shm-usage','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 context.setDefaultTimeout(11200);browser??=context.browser()?.version();
 await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  external.push(u.href);return r.abort();});
 p=openHidden(context.pages()[0])??openHidden(await context.newPage());p.on('pageerror',e=>errors.push(String(e)));
 await p.goto(new URL('?lang='+locale+'#'+href,web).href);browser??=await p.evaluate(()=>navigator.userAgent);
}
async function guideText(tool,start=true){
 await guide('toggle').press('Enter');await p.getByTestId('contest-guide').waitFor();
 assert.equal(await p.getByTestId('contest-guide').getAttribute('data-guide-registry'),'2');
 await q('[data-guide-tool='+tool+']').waitFor();
 if(!start){assert.equal(await guide('reply').count(),0);return;}
 await context.setOffline(true);
 try{
  await guide('start').press('Enter');await guide('reply').waitFor();
  return await guide('reply').innerText();
 }finally{await context.setOffline(false);}
}
async function unguide(){
 await p.keyboard.press('Escape');await guide('panel').waitFor({state:'hidden'});
}
const menu=async tool=>{
 await q('[data-studio-menu=file]').click();await q('[data-studio-command='+tool+']').click();
};
const panel=async tool=>{
 const b=q('[data-sp-panel='+tool+']');if(await b.getAttribute('aria-expanded')!=='true')await b.click();
};
const dataTab=async tool=>{
 await q('[data-int-tab='+tool+']').click();await q('[data-int-tab='+tool+'][aria-pressed=true]').waitFor();
};
async function notebook(){
 const table=q('[data-studio-notebook]');await table.waitFor({state:'attached'});const details=table.locator('xpath=..');
 if(!await table.isVisible())await details.locator(':scope > summary').press('Enter');
 await table.locator('[data-studio-notebook-json]').click();
 const d=q('dialog[open].project-transfer'),raw=await d.locator('[data-transfer-json]').inputValue();
 await p.keyboard.press('Escape');await d.waitFor({state:'hidden'});
 const rows=JSON.parse(raw).entries;assert.equal(rows.length,1);return rows[0];
}
async function expectRecord(tool,label,actual,image){
 const text=await guideText(tool);
 assert.match(text,new RegExp(label+' '+actual+'\\.(?!\\.)','i'));
 assert.match(text,/Записей: 1\.|Жазба саны: 1\./);assert.doesNotMatch(text,/PRIVATE|undefined/);
 if(image)await shot(image);
 await unguide();return text;
}
async function expectNoRecord(tool){
 await guideText(tool,false);await context.setOffline(true);
 try{
  await guide('start').press('Enter');
  const text=await guide('reply').innerText();
  assert.match(text,emptyRE);assert.doesNotMatch(text,recordRE);assert.doesNotMatch(text,/PRIVATE/);
 }finally{await context.setOffline(false);}
 await unguide();
}
async function list(supplied){
 await menu('open');
 if(supplied)await q('[data-project-slot="'+supplied+'"]').waitFor();
 const list=q('[data-project-slot]');await list.first().waitFor();
 const active=q('li[data-current=true] [data-project-slot]');await active.waitFor();
 const actual=await active.getAttribute('data-project-slot');assert(actual);
 return {active:actual,list:await list.evaluateAll(items=>items.map(x=>x.getAttribute('data-project-slot')))};
}
async function select(slot){
 await q('[data-project-slot="'+slot+'"]').click();
}
async function scenario(kind){
 const operator=kind==='engineering',locale=operator?'ru':'kk',other=operator?'kk':'ru';
 const folder=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-guide-work-'));
 try{
  await open(folder,locale,1440,'studio');
  await q('[data-hub-action='+(operator?'engineering-empty':'intelligence')+']').click();
  const workspace=operator?engineering:intelligence;
  await workspace().waitFor();
  const tool=operator?'experiments':'journal';
  const openTool=()=>operator?panel('experiments'):dataTab('journal');
  if(operator){
   await panel('library');await q('[data-sp-insert=plane]').click();await q('[data-sp-insert=box]').click();
   await q('[data-sp-step]').click();await panel('experiments');
   await q('[data-sp-prediction]').fill(marker);await q('[data-sp-conclusion]').fill(conclusion);
   await q('[data-sp-keep-observation]').click();
   await q('[data-sp-stop]').click();
  }else{
   await dataTab('data');
   await q('[data-int-field=epochs]').fill('3');await q('[data-int-field=epochs]').press('Tab');
   await q('[data-int-prediction]').fill(marker);await q('[data-int-run]').click();
   await q('[data-int-snapshot]:enabled').waitFor();await q('[data-int-conclusion]').fill(conclusion);
   await q('[data-int-snapshot]').click();await openTool();
  }
  const report=await notebook(),field=operator?'contacts':'test.n';
  assert.equal(report.prediction,marker);assert.equal(report.conclusion,conclusion);
  const n=report.evidence.attachment.results.find(row=>row[0]===field)[1];
  assert(Number.isInteger(n)&&n>0);
  const firstKeyword=operator?'контактов на последнем шаге':'тексеру бөлігіндегі нүктелер';
  const otherKeyword=operator?'соңғы қадамдағы жанасулар':'точек в тестовой части';
  const savedStatus=q(operator?'[data-sp-save-status]':'[data-int-save-status]');
  await q(operator?'[data-sp-save]':'[data-int-save]').click();
  await savedStatus.getByText(locale==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
  await expectRecord(tool,firstKeyword,n,'01-'+kind+'-actual-saved');
  const before=await list();await select(before.active);await workspace().waitFor();await openTool();
  const reply=await expectRecord(tool,firstKeyword,n);

  // Within this same browsing document, create a truly new project in the same
  // tool. This is not a reload, tab close, or a cleared profile.
  const previousRoot=await workspace().elementHandle();assert(previousRoot);
  await menu('new');await p.waitForFunction(node=>!node.isConnected,previousRoot);
  await workspace().waitFor();await openTool();
  if(operator)assert.equal(await q('[data-sp-object]').count(),0);
  else assert.equal(await q('[data-int-attempt]').count(),0);
  await expectNoRecord(tool);
  await q(operator?'[data-sp-save]':'[data-int-save]').click();
  await savedStatus.getByText(locale==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
  const after=await list(before.active);assert.notEqual(after.active,before.active);
  assert(after.list.includes(before.active));
  await select(before.active);await workspace().waitFor();await openTool();assert.deepEqual(await notebook(),report);
  await expectRecord(tool,firstKeyword,n);
  const reopenURL=p.url();await context.close();context=null;

  await open(folder,other,390,new URL(reopenURL).hash.slice(1));
  await workspace().waitFor();await openTool();
  const restored=await notebook();assert.deepEqual(restored.evidence,report.evidence);
  const raw=await expectRecord(tool,otherKeyword,n,'02-'+kind+'-cold-'+other);
  checks.push({client:'web',kind,field,realValue:n,firstLocale:locale,reopenedLocale:other,
   firstReport:reply,secondReport:raw,distinctLocalSlots:true,noPreviousResultInNewSlot:true,coldProjectSameRecord:true,privateNotesNotShown:true});
 }catch(e){if(p)await shot('failure-'+kind).catch(()=>{});throw e;}
 finally{await context?.close();context=null;await fs.rm(folder,{recursive:true,force:true});}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 try{
  for(const k of ['engineering','intelligence'])await scenario(k);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({outcome:'PASS Web Guide saved context',url:web.href,browser,checks,errors,external,
   notCovered:['native/physical clients','external generative assistants']},null,2)+'\n');
  console.log('PASS actual saved numbers and stale-guide isolation',JSON.stringify(checks));
 }catch(e){await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({url:web.href,checks,errors,external,error:String(e.stack??e)},null,2)+'\n');throw e;}
})().catch(e=>{console.error(e);process.exitCode=1});
