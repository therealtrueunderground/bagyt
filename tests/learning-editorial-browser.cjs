// Compare the same real lesson and authoring actions on separate loopback
// builds. Browser directories and all work are synthetic and independent.
const assert=require('node:assert/strict'),openHidden=require('./lesson-steps.cjs'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const builds=[['now',process.env.BAGYT_URL]].filter(([,url])=>url).map(([name,url])=>[name,new URL(url)]);
assert(builds.length&&builds.every(([,url])=>url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/'));
const dir=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/qa-1712-a10/lesson-editorial-r1/paired');
assert(dir.startsWith(path.resolve('.cache')+path.sep));
const hash=b=>createHash('sha256').update(b).digest('hex');
const scenarios=[{lang:'ru',width:1440,height:900},{lang:'kk',width:390,height:844}];
const lesson='conveyor-motion',id='belt-distance',key='bagyt.learning.progress.v1';

async function run(stage,url,test,temp){
 const {lang,width,height}=test,mobile=width<=390;
 const profile=path.join(temp,stage+'-'+lang);
 const pageUrl=(route=lesson)=>new URL('?lang='+lang+'#learn/'+route,url).href;
 const outcomes={stage,lang,width,height,build:url.href,frames:{}},external=[],errors=[];
 let browser,p;
 const q=s=>p.locator(s);
 const activate=b=>mobile?b.tap():b.press('Enter');
 const go=async()=>{
   browser=await chromium.launchPersistentContext(profile,{locale:lang,viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,
     serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   await browser.route('**/*',r=>{const u=new URL(r.request().url());
     if(u.origin===url.origin||['data:','blob:'].includes(u.protocol))return r.continue();
     external.push(u.origin);return r.abort();});
   p=openHidden(browser.pages()[0]??await browser.newPage());p.setDefaultTimeout(9500);p.on('pageerror',e=>errors.push(e.message));
   outcomes.browser=browser.browser().version();
   await p.goto(pageUrl());await q('[data-lesson='+lesson+'] h1').waitFor();
 };
 const raw=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const parentKey=()=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
 const actualTask=()=>q('[data-learning-point="task:'+id+'"]');
 async function belt(id){
   const belts=q('[data-sp-object=conveyor]');
   await belts.first().waitFor();assert.equal(await belts.count(),2);
   const choice=id?belts.and(q('[data-id='+JSON.stringify(id)+']')):belts.first();
   await activate(choice);
   const selected=await choice.getAttribute('data-id');
   const props=q('[data-sp-inspector]');
   if(await props.getAttribute('aria-expanded')!=='true')await activate(props);
   const field=q('[data-sp-field=speed]');await field.waitFor();
   return {id:selected,field};
 }
 const focus=async selector=>p.waitForFunction(s=>document.activeElement===document.querySelector(s),selector);
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
 const screen=async(name,repeat=false)=>{
    await p.evaluate(()=>document.fonts.ready);
    await fit();
    const file=stage+'-'+lang+'-'+width+'-'+name;
    const shot=()=>p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
    const bytes=await shot();await fs.writeFile(path.join(dir,file+'.png'),bytes);
    outcomes.frames[name]={filename:file+'.png',sha:hash(bytes)};
    if(repeat){
      const compare=await shot();await fs.writeFile(path.join(dir,file+'-repeat.png'),compare);
      outcomes.frames[name].repeatSha=hash(compare);outcomes.frames[name].unchanged=bytes.equals(compare);
    }
 };
 const measures=()=>p.evaluate(()=>{
   const box=s=>{const r=document.querySelector(s)?.getBoundingClientRect();return r&&[r.x,r.y,r.width,r.height].map(x=>Math.round(x*1000)/1000);};
   return {title:box('.bagyt-learning__intro h1'),steps:box('.bagyt-learning__steps'),model:box('.lesson-experiment'),
     lab:box('[data-lab-track=engineering]'),body:box('[aria-labelledby=learning-theory]'),intro:box('.bagyt-learning__intro')};
 });
 try{
   await go();
   await p.evaluate(()=>window.scrollTo(0,0));
   outcomes.initial=await measures();
   await screen('01-lesson',true);
   const back=q('[data-study-back]').first();await back.waitFor();outcomes.atlas=await back.getAttribute('href');
   assert.equal(outcomes.atlas,'#knowledge/motion-workshop');
   {
     const related=q('[data-learning-inline-context] details');assert.equal(await related.getAttribute('open'),null);
     await activate(related.locator('summary'));await related.locator('[data-knowledge-back]').first().waitFor();
     await activate(related.locator('summary'));assert.equal(await related.getAttribute('open'),null);
     await activate(q('[data-learning-jump-lab]'));await focus('#lab-track-title');
     // The place in the lesson is remembered, answers are not touched.
     assert.deepEqual((await raw()).lessons[lesson]?.tasks??{},{},'reading the route changed saved answers');
     const row=q('[data-lab-track=engineering]');assert(await row.isVisible());
     outcomes.labShortcutFocused=true;
     for(const target of await q('.bagyt-learning__steps button').all()){
       const rect=await target.boundingBox();assert(rect.height>=44&&rect.width>=44);
     }
   }
   await activate(q('[data-learning-step=observe]'));await focus('#learning-model');
   const slider=q('#lesson-parameter'),out=q('output[for=lesson-parameter]');
   assert.equal(await out.textContent(),'2 м/с × 3 с = 6 м');
   await slider.press('ArrowRight');assert.equal(await out.textContent(),'3 м/с × 3 с = 9 м');
   await screen('02-model');
   assert.equal((await raw()).lessons[lesson].tasks[id]?.attempts?.length??0,0,'a slider move became a graded attempt');
   await activate(q('[data-learning-step=practice]'));await focus('[data-learning-point="task:'+id+'"]');
   const input=actualTask().locator('input[type=text]'),check=actualTask().locator('button[type=submit]');
   await input.fill('5 м');await activate(check);await actualTask().locator('[data-status=incorrect]').waitFor();
   await input.fill('6 м');await activate(check);await actualTask().locator('[data-status=correct]').waitFor();
   const attempts=(await raw()).lessons[lesson].tasks[id].attempts;
   assert.deepEqual(attempts.map(row=>row.status),['incorrect','correct']);await screen('03-correct-result');
   await activate(q('[data-learning-step=project]'));await focus('#lesson-project');
   const launcher=q('[data-learning-open-studio]');
   if(mobile)await launcher.tap();else await launcher.click();
   await q('[data-sp-studio]').waitFor();
   const selected=await belt();
   await selected.field.fill('0.875');await selected.field.press('Enter');
   await q('[data-sp-save]').click();
   await q('[data-sp-save-status]').getByText(lang==='kk'?'Сақталды':'Сохранено',{exact:true}).waitFor();
   const slot=await parentKey();assert(slot);
   await activate(q('[data-sp-return-lesson]'));await p.waitForURL(u=>u.hash==='#learn/'+lesson);
   await actualTask().locator('[data-status=correct]').waitFor();
   assert.deepEqual((await raw()).lessons[lesson].tasks[id].attempts,attempts);
   assert.equal(await parentKey(),slot,'return to lesson replaced the active project');
   await browser.close();browser=undefined;await go();
   await actualTask().locator('[data-status=correct]').waitFor();
   assert.equal(await actualTask().locator('input[type=text]').inputValue(),'6 м');
   assert.deepEqual((await raw()).lessons[lesson].tasks[id].attempts,attempts);
   assert.equal(await parentKey(),slot);
   const projects=q('nav.v1-nav [data-section=projects]:visible').first();
   await activate(projects);
   const entry=q('[data-project-slot='+JSON.stringify(slot)+']:enabled');await entry.waitFor();await activate(entry);
   await q('[data-sp-studio]').waitFor();
   const reopened=await belt(selected.id);
   assert.equal(await parentKey(),slot);
   assert.equal(Number((await reopened.field.inputValue()).replace(',','.')),0.875);
   assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
   return {...outcomes,observed:['6 м','9 м'],explicitAnswers:attempts.map(a=>a.status),cold:true,sameProject:true,ownSavedSpeed:0.875};
 }catch(e){
   if(p)await screen('failure').catch(()=>{});
   await fs.writeFile(path.join(dir,stage+'-'+lang+'-failure.json'),JSON.stringify({url:p?.url(),outcomes,external,errors},null,2)+'\n');
   throw e;
 }finally{await browser?.close();}
}

(async()=>{
 await fs.mkdir(dir,{recursive:true});
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-lesson-editorial-')),outcomes=[];
 try{
   for(const [stage,url] of builds)for(const scenario of scenarios){
     const row=await run(stage,url,scenario,temp);outcomes.push(row);
     await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({outcomes},null,2)+'\n');
     console.log(stage,row.lang,row.width,'lesson/model/attempt/Studio/cold verified',row.initial.title,row.initial.model);
   }
 }finally{await fs.rm(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
