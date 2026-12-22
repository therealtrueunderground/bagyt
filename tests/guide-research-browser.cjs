const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46345/');
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a4/guide';
assert.equal(base.hostname,'127.0.0.1');
const samples=[
 {action:'engineering',screen:'[data-sp-studio]',critical:'[data-sp-save]',href:'#learn/sorter-observation',label:{ru:/сигнал присутствия/i,kk:/бар-жоғын білдіретін/i}},
 {action:'program',screen:'[data-sp-studio]',critical:'[data-sp-save]',href:'#learn/logic-condition',label:{ru:/Начни с первого сообщения/i,kk:/Алғашқы тексеру хабарламасынан/i}},
 {action:'intelligence',screen:'[data-int-workspace]',critical:'[data-int-save]',href:'#learn/observation-data',label:{ru:/проверяемый вопрос о данных/i,kk:/Деректер туралы тексерілетін/i}},
 {action:'space',screen:'[data-testid=astronomy-workspace]',critical:'[data-testid=astronomy-save]',href:'#learn/moon-phases',label:{ru:/положения A и B/i,kk:/A мен B күйлерін/i}},
 {action:'geometry',screen:'[data-geo-workspace]',critical:'[data-geo-save]',href:'#learn/station-scale',label:{ru:/вид вектора/i,kk:/Вектордың бір көрінісін/i}},
];
(async()=>{fs.mkdirSync(out,{recursive:true});const b=await chromium.launch(),results=[];
try{for(const [lang,width] of [['ru',1440],['kk',390]])for(const s of samples.filter(s=>!process.env.BAGYT_GUIDE_CASE||s.action===process.env.BAGYT_GUIDE_CASE)){
const ctx=await b.newContext({viewport:{width,height:900}}),p=openHidden(await ctx.newPage()),external=[];p.setDefaultTimeout(5000);
const by=id=>p.getByTestId(id),dialogs=[];
p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==base.origin)external.push(r.url());});
try{
 const u=new URL(base);u.searchParams.set('lang',lang);u.hash=['engineering','program'].includes(s.action)?'#learn/conveyor-motion':'#studio';
 await p.goto(u.href);
 if(['engineering','program'].includes(s.action))await p.locator('[data-learning-open-studio]').click();
 else await p.locator('[data-hub-action='+s.action+']').click();
 await p.locator(s.screen).waitFor();
 if(s.action==='engineering'){
  await p.locator('[data-sp-object=sensor]').first().click();
 }
 if(s.action==='program'){
  await p.locator('[data-sp-panel=program]').click();
  await p.locator('[data-logic-text]').fill('BROKEN_TEST_INPUT');
  await p.locator('[data-sp-play]').click();
  await p.locator('.sp-notice').waitFor();
 }
 const toggle=by('guide-toggle');await toggle.waitFor();const critical=await p.locator(s.critical).boundingBox(),r=await toggle.boundingBox();
 assert(critical&&r);
 const dockTarget=await toggle.evaluate(e=>e.parentElement.id);
 assert.equal(dockTarget,width===1440?'studio-guide-target':'compact-guide-target');
 const disjoint=(a,b)=>a.x+a.width<=b.x||a.x>=b.x+b.width||a.y+a.height<=b.y||a.y>=b.y+b.height;
 assert(disjoint(r,critical));
 if(['program','engineering'].includes(s.action)){
   const status=await p.locator('[data-sp-save-status]').boundingBox();
   assert(status&&disjoint(r,status));
 }
 await toggle.focus();await p.keyboard.press('Enter');await by('guide-panel').waitFor();
 await by('guide-local-only').waitFor();
 // The loaded UI must produce further guidance with browser connectivity disabled.
 await ctx.setOffline(true);
 await by(s.action==='program'?'guide-problem':'guide-start').focus();await p.keyboard.press('Enter');
 await by('guide-reply').waitFor();assert.match(await by('guide-reply').innerText(),s.label[lang]);
 const first=await by('guide-reply').innerText();assert.doesNotMatch(first,/BROKEN_TEST_INPUT/);
 await by('guide-next').focus();await p.keyboard.press('Enter');
 assert.notEqual(await by('guide-reply').innerText(),first);
 assert.equal(await by('guide-learning-link').getAttribute('href'),s.href);
 if(s.action==='geometry'){
   for(const prompt of lang==='ru'?
    ['Какая температура на улице завтра?','Есть ли в BAĞYT редактор голограмм?']:
    ['Ертең далада неше градус болады?','BAĞYT ішінде голограмма редакторы бар ма?']){
    await by('guide-input').fill(prompt);
    await by('guide-send').click();
    await by('guide-reply').locator('xpath=self::*[@data-guide-unverified="true"]').waitFor();
    assert.match(await by('guide-reply').innerText(),lang==='ru'?/помогаю с BAĞYT.*не нашёл/i:/BAĞYT бойынша.*таппадым/i);
    assert.equal(await by('guide-learning-link').count(),0);
    assert.equal(await by('guide-next').count(),0);
   }
   await p.screenshot({path:out+'/'+lang+'-guide-unverified.png'});
   await by('guide-start').click();
   assert.equal(await by('guide-learning-link').getAttribute('href'),s.href);
 }
 await p.screenshot({path:out+'/'+lang+'-'+s.action+'.png'});
 await p.keyboard.press('Escape');await by('guide-panel').waitFor({state:'hidden'});
 assert.equal(await toggle.evaluate(e=>e===document.activeElement),true);
 await ctx.setOffline(false);
 if(s.action==='program')p.on('dialog',async dialog=>{
   dialogs.push(dialog.message());
   if(dialog.type()==='confirm'&&/несохранён|несохранен|сақталмаған/i.test(dialog.message()))await dialog.accept();
   else await dialog.dismiss();
 });
 await toggle.press('Enter');await by('guide-learning-link').focus();await p.keyboard.press('Enter');
 if(s.action==='program'&&!await p.locator('[data-lesson=logic-condition]').isVisible()){
  // The shared project shelf may still be committing its local draft.
  // Wait briefly and retry the same user control only if still in Studio.
  await p.waitForTimeout(550);
  if(await p.locator(s.screen).isVisible()){
   if(!await by('guide-panel').isVisible())await toggle.press('Enter');
   await by('guide-learning-link').focus();await p.keyboard.press('Enter');
  }
 }
 const sameLesson=p.locator('[data-lesson='+s.href.split('/').at(-1)+']');
 await sameLesson.waitFor();
 let changedLanguage=false;
 if(s.action==='geometry'){
   await p.getByRole('button',{name:lang==='ru'?'Настройки':'Баптаулар',exact:true}).click();
   const prefs=p.locator('dialog.preferences-dialog[open]');
   const next=lang==='ru'?'kk':'ru';
   await prefs.locator('.preference-language select').selectOption(next);
   await prefs.locator('footer button').click();
   await sameLesson.waitFor();
   assert.equal(await p.locator('html').getAttribute('lang'),next);
   await toggle.press('Enter');
   assert.equal(await by('contest-guide').getAttribute('lang'),next);
   await by('guide-start').press('Enter');await by('guide-reply').waitFor();
   await p.screenshot({path:out+'/'+lang+'-guide-locale-switch.png'});
   changedLanguage=true;
 }
 assert.deepEqual(external,[]);
 results.push({lang,width,route:s.action,dockTarget,href:s.href,status:'PASS',external,dialogs,changedLanguage});
}catch(e){results.push({lang,width,route:s.action,status:'FAIL',url:p.url(),error:e.message,external,dialogs});}
finally{await ctx.close()}
}}finally{fs.writeFileSync(out+'/result.json',JSON.stringify(results,null,2));await b.close();}
console.log(results);assert(results.every(r=>r.status==='PASS'));
})().catch(e=>{console.error(e);process.exit(1)});
