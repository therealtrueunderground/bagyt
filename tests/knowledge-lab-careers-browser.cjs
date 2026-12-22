// Exact production Web, original lesson grading/tools, synthetic local profiles only.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const url=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/knowledge-lab-careers');
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const rows=[
 ['astronomy','stellar-distance','twice-distance','half','quarter'],
 ['engineering','conveyor-motion','belt-distance','5 м','600 см'],
 ['mechatronics','sorter-observation','trace','style','signal'],
 ['electronics','virtual-circuit','current','0,5 А','0,25 А'],
 ['programming','logic-condition','threshold-code','x > 5','x >= 5'],
 ['analysis','sample-variation','sample-result','whole','rows'],
 ['architecture','plan-scale','ground','30 м','30000 см'],
 ['design','cover-contrast','transfer','light','dark'],
];
const report={build:url.href,paths:[],index:[],outside:[],errors:[]};
let c,p,lang,width,stage;
const id=kind=>'work-'+kind;
const t=(ru,kk)=>lang==='ru'?ru:kk;
const q=s=>p.locator(s),test=k=>p.getByTestId(k);
const tap=el=>width===390?el.tap():el.press('Enter');
const hit=s=>tap(q(s));
const open=hash=>p.goto(new URL('?lang='+lang+'#'+hash,url).href);
const page=kind=>q('[data-lab-career-page='+id(kind)+']');
const savedLab=()=>q('[data-testid=lab-save-state][data-state=saved]').waitFor();
const currentReadings=value=>Array.from(value.matchAll(/:\s*(\d+(?:\.\d+)?) A/g),m=>Number(m[1]));
const sandbox=()=>q('[data-lesson]').getAttribute('lang');
const activeSlot=()=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
const checksum=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const progress=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('bagyt.learning.progress.v1')));
const lessonTarget=kind=>q('[data-knowledge-open='+id(kind)+']');
const trackBack={astronomy:'[data-testid=astronomy-tool-lesson]',engineering:'[data-sp-return-lesson]',analysis:'[data-int-open-lesson]'};
const trackTool={astronomy:'[data-testid=photometry-workspace]',engineering:'[data-sp-studio]',analysis:'[data-int-study]'};
const lab=kind=>kind==='astronomy'?'space':kind==='analysis'?'intelligence':kind;
async function noOverflow(where){
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,stage+' '+where);
}
async function shot(name){
 await p.screenshot({path:path.join(out,lang+'-'+width+'-'+name+'.png'),animations:'disabled'});
}
async function boot(dir,locale,w){
 if(c){await c.close();c=undefined;}
 lang=locale;width=w;
 c=await chromium.launchPersistentContext(dir,{locale,viewport:{width:w,height:950},hasTouch:w===390,
  reducedMotion:'reduce',serviceWorkers:'block',args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 c.setDefaultTimeout(9300);c.on('page',page=>page.on('pageerror',e=>report.errors.push(e.message)));
 await c.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin===url.origin||['data:','blob:'].includes(u.protocol))return r.continue();
  report.outside.push(u.origin);return r.abort();
 });
 p=openHidden(await c.newPage());report.browser=c.browser().version();
}
async function listing(){
 stage='index '+lang;
 await open('knowledge/work-unknown');
 await q('[data-study-page=missing]').waitFor();
 assert.equal(await q('[data-lab-career-work]').count(),0);
 await open('knowledge');
 await q('[data-knowledge-count]').waitFor();
 assert.equal(await q('[data-knowledge-node]').count(),11);
 await hit('[data-knowledge-professions]');
 const map=q('[data-lab-career-map]');
 const ranks=map.locator('[data-lab-career]');
 assert.deepEqual(await ranks.evaluateAll(els=>els.map(e=>e.dataset.labCareer)),rows.map(r=>id(r[0])));
 assert.deepEqual((await q('[data-knowledge-node]').evaluateAll(els=>els.map(e=>e.dataset.knowledgeNode))).sort(),
  ['archive-role','design-role','museum-role','prepress-role','reception-role','transport-role']);
 await noOverflow('role map');
 const search=q('[data-knowledge-search]');
 await search.fill(t('мехатроник','мехатроник'));
 assert.equal(await ranks.count(),1);
 assert.equal(await ranks.first().getAttribute('data-lab-career'),id('mechatronics'));
 await hit('[data-knowledge-area=nature]');
 await q('[data-lab-career-empty]').waitFor();
 assert.equal(await ranks.count(),0);
 await hit('[data-knowledge-area=all]');await search.fill('');
 assert.equal(await ranks.count(),8);
 await shot('01-role-map');
 await p.setViewportSize({width:320,height:780});width=320;
 await noOverflow('all assignments at 320');
 await hit('[data-lab-career=work-electronics]');await page('electronics').waitFor();
 await noOverflow('electronics at 320');await shot('02-electronics-compact');
 width=lang==='ru'?1440:390;await p.setViewportSize({width,height:950});
 report.index.push({lang,width,roles:8,originalProfiles:6,originalQuestionsAndProjects:11,searchAndNoMatch:true,unknownRoleDoesNotLaunch:true,reflow320:true});
}
async function verifyLesson(lesson,task){
 await q('[data-lesson='+lesson+']').waitFor();
 assert.equal(await sandbox(),lang);
 return q('form[data-learning-point='+JSON.stringify('task:'+task)+']');
}
async function answer(form,value,outcome){
 if(await form.locator('[data-learning-code]').count())await form.locator('[data-learning-code]').fill(value);
 else if(await form.locator('input[type=text]').count())await form.locator('input[type=text]').fill(value);
 else await form.locator('input[value='+JSON.stringify(value)+']').check();
 await tap(form.locator('button[type=submit]'));await form.locator('[data-status='+outcome+']').waitFor();
}
async function assignment(kind,lesson,task,wrong,right){
 stage='assignment '+lang+' '+kind;
 await open('knowledge');await hit('[data-knowledge-professions]');await hit('[data-lab-career='+id(kind)+']');await page(kind).waitFor();
 assert.equal(await page(kind).locator('[data-lab-career-criterion]').getAttribute('data-lab-career-criterion'),task);
 const source=await page(kind).locator('[data-lab-career-criterion] > p').innerText();
 const neighbors=await page(kind).locator('[data-knowledge-link]').count();assert(neighbors>=2);
 await noOverflow(kind+' role');
 await tap(lessonTarget(kind));const form=await verifyLesson(lesson,task);
 assert((await form.innerText()).replace(/\s+/g,' ').includes(source.replace(/\s+/g,' ')),source);
 const prior=(await progress())?.lessons[lesson]?.tasks[task]?.attempts??[];
 await answer(form,wrong,'incorrect');
 if(kind==='programming')assert.match(await form.locator('tbody tr').nth(1).innerText(),/5\s+true\s+false/);
 await answer(form,right,'correct');
 const attempts=(await progress()).lessons[lesson].tasks[task].attempts;
 assert.deepEqual(attempts.slice(0,-2),prior);
 assert.deepEqual(attempts.slice(-2).map(x=>x.status),['incorrect','correct']);
 await hit('[data-study-back='+id(kind)+']');await page(kind).waitFor();
 await tap(lessonTarget(kind));await verifyLesson(lesson,task);
 return attempts;
}
const trackConclusions={
 astronomy:['Проверка: при равной светимости удалённый источник слабее.','Тексеру: жарық қуаты тең болса, алыстағы көз әлсіздеу.'],
 engineering:['Проверка: такт тот же, заданная скорость ленты другая.','Тексеру: такт бірдей, таспаның берілген жылдамдығы басқа.'],
 analysis:['Проверка: изменился отбор, полное среднее осталось прежним.','Тексеру: таңдау өзгерді, толық орташа мән өзгерген жоқ.'],
};
async function track(kind){
 const target=trackTool[kind],trackId=lab(kind),x=q('[data-lab-track='+trackId+']');
 const spec=kind==='astronomy'?['moon-phases','origin','view']:kind==='engineering'?['sorter-observation','trace','signal']:['logic-condition','boundary','5'];
 const [first,task,right]=spec;
 const final=rows.find(r=>r[0]===kind)[1];
 await tap(x.locator('[data-track-step='+first+'] a'));await answer(await verifyLesson(first,task),right,'correct');
 await tap(x.locator('[data-track-step='+final+'] a'));await q('[data-lesson='+final+']').waitFor();
 await hit('[data-track-open-work]');await q(target).waitFor();
 let notes=[],values;
 if(kind==='astronomy'){
  const ratio=test('photometry-ratio');
  await q('[data-studio-field=photo-subtract]').check();assert.equal(await ratio.getAttribute('data-value'),'4');
  await test('photometry-question').fill(t('Как расстояние меняет сигнал?','Қашықтық сигналды қалай өзгертеді?'));
  await test('photometry-prediction').fill(t('На двойном расстоянии сигнал в четыре раза слабее.','Қашықтық екі есе артса, сигнал төрт есе әлсірейді.'));
  notes=[t('Фон убран. Отношение A/B равно 4.','Фон алынды. A/B қатынасы 4.')];
  await test('photometry-conclusion').fill(notes[0]);await tap(test('photometry-record'));
  await test('photometry-notice').getByText(t(/журнале/,/журнал/)).waitFor();
  await tap(test('astronomy-save'));
  await test('astronomy-status').getByText(t('Проект сохранён.','Жоба сақталды.'),{exact:true}).waitFor();
  values=[.25,.0625,4];
 }else if(kind==='engineering'){
  const belt=q('[data-sp-object=conveyor]').first();
  for(const [i,speed] of [.3,.6].entries()){
   await tap(belt);
   const inspector=q('[data-sp-inspector]');
   if(await inspector.getAttribute('aria-expanded')!=='true')await tap(inspector);
   const field=q('[data-sp-field=speed]');await field.fill(String(speed));await field.press('Enter');
   for(let n=0;n<20;n++)await hit('[data-sp-step]');
   await q('[data-sp-tick="20"]').waitFor();
   const fold=q('[data-sp-panel=experiments]');
   if(await fold.getAttribute('aria-expanded')!=='true')await tap(fold);
   const text=t('Сравниваю скорость ленты, наблюдение ','Таспаның жылдамдығын салыстырамын, бақылау ')+(i+1);
   notes.push(text);
   await q('[data-sp-prediction]').fill(t('Изменится скорость.','Жылдамдық өзгереді.'));
   await q('[data-sp-conclusion]').fill(text);
   await hit('[data-sp-keep-observation]');await hit('[data-sp-stop]');
  }
  await hit('[data-sp-save]');
  await q('[data-sp-save-status]').getByText(t('Сохранено','Сақталды'),{exact:true}).waitFor();
  values=[.3,.6,20];
 }else{
  await hit('[data-int-tab=data]');await hit('[data-int-import]');
  const samples=[2,4,4,5,7,8,9,12];
  await q('[data-int-csv]').fill('x,y\n'+samples.map((v,i)=>v+','+(2*i+1)).join('\n'));
  await hit('[data-int-parse]');await hit('[data-int-tab=study]');
  for(const [field,v] of [['size',4],['hypothesis',6.5],['seed',17]])await q('[data-int-study-field='+field+']').fill(String(v));
  await hit('[data-int-study] details summary');await hit('[data-int-study-snapshot]');
  await q('[data-int-study-field=seed]').fill('92');await q('[data-int-study-field=seed]').blur();
  await hit('[data-int-study-snapshot]');await q('[data-int-study-saved]').nth(1).waitFor();
  await hit('[data-int-save]');
  await q('[data-int-save-status]').getByText(t('Сохранено','Сақталды'),{exact:true}).waitFor();
  values=[5.75,7.25,6.375];
 }
 const slot=await activeSlot();assert(slot);
 await hit(trackBack[kind]);await q('[data-lab-track='+trackId+']').waitFor();
 await q('[data-track-conclusion]').fill(t(...trackConclusions[kind]));
 await hit('[data-track-save-result]');await q('[data-track-notice=saved]').waitFor();
 const result=q('[data-track-result]');await result.waitFor();
 const got=await result.locator('[data-track-value]').evaluateAll(ns=>ns.map(n=>Number(n.dataset.trackValue)));
 assert.deepEqual(got,values,kind);const record=(await progress()).labReports[trackId][0];
 assert.equal(record.slot,slot);assert.deepEqual(record.values,values);assert.equal(record.conclusion,t(...trackConclusions[kind]));
 return {slot,values,notes,record,final};
}
async function legacyState(){
 return p.evaluate(async()=>{
  const req=indexedDB.open('bagyt-learning-records-v1');
  const db=await new Promise((ok,err)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>err(req.error);});
  try{
   const row=db.transaction('records','readonly').objectStore('records').get('bagyt.workbench.system.v1');
   return await new Promise((ok,err)=>{row.onsuccess=()=>ok(JSON.parse(row.result??'null'));row.onerror=()=>err(row.error);});
  }finally{db.close();}
 });
}
async function legacy(kind){
 const model=q('.lesson-experiment');
 const before=[];
 if(kind==='mechatronics'){
  for(const [index,label] of [[0,t(/Нет сигнала/,/Белгі жоқ/)],[1,t(/Есть сигнал.*Нет команды/,/Белгі бар.*Пәрмен жоқ/)],[2,t(/Есть сигнал.*Команда выдана/,/Белгі бар.*Пәрмен берілді/)]]){
   await model.locator('select').selectOption(String(index));
   const row=await model.locator('p[aria-live]').innerText();assert.match(row,label);before.push(row);
  }
 }else{
  const key=model.locator('input[type=checkbox]');
  await key.uncheck();assert.equal(await model.locator('output').innerText(),'I = 0 А');
  await key.check();assert.match(await model.locator('output').innerText(),/0[,.]5 А/);
 }
 await hit('[data-learning-open-studio]');await test('lab-engineering').waitFor();
 const previous=await legacyState();const picker=test('lab-project');const first=await picker.inputValue();
 const circuit=kind==='electronics';
 await tap(test(circuit?'lab-circuit':'lab-line'));await savedLab();
 const project=Number(await picker.inputValue());assert(String(project)!==first);
 const name=circuit?t('Разрыв: 0 А. Замкнуто: есть ток.','Ашықта: 0 А. Тұйық кезде: ток бар.'):
  t('Сначала сигнал датчика, затем решение и действие.','Алдымен датчик сигналы, содан кейін шешім мен әрекет.');
 const journal=q('.bgl-history .bgl-log');
 if(await journal.getAttribute('open')===null)await tap(journal.locator('summary'));
 if(circuit){
  await tap(test('lab-node-2'));
  const key=p.getByRole('checkbox',{name:t('Замкнуть ключ','Қосқышты тұйықтау'),exact:true});
  await key.uncheck();const open=await test('lab-output').innerText();
  assert.deepEqual(currentReadings(open),[0,0]);before.push(open);
  await key.check();const closed=await test('lab-output').innerText();assert.notEqual(closed,open);
  assert.deepEqual(currentReadings(closed),[.25,.5]);before.push(closed);
  await tap(test('lab-finish'));
 }else{
  await tap(test('lab-finish'));
  assert.match(await test('lab-output').innerText(),/A: 3 · B: 1/);
 }
 const journalText=await journal.locator('li').allTextContents();
 assert(journalText.length>0);
 if(!circuit)assert(journalText.some(s=>t(/Датчик/,/Датчик/).test(s))&&journalText.some(s=>t(/Сортировщик/,/Сұрыптағыш/).test(s)));
 // Naming the separate teaching project resets playback but not its conditions.
 // Save the conclusion after looking at the trace, then reproduce and keep it.
 const observed=await test('lab-output').innerText();
 await test('lab-name').fill(name);await savedLab();
 await tap(test('lab-finish'));
 assert.deepEqual(await journal.locator('li').allTextContents(),journalText);
 assert.equal(await test('lab-output').innerText(),observed);
 await tap(test('lab-save'));await savedLab();
 const saved=await legacyState();assert.equal(saved.active,project);
 assert.equal(saved.projects.find(r=>r.id===project).title,name);assert.equal(saved.positions[project],journalText.length);
 for(const row of previous?.projects??[])assert.deepEqual(saved.projects.find(r=>r.id===row.id),row);
 return {project,name,trace:journalText.length,before,output:await test('lab-output').innerText()};
}
async function openPlanPrecision(){
 const panel=q('details.precision');
 if(await panel.getAttribute('open')===null)await tap(panel.locator('summary'));
 await q('[data-coordinate=x]').waitFor();
}
async function architecture(){
 await hit('[data-study-back=work-architecture]');await page('architecture').waitFor();
 await hit('[data-lab-career-tool=plan]');await hit('[data-v1-start-tool=plan]');
 await q('canvas[data-plan-ready=true]').waitFor();await hit('.v1-plan-room summary');
 await q('[data-plan-room-width]').fill('730');await q('[data-plan-room-depth]').fill('455');
 await hit('[data-plan-room-apply]');await q('[data-save=saved]').waitFor();
 assert.match(await q('.measurement b').textContent(),/730 × 455/);
 const hint=q('.board [data-first-open]');await tap(hint);await hit('[data-plan-first-table]');
 await q('.board [data-first-skip]').press('Escape');await openPlanPrecision();
 for(const [axis,value] of [['x','333'],['y','100']]){
  const field=q('[data-coordinate='+axis+']');await field.fill(value);await field.press('Enter');
  await q('[data-save=saved]').waitFor();assert.equal(await field.inputValue(),value);
 }
 await q('[data-plan-room-width]').fill('400');assert(await q('[data-v1-pin-project]').isDisabled());
 await hit('[data-plan-room-apply]');await q('.foot p').filter({hasText:/473 × 170/}).waitFor();
 assert.match(await q('.measurement b').textContent(),/730 × 455/);
 await hit('[data-plan-room-discard]');await q('[data-save=saved]').waitFor();
 await hit('[data-v1-pin-project]');const slot=await activeSlot();assert(slot);
 return {slot,dimensions:[730,455],position:[333,100],rejectedCutOff:true};
}
async function design(){
 await hit('[data-study-back=work-design]');await page('design').waitFor();
 await hit('[data-lab-career-tool=cover]');await q('[data-cover-play]').waitFor();
 const title=t('Проверка читаемости афиши','Афишаның оқылуын тексеру');
 const note=t('Заголовок заметнее, когда его тон отличается от фона.','Тақырыптың реңкі фоннан бөлек болса, ол анық көрінеді.');
 const imprint=()=>q('[data-print-canvas]').evaluate(el=>el.toDataURL('image/png'));
 const start=await imprint();await q('[data-cover-title]').fill(title);await q('[data-cover-observation]').fill(note);
 await hit('[data-cover-swap]');const changed=await imprint();assert.notEqual(changed,start);
 await hit('[data-cover-save]');await q('[data-print-note]').waitFor();await q('[data-save=saved]').waitFor();
 assert.equal(await imprint(),changed);assert.equal(await q('[data-print-note]').inputValue(),note);
 const slot=await activeSlot();assert(slot);return {slot,title,note,pixels:checksum(changed)};
}
async function restore(row){
 const {kind,lesson,task,attempts,work}=row;stage='cold '+lang+' '+kind;
 await open('knowledge/'+id(kind));await page(kind).waitFor();await tap(lessonTarget(kind));
 const form=await verifyLesson(lesson,task);
 assert.deepEqual((await progress()).lessons[lesson].tasks[task].attempts,attempts);
 if(trackTool[kind]){
  await q('[data-track-result]').waitFor();assert.deepEqual((await progress()).labReports[lab(kind)][0],work.record);
  await hit('[data-track-open-saved]');await q(trackTool[kind]).waitFor();
  assert.equal(await activeSlot(),work.slot);
  await hit(trackBack[kind]);await q('[data-track-result]').waitFor();
 }else if(kind==='programming'){
  assert.equal(await form.locator('[data-learning-code]').inputValue(),'x >= 5');
  await form.locator('[data-status=correct]').waitFor();
  assert.equal(await form.locator('tbody tr').count(),3);
  assert.match(await form.locator('tbody tr').nth(1).innerText(),/5\s+true\s+true/);
 }else if(kind==='mechatronics'||kind==='electronics'){
  await hit('[data-learning-open-studio]');await test('lab-project').waitFor();
  await test('lab-project').selectOption(String(work.project));await savedLab();
  assert.equal(await test('lab-name').inputValue(),work.name);
  await q('[data-lab-trace-step="'+work.trace+'"]').waitFor();
  const reopened=await test('lab-output').innerText();
  if(kind==='electronics'){
   // Project names persist; the instrument's labels correctly follow the current locale.
   assert.match(reopened,t(/Лампа.*Двигатель/,/Шам.*Қозғалтқыш/));
   assert.deepEqual(currentReadings(reopened),currentReadings(work.output));
  }else assert.equal(reopened,work.output);
  assert.equal((await legacyState()).positions[work.project],work.trace);
 }else{
  await open('projects');await hit('[data-project-slot='+JSON.stringify(work.slot)+']');
  if(kind==='architecture'){
   await q('canvas[data-plan-ready=true]').waitFor();
   assert.match(await q('.measurement b').textContent(),/730 × 455/);
   await hit('button.object');await openPlanPrecision();
   assert.equal(await q('[data-coordinate=x]').inputValue(),'333');assert.equal(await q('[data-coordinate=y]').inputValue(),'100');
  }else{
   await q('[data-print-note]').waitFor();assert.equal(await q('[data-print-note]').inputValue(),work.note);
   assert.equal(checksum(await q('[data-print-canvas]').evaluate(el=>el.toDataURL('image/png'))),work.pixels);
  }
  assert.equal(await activeSlot(),work.slot);
 }
 await open('knowledge/'+id(kind));await page(kind).waitFor();
 row.cold={lang,width,restored:true};
 console.log('cold',row.lang,row.kind,'→',lang);
}
const write=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify({...report,stage},null,2)+'\n');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const mode=process.env.BAGYT_LAB_ROLE_LOCALE;
 for(const [locale,w] of [['ru',1440],['kk',390]]){
  if(mode&&mode!==locale)continue;
  const workdir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-roles-'));
  try{
   await boot(workdir,locale,w);await listing();
   const local=[];
   for(const [kind,lesson,task,wrong,right] of rows){
    if(process.env.BAGYT_LAB_ROLE&&process.env.BAGYT_LAB_ROLE!==kind)continue;
    const attempts=await assignment(kind,lesson,task,wrong,right);
    stage='author '+lang+' '+kind;
    const work=trackTool[kind]?await track(kind):kind==='mechatronics'||kind==='electronics'?await legacy(kind):
     kind==='architecture'?await architecture():kind==='design'?await design():{rule:attempts.at(-1).value,cases:attempts.at(-1).rule.cases};
    local.push({kind,lesson,task,attempts,work,lang,width});
    await shot('03-'+kind);console.log('saved',lang,kind);
    report.paths.push(local.at(-1));await write();
   }
   await boot(workdir,locale==='ru'?'kk':'ru',locale==='ru'?390:1440);
   for(const row of local){await restore(row);await write();}
  }catch(e){
   if(p)await shot('failure').catch(()=>{});throw new Error(stage+': '+e.message,{cause:e});
  }finally{if(c){await c.close();c=undefined;}await fs.rm(workdir,{recursive:true,force:true});}
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 stage='complete';await write();
})().catch(async e=>{console.error(e);await write();process.exitCode=1;});
