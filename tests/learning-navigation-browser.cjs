// Against a local Web build only. All progress belongs to the temporary test profile.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {expectCatalog}=require('./learning-catalog-expectations.cjs');
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/learning-navigation');
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const report={profiles:[],cold:[],projects:[],errors:[],external:[]};
const write=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2));
const original='Рукопись Хэя показывает вариант текста, но не подтверждает точные слова выступления.';
const paraphrase='Дау үнсіз аяқталды. Екеуі де бірінші болып жол бердім деп ойлады.';
let temp,ctx,p,lang,width,stage;
const q=selector=>p.locator(selector),enter=s=>q(s).press('Enter');
const task=id=>q('form[data-learning-point="task:'+id+'"]');
const field=id=>q('[data-field="'+id+'"]');
const visible=id=>q('[data-lesson="'+id+'"][lang='+lang+']').waitFor();
const url=hash=>new URL('?lang='+lang+'#'+hash,base).href;
const goto=hash=>p.goto(url(hash));
const affected=page=>page.evaluate(()=>localStorage.getItem('bagyt.learning.progress.v1'));
const slot=()=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
const shape=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,stage+' reflow');
const shot=async(name,locator=p)=>{await shape();await locator.screenshot({path:path.join(out,lang+'-'+width+'-'+name+'.png'),animations:'disabled'});};
const choose=target=>width===390?target.tap():target.press('Enter');
async function expand(d){
 if(!await d.evaluate(e=>e.open))await choose(d.locator(':scope > summary'));
}
async function boot(locale,w){
 stage='boot-'+locale+'-'+w;
 if(ctx)await ctx.close();
 lang=locale;width=w;
 ctx=await chromium.launchPersistentContext(temp,{locale,viewport:{width,height:900},hasTouch:w===390,
  serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage']});
 ctx.setDefaultTimeout(5500);
 ctx.on('page',page=>page.on('pageerror',e=>report.errors.push(e.message)));
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin===base.origin||['data:','blob:'].includes(u.protocol))return r.continue();
  report.external.push(u.origin);return r.abort();
 });
 p=openHidden(await ctx.newPage());report.browser=ctx.browser().version();
}
async function focus(point){
 await p.waitForFunction(v=>document.activeElement?.dataset.learningPoint===v,point);
 assert.equal(await q('[data-learning-position]').getAttribute('data-learning-position'),point);
 const pos=await p.evaluate(()=>{const r=document.activeElement.getBoundingClientRect();
  return {top:r.top,visible:r.top>=-1&&r.top<innerHeight-60};});
 assert(pos.visible,JSON.stringify({point,...pos}));
}
async function navigate(id){
 const outline=q('.bagyt-learning__contents');
 await expand(outline);
 const target=q('a[href="#learn/'+id+'"]');
 const direction=q('details[data-course-direction]').filter({has:target});
 const course=q('.lesson-course details').filter({has:target});
 await expand(direction);await expand(course);
 await choose(course.locator('a[href="#learn/'+id+'"]'));await visible(id);
}
async function map(){
 await goto('learn/moon-phases');await visible('moon-phases');
 const data=await q('[data-course-direction]').evaluateAll(folders=>folders.flatMap(d=>
  [...d.querySelectorAll('[data-course-id]')].flatMap(c=>{
   const ids=[...c.querySelectorAll('a[href^="#learn/"]')].map(a=>a.hash.slice(7));
   return ids.map((id,i)=>({direction:d.dataset.courseDirection,course:c.dataset.courseId,id,number:i+1,total:ids.length}));
  })));
 expectCatalog(data.map(r=>r.id));
 assert.equal(new Set(data.map(r=>r.direction)).size,4);
 assert.equal(new Set(data.map(r=>r.course)).size,13);
 const profile={lang,width,input:width===390?'touch':'keyboard',lessons:[]};
 report.profiles.push(profile);
 for(const item of data){
  stage='outline '+lang+' '+item.id;
  await navigate(item.id);
  assert.equal(await q('[data-course-breadcrumb]').getAttribute('data-course-breadcrumb'),item.direction);
  const here=q('[data-course-position="'+item.course+'"]');
  assert.equal(await here.locator('strong').innerText(),lang==='ru'?'Урок '+item.number+' из '+item.total:
   item.total+' сабақтың '+item.number+'-сабағы');
  const project=await q('[data-course-project]').getAttribute('data-course-project');
  assert(data.some(r=>r.course===item.course&&r.id===project));
  // The project link and the way onward are drawn on the last step.
  await q('[data-learning-step]').last().click();
  const points=await q('[data-course-point]').evaluateAll(nodes=>nodes.map(button=>{
   const point=button.dataset.coursePoint;
   const targets=[...document.querySelectorAll('[data-learning-point]')].filter(e=>e.dataset.learningPoint===point);
   if(targets.length!==1||!button.dataset.stepState||!button.querySelector('small')?.textContent)throw Error(point);
   return point;
  }));
  assert.equal(new Set(points).size,points.length);
  assert.equal(await q('[data-course-previous]').count(),Number(item.number>1));
  assert.equal(await q('a[data-learning-next-lesson][href^="#learn/"]').count(),Number(item.number<item.total));
  await shape();
  profile.lessons.push({...item,project,steps:points.length});
 }
 stage='search-'+lang;
 const before=await affected(p);
 await expand(q('.bagyt-learning__contents'));
 const input=q('.lesson-catalog-search input');
 await input.fill('Неттакогоурока777');
 assert.equal(await q('.lesson-catalog-results a').count(),0);
 await input.fill('Природа және');
 const pageOne=await q('.lesson-catalog-results a').allTextContents();
 assert.equal(pageOne.length,8);
 await q('.lesson-catalog-results').getByRole('button',{name:lang==='ru'?'Ещё результаты':'Келесі нәтижелер'}).press('Enter');
 const pageTwo=await q('.lesson-catalog-results a').allTextContents();
 assert(pageTwo.length&&!pageTwo.some(s=>pageOne.includes(s)));
 await enter('[data-course-clear-search]');
 await p.waitForFunction(()=>document.activeElement.matches('.bagyt-learning__contents a[aria-current=page]'));
 assert.equal(await affected(p),before);
 const current=q('details[data-course-direction=society]');
 await current.locator(':scope > summary').press('Enter');
 assert.equal(await current.evaluate(e=>e.open),false);
 await choose(q('[data-course-show-current]'));
 await p.waitForFunction(()=>document.activeElement.matches('.bagyt-learning__contents a[aria-current=page]'));
 assert(await current.evaluate(e=>e.open));
 assert.equal(await affected(p),before);
 await shot('outline');
 await input.fill('Қоғам История');
 assert.equal(await q('.lesson-catalog-results a').count(),2);
 await choose(q('.lesson-catalog-results a[href="#learn/history-draft"]'));await visible('history-draft');
 assert.equal(await input.inputValue(),'');
 assert.equal(await q('.lesson-course a[aria-current=page]').getAttribute('href'),'#learn/history-draft');
 await enter('[data-course-project=history-label]');await visible('history-label');
 await enter('[data-course-previous]');await visible('history-draft');
 await q('[data-learning-step]').last().click();await enter('[data-learning-next-lesson]');await visible('history-label');
 await write();console.log(lang,width,'map',profile.lessons.length,'search and reverse OK');
}
const point=v=>q('[data-course-point="'+v+'"]');
const checkState=async(v,status)=>assert.equal(await point(v).getAttribute('data-step-state'),status,v);
async function jump(v){
 await expand(q('[data-course-steps]'));await choose(point(v));await focus(v);
}
async function submit(id,status){
 const f=task(id);
 await f.locator('button[type=submit]').press('Enter');
 await f.locator('[data-status='+status+']').waitFor();
}
async function author(id,text){
 const field=task(id).locator('textarea');
 await jump('task:'+id);
 await field.fill(text);
 await checkState('task:'+id,'draft');
 await submit(id,'review');await checkState('task:'+id,'review');
 await task(id).locator('[data-status=review] + button').press('Enter');
 await checkState('task:'+id,'reflected');
}

