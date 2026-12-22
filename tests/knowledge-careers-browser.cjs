// Local Web build, new test-only guest workspace. Nothing in the user's browser is read.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/knowledge-careers');
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));

const cases=[
 {id:'archive-role',terms:['архивист','архивист'],area:'culture',lesson:'history-draft',work:'source-trace',peer:'museum-role',code:'25-4011.00'},
 {id:'prepress-role',terms:['допечатной','баспаға'],area:'technology',lesson:'cover-contrast',work:'poster-lab',peer:'design-role',code:'51-5111.00'},
 {id:'reception-role',terms:['регистратор','тіркеуші'],area:'society',lesson:'two-language-poster',work:'poster-lab',peer:'design-role',code:'43-6013.00'},
];
const previous=['museum-role','transport-role','design-role'];
const report={index:[],paths:[],narrow:[],viewports:[],errors:[],external:[]};
const write=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
let profile,ctx,p,lang,width,stage,project,notebook;
const t=(ru,kk)=>lang==='ru'?ru:kk;
const q=s=>p.locator(s),field=k=>q('[data-field="'+k+'"]');
const open=route=>p.goto(new URL('?lang='+lang+'#'+route,base).href);
const article=id=>q('[data-study-page="'+id+'"]').waitFor();
const activate=where=>width===390?where.tap():where.press('Enter');
const choose=s=>activate(q(s));
const check=async s=>{const el=q(s);if(!await el.isChecked())await (width===390?el.tap():el.press('Space'));assert(await el.isChecked(),s);};
const slot=()=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
const shape=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,stage+' reflow');
const shot=async(name,el)=>{await shape();await el.screenshot({path:path.join(out,lang+'-'+width+'-'+name+'.png'),animations:'disabled'});};
async function boot(locale,w){
 if(ctx)await ctx.close();
 stage='boot '+locale+' '+w;lang=locale;width=w;
 ctx=await chromium.launchPersistentContext(profile,{locale,viewport:{width,height:910},hasTouch:w===390,
  serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage']});
 ctx.setDefaultTimeout(6300);
 ctx.on('page',tab=>tab.on('pageerror',e=>report.errors.push(e.message)));
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin===base.origin||['data:','blob:'].includes(u.protocol))return r.continue();
  report.external.push(u.origin);return r.abort();
 });
 p=openHidden(await ctx.newPage());report.browser=ctx.browser().version();
}
async function browse(c){
 stage='discovery '+c.id+' '+lang;
 await open('home');await choose('[data-knowledge-index]');await article('index');
 const ids=()=>q('[data-knowledge-node]').evaluateAll(ns=>ns.map(n=>n.dataset.knowledgeNode).sort());
 const initial=await ids();assert.equal(initial.length,11);
 await choose('[data-knowledge-professions]');
 const all=await ids();assert.deepEqual(all,[...previous,...cases.map(r=>r.id)].sort());
 await q('[data-knowledge-search]').fill('qzx-no-such-item');assert.deepEqual(await ids(),[]);
 await choose('[data-knowledge-reset]');assert.deepEqual(await ids(),initial);
 await choose('[data-knowledge-professions]');await choose('[data-knowledge-area='+c.area+']');
 await q('[data-knowledge-search]').fill(c.terms[lang==='ru'?0:1]);
 assert.deepEqual(await ids(),[c.id]);await shape();
 report.index.push({lang,width,id:c.id,all,emptyReset:true});
 await choose('[data-study-path='+c.id+']');await article(c.id);
 const links=await q('.kp-source a').evaluateAll(rows=>rows.map(n=>n.href));
 assert.equal(links[0],'https://www.onetonline.org/link/summary/'+c.code);
 if(c.id==='archive-role')assert.equal(links[1],'https://career.enbek.kz/'+lang+'/professionalstandart/1712/11245');
 if(c.id==='prepress-role')assert.equal(new URL(links[1]).hostname,'helpx.adobe.com');
 assert.equal(await q('.kc-profile dd').count(),2);
 assert.match(await q('.kp-source p').innerText(),/не подтверждение квалификации|біліктілікті растамайды/);
 assert(await q('[data-knowledge-link='+c.work+']').isVisible());
}
async function decision(c){
 stage='professional task '+c.id+' '+lang;
 const root=q('[data-career-practice='+c.id+']'),slip=q('[data-career-record]');
 await root.waitFor();
 const option=(id,v)=>q('[data-career-'+id+']').selectOption(v);
 const rows=[],checks=[];
 const state=async expected=>{
  assert.equal(await q('[data-career-feedback]').getAttribute('data-career-feedback'),expected);
  assert.equal(await slip.count(),expected==='ready'?1:0,'no stale result for '+expected);checks.push(expected);
 };
 const keep=async()=>{
  await state('ready');assert(await slip.evaluate(n=>n.readOnly));
  await slip.focus();
  const value=await slip.inputValue();assert(value.length&&value.length<130);
  assert(await slip.evaluate(n=>n.selectionStart===0&&n.selectionEnd===n.value.length));
  rows.push(value);
 };
 if(c.id==='archive-role'){
  await state('missing');
  await option('source','S1');await option('relation','copy');await state('plan');
  await option('source','S3');await state('reprint');
  await option('relation','independent');await option('source','S2');await state('dependent');
  await option('relation','copy');await keep();assert.match(rows[0],/S2.+1993.+S3.+1996/);
 }else if(c.id==='prepress-role'){
  const width=q('[data-career-width]'),height=q('[data-career-height]');
  await state('mismatch');await option('bleed','0');await keep();
  for(const bad of ['','0','1000','21.5','1e2']){
   await width.fill(bad);await state('invalid');assert.equal(await width.getAttribute('aria-invalid'),'true');
  }
  await option('bleed','5');await width.fill('158');await height.fill('220');await state('ready');
  await option('bleed','3');await state('mismatch');
  await width.fill('216');await height.fill('154');await state('mismatch');
  await width.fill('154');await height.fill('216');await keep();
  assert.match(rows[0],/148 × 210 мм.+0 мм/);assert.match(rows[1],/154 × 216 мм.+3 мм/);
 }else{
  await state('missing');assert.equal(await root.locator('input,textarea:not([readonly])').count(),0);
  const hours=(name,v)=>q('[data-career-hours='+name+']').selectOption(v);
  await hours('from','09:00');await hours('to','17:00');await state('mismatch');
  await hours('from','17:00');await state('order');
  await hours('to','15:00');await state('order');
  await hours('from','10:30');await keep();
  await option('day','13');await state('mismatch');
  await hours('from','09:00');await hours('to','17:00');await keep();
  assert.match(rows[0],/^12 .+10:30–15:00$/);assert.match(rows[1],/^13 .+09:00–17:00$/);
 }
 assert(await root.locator('select,input,textarea').evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().height>=44)));
 if(width===1440)await shot(c.id,root);
 else{
  // A clipped element taller than the viewport can capture off-screen fixed content.
  // Inspect the actual paint stack at the title and at the selected receipt; never hide the skip link.
  for(const [part,target] of [['title',root.locator('h2')],['receipt',slip]]){
   const geometry=await target.evaluate(async node=>{
    node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const r=node.getBoundingClientRect(),skip=document.querySelector('.v1-skip');
    const point=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return {top:r.top,bottom:r.bottom,viewport:innerHeight,hit:node===point||node.contains(point),
     skipBottom:skip.getBoundingClientRect().bottom,focused:document.activeElement===node};
   });
   assert(geometry.hit&&geometry.skipBottom<=0&&geometry.top>=0&&geometry.bottom<=geometry.viewport,JSON.stringify(geometry));
   if(part==='receipt')assert(geometry.focused);
   await shot(c.id+'-'+part,p);
   report.viewports.push({id:c.id,width,lang,part,...geometry});
  }
 }
 return {rows,checks};
}
async function exportWork(){
 const menu=q('[data-knowledge-actions]');
 if(!await menu.evaluate(e=>e.open))await activate(menu.locator('summary'));
 await choose('[data-knowledge-export]');
 const raw=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());
 await q('dialog[open]').press('Escape');await q('dialog[open]').waitFor({state:'hidden'});
 assert(raw.id);return {id:raw.id,...raw.extensions['bagyt-knowledge-notebook-v1']};
}
async function author(c,{rows,checks}){
 stage='working copy '+c.id+' '+lang;
 await choose('[data-knowledge-jump]');await q('[data-practice='+c.work+']').waitFor();
 const work=await slot();assert(work);if(project)assert.equal(work,project);else project=work;
 const old=await exportWork();
 if(notebook){
  assert.equal(old.id,notebook.id);assert.deepEqual(old.pages,notebook.pages,'a question must not replace another draft');
 }
 const prior=old.pages[c.work].snapshots.length;
 const review=async value=>{await choose('[data-practice-check]');await q('[data-practice-result][data-result='+value+']').waitFor();};
 await field('snapshot-title').fill('   ');assert(await q('[data-practice-save]').isDisabled());
 const save=async (letter,note)=>{
  const name=c.id+' '+lang+' '+letter;
  await field('note').fill(note);await field('snapshot-title').fill(name);
  await choose('[data-practice-save]');await q('[data-practice-snapshot]').filter({hasText:name}).waitFor();
 };
 if(c.work==='source-trace'){
  await field('archive').selectOption('1');
  await check('[data-date="1993"]');await check('[data-source-choice=S3]');
  await field('line').fill(t('S3 · перепечатка 1996 года','S3 · 1996 жылғы қайта басылым'));
  await review('revise');
  await save('A',t('Описание S3 сохранил, но это поздняя запись.','S3 сипаттамасын сақтадым, бірақ бұл кейінгі жазба.'));
  await check('[data-source-choice=S2]');await field('line').fill(rows[0]);await review('ok');
  await save('B',t('S2 — первичный отчёт. Мне интересно прослеживать связи.','S2 — алғашқы есеп. Байланысты іздеу маған қызық.'));
 }else{
  const print=c.id==='prepress-role';
  await field('headline').fill(print?t('Контрольный макет','Бақылау макеті'):t('Учебное окно','Оқу терезесі'));
  // The receipt is intentionally entered by the learner. No clipboard access or automatic project updates.
  await field('body').fill(rows[0]);await field('foreground').fill('#ffffff');await review('revise');
  await field('foreground').fill('#000000');await review('ok');
  await save('A',print?t('Контрольная надпись без вылетов.','Қосымша жиегі жоқ бақылау жазбасы.'):t('Исключение действует только 12 мая.','Уақыт тек 12 мамырда өзгерді.'));
  await field('body').fill(rows[1]);await review('ok');
  await save('B',print?t('Проверять размеры интересно. Экран не доказывает цвет оттиска.','Өлшем тексеру қызық. Экран баспа түсін растамайды.'):
   t('Обычный график восстановлен. Мне интереснее проверять исключения.','Қалыпты кесте оралды. Ерекше жағдайларды тексеру маған қызығырақ.'));
 }
 if(prior+2===8){
  await field('snapshot-title').fill('Extra');assert(await q('[data-practice-save]').isDisabled());
  await field('snapshot-title').fill('');
 }
 await choose('[data-knowledge-save]');
 await q('[data-knowledge-save-status]').filter({hasText:/Проект сохранён|Жоба сақталды/}).waitFor();
 notebook=await exportWork();
 assert.equal(notebook.id,old.id);assert.equal(notebook.active,c.work);
 for(const [id,prev] of Object.entries(old.pages)){
  if(id!==c.work)assert.deepEqual(notebook.pages[id],prev);
  else assert.deepEqual(notebook.pages[id].snapshots.slice(0,prior),prev.snapshots);
 }
 const saved=notebook.pages[c.work].snapshots;assert.equal(saved.length,prior+2);
 const last=saved.slice(-2);assert(last.every(r=>r.schema===2&&r.measurement.reviewed&&r.draft.note));
 if(c.work==='source-trace'){
  assert.deepEqual(last.map(r=>r.measurement.state),['evidence','supported']);
  assert.deepEqual(last.map(r=>r.draft.source),['S3','S2']);
  assert.equal(last[1].draft.line,rows[0]);
 }else{
  assert.deepEqual(last.map(r=>r.draft.body),rows);
  assert.deepEqual(last.map(r=>r.measurement.ratio),[21,21]);
 }
 await choose('[data-knowledge-return]');await article(c.id);
 return {lang,width,id:c.id,work:c.work,lesson:c.lesson,peer:c.peer,rows,checks,prior,notes:last.map(r=>r.draft.note),
   measurements:last.map(r=>r.measurement),savedDigest:digest(notebook),originalPreserved:true};
}
async function restart(c,record){
 await boot(record.lang==='ru'?'kk':'ru',record.lang==='ru'?390:1440);
 stage='cold '+c.id+' '+lang;
 await open('projects');await choose('[data-project-slot="'+project+'"]');
 await q('[data-practice='+c.work+']').waitFor();
 assert.equal(await slot(),project);assert.deepEqual(await exportWork(),notebook);
 const items=q('[data-practice-snapshot]');assert.equal(await items.count(),record.prior+2);
 for(const i of [record.prior,record.prior+1])await items.nth(i).locator('input').check();
 const compare=q('[data-practice-compare]');assert.equal(await compare.locator('article').count(),2);
 for(const note of record.notes)assert((await compare.innerText()).includes(note));
 await shot(c.id+'-cold',compare);
 await open('knowledge/'+c.id);await article(c.id);await choose('[data-knowledge-jump]');
 await q('[data-practice='+c.work+']').waitFor();
 assert.equal(await slot(),project);assert.deepEqual(await exportWork(),notebook);
 await choose('[data-knowledge-return]');await article(c.id);
 await choose('[data-knowledge-link='+c.peer+']');await article(c.peer);
 await choose('[data-knowledge-link='+c.id+']');await article(c.id);
 await choose('[data-knowledge-open='+c.id+']');
 await q('[data-lesson="'+c.lesson+'"][lang='+lang+']').waitFor();
 await choose('[data-study-back='+c.id+']');await article(c.id);
 report.paths.push({...record,coldLang:lang,coldWidth:width,sameProject:true,restoredDigest:digest(notebook)});
 await write();console.log(record.lang,c.id,'→',lang,'saved + reopened',record.prior+2);
}

