// Run against a local /app/ build with fresh synthetic profiles only.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'), path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const openLessonSteps=require('./lesson-steps.cjs');
const {expectCatalog,subjects}=require('./learning-catalog-expectations.cjs');
const cases=require('./learning-breadth-cases.cjs');
const base=new URL(process.env.BAGYT_URL), out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/learning-breadth');
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const report={results:[],failures:[],outside:[],pageErrors:[]};
const write=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2));
const task=(p,id)=>p.locator('form[data-learning-point="task:'+id+'"]');
const status=(f,value)=>f.locator('[data-status="'+value+'"]').waitFor();
const submit=async(f,expected)=>{await f.locator('button[type=submit]').press('Enter');await status(f,expected);};
const raw=p=>p.evaluate(()=>localStorage.getItem('bagyt.learning.progress.v1'));
const press=async(p,s)=>p.locator(s).press('Enter');

async function answer(p,[id,bad,good,wrong='incorrect']){
 const form=task(p,id);
 const fill=async value=>{
  if(await form.locator('select').count()){
   for(const [i,v] of value.entries())await form.locator('select').nth(i).selectOption(v);
  }else if(Array.isArray(value)){
   for(const option of await form.locator('input[type=checkbox]').all()){
    if(await option.isChecked()!==value.includes(await option.getAttribute('value')))await option.press('Space');
   }
  }else if(await form.locator('input[type=text]').count())await form.locator('input[type=text]').fill(value);
  else await form.locator('input[type=radio][value="'+value+'"]').press('Space');
 };
 await submit(form,'incomplete');
 await fill(bad);await submit(form,wrong);
 await fill(good);await submit(form,'correct');
}
async function compare(p,model,shot){
 const {kind,row,values,a,b}=model;
 const widget=p.locator('[data-learning-inquiry="'+kind+'"]');
 const select=(side,value)=>widget.locator('[data-inquiry-input='+side+']').selectOption({value:String(value)});
 const results=()=>widget.locator('tbody tr').nth(row).locator('td').allTextContents();
 const state=s=>widget.locator('[data-inquiry-status="'+s+'"]').waitFor();
 await widget.waitFor();
 const ctx=p.context();let neighbor;
 await ctx.setOffline(true);
 try{
  await select('A',a);await select('B',a);await state('same');
  assert(await widget.locator('[data-inquiry-save]').isDisabled());
  if(kind==='notice'){
   // The learner sees 1–3 but model keys start at zero. Exercise adjacent
   // choices by keyboard: a string selector may match a label OR a value.
   const side=widget.locator('[data-inquiry-input=B]');
   const selected=()=>side.evaluate(e=>[e.value,e.selectedOptions[0].label]);
   const translated=()=>widget.locator('tbody tr').nth(1).locator('td').nth(1).textContent();
   assert.deepEqual(await selected(),['0','1']);
   const before=await raw(p);
   await side.press('ArrowDown');
   assert.deepEqual(await selected(),['1','2']);
   assert.deepEqual(await results(),['Она откроет зал.','Зал откроет Айша.']);
   assert.equal(await translated(),'Залды Айша ашады.');
   assert.notDeepEqual(await results(),values);
   assert.equal(await raw(p),before);
   neighbor={label:2,key:1,text:(await results())[1],kk:await translated()};
   await side.press('ArrowDown');
   assert.deepEqual(await selected(),['2','3']);
   assert.equal(await translated(),'Залды Дана ашады.');
  }else await select('B',b);
  await state('draft');
  assert.deepEqual(await results(),values);
  await press(p,'[data-inquiry-save]');await state('saved');
  assert(await widget.locator('[data-inquiry-save]').isDisabled());
  const saved=await raw(p);
  await select('B',a);await state('same');
  assert.equal(await raw(p),saved);
  await press(p,'[data-inquiry-restore]');await state('saved');
  assert.deepEqual(await results(),values);
 }finally{await ctx.setOffline(false);}
 await p.reload();await state('saved');
 assert.equal(await widget.locator('[data-inquiry-input=A]').inputValue(),String(a));
 assert.equal(await widget.locator('[data-inquiry-input=B]').inputValue(),String(b));
 assert.deepEqual(await results(),values);
 assert(await widget.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await shot(widget,'model');
 return {kind,a,b,neighbor,results:await results(),offlineDraft:true,identicalRejected:true,reloaded:true};
}

async function createProject(p,item,k,shot){
 const q=s=>p.locator(s), field=s=>q('[data-field='+s+']'), enter=s=>press(p,s), space=s=>q(s).press('Space');
 const check=async wanted=>{
  await enter('[data-practice-check]');
  await q('[data-practice-result][data-result='+wanted+']').waitFor();
 };
 const record=async(name,note)=>{
  await field('note').fill(note);
  await field('snapshot-title').fill(name);
  await enter('[data-practice-save]');
  await q('[data-practice-snapshot]').filter({hasText:name}).waitFor();
 };
 const here=()=>q('[data-practice="'+item.notebook+'"]').waitFor();
 await enter('[data-learning-step=project]');
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.learningPoint),'project');
 const original=await raw(p);
 await enter('[data-learning-notebook-link]');
 await q('[data-study-page="'+item.notebook+'"]').waitFor();
 await enter('[data-knowledge-jump]');await here();
 const snapshots=q('[data-practice-snapshot]');
 assert.equal(await snapshots.count(),0);
 assert.equal(await field('note').inputValue(),'');
 let notes;
 if(item.notebook==='poster-lab'){
  assert.equal(await field('headline').inputValue(),'');
  notes=k?['Қара мәтін ақ фонда анық.','Сары мәтін қара фонда да оқылады.']:
   ['Чёрный текст различим на белом фоне.','Жёлтый текст читается и на чёрном фоне.'];
  await field('headline').fill(item.headline[k]);
  await field('body').fill(item.text[k].split('\n')[0]);
  await field('compact').check();
  await check('revise');await field('foreground').fill('#000000');await check('ok');
  assert.equal(Number(await q('[data-contrast]').getAttribute('data-contrast')),21);
  await record('A · 21:1',notes[0]);
  await field('background').fill('#000000');await check('revise');
  await field('foreground').fill('#ffff00');await check('ok');
  assert.equal(Number(await q('[data-contrast]').getAttribute('data-contrast')).toFixed(2),'19.56');
  await record('B · 19,56:1',notes[1]);
 }else{
  const access=item.subject==='city-geography';
  notes=k?['Баспалдақсыз B жолына 16 минут керек.',access?'Баспалдақпен A жолы 12 минут.':'Кідіріс болса, 17 минут жетпейді.']:
   ['Без ступеней B занимает 16 минут.',access?'Со ступенями A занимает 12 минут.':'С задержкой 17 минут недостаточно.'];
  await space('[data-route-choice=a]');await check('revise');
  await space('[data-route-choice=b]');await check('ok');
  assert.equal(await q('[data-route-total=b]').textContent(),'16');
  await record('A · 16',notes[0]);
  if(access){
   await field('step-free').uncheck();await check('revise');
   await space('[data-route-choice=a]');await check('ok');
   assert.equal(await q('[data-route-total=a]').textContent(),'12');
  }else{
   await field('delay').fill('8');await field('budget').fill('17');await check('revise');
   assert.equal(await q('[data-route-total=b]').textContent(),'24');
   await space('[data-route-choice=none]');await check('ok');
  }
  await record(access?'B · 12':'B · 24',notes[1]);
 }
 assert.equal(await snapshots.count(),2);
 for(const snapshot of await snapshots.all())await snapshot.locator('input').check();
 const comparison=q('[data-practice-compare]');
 const text=await comparison.innerText();
 for(const note of notes)assert(text.includes(note));
 await enter('[data-knowledge-save]');
 await q('[data-knowledge-save-status]').filter({hasText:/Проект сохранён|Жоба сақталды/}).waitFor();
 await shot(comparison,'work');
 await enter('[data-knowledge-actions] summary');await enter('[data-knowledge-projects]');
 const active=q('li[data-current=true] [data-project-slot]');
 await active.waitFor();const slot=await active.getAttribute('data-project-slot');assert(slot);
 await active.press('Enter');await here();
 assert.equal(await field('note').inputValue(),notes[1]);
 assert.equal(await snapshots.count(),2);
 assert.equal(await raw(p),original,'Project work never alters lesson responses or the saved comparison');
 return {activity:item.notebook,slot,snapshots:2,shelfReload:true,learningUnchanged:true};
}

