// Paired screenshots of the real engineering scene and deterministic guest
// actions. Reopen with a new Chromium process, never a personal profile.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const variants=[['before',process.env.BAGYT_BEFORE],['after',process.env.BAGYT_URL]]
 .filter(r=>r[1]).map(([key,value])=>[key,new URL(value)]);
assert(variants.length&&variants.every(([,u])=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/'));
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/qa-1712-a10/studio-compact-r1/live');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const sha=b=>createHash('sha256').update(b).digest('hex');
const profiles=[{lang:'ru',width:1440,height:900},{lang:'kk',width:390,height:844}];
const model=p=>Object.values(p.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
const processArgs=['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'];

async function check(stage,base,profile,tmp){
 const {lang,width,height}=profile, touch=width<=390, changed=stage==='after';
 const home=path.join(tmp,stage+'-'+lang);
 const outside=[],errors=[],frames={};
 let ctx,p,version;
 async function boot(target){
  ctx=await chromium.launchPersistentContext(home,{viewport:{width,height},deviceScaleFactor:1,
   isMobile:touch,hasTouch:touch,locale:lang==='ru'?'ru-KZ':'kk-KZ',
   reducedMotion:'reduce',serviceWorkers:'block',args:processArgs});
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin)return r.continue();
   outside.push(u.origin);return r.abort();});
  p=ctx.pages()[0]??await ctx.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  const cdp=await ctx.newCDPSession(p);version=(await cdp.send('Browser.getVersion')).product;await cdp.detach();
  await p.goto(target);
 }
 const q=s=>p.locator(s);
 const top=()=>p.evaluate(()=>window.scrollTo(0,0));
 const geometry=async locator=>{
  const b=await locator.boundingBox();
  assert(b,'target is not displayed');
  return Object.fromEntries(Object.entries(b).map(([k,v])=>[k,Math.round(v*1000)/1000]));
 };
 const widthOK=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
 const label=qSelector=>q(qSelector).evaluate(el=>document.activeElement===el);
 const screenshot=async(name,repeat=false)=>{
  await p.evaluate(()=>document.fonts.ready);
  const tag=[stage,lang,width,name].join('-');
  const snap=()=>p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
  const one=await snap();await fs.writeFile(path.join(out,tag+'.png'),one);
  frames[name]={file:tag+'.png',sha256:sha(one)};
  if(repeat){
   const other=await snap();await fs.writeFile(path.join(out,tag+'-repeat.png'),other);
   frames[name].repeatSha256=sha(other);frames[name].equal=one.equals(other);
  }
 };
 async function readProject(){
  await q('.sp-document').getByRole('button',{name:'Экспорт',exact:true}).press('Enter');
  const dialog=q('dialog[open] [data-transfer-json]');
  await dialog.waitFor();
  const app=JSON.parse(await dialog.inputValue());
  await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  assert(model(app));return app;
 }
 async function inspector(){
  const control=q('[data-sp-inspector]');
  if(await control.getAttribute('aria-expanded')!=='true')await control.press('Enter');
  return q('.sp-inspector h2');
 }
 try{
  await boot(new URL('?lang='+lang+'#studio',base).href);
  const start=q('[data-hub-action=engineering-sample]:enabled');
  await start.waitFor(); // IndexedDB shelf must be ready before the keyboard activation.
  if(touch)await start.tap();else await start.press('Enter');
  const studio=q('[data-sp-studio]'),view=studio.locator('.sp-view');
  await studio.waitFor();await studio.locator('.sp-graphics canvas').waitFor();
  const belts=q('[data-sp-object=conveyor]');
  assert.equal(await belts.count(),2);
  await top();assert(await widthOK(),'studio page overflow');
  const scene=await geometry(view);
  const viewportShare=Math.round(scene.width/width*1000)/10;
  await screenshot('01-working-scene',true);
  const result={stage,lang,width,height,version,buildingOrigin:base.href,sceneY:scene.y,sceneWidth:scene.width,viewportShare,transport:[]};
  for(const id of ['play','pause','step','stop','reset']){
   const rect=await geometry(q('[data-sp-'+id+']'));
   result.transport.push({id,width:rect.width,height:rect.height});
   if(changed&&touch){assert(rect.width>=44&&rect.height>=44,'compact click target '+id);}
  }
  if(!touch)assert(viewportShare>=60,'desktop canvas is no longer the main work area');
  if(touch){
   const back=q('[data-study-back]').first();
   assert(await back.isVisible(),'the exact educational route must stay discoverable');
   result.studyTarget=await back.getAttribute('href');
   if(changed){
    const links=q('[data-studio-inline-context] details');
    assert.equal(await links.getAttribute('open'),null);
    await links.locator('summary').press('Enter');
    assert(await links.locator('[data-knowledge-back]').first().isVisible(),'links lost in disclosure');
    await links.locator('summary').press('Enter');
    assert.equal(await links.getAttribute('open'),null);
    await top();
   }
  }
  await q('[data-sp-step]').press('Enter');
  await q('[data-sp-studio][data-sp-run=paused]').waitFor();
  await q('[data-sp-tick="1"]').waitFor();
  await q('[data-sp-stop]').press('Enter');
  await q('[data-sp-studio][data-sp-run=stopped]').waitFor();
  result.exactStepAndStop=true;

  const before=await readProject();
  await belts.first().press('Enter');
  const objectId=await belts.first().getAttribute('data-id');
  const inspection=await inspector();
  await inspection.waitFor();
  if(touch&&changed){
   await p.waitForFunction(()=>document.activeElement===document.querySelector('.sp-inspector h2'));
   result.inspectorFocusedOnOpen=await label('.sp-inspector h2');
   await q('[data-sp-inspector-close]').press('Enter');
   assert(await label('[data-sp-inspector]'),'closing properties loses focus');
   assert(await inspection.isHidden(),'closed properties remain visible');
   await inspector();
  }
  const speed=q('[data-sp-field=speed]');
  await speed.waitFor();
  const initial=model(before).nodes.find(n=>n.id===objectId).speed;
  await speed.fill('9999');await speed.press('Enter');
  await speed.locator('..').getByRole('alert').waitFor();
  await speed.press('Escape');
  assert.equal(model(await readProject()).nodes.find(n=>n.id===objectId).speed,initial,'invalid speed leaked into model');
  await speed.fill('1.125');await speed.press('Enter');
  await q('[data-sp-undo]').press('Enter');
  assert.equal(Number((await speed.inputValue()).replace(',','.')),initial);
  await q('[data-sp-redo]').press('Enter');
  assert.equal(Number((await speed.inputValue()).replace(',','.')),1.125);
  await speed.focus();await screenshot('02-numeric-properties');
  await q('[data-sp-save]').press('Enter');
  const saveText=lang==='ru'?'Сохранено':'Сақталды';
  await q('[data-sp-save-status]').getByText(saveText,{exact:true}).waitFor();
  const saved=await readProject(), target=p.url();
  assert.equal(model(saved).nodes.find(n=>n.id===objectId).speed,1.125);
  await ctx.close();ctx=undefined;
  await boot(target);await q('[data-sp-studio]').waitFor();
  const restored=await readProject();
  assert.equal(restored.id,saved.id);assert.deepEqual(model(restored).nodes,model(saved).nodes);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  return {...result,initialSpeed:initial,newSpeed:1.125,invalidInputPreserved:true,undoRedo:true,coldRestoreSameId:true,frames};
 }catch(error){
  if(p){
   await screenshot('failure').catch(()=>{});
   await fs.writeFile(path.join(out,[stage,lang,width,'failure.json'].join('-')),JSON.stringify({
    url:p.url(),errors,outside,sampleDisabled:await q('[data-hub-action=engineering-sample]').isDisabled({timeout:300}).catch(()=>null),
    sceneCount:await q('[data-sp-studio]').count()
   },null,2)+'\n').catch(()=>{});
  }
  throw error;
 }finally{await ctx?.close();}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-studio-layout-'));
 const outcomes=[];
 try{
  for(const [stage,base] of variants)for(const profile of profiles){
   const one=await check(stage,base,profile,tmp);
   outcomes.push(one);
   await fs.writeFile(path.join(out,'result.json'),JSON.stringify({environment:'Web Chromium only; no external requests',outcomes},null,2)+'\n');
   console.log(one.stage,one.lang,one.width,'verified',one.sceneY,one.newSpeed);
  }
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
