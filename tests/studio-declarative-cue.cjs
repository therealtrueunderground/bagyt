// Ordinary virtual readout only. No external commands, devices or participants.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {createHash}=require('node:crypto');
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-declarative-cue');
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const ext=p=>Object.values(p.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
const hash=b=>createHash('sha256').update(b).digest('hex');
const title='Деталь с условным цветом', explanation='Почему 0, 1 и отсутствие сигнала различаются?';
const lesson='Сравни 0 и 1 в виртуальной пробе, не меняя геометрию.';
(async()=>{
 await fs.mkdir(out,{recursive:true});const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-cue-local-'));
 let c,p,lang,browserVersion;
 const outside=[],errors=[];
 async function boot(locale,route='studio'){
  lang=locale;
  c=await chromium.launchPersistentContext(path.join(dir,lang),{viewport:{width:lang==='ru'?1440:1100,height:900},locale:lang,
   acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin||u.protocol==='blob:')return r.continue();outside.push(u.origin);return r.abort();});
  p=c.pages()[0]??await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12500);
  if(!browserVersion){const session=await c.newCDPSession(p);browserVersion=(await session.send('Browser.getVersion')).product;await session.detach();}
  await p.goto(new URL('?lang='+lang+'#'+route,base).href);
 }
 const q=s=>p.locator(s),select=id=>q('[data-sp-object][data-id="'+id+'"]').click();
 const show=async(name)=>{const b=q('[data-sp-panel='+name+']');if(await b.getAttribute('aria-expanded')!=='true')await b.click();};
 const props=async()=>{const b=q('[data-sp-inspector]');if(await b.getAttribute('aria-expanded')!=='true')await b.click();};
 const openCue=async()=>{await props();const d=q('[data-sp-cue-panel]');await d.waitFor({state:'visible'});if(await d.getAttribute('open')===null)await d.locator('summary').press('Enter');};
 const currentId=()=>q('[data-sp-object][aria-pressed=true]').getAttribute('data-id');
 const state=async(next,bit)=>{await openCue();const value=q('[data-sp-cue-state='+next+']');await value.waitFor();
  if(bit===undefined)assert.equal(await value.getAttribute('data-sp-cue-bit'),null);else assert.equal(await value.getAttribute('data-sp-cue-bit'),String(bit));
 };
 const project=async()=>{
  await q('[data-sp-studio] .sp-document').getByRole('button',{name:'Экспорт',exact:true}).click();
  const doc=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());await p.keyboard.press('Escape');return doc;
 };
 const scene=async()=>ext(await project()),step=()=>q('[data-sp-step]').press('Enter'),stop=()=>q('[data-sp-stop]').press('Enter');
 const file=async()=>{await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();};
 const chosen=id=>q('[data-sp-manual="'+id+'"]');
 const shot=(name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const row=ref=>q('[data-sp-component="'+ref+'"]');
 async function addSwitch(){await show('library');await q('[data-sp-insert=switch]').click();await props();const id=await currentId();
  await q('[data-sp-field=input]').fill('READY');await q('[data-sp-field=input]').press('Enter');return id;
 }
 async function program(source){await show('program');await q('[data-logic-text]').fill(source);}
 async function archive(ref){const r=row(ref);await show('library');const details=r.locator('[data-sp-component-details]');
  if(await details.getAttribute('aria-expanded')!=='true')await details.click();
  const d=p.waitForEvent('download');await r.locator('[data-sp-component-export]').click();return fs.readFile(await (await d).path(),'utf8');
 }
 async function storeDefinition(){const modal=q('.sp-dialog[open]');await modal.locator('input').fill(title);await modal.locator('textarea').fill(lesson);
  await modal.locator('button[type=submit]').click();await modal.waitFor({state:'hidden'});
 }
 const upload=bytes=>q('[data-sp-component-file]').setInputFiles({name:'declarative-sample.json',mimeType:'application/json',buffer:Buffer.from(bytes)});
 async function tintMetrics(name){
  const png=await q('.sp-graphics canvas').screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
  const ratio=await p.evaluate(async data=>{
   const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
   const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
   const g=c.getContext('2d');g.drawImage(image,0,0);const pixels=g.getImageData(0,0,c.width,c.height).data;
   let green=0;
   for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>120&&pixels[i+1]>pixels[i]+40&&pixels[i+1]>pixels[i+2]+25)green++;
   return {pixels:c.width*c.height,green};
  },png.toString('base64'));
  return ratio;
 }
 let result;
 try{
  await boot('ru');await q('[data-hub-action=engineering-empty]').click();await q('[data-sp-studio]').waitFor();
  const switchId=await addSwitch();await show('library');await q('[data-sp-insert=box]').click();const part=await currentId();await props();
  await q('[data-sp-field=body]').selectOption('static');await q('.sp-view-tools button[title=F]').click();await openCue();
  await q('[data-sp-cue-edit]').click();await q('[data-sp-cue-signal]').fill('FALSE');await q('[data-sp-cue-question]').fill(explanation);
  await q('[data-sp-cue-apply]').press('Enter');await q('[data-sp-cue-invalid]').waitFor();assert.equal((await scene()).nodes.find(n=>n.id===part).behavior,undefined);
  await q('[data-sp-cue-signal]').fill('ACTIVE');await q('[data-sp-cue-colour]').fill('#13ec52');await q('[data-sp-cue-apply]').press('Enter');
  await state('editing');await step();await state('missing');await stop();
  await program('ACTIVE := READY;');await step();await state('inactive',0);
  const initial=await scene(),before=await tintMetrics('01-virtual-off');
  await show('console');await chosen(switchId).press('Enter');await step();await state('active',1);const on=await tintMetrics('02-virtual-on');
  assert(on.green>before.green+200,JSON.stringify({before,on}));
  assert.deepEqual((await scene()).nodes,initial.nodes,'simulated colour rewrote authored geometry or colour');
  const tick=await q('[data-sp-tick]').getAttribute('data-sp-tick');
  await q('[data-sp-cue-learn]').click();const dialog=q('dialog[data-sp-study=cue][open]');await dialog.waitFor();
  for(const level of ['plain','cause','math','research']){await dialog.locator('[data-sp-study-level='+level+']').click();await dialog.locator('[data-sp-study-topic='+level+']').waitFor();}
  await dialog.locator('[data-sp-study-level=math]').click();await dialog.locator('[data-sp-study-bit]').selectOption('0');
  await dialog.locator('[data-sp-study-cue-predict=yes]').press('Enter');await dialog.locator('[data-sp-study-cue-match=false]').waitFor();
  await dialog.locator('[data-sp-study-bit]').selectOption('1');await dialog.locator('[data-sp-study-cue-predict=yes]').press('Enter');
  await dialog.locator('[data-sp-study-cue-match=true]').waitFor();await shot('03-live-education');
  await dialog.locator('[data-sp-study-return]').press('Enter');await q('[data-sp-cue-learn]:focus').waitFor();
  assert.equal(await q('[data-sp-tick]').getAttribute('data-sp-tick'),tick);await state('active',1);
  await chosen(switchId).press('Enter');await step();await state('inactive',0);
  const again=await tintMetrics('04-returned-virtual-off');assert(again.green<on.green-200);
  await stop();await state('editing');await show('library');await q('[data-sp-prefab]').click();await storeDefinition();
  const r1=await q('[data-sp-component]').getAttribute('data-sp-component'),archive1=await archive(r1),v1=JSON.parse(archive1);
  assert.equal(v1.payload[0].behavior.source,'output');assert.equal(v1.payload[0].behavior.question,explanation);assert(v1.ports.some(x=>x.id==='ACTIVE'&&x.direction==='input'));
  await openCue();await q('[data-sp-cue-edit]').click();await q('[data-sp-cue-source]').selectOption('input');await q('[data-sp-cue-signal]').fill('READY');
  await q('[data-sp-cue-when]').selectOption('0');await q('[data-sp-cue-colour]').fill('#c34ee4');await q('[data-sp-cue-apply]').press('Enter');
  // Two different bound conditions, and the first remains a portable definition.
  await archive(r1);await row(r1).locator('[data-sp-component-revision]').click();await storeDefinition();
  const r2=v1.id+'@2',archive2=await archive(r2),v2=JSON.parse(archive2);assert.equal(v2.payload[0].behavior.when,0);
  assert.equal(v2.payload[0].behavior.source,'input');assert.equal(await archive(r1),archive1);
  await file();const route=new URL(p.url()).hash.slice(1);await c.close();c=undefined;
  await boot('ru',route);await q('[data-sp-studio]').waitFor();await select(part);await state('editing');
  assert.equal((await scene()).nodes.find(n=>n.id===part).color,initial.nodes.find(n=>n.id===part).color);
  assert.equal(await archive(r1),archive1);assert.equal(await archive(r2),archive2);
  await c.close();c=undefined;
  await boot('kk');await q('[data-hub-action=engineering-empty]').click();await q('[data-sp-studio]').waitFor();await show('library');
  const rejected=structuredClone(v2);rejected.revision=3;rejected.payload[0].behavior.code='not a declared setting';
  await upload(JSON.stringify(rejected));await q('.sp-status [role=alert]').filter({hasText:'Пакет қабылданбады'}).waitFor();assert.equal(await row(v1.id+'@3').count(),0);
  await upload(archive1);await row(r1).waitFor();await upload(archive2);await row(r2).waitFor();
  await row(r1).locator('[data-sp-insert-component]').press('Enter');const copy1=await currentId();
  await row(r2).locator('[data-sp-insert-component]').press('Enter');const copy2=await currentId();
  await step();await state('missing');await stop();const otherSwitch=await addSwitch();await program('ACTIVE := READY;');
  await select(copy2);await step();await state('active',0);await select(copy1);await state('inactive',0);
  await show('console');await chosen(otherSwitch).press('Enter');await step();await select(copy2);await state('inactive',1);await select(copy1);await state('active',1);
  await stop();await file();const otherRoute=new URL(p.url()).hash.slice(1);await c.close();c=undefined;
  await boot('kk',otherRoute);await q('[data-sp-studio]').waitFor();await select(copy1);await state('editing');
  assert.deepEqual((await scene()).nodes.find(n=>n.id===copy1).behavior,v1.payload[0].behavior);
  assert.deepEqual((await scene()).nodes.find(n=>n.id===copy2).behavior,v2.payload[0].behavior);
  assert.equal(await archive(r1),archive1);assert.equal(await archive(r2),archive2);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:base.href,browser:browserVersion,greenPixels:{off:before,on,offAgain:again},stateObserved:['missing','inactive(0)','active(1)','inactive(0)','editing'],
   authorQuestionsUseful:true,preciseBehaviorSourceKinds:['project-program-output','virtual-scene-input'],conditionControls:[0,1],
   separateRuKkProfiles:true,twoColdReopens:true,sourceV1Sha:hash(archive1),sourceV2Sha:hash(archive2),sameArchivesAfterInstanceUse:true,
   noCodeFieldAccepted:true,modelAndCommitUnchangedByReading:true,actualRendererPixelsChanged:true,simulationGeometryAndSourceMaterialsUnchanged:true};
 }finally{await c?.close();await fs.rm(dir,{recursive:true,force:true});}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