async function compact(){
 width=320;await p.setViewportSize({width,height:830});
 for(const c of cases){
  await browse(c);await decision(c);await shape();
  const overflow=await q('[data-career-practice]').evaluate(n=>[n,...n.querySelectorAll('select,input,dl,figure')].some(x=>x.scrollWidth>x.clientWidth+1));
  assert(!overflow,c.id+' inner overflow');report.narrow.push(c.id);
 }
 const skip=q('.v1-skip');await skip.focus();
 const visible=await skip.evaluate(n=>{const r=n.getBoundingClientRect();return r.top>=0&&r.bottom<innerHeight&&document.activeElement===n;});
 assert(visible,'skip link appears on keyboard focus');
 await skip.press('Enter');assert.equal(await p.evaluate(()=>document.activeElement.id),'main');
 report.keyboardSkipToMain=true;
 await open('knowledge/not-a-role');await article('missing');
 assert.equal(await q('[data-career-practice]').count(),0);assert.equal(await slot(),project);
}
(async()=>{
 await fs.mkdir(out,{recursive:true});profile=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-careers-'));
 try{
  await boot('ru',1440);
  for(const c of cases)for(let n=0;n<2;n++){
   await browse(c);const trial=await decision(c);
   const record=await author(c,trial);await restart(c,record);
  }
  assert.deepEqual(Object.fromEntries(Object.entries(notebook.pages).map(([k,v])=>[k,v.snapshots.length])),
   {'poster-lab':8,'fair-route':0,'source-trace':4});
  await compact();assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  report.complete=true;await write();
 }catch(e){
  report.failure={stage,lang,width,message:e.message};
  await p?.screenshot({path:path.join(out,'failure.png'),animations:'disabled',timeout:2500}).catch(()=>{});
  await write();throw e;
 }finally{
  if(ctx)await ctx.close();await fs.rm(profile,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
