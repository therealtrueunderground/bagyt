// Real editor and package import/export, no physical joints or background movement.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {Matrix4,Vector3,Quaternion,Euler}=require(path.resolve('packages/workspace/node_modules/three/build/three.cjs'));
const url=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-saved-port-pair');
assert(url.hostname==='127.0.0.1'&&url.protocol==='http:'&&url.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const specimen={a:'link-from',b:'link-to',g:'local-basis'};
const docScene=p=>Object.values(p.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
const get=(s,id)=>s.nodes.find(n=>n.id===id);
const near=(a,b,d=1e-6)=>assert(Math.abs(a-b)<d,`${a} != ${b}`);
const m=n=>new Matrix4().compose(new Vector3(...n.position),new Quaternion().setFromEuler(new Euler(...n.rotation.map(x=>x*Math.PI/180),'XYZ')),new Vector3(...n.scale));
const point=(scene,node,port)=>{
 const s=port.face==='-Y'?-.5:.5;
 const p=new Vector3(port.u*node.size[0],s*node.size[1],port.v*node.size[2]).sub(new Vector3(...node.pivot));
 let t=m(node),current=node.parent;while(current){const x=get(scene,current);t.premultiply(m(x));current=x.parent;}return p.applyMatrix4(t);
};
const gap=(s,a,b)=>point(s,a,a.mechanical.ports[0]).distanceTo(point(s,b,b.mechanical.ports[0]));
(async()=>{
 await fs.mkdir(out,{recursive:true});const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-pair-proof-'));
 let c,p,browser,locale;
 const outside=[],errors=[];
 async function boot(lang,hash='studio'){
  locale=lang;c=await chromium.launchPersistentContext(path.join(tmp,lang),{viewport:{width:lang==='ru'?1440:1120,height:900},
   locale:lang,acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce',args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===url.origin||u.protocol==='blob:')return r.continue();outside.push(u.origin);return r.abort();});
  p=c.pages()[0]??await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12500);
  if(!browser){const session=await c.newCDPSession(p);browser=(await session.send('Browser.getVersion')).product;await session.detach();}
  await p.goto(new URL('?lang='+lang+'#'+hash,url).href);
 }
 const q=s=>p.locator(s),row=ref=>q('[data-sp-component="'+ref+'"]');
 const select=(id,mods)=>q('[data-sp-object][data-id="'+id+'"]').click(mods?{modifiers:mods}:undefined);
 const screen=()=>q('[data-sp-studio]').waitFor();
 const open=async locator=>{if(await locator.getAttribute('open')===null)await locator.locator('summary').press('Enter');};
 const ready=async()=>{const x=q('[data-sp-inspector]');if(await x.getAttribute('aria-expanded')!=='true')await x.click();};
 const library=async()=>{const x=q('[data-sp-panel=library]');if(await x.getAttribute('aria-expanded')!=='true')await x.click();};
 const photograph=name=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const state=async s=>{await ready();await open(q('[data-sp-mechanical]'));await q('[data-sp-pair-state='+s+']').waitFor();};
 const commit=async()=>{await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(locale==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();};
 const project=async()=>{
  await q('[data-sp-studio] .sp-document').getByRole('button',{name:'Экспорт',exact:true}).click();
  const v=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());await p.keyboard.press('Escape');return v;
 };
 const actual=async()=>docScene(await project());
 const upload=text=>q('[data-sp-component-file]').setInputFiles({name:'pair-template.json',mimeType:'application/json',buffer:Buffer.from(text)});
 async function addPort(id,label,face,role,u,v){
  await select(id);await ready();await open(q('[data-sp-port-author]'));await q('[data-sp-port-new]').click();
  await q('[data-sp-port-name]').fill(label);await q('[data-sp-port-face]').selectOption(face);await q('[data-sp-port-role]').selectOption(role);
  await q('[data-sp-port-offset=u]').fill(u);await q('[data-sp-port-offset=v]').fill(v);
  await q('[data-sp-port-confirm]').press('Enter');await q('[data-sp-port-edit]').waitFor();
 }
 async function archive(ref){
  await library();const details=row(ref).locator('[data-sp-component-details]');if(await details.getAttribute('aria-expanded')!=='true')await details.click();
  const event=p.waitForEvent('download');await row(ref).locator('[data-sp-component-export]').click();return fs.readFile(await (await event).path(),'utf8');
 }
 const afterDialog=async(name)=>{
  const d=q('.sp-dialog[open]');await d.locator('input').fill(name);await d.locator('textarea').fill('Сравни соответствие точек до и после перемещения.');
  await d.locator('button[type=submit]').click();await d.waitFor({state:'hidden'});
 };
 let result;
 try{
  await boot('ru');await q('[data-hub-action=engineering-empty]').click();await screen();await library();await q('[data-sp-insert=box]').click();await commit();
  const seed=await project(),proto=docScene(seed).nodes[0];
  const n=(id,kind,position,options={})=>({...structuredClone(proto),id,kind,name:id,parent:specimen.g,position,body:'static',...options});
  docScene(seed).nodes=[n(specimen.g,'group',[.42,1.28,-.61],{parent:null,body:'none',rotation:[13,-9,27],scale:[1.3,.7,1.15]}),
   n(specimen.a,'box',[-.45,.59,.75],{size:[.64,.5,.7],pivot:[.025,.06,-.012]}),n(specimen.b,'plane',[.45,1.52,-.89],{size:[1.3,.22,.9]})];
  seed.title='Контрольная сборка пары';await p.goto(new URL('?lang=ru#studio',url).href);
  const chooser=p.waitForEvent('filechooser');await q('[data-hub-action=import]').click();await (await chooser).setFiles({name:'neutral-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(seed))});
  await q('dialog[open] [data-action=accept-import]').click();await screen();
  await addPort(specimen.a,'Подвижная точка','+Y','pin','25','-35');await addPort(specimen.b,'Ответная точка','-Y','seat','-28','15');
  const initial=await actual(),a1=get(initial,specimen.a),b1=get(initial,specimen.b);assert(gap(initial,a1,b1)>1);
  await select(specimen.a);await open(q('[data-sp-cue-panel]'));await q('[data-sp-cue-edit]').click();
  await q('[data-sp-cue-signal]').fill('EXPLAIN');await q('[data-sp-cue-question]').fill('Меняется цвет или положение крепления?');
  await q('[data-sp-cue-apply]').press('Enter');await q('[data-sp-cue-state=editing]').waitFor();
  await open(q('[data-sp-mechanical]'));await q('[data-sp-mate-target]').selectOption(specimen.b+':'+b1.mechanical.ports[0].id);
  await q('[data-sp-mate-apply]').press('Enter');await state('aligned');const first=await actual();
  assert(gap(first,get(first,specimen.a),get(first,specimen.b))<1.5e-6);assert.equal(get(first,specimen.a).mate.target,specimen.b);
  assert.equal(get(first,specimen.a).mate.source,a1.mechanical.ports[0].id);assert.equal(get(first,specimen.a).mate.destination,b1.mechanical.ports[0].id);
  // Changing a target leaves the authored position and physical state alone.
  await select(specimen.b);await q('[data-sp-field=positionX]').fill('1.15');await q('[data-sp-field=positionX]').press('Enter');
  await select(specimen.a);await state('offset');const split=await actual();
  assert.deepEqual(get(split,specimen.a),get(first,specimen.a));assert.deepEqual(split.program,first.program);
  const shift=Number(await q('[data-sp-pair-gap]').getAttribute('data-sp-pair-gap'));near(shift,.91,2e-6);
  await photograph('01-offset-not-auto-moved');await commit();const route=new URL(p.url()).hash.slice(1);await c.close();c=undefined;
  await boot('ru',route);await screen();await select(specimen.a);await state('offset');assert.deepEqual((await actual()).nodes,split.nodes);
  await q('[data-sp-pair-realign]').press('Enter');await state('aligned');const corrected=await actual();
  assert(gap(corrected,get(corrected,specimen.a),get(corrected,specimen.b))<1.5e-6);
  await q('[data-sp-undo]').click();await state('offset');assert.deepEqual((await actual()).nodes,split.nodes);
  await q('[data-sp-redo]').click();await state('aligned');assert.deepEqual((await actual()).nodes,corrected.nodes);
  // A full package keeps its intra-component pair. A one-part package
  // retains the description without reopening a link into the source project.
  await select(specimen.g);await library();await q('[data-sp-prefab]').click();await afterDialog('Сборка с парой');
  const full=await q('[data-sp-component]').getAttribute('data-sp-component'),fullBytes=await archive(full),fullDef=JSON.parse(fullBytes);
  assert.equal(fullDef.payload.find(x=>x.id===specimen.a).mate.target,specimen.b);
  assert.equal(fullDef.payload.find(x=>x.id===specimen.a).behavior.signal,'EXPLAIN');
  assert(fullDef.ports.some(port=>port.id==='EXPLAIN'&&port.direction==='input'));
  await select(specimen.a);await q('[data-sp-prefab]').click();await afterDialog('Отдельная деталь');
  const loose=await q('[data-sp-insert-component]').filter({hasText:'Отдельная деталь'}).getAttribute('data-sp-insert-component'),looseBytes=await archive(loose);
  assert.equal(JSON.parse(looseBytes).payload[0].mate.target,null);
  await commit();await c.close();c=undefined;
  await boot('kk');await q('[data-hub-action=engineering-empty]').click();await screen();await library();
  const bad=structuredClone(fullDef);bad.revision=2;bad.payload.find(n=>n.id===specimen.a).mate.version=9;
  await upload(JSON.stringify(bad));await q('.sp-status [role=alert]').filter({hasText:'Пакет қабылданбады'}).waitFor();assert.equal(await q('[data-sp-component]').count(),0);
  await upload(fullBytes);await row(full).waitFor();await upload(looseBytes);await row(loose).waitFor();
  await row(full).locator('[data-sp-insert-component]').press('Enter');await row(full).locator('[data-sp-insert-component]').press('Enter');
  await row(loose).locator('[data-sp-insert-component]').press('Enter');
  const copies=await actual(),holders=copies.nodes.filter(n=>n.kind==='box'&&n.mate?.target);
  assert.equal(holders.length,2);assert.notEqual(holders[0].mate.target,holders[1].mate.target);
  for(const h of holders){const target=get(copies,h.mate.target);assert(target);assert.equal(h.parent,target.parent);assert.notEqual(target.id,specimen.b);assert(gap(copies,h,target)<1.5e-6);}
  const unbound=copies.nodes.find(n=>n.mate?.target===null);assert(unbound);await select(unbound.id);await state('unavailable');
  await select(holders[0].id);await state('aligned');const linked=holders[0],target=linked.mate.target;
  await open(q('[data-sp-cue-panel]'));await q('[data-sp-step]').press('Enter');await q('[data-sp-cue-state=missing]').waitFor();
  await q('[data-sp-stop]').press('Enter');
  const program=q('[data-sp-panel=program]');if(await program.getAttribute('aria-expanded')!=='true')await program.click();
  await q('[data-logic-text]').fill('EXPLAIN := TRUE;');await q('[data-sp-step]').press('Enter');
  await ready();await q('[data-sp-cue-state=active]').waitFor();await state('aligned');
  assert.deepEqual((await actual()).nodes,copies.nodes,'declared visual feedback moved a paired part');await q('[data-sp-stop]').press('Enter');
  await select(target);await q('[data-sp-delete]').press('Enter');await select(linked.id);await state('unavailable');
  assert.deepEqual(get(await actual(),linked.id),linked);await photograph('02-missing-target-no-movement');
  await q('[data-sp-pair-disconnect]').press('Enter');assert.equal(get(await actual(),linked.id).mate,undefined);
  await q('[data-sp-undo]').click();await state('unavailable');await q('[data-sp-undo]').click();
  await select(linked.id);await state('aligned');await commit();
  const done=await actual(),here=new URL(p.url()).hash.slice(1);await c.close();c=undefined;
  await boot('kk',here);await screen();await select(linked.id);await state('aligned');assert.deepEqual((await actual()).nodes,done.nodes);
  assert.equal(await archive(full),fullBytes);assert.equal(await archive(loose),looseBytes);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  result={build:url.href,browser,worldGapAfterMovingTarget:shift,worldGapAfterExplicitAlignment:gap(corrected,get(corrected,specimen.a),get(corrected,specimen.b)),
    savedOffsetAndGeometryAcrossColdReopen:true,remappedIndependentTargets:holders.length,missingOriginalTargetNoAutoResolve:true,
    corruptedVersionRejected:true,missingTargetCanRemoveOrUndo:true,sourceAndOriginalComponentNotChanged:true,twoColdReopens:true,
    authoredPair:true,pairedComponentAlsoRunsSafeEducationalCue:true,scope:'geometric reference, never a physical joint or implicit movement'};
 }finally{await c?.close();await fs.rm(tmp,{recursive:true,force:true});}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
