const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-knowledge-links');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const outside=[],errors=[];
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const address=lang=>new URL('?lang='+lang+'#studio',web).href;
const scene=doc=>Object.values(doc.extensions).find(x=>x?.version===1&&Array.isArray(x.nodes)&&x.program);
const slot=p=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
async function profile(dir,lang){
 const c=await chromium.launchPersistentContext(dir,{locale:lang,viewport:{width:lang==='kk'?1100:1440,height:900},
  acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 c.setDefaultTimeout(30000);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
  outside.push(u.origin);return r.abort();
 });
 return c;
}
async function controls(p,lang){
 const q=s=>p.locator(s),root=q('[data-sp-studio]');
 const click=selector=>q(selector).press('Enter');
 const panel=async name=>{
  await root.waitFor();
  const toggle=q('[data-sp-panel='+name+']');
  if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.press('Enter');
 };
 const input=async(selector,value)=>{const x=q(selector);await x.fill(String(value));await x.press('Enter');};
 const sample=async name=>{
  await click('[data-sp-step]');await q('[data-sp-tick="1"]').waitFor();
  await panel('experiments');await q('[data-sp-prediction]').fill('Синтетический прогноз '+name);
  await q('[data-sp-conclusion]').fill('Синтетическое наблюдение '+name);await click('[data-sp-keep-observation]');
 };
 const component=id=>q('[data-sp-component='+JSON.stringify(id)+']');
 const passport=async id=>{
  const row=component(id),button=row.locator('[data-sp-component-details]');
  if(await button.getAttribute('aria-expanded')!=='true')await button.press('Enter');
  return row.locator('[data-sp-passport]');
 };
 const capture=async(name)=>{
  const d=q('.sp-dialog[open]');await d.waitFor();await d.locator('input').fill(name);
  await d.locator('button[type=submit]').press('Enter');await d.waitFor({state:'detached'});
 };
 const exportPart=async id=>{
  await passport(id);const download=p.waitForEvent('download');
  await component(id).locator('[data-sp-component-export]').press('Enter');const d=await download;
  return JSON.parse(await fs.readFile(await d.path(),'utf8'));
 };
 const exportProject=async()=>{
  await root.locator('.sp-document').getByRole('button',{name:'Экспорт',exact:true}).press('Enter');
  const data=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());
  await p.keyboard.press('Escape');return data;
 };
 const save=async()=>{await click('[data-sp-save]');await q('[data-sp-save-status]').getByText(lang==='kk'?'Сақталды':'Сохранено',{exact:true}).waitFor();};
 const insertComponent=async id=>{await panel('library');await component(id).locator('[data-sp-insert-component]').press('Enter');};
 const journal=async n=>{
  await panel('experiments');const picks=q('[data-studio-notebook-item]');
  for(const b of await picks.all())if(await b.getAttribute('aria-pressed')==='true')await b.press('Enter');
  await q('[data-studio-notebook-item='+JSON.stringify(String(n))+']').press('Enter');
  const graph=q('[data-trial-knowledge]');await graph.waitFor();
  assert.equal(await graph.count(),1);await graph.locator('summary').press('Enter');return graph;
 };
 return {q,root,click,panel,input,sample,component,passport,capture,exportPart,exportProject,save,insertComponent,journal};
}
const edge=(graph,type)=>graph.locator('[data-trial-edge='+type+']');
const componentEdge=graph=>edge(graph,'observed-component');
const snapshot=(g,name)=>g.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const owner=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-knowledge-author-'));
 const importer=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-knowledge-import-'));
 let ctx,compiled,part1,part2,a,b,id,result;
 try{
  ctx=await profile(owner,'ru');let p=openHidden(await ctx.newPage()),ui=await controls(p,'ru');
  const browser=await p.evaluate(()=>navigator.userAgent.match(/(?:Chrome|Chromium)\/([^ ]+)/)?.[1]);
  await p.goto(address('ru'));await ui.click('[data-hub-action=engineering]');await ui.panel('library');
  const originalSlot=await slot(p);assert(originalSlot);
  await ui.click('[data-sp-insert=plane]');await ui.click('[data-sp-insert=box]');await ui.input('[data-sp-field=positionY]',3);
  await ui.click('[data-sp-insert=support]');await ui.input('[data-sp-field=sizeX]',1.25);
  await ui.click('[data-sp-prefab]');await ui.capture('Учебная деталь v1');
  const ref1=await ui.q('[data-sp-component]').getAttribute('data-sp-component');
  part1=await ui.exportPart(ref1);assert.equal(part1.revision,1);id=part1.id;
  await ui.insertComponent(ref1);
  let selected=ui.q('[data-sp-object=support][aria-pressed=true]');const placed1=await selected.getAttribute('data-id');
  assert(placed1);await ui.sample('v1');a=scene(await ui.exportProject()).experiments[0];
  assert.equal(a.knowledge.edges.find(e=>e.type==='observed-component').to.revision,1);
  const initialReceipt=digest(a);
  await ui.click('[data-sp-stop]');await ui.panel('library');
  await ui.input('[data-sp-field=sizeX]',2.725);
  await ui.passport(ref1);await ui.component(ref1).locator('[data-sp-component-revision]').press('Enter');
  await ui.capture('Учебная деталь v2');const ref2=id+'@2';part2=await ui.exportPart(ref2);
  assert.equal(part2.revision,2);assert.equal(part2.payload[0].size[0],2.725);assert.equal(part1.payload[0].size[0],1.25);
  await ui.q('[data-id='+JSON.stringify(placed1)+']').press('Enter');await ui.click('[data-sp-delete]');
  await ui.insertComponent(ref2);selected=ui.q('[data-sp-object=support][aria-pressed=true]');
  assert.notEqual(await selected.getAttribute('data-id'),placed1);
  await ui.sample('v2');const originalScene=scene(await ui.exportProject());b=originalScene.experiments[1];
  assert.equal(b.knowledge.edges.find(e=>e.type==='observed-component').to.revision,2);
  assert.equal(digest(originalScene.experiments[0]),initialReceipt);
  assert.equal(a.knowledge.edges.find(e=>e.type==='ran-with').to.id,'spatial');
  await ui.click('[data-sp-stop]');await ui.save();compiled=await ui.exportProject();
  await ctx.close();ctx=null;

  ctx=await profile(owner,'kk');p=openHidden(await ctx.newPage());ui=await controls(p,'kk');
  await p.goto(new URL('?lang=kk#studio/engineering/scene',web).href);await ui.root.waitFor();
  assert.equal(await slot(p),originalSlot);assert.deepEqual(scene(await ui.exportProject()).experiments,[a,b]);
  let graph=await ui.journal(1);
  await edge(graph,'ran-with').waitFor();assert.equal(await edge(graph,'ran-with').getAttribute('data-trial-version'),'1');
  assert.equal(await componentEdge(graph).getAttribute('data-trial-resolution'),'ready');
  assert.equal(await componentEdge(graph).getAttribute('data-trial-version'),'1');
  await snapshot(graph,'01-cold-v1-kk');
  await componentEdge(graph).locator('[data-trial-open-component]').press('Enter');
  await ui.component(ref1).locator('[data-sp-passport]').waitFor();
  assert.match(await ui.component(ref1).locator('[data-sp-nominal-size]').innerText(),/^1[.,]25 × 1 × 0[.,]3 м$/);
  graph=await ui.journal(2);assert.equal(await componentEdge(graph).getAttribute('data-trial-version'),'2');
  const learn=edge(graph,'continued-in').locator('a');
  const opened=ctx.waitForEvent('page');await learn.press('Enter');const route=await opened;
  try{await route.locator('[data-study-page=motion-workshop]').waitFor();}finally{await route.close();}
  assert.equal(await slot(p),originalSlot);assert.deepEqual(scene(await ui.exportProject()).experiments,[a,b]);
  await ctx.close();ctx=null;

  ctx=await profile(importer,'kk');p=openHidden(await ctx.newPage());ui=await controls(p,'kk');
  await p.goto(address('kk'));
  // Only synthetic copies are edited to check compatibility. The successfully
  // created original project and its two complete experiments stay unchanged.
  const copy=structuredClone(compiled),s=scene(copy);
  const legacy={...structuredClone(a),id:'fixture-legacy-trial'};delete legacy.knowledge;
  const future={...structuredClone(a),id:'fixture-future-trial',knowledge:{schema:2,opaque:{demo:'preserve exactly'}}};
  const newModule=structuredClone(a);newModule.id='fixture-new-module-trial';
  for(const edge of newModule.knowledge.edges){
   if(edge.from.kind==='Experiment')edge.from.id=newModule.id;
   if(edge.to.kind==='Module')edge.to.revision=2;
  }
  // The measurement sheet names its own record: a copy under another id needs its own sheet.
  for(const trial of [legacy,future,newModule])if(trial.evidence)trial.evidence.record=trial.id;
  s.experiments.push(legacy,future,newModule);
  const file=p.locator('input[type=file][accept=".json,application/json"]:not([data-hub-discovery-file])').first();
  await file.setInputFiles({name:'synthetic-project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))});
  await p.locator('[data-hub-import-preview]').waitFor();await p.locator('[data-action=accept-import]').press('Enter');await ui.root.waitFor();
  const otherSlot=await slot(p);assert(otherSlot&&otherSlot!==originalSlot);
  graph=await ui.journal(1);await componentEdge(graph).waitFor();
  assert.equal(await componentEdge(graph).getAttribute('data-trial-resolution'),'missing');
  assert.equal(await componentEdge(graph).locator('[data-trial-open-component]').count(),0);
  await ui.panel('library');await ui.q('[data-sp-component-file]').setInputFiles({name:'fixture-v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(part2))});
  await ui.component(ref2).waitFor();
  graph=await ui.journal(1);await componentEdge(graph).waitFor();
  assert.equal(await componentEdge(graph).getAttribute('data-trial-resolution'),'other-version');
  assert.equal(await componentEdge(graph).getAttribute('data-trial-version'),'1');
  assert.equal(await componentEdge(graph).locator('[data-trial-open-component]').count(),0);
  await snapshot(graph,'02-missing-v1-does-not-open-v2');
  graph=await ui.journal(2);assert.equal(await componentEdge(graph).getAttribute('data-trial-resolution'),'ready');
  await componentEdge(graph).locator('[data-trial-open-component]').press('Enter');
  await ui.component(ref2).locator('[data-sp-passport]').waitFor();
  assert.match(await ui.component(ref2).locator('[data-sp-nominal-size]').innerText(),/^2[.,]725 × 1 × 0[.,]3 м$/);
  graph=await ui.journal(3);assert.equal(await graph.getAttribute('data-trial-knowledge'),'legacy');
  assert.equal(await graph.locator('[data-trial-edge]').count(),0);
  graph=await ui.journal(4);assert.equal(await graph.getAttribute('data-trial-knowledge'),'future');
  assert.equal(await graph.locator('[data-trial-edge]').count(),0);await snapshot(graph,'03-unsupported-future-intact');
  graph=await ui.journal(5);await edge(graph,'ran-with').waitFor();
  assert.equal(await edge(graph,'ran-with').getAttribute('data-trial-resolution'),'other-version');
  assert.equal(await edge(graph,'ran-with').getAttribute('data-trial-version'),'2');

  await ui.panel('library');await ui.q('[data-sp-component-file]').setInputFiles({name:'fixture-v1.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(part1))});
  await ui.component(ref1).waitFor();
  graph=await ui.journal(1);await componentEdge(graph).waitFor();
  assert.equal(await componentEdge(graph).getAttribute('data-trial-resolution'),'ready');
  await snapshot(graph,'04-restored-v1-exact-version');
  assert.deepEqual(scene(await ui.exportProject()).experiments,[a,b,legacy,future,newModule]);
  await ui.save();await p.reload();await ui.root.waitFor();assert.equal(await slot(p),otherSlot);
  assert.deepEqual(scene(await ui.exportProject()).experiments,[a,b,legacy,future,newModule]);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:web.href,browser,twoRealRuns:{versions:[1,2],recordedBeforeComponentChanges:true,checksums:[digest(a),digest(b)],
   exactPassports:[1.25,2.725],module:1,coldOwnerProcess:true,sameWorkAndExistingTrainingRoute:true},
   independentImportedProject:{missingTargetNoAction:true,v2DoesNotSatisfyV1:true,exactV1Restored:true,
    legacyRecordReadable:true,futurePayloadUnchanged:true,futureModuleNotSubstituted:true,allFiveRecordsPreservedAfterSaveAndReopen:true},externalRequests:0};
 }finally{
  if(ctx)await ctx.close();await fs.rm(owner,{recursive:true,force:true});await fs.rm(importer,{recursive:true,force:true});
 }
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
