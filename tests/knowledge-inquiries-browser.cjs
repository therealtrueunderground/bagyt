// Local Web build, new test-only guest workspace. Nothing in the user's browser is read.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/knowledge-inquiries');
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));

const cases=[
 {id:'reader-date',area:'society',terms:['человек','адам'],lesson:'notice-facts',work:'poster-lab',concept:'source-concept',role:'museum-role',source:'www.w3.org'},
 {id:'time-return',area:'society',terms:['экономика','экономика'],lesson:'opportunity-cost',work:'fair-route',concept:'access-concept',role:'transport-role',source:'www.stlouisfed.org'},
 {id:'poster-focus',area:'culture',terms:['искусство','өнері'],lesson:'cover-contrast',work:'poster-lab',concept:'contrast-concept',role:'design-role',source:'www.w3.org'},
 {id:'public-evidence',area:'society',terms:['общество','қоғам'],lesson:'history-label',work:'source-trace',concept:'source-concept',role:'museum-role',source:'www.archives.gov'},
];
const previous=['lunar-light','motion-workshop','reading-cover','data-samples','source-trace','fair-route','poster-lab'];
const report={index:[],paths:[],narrow:[],errors:[],external:[]};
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
async function browse(){
 stage='index '+lang;
 await open('home');await choose('[data-knowledge-index]');await article('index');
 const ids=()=>q('[data-knowledge-node]').evaluateAll(ns=>ns.map(n=>n.dataset.knowledgeNode).sort());
 const all=await ids();
 assert.deepEqual(all,[...previous,...cases.map(c=>c.id)].sort());
 await choose('[data-knowledge-area=society]');
 assert.deepEqual(await ids(),['fair-route','reader-date','time-return','public-evidence'].sort());
 await q('[data-knowledge-search]').fill('qzx-no-such-item');
 assert.equal((await ids()).length,0);
 await choose('[data-knowledge-reset]');assert.deepEqual(await ids(),all);await shape();
 report.index.push({lang,width,all,emptyReset:true});
}
async function observe(id){
 const el=q('[data-inquiry="'+id+'"]');await el.waitFor();
 const sizes=await el.locator('button,input[type=range],label:has(input)').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));
 assert(sizes.length&&sizes.every(h=>h>=44),'target height '+sizes);
 if(id==='reader-date'){
  const dates=()=>q('[data-inquiry-meeting]').evaluateAll(rows=>rows.map(r=>Number(r.dataset.inquiryMeeting)));
  assert.deepEqual(await dates(),[9,10]);await choose('[data-inquiry-date=fixed]');
  assert.deepEqual(await dates(),[9,9]);assert.match(await q('[data-inquiry-message]').innerText(),/9.+11:00/);
  await choose('[data-inquiry-date=relative]');assert.deepEqual(await dates(),[9,10]);
 }else if(id==='time-return'){
  const diff=async()=>Number(await q('[data-inquiry-advantage]').getAttribute('data-inquiry-advantage'));
  assert(await q('[data-inquiry-minus]').isDisabled());assert.equal(await diff(),2);
  for(let i=1;i<=8;i++){
   if(width===390)await choose('[data-inquiry-plus]');else await q('#ki-delay').press('ArrowRight');
   assert.equal(await diff(),2-i);assert.equal(await q('#ki-delay').inputValue(),String(i));
   assert.equal(await q('[data-inquiry-route=b] b').innerText(),(8-i)+' мин');
  }
  assert(await q('[data-inquiry-plus]').isDisabled());
  await q('#ki-delay').press('Home');assert.equal(await diff(),2);
  await choose('[data-inquiry-plus]');await choose('[data-inquiry-plus]');assert.equal(await diff(),0);
 }else if(id==='poster-focus'){
  const poster=q('[data-inquiry-poster]');
  const lines=()=>poster.locator('strong,span').allTextContents();
  const before=await lines(),large=await poster.locator('strong').evaluate(n=>parseFloat(getComputedStyle(n).fontSize));
  await choose('[data-inquiry-emphasis=time]');assert.deepEqual(await lines(),before.slice().reverse());
  await check('[data-inquiry-compact]');assert.equal(await poster.getAttribute('data-inquiry-poster'),'small');
  assert(await poster.locator('strong').evaluate(n=>parseFloat(getComputedStyle(n).fontSize))<large);
  assert.equal(await poster.locator('strong').innerText(),'17:00');
 }else{
  const evidence=new Set();
  for(const doc of ['D1','D3','D2']){
   await choose('[data-inquiry-record='+doc+']');
   const text=await q('[data-inquiry-document='+doc+']').innerText();
   assert(text.length>30);evidence.add(text);
  }
  assert.equal(evidence.size,3);
  assert.match(await q('[data-inquiry-document=D2]').innerText(),/12/);
 }
 await shot(id,el);
}
async function question(c){
 stage='question '+c.id+' '+lang;
 await choose('[data-knowledge-area='+c.area+']');
 await q('[data-knowledge-search]').fill(c.terms[lang==='ru'?0:1]);
 await choose('[data-study-path='+c.id+']');await article(c.id);
 const source=new URL(await q('.kp-source a').getAttribute('href'));
 assert.equal(source.hostname,c.source);assert.equal(source.protocol,'https:');
 assert(await q('[data-knowledge-link='+c.work+']').isVisible());
 for(const id of [c.concept,c.role]){
  await choose('[data-knowledge-link='+id+']');await article(id);
  await choose('[data-knowledge-link='+c.id+']');await article(c.id);
 }
 await choose('[data-knowledge-open='+c.id+']');
 await q('[data-lesson="'+c.lesson+'"][lang='+lang+']').waitFor();
 await choose('[data-study-back='+c.id+']');await article(c.id);
 await observe(c.id);
}