async function run(browser,lang,width,item){
 const k=Number(lang==='kk'),ids=subjects[item.subject],prefix=lang+'-'+width+'-'+item.subject;
 const ctx=await browser.newContext({locale:lang,viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 ctx.setDefaultTimeout(5000);
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin===base.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  report.outside.push(u.origin);return r.abort();
 });
 const p=openLessonSteps(await ctx.newPage());
 p.on('pageerror',e=>report.pageErrors.push(e.message));
 const q=s=>p.locator(s),open=id=>p.goto(new URL('?lang='+lang+'#learn/'+id,base).href);
 const file=s=>path.join(out,prefix+'-'+s+'.png');
 const shot=async(locator,name)=>{
  await locator.screenshot({path:file(name),animations:'disabled'});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,name+' reflow');
 };
 const result={lang,width,course:item.subject,lessons:[]};
 let stage='original';
 try{
  await open('station-scale');
  const previous=task(p,'area');
  await previous.waitFor();
  expectCatalog(await q('.lesson-course a[href^="#learn/"]').evaluateAll(a=>a.map(it=>it.hash.slice(7))));
  await previous.locator('input[type=text]').fill('4800 cm²');await submit(previous,'correct');
  const prior=JSON.parse(await raw(p)).lessons['station-scale'];
  stage='search';
  if(!await q('.bagyt-learning__contents').evaluate(e=>e.open))await press(p,'.bagyt-learning__contents > summary');
  await q('.lesson-catalog-search input').fill(item.search[k]);
  await press(p,'.lesson-catalog-results a[href="#learn/'+ids[0]+'"]');
  for(const [index,id] of ids.entries()){
   stage=id+':material';
   await q('[data-lesson="'+id+'"][lang='+lang+']').waitFor();
   await q('[data-learning-material-block]').waitFor();
   assert.equal(await q('[data-learning-citation-unavailable]').count(),0);
   const sources=await q('[data-learning-citation]').evaluateAll(links=>links.map(a=>[a.href,a.referrerPolicy]));
   assert(sources.length&&sources.every(([href,policy])=>href.startsWith('https://')&&policy==='no-referrer'));
   if(item.compare.lesson===id){stage=id+':comparison';result.comparison=await compare(p,item.compare,shot);}
   for(const spec of item.tasks[index]){
    stage=id+':'+spec[0];
    await answer(p,spec);
   }
   if(index===2){
    stage=id+':reflection';
    const written=task(p,item.writing),field=written.locator('textarea');
    await field.fill(k?'Әзірше белгісіз':'Пока неизвестно');await submit(written,'expand');
    await field.fill(item.text[k]);await submit(written,'review');
    assert.match(await written.locator('[data-status=review]').innerText(),/Автоматической оценки текста нет|Мәтін автоматты бағаланбайды/);
    await written.locator('[data-status=review] + button').press('Enter');await status(written,'reflected');
   }
   const count=item.tasks[index].length+Number(index===2);
   assert.equal(await q('.lesson-progress strong').textContent(),count+'/'+count);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,id+' reflow');
   result.lessons.push({id,links:sources.length,repaired:item.tasks[index].map(s=>[s[0],s[3]||'incorrect','correct']),selfChecked:index===2});
   if(index<2){await p.locator('[data-learning-step]').last().click();await press(p,'.lesson-foot a[href="#learn/'+ids[index+1]+'"]');}
  }
  stage='linked-work';
  result.project=await createProject(p,item,k,shot);
  stage='return-to-course';
  await open(ids.at(-1));await p.reload();
  const restored=task(p,item.writing);
  await status(restored,'reflected');
  assert.equal(await restored.locator('textarea').inputValue(),item.text[k]);
  if(item.compare.lesson!==ids.at(-1))await open(item.compare.lesson);
  await q('[data-inquiry-status=saved]').waitFor();
  assert.deepEqual(await q('[data-inquiry-results] tbody tr').nth(item.compare.row).locator('td').allTextContents(),item.compare.values);
  assert.deepEqual(JSON.parse(await raw(p)).lessons['station-scale'],prior);
  result.originalProgressPreserved=true;
  result.restoredDraft=true;
  report.results.push(result);
  console.log(prefix,'OK');
 }catch(error){
  await p.screenshot({path:file('failure')}).catch(()=>{});
  report.failures.push({prefix,stage,hash:new URL(p.url()).hash,error:error.message});
  console.error(prefix,stage,error.message);
 }finally{await ctx.close();await write();}
}

(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage']});
 try{
  report.browser=browser.version();
  const selected=cases.filter(c=>!process.env.BAGYT_SUBJECT||process.env.BAGYT_SUBJECT===c.subject);
  assert(selected.length);
  selected.sort((a,b)=>Number(b.compare.kind==='notice')-Number(a.compare.kind==='notice'));
  for(const item of selected)for(const [lang,width] of [['ru',1440],['kk',390]]){
   await run(browser,lang,width,item);
   if(report.failures.length>=2)throw Error('Two failed routes; inspect evidence before retrying.');
  }
  assert.deepEqual(report.failures,[]);
  assert.equal(report.results.length,2*selected.length);
  assert.deepEqual(report.outside,[]);
  assert.deepEqual(report.pageErrors,[]);
  report.complete=true;
  console.log('Profiles:',report.results.length,'external requests: 0; page errors: 0');
 }finally{await browser.close();await write();}
})().catch(error=>{console.error(error);process.exitCode=1;});
