// Real Engineering UI, private synthetic persistent profiles and supported component files.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-authored-ports');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const ext=p=>Object.values(p.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
const port=n=>n.mechanical?.ports[0];
const bname='Монтаж учебной стойки', desc='Сравни две опорные точки на одинаковой геометрии.';
const first='Первая точка',second='Точная опорная точка',seat='Бекіту ұясы';
const hash=b=>createHash('sha256').update(b).digest('hex');
const absolute=(n,sign)=>{
 const a=port(n);return [n.position[0]+a.u*n.size[0],n.position[1]+sign*.5*n.size[1],n.position[2]+a.v*n.size[2]];
};
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-mechanical-test-'));
 let ctx,p,lang,version;
 const outside=[],errors=[];
 async function launch(name,locale,fragment='studio'){
  lang=locale;
  ctx=await chromium.launchPersistentContext(path.join(temp,name),{viewport:{width:locale==='ru'?1440:1150,height:900},
   locale,acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  await ctx.route('**/*',r=>{const target=new URL(r.request().url());if(target.origin===u.origin)return r.continue();outside.push(target.origin);return r.abort();});
  p=ctx.pages()[0]??await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  if(!version){const client=await ctx.newCDPSession(p);version=(await client.send('Browser.getVersion')).product;await client.detach();}
  await p.goto(new URL('?lang='+locale+'#'+fragment,u).href);
 }
 const q=s=>p.locator(s), row=ref=>q('[data-sp-component="'+ref+'"]');
 const w=()=>q('[data-sp-studio]').waitFor();
 const photo=name=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const add=kind=>q('[data-sp-insert='+kind+']').click();
 const select=id=>q('[data-sp-object][data-id="'+id+'"]').click();
 const panel=async()=>{const lib=q('[data-sp-panel=library]');if(await lib.getAttribute('aria-expanded')!=='true')await lib.click();};
 const expand=async locator=>{if(await locator.getAttribute('open')===null)await locator.locator('summary').press('Enter');};
 const editor=()=>expand(q('[data-sp-port-author]'));
 const inspect=async ref=>{
  await panel();const details=row(ref).locator('[data-sp-component-details]');
  if(await details.getAttribute('aria-expanded')!=='true')await details.click();
 };
 const project=async()=>{
  await q('[data-sp-studio] .sp-document').getByRole('button',{name:'Экспорт',exact:true}).click();
  const value=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());await p.keyboard.press('Escape');return value;
 };
 const snapshot=async()=>ext(await project());
 const save=async()=>{
  await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
 };
 const apply=()=>q('[data-sp-port-confirm]').press('Enter');
 const upload=data=>q('[data-sp-component-file]').setInputFiles({name:'prototype.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 async function saveDefinition(){
  const d=q('.sp-dialog[open]');await d.locator('input').fill(bname);await d.locator('textarea').fill(desc);
  await d.locator('button[type=submit]').click();await d.waitFor({state:'hidden'});
 }
 async function definition(ref){
  await inspect(ref);const event=p.waitForEvent('download');await row(ref).locator('[data-sp-component-export]').click();
  const file=await (await event).path();return fs.readFile(file,'utf8');
 }
 async function reject(data,ref,expected,conflict=false){
  const failure=conflict?/Компонент не записан|Компонент жазылмады/:/Пакет отклонён|Пакет қабылданбады/;
  await upload(data);await q('.sp-status [role=alert]').filter({hasText:failure}).waitFor();
  assert.equal(await definition(ref),expected);await p.reload();await w();await panel();
 }
 let details;
 try{
  await launch('first','ru');await q('[data-hub-action=engineering-empty]').click();await w();await panel();await add('box');await editor();
  const initial=await snapshot();const id=initial.nodes[0].id;
  await q('[data-sp-port-new]').click();await q('[data-sp-port-name]').fill(first);await q('[data-sp-port-offset=u]').fill('50.001');await apply();
  await q('[data-sp-port-invalid]').waitFor();assert.deepEqual((await snapshot()).nodes,initial.nodes);
  await q('[data-sp-port-offset=u]').fill('25,25');await q('[data-sp-port-offset=v]').fill('-50');await apply();
  const original=port((await snapshot()).nodes[0]);assert.equal(original.u,.2525);assert.equal(original.v,-.5);
  await q('[data-sp-prefab]').click();await saveDefinition();
  const ref1=await q('[data-sp-component]').getAttribute('data-sp-component');
  const raw1=await definition(ref1),v1=JSON.parse(raw1);assert.equal(v1.revision,1);assert.equal(v1.description,desc);
  assert.deepEqual(port(v1.payload[0]),original);
  await select(id);await editor();await q('[data-sp-port-edit="'+original.id+'"]').click();
  await q('[data-sp-port-name]').fill(second);await q('[data-sp-port-offset=u]').fill('33.125');await apply();
  const next=port((await snapshot()).nodes[0]);assert.equal(next.id,original.id);assert.equal(next.u,.33125);assert.equal(next.v,original.v);
  await inspect(ref1);await row(ref1).locator('[data-sp-component-revision]').click();await saveDefinition();
  const ref2=v1.id+'@2',raw2=await definition(ref2),v2=JSON.parse(raw2);
  assert.equal(v2.revision,2);assert.deepEqual(port(v2.payload[0]),next);
  assert.equal(await definition(ref1),raw1,'modifying the working port mutated archived v1 bytes');
  await inspect(ref2);await row(ref2).locator('.sp-component-passport').getByText(second,{exact:true}).waitFor();
  const declared=row(ref2).locator('[data-studio-mount="'+next.id+'"]');
  assert.equal(await declared.getAttribute('data-studio-mount-profile'),next.profile);
  assert.equal(await declared.getAttribute('data-studio-mount-role'),next.role);
  const stored=(await declared.locator('[data-studio-unit=metre]').getAttribute('data-studio-stored')).split(',').map(Number);
  const side=v2.payload[0].size;
  assert.deepEqual(stored,[next.u*side[0],side[1]/2,next.v*side[2]]);
  assert.match(await declared.innerText(),/\[0; 1; 0\]/);
  assert.match(await row(ref2).locator('[data-studio-port-scope]').innerText(),/не силовое соединение/);
  assert.equal(await row(ref2).locator('[data-studio-signal]').count(),0);
  await photo('01-version-2-passport');
  await save();const fragment=new URL(p.url()).hash.slice(1);await ctx.close();ctx=undefined;
  // A separate browser process reads the original synthetic profile after all tabs are closed.
  await launch('first','ru',fragment);await w();assert.deepEqual(port((await snapshot()).nodes[0]),next);
  assert.equal(await definition(ref1),raw1);assert.equal(await definition(ref2),raw2);
  for(const bad of [NaN,.501,'0.25']){
   const payload=structuredClone(v2);payload.revision=3;payload.payload[0].mechanical.ports[0].u=bad;
   await reject(payload,ref2,raw2);assert.equal(await row(v1.id+'@3').count(),0);
  }
  const future=structuredClone(v2);future.revision=3;future.payload[0].mechanical.version=99;await reject(future,ref1,raw1);
  const collision=structuredClone(v2);collision.payload[0].mechanical.ports[0].u=.175;await reject(collision,ref2,raw2,true);
  const accurate=structuredClone(v2);accurate.id='precision-fixture';accurate.revision=1;accurate.title='Точная импортированная точка';
  accurate.payload[0].mechanical.ports[0].u=.123456789012345;await upload(accurate);await row('precision-fixture@1').waitFor();
  await row('precision-fixture@1').locator('[data-sp-insert-component]').click();
  let selected= (await snapshot()).nodes.find(n=>n.component?.id==='precision-fixture');assert(selected);
  await select(selected.id);await editor();await q('[data-sp-port-edit="'+next.id+'"]').click();
  await q('[data-sp-port-name]').fill('Точная координата, новое имя');await apply();
  selected=(await snapshot()).nodes.find(n=>n.id===selected.id);
  assert.equal(port(selected).u,.123456789012345,'editing only the label rounded an imported coordinate');
  await save();await ctx.close();ctx=undefined;
  await launch('second','kk');await q('[data-hub-action=engineering-empty]').click();await w();await panel();
  assert.equal(await q('[data-sp-component]').count(),0);
  await upload(v1);await row(ref1).waitFor();await upload(v2);await row(ref2).waitFor();
  await row(ref1).locator('[data-sp-insert-component]').click();await row(ref2).locator('[data-sp-insert-component]').click();
  await add('plane');await editor();await q('[data-sp-port-new]').click();await q('[data-sp-port-name]').fill(seat);
  await q('[data-sp-port-face]').selectOption('-Y');await q('[data-sp-port-role]').selectOption('seat');
  await q('[data-sp-port-offset=u]').fill('-25');await q('[data-sp-port-offset=v]').fill('15');await apply();
  const before=await snapshot(),target=before.nodes.find(n=>n.kind==='plane'),fresh=before.nodes.find(n=>n.component?.revision===2),archived=before.nodes.find(n=>n.component?.revision===1);
  assert.deepEqual(port(archived),original);assert.deepEqual(port(fresh),next);assert.equal(port(target).name,seat);
  await select(fresh.id);const mates=q('[data-sp-mechanical]');await expand(mates);
  await q('[data-sp-mate-target]').selectOption(target.id+':'+port(target).id);await q('[data-sp-mate-apply]').press('Enter');
  await q('[data-sp-mate-status=aligned]').waitFor();const after=await snapshot(),moved=after.nodes.find(n=>n.id===fresh.id);
  const goal=absolute(target,-1),arrival=absolute(moved,1),gap=Math.hypot(...arrival.map((v,i)=>v-goal[i]));
  assert(gap<1.5e-6,gap);assert.deepEqual(after.nodes.find(n=>n.id===archived.id),archived);
  await photo('02-author-attachment-kk');
  await q('[data-sp-undo]').click();assert.deepEqual((await snapshot()).nodes,before.nodes);
  await q('[data-sp-redo]').click();assert.deepEqual((await snapshot()).nodes,after.nodes);
  await editor();await q('[data-sp-port-edit="'+next.id+'"]').click();await q('[data-sp-port-remove]').click();await q('[data-sp-port-delete]').click();
  assert.equal((await snapshot()).nodes.find(n=>n.id===fresh.id).mechanical.ports.length,0);
  await q('[data-sp-undo]').click();assert.deepEqual((await snapshot()).nodes,after.nodes);
  await save();const current=new URL(p.url()).hash.slice(1);await ctx.close();ctx=undefined;
  await launch('second','kk',current);await w();assert.deepEqual((await snapshot()).nodes,after.nodes);
  assert.equal(await definition(ref1),raw1);assert.equal(await definition(ref2),raw2);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  details={build:u.href,browser:version,scope:'real Engineering Web, RU authoring and KK independent package reuse, no simulation joint',
   sourceRevision1Hash:hash(raw1),sourceRevision2Hash:hash(raw2),originalChangedAtPercent:25.25,nextAtPercent:33.125,
   revisionsStableId:true,confirmedImmutableBytesAfterUse:true,unknownAndInvalidRejected:true,conflictRejected:true,measurementGapM:gap,
   checkedNoRoundingOfImportedCoordinate:.123456789012345,invalidUiNoWrite:true,onlyExplicitApply:true,deleteUndo:true,
   twoColdBrowserReopens:true,actualDistinctBrowserProfiles:true,passportMatchesNominalMount:{profile:next.profile,role:next.role,localMetres:stored}};
 }finally{await ctx?.close();await fs.rm(temp,{recursive:true,force:true});}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(details,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
