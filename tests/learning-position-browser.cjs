// Actual learning UI on loopback. Synthetic answers, owned browser profiles,
// and static fixture builds for real catalogue-revision reopen tests.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const openLessonSteps=require('./lesson-steps.cjs');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/learning-position-browser');
const cache=path.resolve('.cache')+path.sep;
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');assert(out.startsWith(cache));
const progressKey='bagyt.learning.progress.v1';
const response='Синтетический вывод: источник подтверждает событие лишь частично.';
const cases=[
 {lang:'ru',width:1440,id:'history-label',term:'Напиши честную музейную подпись',position:'task:museum-caption',task:'museum-caption'},
 {lang:'kk',width:390,id:'stellar-distance',term:'Неліктен қашықтық артқанда жарық ағыны азаяды?',position:'step:compare-light-law',task:'twice-distance'}
];
const opts=c=>({locale:c.lang,viewport:{width:c.width,height:890},serviceWorkers:'block',
 reducedMotion:'reduce',args:['--disable-dev-shm-usage']});
const ptr=id=>'[data-learning-point='+JSON.stringify(id)+']';
const raw=p=>p.evaluate(k=>localStorage.getItem(k),progressKey);
const h=s=>createHash('sha256').update(s).digest('hex');
const address=(base,lang,hash)=>{
 const u=new URL(base);u.searchParams.set('lang',lang);u.hash=hash;return u.href;
};
const mkdir=async suffix=>{const d=path.join(out,suffix);await fs.mkdir(d,{recursive:true});return d;};
const shot=(p,d,n)=>p.screenshot({path:path.join(d,n+'.png'),animations:'disabled'});
const external=[],errors=[];
async function configure(ctx,base){
 ctx.setDefaultTimeout(12000);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin===base.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
  external.push(u.origin);return r.abort();
 });return ctx;
}
async function searchLesson(p,c){
 await p.locator('.hl').waitFor();await p.locator('.v1-find').click();
 const d=p.locator('dialog.v1-search[open]');
 await d.locator('[data-search-scope=materials]').press('Enter');
 await d.getByRole('searchbox').fill(c.term);
 await d.locator('[data-match-group=materials]').filter({hasText:c.term}).press('Enter');
 await p.waitForURL(u=>u.hash==='#learn/'+c.id);
 await p.locator('[data-lesson="'+c.id+'"]').waitFor();
}
async function resume(p,base,c){
 await p.goto(address(base,c.lang,'home'));
 await p.locator('[data-course-continue]').press('Enter');
 await p.waitForURL(u=>u.hash==='#learn/'+c.id);
 await p.locator('[data-lesson="'+c.id+'"]').waitFor();
}
async function focus(p,id){
 await p.locator('[data-learning-position='+JSON.stringify(id)+']').waitFor();
 await p.waitForFunction(sel=>document.activeElement===document.querySelector(sel),ptr(id));
}
async function readAttempt(p,c){
 if(c.lang==='ru'){
  const f=p.locator(ptr('task:'+c.task));
  await f.locator('textarea').fill(response);
  await f.locator('button[type=submit]').press('Enter');
  await f.locator('[data-status=review]').waitFor();
  await f.getByRole('button',{name:'Я сверил ответ',exact:true}).press('Enter');
  await f.locator('[data-status=reflected]').waitFor();
 }else{
  const f=p.locator(ptr('task:'+c.task));
  await f.locator('input[value=quarter]').check();
  await f.locator('button[type=submit]').press('Enter');await f.locator('[data-status=correct]').waitFor();
 }
}
async function realRoute(c){
 const dir=await mkdir(c.lang),temp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-learning-'));
 let ctx;
 try{
  ctx=await configure(await chromium.launchPersistentContext(temp,opts(c)),web);
  const p=openLessonSteps(await ctx.newPage());await p.goto(address(web,c.lang,'home'));
  await p.locator('.hl').waitFor();assert.equal(await raw(p),null);
  await searchLesson(p,c);await readAttempt(p,c);
  if(c.lang==='kk'){
   await p.locator('[data-learning-mark-step='+JSON.stringify(c.position)+']').press('Enter');
   await p.locator('[data-learning-position='+JSON.stringify(c.position)+']').waitFor();
  }
  const before=await raw(p),saved=JSON.parse(before);
  assert.equal(saved.lastLesson,c.id);
  assert.equal(saved.lessons[c.id].position,c.position);
  assert.equal(saved.lessons[c.id].tasks[c.task].attempts.at(-1).status,c.lang==='ru'?'reflected':'correct');
  await ctx.close();ctx=null;
  ctx=await configure(await chromium.launchPersistentContext(temp,opts(c)),web);
  const back=await ctx.newPage();await resume(back,web,c);await focus(back,c.position);
  assert.equal(await raw(back),before);
  assert.equal(await back.locator('html').getAttribute('lang'),c.lang);
  assert.equal(await back.evaluate(()=>document.documentElement.scrollWidth),c.width);
  await shot(back,dir,'01-cold-exact-step');
  await back.goto(address(web,c.lang,'learn/nonexistent-test-lesson'));await back.locator('[data-learning-missing]').waitFor();
  assert.equal(await raw(back),before);
  await back.goto(address(web,c.lang,'learn/'+c.id));await back.locator('[data-learning-resume-step]').press('Enter');await focus(back,c.position);
  assert.equal(await raw(back),before);
  // The next lesson opens on its own first step: the step of the lesson just left must not appear even for one frame.
  const seen=await back.evaluate(async id=>{
   const lesson=document.querySelector('[data-lesson]'),link=[...document.querySelectorAll('.bagyt-learning__outline a[href^="#learn/"]')].find(a=>!a.hash.endsWith('/'+id));
   const positions=[],watch=new MutationObserver(()=>{if(lesson.dataset.lesson!==id)positions.push(lesson.dataset.learningPosition);});
   watch.observe(lesson,{attributes:true});link.click();await new Promise(r=>setTimeout(r,600));watch.disconnect();return positions;
  },c.id);
  assert(seen.length>0);assert.deepEqual([...new Set(seen)],['theory']);
  return {lang:c.lang,width:c.width,lesson:c.id,position:c.position,afterColdProcess:true,wrongLinkLeavesProgress:true,
   rawProgressSha256:h(before),explicitDirectContinue:true,noSilentIndexFallback:true};
 }finally{if(ctx)await ctx.close();await fs.rm(temp,{recursive:true,force:true});}
}
async function revisions(){
 const given={normal:process.env.BAGYT_WEB_DIST,reordered:process.env.BAGYT_REORDERED_DIST,removed:process.env.BAGYT_REMOVED_DIST};
 const paths=Object.fromEntries(Object.entries(given).map(([k,v])=>[k,path.resolve(v)]));
 assert(Object.values(paths).every(x=>x.startsWith(cache)));
 const first=JSON.parse(await fs.readFile(path.join(paths.reordered,'fixture.json'),'utf8'));
 const second=JSON.parse(await fs.readFile(path.join(paths.removed,'fixture.json'),'utf8'));
 assert.deepEqual(first.order,['synthetic-second-comparison','compare-claims']);assert.deepEqual(second.order,['synthetic-second-comparison']);
 assert.deepEqual(first.tasks,['museum-caption','source-match']);assert.deepEqual(second.tasks,['source-match']);
 let mode='normal';
 const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webp':'image/webp'};
 const server=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://127.0.0.1');
   if(req.method!=='GET'||!u.pathname.startsWith('/app/')||!/^\/app\/[a-zA-Z0-9/._-]*$/.test(u.pathname))throw Error('unsupported');
   const root=paths[mode],file=path.resolve(root,u.pathname.slice(5)||'index.html');
   if(!file.startsWith(root+path.sep))throw Error('outside');
   const bytes=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404);res.end();}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base=new URL('http://127.0.0.1:'+server.address().port+'/app/'),c=cases[0],dir=await mkdir('revision');
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-learning-rev-'));let ctx;
 async function boot(){
  if(ctx){await ctx.close();ctx=null;}
  ctx=await configure(await chromium.launchPersistentContext(temp,opts(c)),base);return openLessonSteps(await ctx.newPage());
 }
 try{
  let p=await boot();await p.goto(address(base,'ru','home'));
  await searchLesson(p,c);await readAttempt(p,c);
  await p.locator('[data-learning-mark-step="step:compare-claims"]').press('Enter');
  const original=await raw(p);
  assert.equal(JSON.parse(original).lessons[c.id].position,'step:compare-claims');
  mode='reordered';p=await boot();await resume(p,base,c);
  assert.deepEqual(await p.locator('[data-learning-point^="step:"]').evaluateAll(els=>els.map(n=>n.dataset.learningPoint)),
   ['step:synthetic-second-comparison','step:compare-claims']);
  await focus(p,'step:compare-claims');assert.equal(await raw(p),original);
  await shot(p,dir,'01-reordered-keeps-correct-editorial-step');
  await p.locator('[data-learning-step=practice]').press('Enter');await focus(p,'task:museum-caption');
  const storedTask=await raw(p);assert.equal(JSON.parse(storedTask).lessons[c.id].tasks['museum-caption'].draft,response);
  mode='removed';p=await boot();await resume(p,base,c);
  await p.locator('[data-learning-step-unavailable]').waitFor();assert.equal(await p.locator(ptr('task:museum-caption')).count(),0);
  assert.equal(await p.locator('[data-learning-position]').getAttribute('data-learning-position'),'theory');
  assert.equal(await raw(p),storedTask);await shot(p,dir,'02-removed-step-no-silent-substitution');
  await p.locator('[data-learning-step=practice]').press('Enter');await focus(p,'task:source-match');
  const after=JSON.parse(await raw(p));assert.equal(after.lessons[c.id].position,'task:source-match');
  assert.equal(after.lessons[c.id].tasks['museum-caption'].draft,response);
  assert.equal(after.lessons[c.id].tasks['museum-caption'].attempts.at(-1).status,'reflected');
  return {fixtureVersions:[first,second],sameLoopbackOrigin:true,browserProcesses:3,editorialStepMovedToIndex:1,
   savedIdRestoredExactly:true,removedTaskIsNotReplacedByIndex:true,oldDraftAndAttemptUnchanged:true,choosesSurvivingStepExplicitly:true};
 }finally{if(ctx)await ctx.close();await fs.rm(temp,{recursive:true,force:true});await new Promise(r=>server.close(r));}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});const routes=[];
 for(const c of cases)routes.push(await realRoute(c));
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 const result={build:web.href,routes,externalRequests:0};
 await fs.writeFile(path.join(out,'production.json'),JSON.stringify(result,null,2)+'\n');
 if(process.env.BAGYT_WEB_DIST){
  result.revisions=await revisions();assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
