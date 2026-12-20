const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {createHash}=require('node:crypto');
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-length-units');
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const scene=p=>Object.values(p.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
const note='Локальный учебный образец';
const asset={version:1,material:{rights:'own',author:'Лабораторный набор',source:''}};
const near=(x,y)=>assert(Math.abs(x-y)<1e-11,`${x} vs ${y}`);
(async()=>{
 await fs.mkdir(out,{recursive:true});const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-units-test-'));
 let c,p,locale,chromeVersion;
 const errors=[],outside=[],outcomes=[];
 async function boot(lang,address='studio'){
  locale=lang;
  c=await chromium.launchPersistentContext(path.join(dir,lang),{viewport:{width:lang==='ru'?1440:1100,height:900},locale:lang,
   acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin||u.protocol==='blob:')return r.continue();outside.push(u.origin);return r.abort();});
  p=c.pages()[0]??await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  if(!chromeVersion){const session=await c.newCDPSession(p);chromeVersion=(await session.send('Browser.getVersion')).product;await session.detach();}
  await p.goto(new URL('?lang='+lang+'#'+address,base).href);
 }
 const q=s=>p.locator(s),screen=()=>q('[data-sp-studio]').waitFor(),field=key=>q('[data-sp-field='+key+']');
 const units=()=>q('[data-sp-length-unit]'),choose=id=>q('[data-sp-object][data-id="'+id+'"]').click();
 const library=async()=>{const b=q('[data-sp-panel=library]');if(await b.getAttribute('aria-expanded')!=='true')await b.click();};
 const showInspector=async()=>{const b=q('[data-sp-inspector]');if(await b.getAttribute('aria-expanded')!=='true')await b.click();};
 const number=async(key,text)=>{await field(key).fill(text);await field(key).press('Enter');};
 const val=async key=>Number(await field(key).inputValue());
 const shot=name=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const selected=()=>q('[data-sp-object][aria-pressed=true]').getAttribute('data-id');
 async function project(){
  await q('[data-sp-studio] .sp-document').getByRole('button',{name:'Экспорт',exact:true}).click();
  const raw=await q('dialog[open] [data-transfer-json]').inputValue();await p.keyboard.press('Escape');return JSON.parse(raw);
 }
 const snapshot=async()=>scene(await project());
 const node=async id=>(await snapshot()).nodes.find(n=>n.id===id);
 async function save(){await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(locale==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();}
 async function usePackage(bytes){
  await q('[data-sp-component-file]').setInputFiles({name:'stored-v1.json',mimeType:'application/json',buffer:Buffer.from(bytes)});
 }
 const fixture={schema:1,kind:'engineering-assembly',id:'before-units',revision:1,title:'Stored workshop fixture',description:note,author:'local',license:'unspecified-local',ports:[],dependencies:[]};
 const row=(ref='before-units@1')=>q('[data-sp-component="'+ref+'"]');
 async function archive(ref){
  await library();const b=row(ref).locator('[data-sp-component-details]');if(await b.getAttribute('aria-expanded')!=='true')await b.click();
  const waiting=p.waitForEvent('download');await row(ref).locator('[data-sp-component-export]').click();
  return fs.readFile(await (await waiting).path(),'utf8');
 }
 const heads=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('bagyt:guest');open.onupgradeneeded=()=>open.transaction.abort();open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{const db=open.result,tx=db.transaction(['heads','snapshots'],'readonly');
   const rows=tx.objectStore('heads').getAll(),keys=tx.objectStore('snapshots').getAllKeys();
   tx.oncomplete=()=>{const result={heads:rows.result,versions:keys.result};db.close();resolve(result)};
   tx.onerror=()=>{db.close();reject(tx.error)};
  };
 }));
 let firstFixture;
 const actualA8=[];
 if(process.env.BAGYT_OLD_ASSEMBLIES){
  const dir=path.resolve(process.env.BAGYT_OLD_ASSEMBLIES);
  assert(dir.startsWith(path.resolve('.cache')+path.sep));
  for(const [i,sha256] of ['0082b3383a7b52d14162f5bc48a79dc127b38cd16c48593539e424552349d739','4e87848739a7a2cc8b2120026b92cff173566f9edf8502fe5ec95cbc09b70329'].entries()){
   const bytes=await fs.readFile(path.join(dir,'revision-'+(i+1)+'.json'),'utf8');assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256);
   const older=JSON.parse(bytes);actualA8.push({bytes,sha256,ref:older.id+'@'+older.revision});
  }
 }
 try{for(const locale of ['ru','kk']){
  await boot(locale);await q('[data-hub-action=engineering-empty]').click();await screen();await library();await q('[data-sp-insert=box]').click();
  const boxId=await selected(),original=await node(boxId);
  await showInspector();assert.equal(await units().inputValue(),'metre');
  const historical=structuredClone(original);historical.size=[.12345678901234567,1.12,.64];historical.position=[.000023,.39,-.0115];historical.name='Independent v1';
  // Model metadata predates the new view preference and cannot be rewritten by it.
  historical.asset=asset;
  if(!firstFixture)firstFixture=JSON.stringify({...fixture,payload:[historical]});
  await usePackage(firstFixture);await row().waitFor();
  const archived=await archive();assert.deepEqual(JSON.parse(archived),JSON.parse(firstFixture));
  await row().locator('[data-sp-insert-component]').click();
  const versioned=await selected();const old=(await node(versioned));assert(old?.component?.revision===1);assert.equal(old.size[0],.12345678901234567);
  await choose(boxId);await number('positionX','0.000023');await number('positionZ','-1.75');await number('sizeX','1.25');
  const baseValue=await node(boxId);assert.equal(baseValue.position[0],.000023);assert.equal(baseValue.size[0],1.25);
  for(const a of actualA8){await usePackage(a.bytes);await row(a.ref).waitFor();assert.equal(await archive(a.ref),a.bytes);}
  await save();const persisted=await snapshot(),durable=await heads();
  await units().selectOption('centimetre');near(await val('positionX'),.0023);near(await val('positionZ'),-175);near(await val('sizeX'),125);
  assert.equal(await field('sizeX').getAttribute('data-studio-unit'),'centimetre');
  await units().selectOption('millimetre');near(await val('positionX'),.023);near(await val('positionZ'),-1750);near(await val('sizeX'),1250);
  await field('positionX').focus();await field('positionX').blur();assert.deepEqual((await snapshot()).nodes,persisted.nodes,'view and visiting a field rewrote canonical numbers');
  assert.deepEqual(await heads(),durable,'display preference wrote a project revision');
  await choose(versioned);assert.equal((await node(versioned)).size[0],old.size[0]);assert.deepEqual((await node(versioned)).asset,asset);
  await choose(boxId);await units().selectOption('centimetre');
  await number('sizeX','0.1');await field('sizeX').locator('..').getByRole('alert').waitFor();assert.deepEqual(await node(boxId),baseValue);
  await field('sizeX').press('Escape');await number('sizeX','235.25');
  await number('positionZ','-987.5');const changed=await node(boxId);near(changed.size[0],2.3525);near(changed.position[2],-9.875);
  assert.equal(changed.position[0],.000023);assert.deepEqual(await node(versioned),old);
  await shot(locale+'-01-inspector-cm');await q('[data-sp-undo]').click();near(await val('positionZ'),-175);
  await q('[data-sp-redo]').click();near(await val('positionZ'),-987.5);
  await units().selectOption('millimetre');await save();const final=await snapshot(),route=new URL(p.url()).hash.slice(1);
  await c.close();c=undefined;await boot(locale,route);await screen();await showInspector();
  assert.equal(await units().inputValue(),'millimetre');assert.deepEqual((await snapshot()).nodes,final.nodes);
  await choose(boxId);near(await val('sizeX'),2352.5);near(await val('positionZ'),-9875);
  await units().selectOption('metre');near(await val('positionX'),.000023);near(await val('sizeX'),2.3525);
  assert.deepEqual((await snapshot()).nodes,final.nodes);
  assert.equal(await archive(),archived);assert.deepEqual(await node(versioned),old);
  for(const a of actualA8)assert.equal(await archive(a.ref),a.bytes);
  outcomes.push({locale,initialXInMetres:.000023,shownInCm:.0023,shownInMm:.023,changedSizeInMetres:changed.size[0],changedZInMetres:changed.position[2],
   invalidAuthorInputProtected:true,viewKeepsSavedState:true,oldComponentAndItsCreditUnchanged:true,archiveByteIdentical:true,olderA8DefinitionsExact:actualA8.map(a=>a.sha256),
   coldProcessRestore:true,undoRedo:true});
  await c.close();c=undefined;
 }}finally{await c?.close();await fs.rm(dir,{recursive:true,force:true});}
 assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:base.href,browser:chromeVersion,outcomes},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