async function exportWork(){
 const menu=q('[data-knowledge-actions]');
 if(!await menu.evaluate(e=>e.open))await activate(menu.locator('summary'));
 await choose('[data-knowledge-export]');
 const raw=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());
 await q('dialog[open]').press('Escape');await q('dialog[open]').waitFor({state:'hidden'});
 assert(raw.id);return {id:raw.id,...raw.extensions['bagyt-knowledge-notebook-v1']};
}
async function author(c){
 stage='working copy '+c.id+' '+lang;
 await choose('[data-knowledge-jump]');await q('[data-practice='+c.work+']').waitFor();
 await q('#kp-title:focus').waitFor();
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
 if(c.work==='poster-lab'){
  const human=c.id==='reader-date';
  const title=human?t('Встреча у входа','Кіреберістегі кездесу'):t('Выставка «Сәуле»','«Сәуле» көрмесі');
  const line=human?t('Завтра в 11:00','Ертең сағат 11:00-де'):'17:00';
  await field('headline').fill(title);await field('body').fill(line);
  await field('foreground').fill('#ffffff');await review('revise');
  await field('foreground').fill('#000000');await review('ok');
  await save('A',human?t('День зависит от даты чтения.','Күн оқыған уақытқа тәуелді.'):t('Сначала видно название.','Алдымен атауы көрінеді.'));
  if(human)await field('body').fill(t('9 мая в 11:00','9 мамырда сағат 11:00-де'));
  else{await field('headline').fill(line);await field('body').fill(title);}
  await review('ok');
  await save('B',human?t('Оба назовут 9 мая.','Екеуі де 9 мамырды атайды.'):t('Для напоминания выделяю время.','Еске салу үшін уақытты ерекшелеймін.'));
 }else if(c.work==='fair-route'){
  assert.equal(await field('budget').inputValue(),'24');assert(await field('step-free').isChecked());
  await field('delay').fill('21');assert(await q('[data-knowledge-save]').isDisabled());
  await field('delay').fill('2');await check('[data-route-choice=a]');await review('revise');
  await check('[data-route-choice=b]');await review('ok');
  assert.equal(await q('[data-route-total=b]').innerText(),'18');
  await save('A',t('Оба пути оставляют шесть минут.','Екі жолмен де алты минут қалады.'));
  await field('delay').fill('3');await review('revise');await check('[data-route-choice=c]');await review('ok');
  await save('B',t('Через площадь на рисунок останется на минуту больше.','Алаң арқылы жүрсем, суретке бір минут артық қалады.'));
 }else{
  await field('archive').selectOption('0');
  await check('[data-date="1974"]');await check('[data-source-choice=D1]');await review('revise');
  await check('[data-date="1976"]');await check('[data-source-choice=D3]');await review('revise');
  await check('[data-source-choice=D2]');await review('ok');
  await field('line').fill(t('12 мая 1976 года зал впервые открыт. D2.','Зал 1976 жылғы 12 мамырда ашылды. D2.'));
  assert.equal(await q('[data-practice-result]').getAttribute('data-result'),null,'editing the caption invalidates the earlier review');
  await review('ok');
  await save('A',t('Смета не подтверждает открытие.','Смета ашылған күнді растамайды.'));
  await field('archive').selectOption('1');await review('revise');
  await check('[data-date="1993"]');await check('[data-source-choice=S2]');await review('ok');
  await field('line').fill(t('Первый показ в 1993 году. S2.','Алғашқы көрсетілім 1993 жылы өтті. S2.'));
  assert.equal(await q('[data-practice-result]').getAttribute('data-result'),null,'editing the caption invalidates the earlier review');
  await review('ok');
  await save('B',t('Один показ не доказывает популярность.','Бір көрсетілім танымалдықты дәлелдемейді.'));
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
 if(c.work==='poster-lab'){
  assert.deepEqual(last.map(s=>s.measurement.ratio),[21,21]);
  if(c.id==='reader-date')assert.equal(last[0].draft.headline,last[1].draft.headline);
  else assert.equal(last[0].draft.headline,last[1].draft.body);
 }else if(c.work==='fair-route'){
  assert.deepEqual(last.map(s=>s.measurement.choices),[['b','c'],['c']]);
  assert.deepEqual(last.map(s=>s.measurement.rows[1].total),[18,19]);
 }else{
  assert.deepEqual(last.map(s=>s.draft.source),['D2','S2']);
  assert.deepEqual(last.map(s=>s.measurement.state),['supported','supported']);
 }
 await choose('[data-knowledge-return]');await article(c.id);
 return {lang,width,id:c.id,work:c.work,lesson:c.lesson,role:c.role,prior,notes:last.map(r=>r.draft.note),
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
 report.paths.push({...record,coldLang:lang,coldWidth:width,sameProject:true,restoredDigest:digest(notebook)});
 await write();console.log(record.lang,c.id,'→',lang,'saved + reopened',record.prior+2);
}

async function compact(){
 width=320;await p.setViewportSize({width,height:830});await browse();
 for(const c of cases){
  stage='narrow '+c.id;await open('knowledge/'+c.id);await article(c.id);
  await observe(c.id);await shape();
  const overflow=await q('[data-inquiry]').evaluate(n=>[n,...n.querySelectorAll('button,input,fieldset,dl,blockquote,figure')].some(x=>x.scrollWidth>x.clientWidth+1));
  assert(!overflow,stage+' inner overflow');report.narrow.push(c.id);
 }
 await open('knowledge/unknown-question');await article('missing');
 assert.equal(await q('[data-inquiry]').count(),0);assert.equal(await slot(),project);
}
(async()=>{
 await fs.mkdir(out,{recursive:true});profile=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-inquiry-'));
 try{
  await boot('ru',1440);
  for(const c of cases)for(let n=0;n<2;n++){
   await browse();await question(c);
   const record=await author(c);await restart(c,record);
  }
  assert.deepEqual(Object.fromEntries(Object.entries(notebook.pages).map(([k,v])=>[k,v.snapshots.length])),
   {'poster-lab':8,'fair-route':4,'source-trace':4});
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