async function project(id,activity){
 stage='project '+activity;
 await enter('[data-course-project='+id+']');await focus('project');
 const before=await affected(p);
 await enter('[data-learning-notebook-link]');
 await q('[data-study-page='+activity+']').waitFor();
 await enter('[data-knowledge-jump]');
 await q('[data-practice='+activity+']').waitFor();
 assert.equal(await q('[data-practice-snapshot]').count(),0);
 assert.equal(await field('note').inputValue(),'');
 const check=async result=>{await enter('[data-practice-check]');await q('[data-practice-result][data-result='+result+']').waitFor();};
 const save=async(title,note)=>{
  await field('note').fill(note);await field('snapshot-title').fill(title);
  await enter('[data-practice-save]');await q('[data-practice-snapshot]').filter({hasText:title}).waitFor();
 };
 if(activity==='source-trace'){
  await q('[data-date="1974"]').check();await q('[data-source-choice=D1]').check();await check('revise');
  await q('[data-date="1976"]').check();await q('[data-source-choice=D2]').check();await check('ok');
  await field('line').fill('12 мая 1976 года зал принял читателей. Журнал D2.');
  await save('D2 · 1976','Смета не подтверждает открытие зала.');
  await field('archive').selectOption({value:'1'});await check('revise');
  await q('[data-date="1993"]').check();await q('[data-source-choice=S2]').check();await check('ok');
  await field('line').fill('18 сентября 1993 года прошёл первый показ. Отчёт S2.');
  await save('S2 · 1993','Один показ не доказывает популярность.');
 }else{
  assert.equal(await field('headline').inputValue(),'');
  await field('headline').fill('Үнсіз аяқталған дау');
  await field('body').fill('Екеуі де өздерін бірінші болып жол бердік деп санады.');
  await field('compact').check();await check('revise');
  await field('foreground').fill('#000000');await check('ok');
  await save('A · 21:1','Ақ фонда оқылады, себеп сақталған.');
  await field('background').fill('#000000');await check('revise');
  await field('foreground').fill('#ffff00');await check('ok');
  await save('B · 19,56:1','Қара фонда да мәтін көрінеді.');
 }
 await enter('[data-knowledge-save]');
 await q('[data-knowledge-save-status]').filter({hasText:/Проект сохранён|Жоба сақталды/}).waitFor();
 const project=await slot();assert(project);
 const note=await field('note').inputValue();
 assert.equal(await q('[data-practice-snapshot]').count(),2);
 assert.equal(await affected(p),before);
 await shot(activity,q('[data-practice-journal]'));
 report.projects.push({id,activity,project,snapshots:2,originalUnchanged:true});
 await write();
 console.log('saved',activity);
 return {id,activity,project,note,before};
}
async function cold(locale,w,previous,writing,text){
 await boot(locale,w);
 const {id,activity,project,note,before}=previous;
 stage='restore '+activity;
 await goto('learn');await visible(id);await focus('project');
 assert.equal(await affected(p),before);
 assert.equal(await task(writing).locator('textarea').inputValue(),text);
 await checkState('task:'+writing,'reflected');
 await shot(activity+'-restored-step');
 await goto('projects');
 await enter('[data-project-slot="'+project+'"]');
 await q('[data-practice='+activity+']').waitFor();
 assert.equal(await slot(),project);
 assert.equal(await field('note').inputValue(),note);
 assert.equal(await q('[data-practice-snapshot]').count(),2);
 assert.equal(await affected(p),before);
 if(activity==='poster-lab')assert.equal(await field('headline').inputValue(),'Үнсіз аяқталған дау');
 await shot(activity+'-cold',q('[data-practice-journal]'));
 report.cold.push({locale,w,id,activity,exactSlot:true,exactLessonStep:true,notes:true});
 await write();console.log('cold',locale,w,activity,'OK');
}
async function history(){
 stage='history independent tasks';
 await jump('task:source-match');
 const matching=task('source-match').locator('select');
 for(const [i,label] of ['manuscript','overview'].entries())await matching.nth(i).selectOption({value:label});
 await submit('source-match','incorrect');await checkState('task:source-match','revise');
 for(const [i,label] of ['overview','manuscript'].entries())await matching.nth(i).selectOption({value:label});
 await submit('source-match','correct');await checkState('task:source-match','correct');
 await author('museum-caption',original);
 await expand(q('[data-course-steps]'));
 await shot('statuses',q('[data-course-steps]'));
 return project('history-label','source-trace');
}
async function compare(){
 stage='immediate saved comparison';
 await navigate('route-length');
 await jump('step:route-length-model');
 const key='step:route-length-model';
 await checkState(key,'material');
 await enter('[data-learning-mark-step="'+key+'"]');await checkState(key,'pinned');
 await enter('[data-inquiry-save]');await checkState(key,'compared');
 const other=openHidden(await ctx.newPage());
 try{
  await other.goto(url('learn/route-length'));await other.locator('[data-inquiry-status=saved]').waitFor();
  await q('[data-inquiry-input=B]').selectOption({value:'2000'});
  await enter('[data-inquiry-save]');await checkState(key,'compared');
  const old=await affected(p);
  await other.locator('[data-inquiry-input=A]').selectOption({value:'2000'});
  await other.locator('[data-inquiry-save]').press('Enter');
  await other.locator('[data-inquiry-status=changed]').waitFor();
  assert.equal(await affected(p),old);
  assert.equal(JSON.parse(old).lessons['route-length'].comparison.b,2000);
  assert.equal(await q('.lesson-progress strong').textContent(),'0/1');
  report.comparison={immediate:true,staleWriteRefused:true,notGraded:true};
 }finally{await other.close();}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 temp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-learning-map-'));
 try{
  await boot('ru',1440);await map();
  const first=await history();
  await cold('kk',390,first,'museum-caption',original);
  await map();await compare();
  stage='author to poster';
  await navigate('reading-evidence');
  assert.equal(await q('button.bagyt-learning__model').count(),1);
  await author('paraphrase',paraphrase);
  const second=await project('reading-evidence','poster-lab');
  await cold('ru',320,second,'paraphrase',paraphrase);
  await map();
  const saved=await affected(p);
  stage='unknown route';
  await goto('learn/not-a-published-lesson');
  await q('[data-learning-missing]').waitFor();
  assert.equal(await affected(p),saved);
  assert.deepEqual(report.external,[]);assert.deepEqual(report.errors,[]);
  report.unknownLessonKeptProgress=true;
  report.complete=true;console.log('EDU-01 map, two notebooks and cold language changes OK');
 }catch(error){
  report.failure={stage,error:error.message,hash:p?new URL(p.url()).hash:null};
  if(p)await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});
  console.error(stage);throw error;
 }finally{
  if(ctx)await ctx.close();
  await write();
  await fs.rm(temp,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
