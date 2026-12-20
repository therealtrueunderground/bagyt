// Real BAĞYT library in the existing virtual editor, with test-owned data.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-logic-component-library');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const browserArgs=['--disable-dev-shm-usage','--disable-background-networking','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const errors=[],outside=[],checks=[],oldKey='bagyt.logic.components.v1',newKey='bagyt-studio-logic-components';
let c,p,version;
const q=s=>p.locator(s),lg=name=>q('[data-logic-'+name+']'),sp=name=>q('[data-sp-'+name+']');
const shelf=()=>q('[data-component-shelf=logic]'), ctl=name=>shelf().locator('[data-component-'+name+']');
const attr=(name,value)=>'[data-component-'+name+'="'+value+'"]';
const row=ref=>shelf().locator(attr('catalog-ref',ref));
const item=(action,ref)=>row(ref).locator(attr(action,ref));
const details=ref=>row(ref).locator(':scope > button');
const state=(ref,want)=>row(ref).and(q(attr('state',want))).waitFor();
const selected=()=>q('[data-logic-group-id] > button[aria-pressed=true]');
const shot=(name,target)=>target?target.screenshot({path:path.join(out,name+'.png'),animations:'disabled'}):
 p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
async function open(dir,lang,width,start=web.href,legacy){
 c=await chromium.launchPersistentContext(dir,{locale:lang,viewport:{width,height:900},args:browserArgs,
  reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
 version??=c.browser()?.version();c.setDefaultTimeout(11500);
 if(legacy!==undefined)await c.addInitScript(({key,contents})=>{
  if(localStorage.getItem(key)===null)localStorage.setItem(key,contents);
 },{key:oldKey,contents:legacy});
 await c.route('**/*',r=>{const u=new URL(r.request().url());
  if(u.origin===web.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  outside.push(u.href);return r.abort();
 });
 p=c.pages()[0]??await c.newPage();p.on('pageerror',err=>errors.push(String(err)));
 const u=new URL(start);u.searchParams.set('lang',lang);u.hash||='studio';await p.goto(u.href);
 version??=await p.evaluate(()=>navigator.userAgent);
 const hub=q('[data-hub-action=engineering]');await hub.or(sp('studio')).first().waitFor();
 if(await hub.count())await hub.click();
 await sp('studio').waitFor();
 const pane=q('[data-sp-panel=program]');if(await pane.getAttribute('aria-expanded')!=='true')await pane.click();
 await lg('expand').press('Enter');await q('dialog.sl-dialog[open] [data-logic-expanded=true]').waitFor();
}
async function blank(language){
 if(await lg('language').inputValue()!==language)await lg('language').selectOption(language);
 else await lg('example').press('Enter');
 await lg('blank').press('Enter');assert.equal(await lg('node').count(),0);
}
async function catalogue(){
 const opened=ctl('shelf-open');
 if(await opened.getAttribute('aria-expanded')!=='true')await opened.press('Enter');
 await ctl('query').waitFor();
 await ctl('import').and(q(':enabled')).waitFor();
}
async function reveal(ref){if(await details(ref).getAttribute('aria-expanded')!=='true')await details(ref).press('Enter');}
async function add(ref,nodes){
 await reveal(ref);await item('insert',ref).press('Enter');
 await p.waitForFunction(size=>document.querySelectorAll('[data-logic-node]').length===size,nodes);
 assert.equal(await q('[data-logic-diagnostics] li').count(),0);
}
async function observe(steps,output='LAMP'){
 if(!await lg('test-mode').isChecked())await lg('test-mode').check();
 const seen=[];
 for(const input of steps){
  for(const [signal,value] of Object.entries(input))await q('[data-logic-input="'+signal+'"]').setChecked(value);
  await lg('step').press('Enter');seen.push(Number(await q('[data-logic-output="'+output+'"]').innerText()));
 }
 return seen;
}
async function savePart(title,revision=1){
 await ctl('title').fill(title);await ctl('publish-local').press('Enter');
 const entry=shelf().locator('[data-component-catalog-ref] > button').filter({hasText:title+' · v'+revision+' · '});
 await entry.waitFor();
 return entry.locator('xpath=..').getAttribute('data-component-catalog-ref');
}
async function download(ref,name){
 await reveal(ref);const pending=p.waitForEvent('download');await item('download',ref).click();
 const filename=path.join(out,name+'.json');await (await pending).saveAs(filename);return fs.readFile(filename);
}
async function inventory(){
 return p.evaluate(key=>new Promise((resolve,reject)=>{
  const x=indexedDB.open('bagyt-learning-records-v1');x.onupgradeneeded=()=>x.transaction.abort();x.onerror=()=>reject(x.error);
  x.onsuccess=()=>{const db=x.result,tx=db.transaction('records'),r=tx.objectStore('records').get(key);
   tx.oncomplete=()=>{db.close();resolve(r.result??null);};tx.onabort=()=>{db.close();reject(tx.error);};};
 }),newKey);
}
const authored=[
 {lang:'LD',stock:'stock:ld-inverse@1',title:'Авторский размыкающий контакт',old:'SENSOR',new:'MUSEUM_INPUT',
  v1:[{SENSOR:false},{SENSOR:true} ],out1:[1,0],v2:[{MUSEUM_INPUT:true},{MUSEUM_INPUT:false}],out2:[0,1]},
 {lang:'FBD',stock:'stock:fbd-delay@1',title:'Авторская задержка лампы',old:3,new:2,
  v1:[{SENSOR:true},{SENSOR:true},{SENSOR:true},{SENSOR:false}],out1:[0,0,1,0],
  v2:[{SENSOR:true},{SENSOR:true},{SENSOR:true},{SENSOR:false}],out2:[0,1,1,0]},
 {lang:'SFC',stock:'stock:sfc-exhibit-state@1',title:'Авторская последовательность экспозиции',old:'START',new:'EXHIBIT_READY',
  v1:[{START:false},{START:true},{START:false}],out1:[0,1,1],
  v2:[{EXHIBIT_READY:false},{EXHIBIT_READY:true},{EXHIBIT_READY:false}],out2:[0,1,1]},
];
async function completeAuthors(first,second){
 const proofs=[];
 for(const itemCase of authored){
  const {lang,stock,title,new:nextSetting,old:oldSetting}=itemCase;
  await blank(lang);await catalogue();await controlFilter('stock');await add(stock,3);
  await controlFilter('local');
  const v1=await savePart(title),original=await download(v1,lang+'-author-v1');
  const expectedPorts=JSON.parse(original).ports;
  const readPorts=ref=>row(ref).locator('[data-studio-signal]').evaluateAll(xs=>xs.map(x=>({id:x.dataset.studioSignal,direction:x.dataset.studioSignalDirection,signal:'boolean'})));
  assert.deepEqual(await readPorts(v1),expectedPorts);
  assert.equal(await row(v1).locator('[data-studio-mount]').count(),0);
  assert.equal((JSON.parse(original).payload.nodes[1].preset??JSON.parse(original).payload.nodes[1].name),oldSetting);
  await q('[data-logic-node=n2] .sl-node-title').click({modifiers:['Alt']});
  const field=lang==='FBD'?q('.sl-properties input[type=number]'):q('[data-logic-signal]');
  await field.fill(String(nextSetting));await field.press('Tab');
  await q('[data-logic-group-id] > button').click();await ctl('base').selectOption(v1);
  const v2=await savePart(title,2),current=await download(v2,lang+'-author-v2');
  assert.deepEqual(await readPorts(v2),JSON.parse(current).ports);
  assert.deepEqual(await download(v1,lang+'-v1-still-exact'),original);
  assert.equal((JSON.parse(current).payload.nodes[1].preset??JSON.parse(current).payload.nodes[1].name),nextSetting);
  assert.equal(v2,v1.replace('@1','@2'));
  await reveal(v2);await item('enable',v2).press('Enter');await state(v2,'disabled');await state(v1,'ready');
  await blank(lang);await add(v1,3);assert.deepEqual(await observe(itemCase.v1),itemCase.out1);
  await reveal(v2);assert.equal(await item('insert',v2).isDisabled(),true);
  await item('enable',v2).press('Enter');await state(v2,'ready');
  await blank(lang);await add(v2,3);assert.deepEqual(await observe(itemCase.v2),itemCase.out2);
  assert.equal(await q('[data-logic-component-origin="'+v2+'"]').count(),1);
  if(lang==='SFC'){
   await row(v2).locator('[data-component-placement-reason]').filter({hasText:'один начальный шаг'}).waitFor();
   assert.equal(await item('insert',v2).isDisabled(),true);
  }
  await shot(lang+'-two-revisions-v2',lg('canvas'));
  proofs.push({language:lang,v1,v2,original,current,out1:itemCase.out1,out2:itemCase.out2,inputs1:itemCase.v1,inputs2:itemCase.v2});
 }
 await p.keyboard.press('Escape');await q('[data-logic-expanded=false]').waitFor();
 await sp('save').click();await sp('save-status').getByText('Сохранено',{exact:true}).waitFor();
 const saved=p.url();await c.close();c=null;
 await open(first,'kk',1120,saved);
 const sfc=proofs.at(-1);
 assert.equal(await q('[data-logic-component-origin="'+sfc.v2+'"]').count(),1);
 await catalogue();await controlFilter('local');
 for(const pair of proofs){await state(pair.v1,'ready');await state(pair.v2,'ready');}
 await c.close();c=null;

 await open(second,'kk',1120); // wholly independent catalogue and project
 for(const pair of proofs){
  await blank(pair.language);await catalogue();await controlFilter('local');
  assert.equal(await row(pair.v1).count(),0);
  await ctl('import').setInputFiles({name:'v2.json',mimeType:'application/json',buffer:pair.current});
  await state(pair.v2,'ready');await add(pair.v2,3);assert.deepEqual(await observe(pair.inputs2),pair.out2);
  await ctl('import').setInputFiles({name:'v1.json',mimeType:'application/json',buffer:pair.original});
  await state(pair.v1,'ready');assert.deepEqual(await download(pair.v1,pair.language+'-restored-v1'),pair.original);
  await blank(pair.language);await add(pair.v1,3);assert.deepEqual(await observe(pair.inputs1),pair.out1);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 const result={outcome:'PASS three independent authored circuit types in Web',url:web.href,browser:version,coldKK:true,
  checks:proofs.map(x=>({language:x.language,outputsV1:x.out1,outputsV2:x.out2,archiveBytesUnchanged:true,exactDisableAndRestore:true,portableBothVersions:true,passportSignalsFromExactPackage:true})),
  errors,outside,notCovered:['physical controller','native clients']};
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
 console.log(result);
}
const controlFilter=source=>ctl('source').selectOption(source);

const cases=[
 ['LD','stock:ld-inverse@1',3,2,[{SENSOR:false},{SENSOR:true}],[1,0]],
 ['FBD','stock:fbd-delay@1',3,2,[{SENSOR:true},{SENSOR:true},{SENSOR:true},{SENSOR:false}],[0,0,1,0]],
 ['SFC','stock:sfc-exhibit-state@1',3,2,[{START:false},{START:true},{START:false}],[0,1,1]],
 ['GATES','stock:gates-xor@1',4,3,[{A:false,B:false},{A:true,B:false},{A:false,B:true},{A:true,B:true}],[0,1,1,0]],
];
(async()=>{
 await fs.mkdir(out,{recursive:true});const first=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-logic-library-'));
 const second=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-logic-legacy-'));
 try{
  await open(first,'ru',1440);
  if(process.argv.includes('--authored-remaining')){await completeAuthors(first,second);return;}
  for(const [lang,ref,nodes,edges,inputs,expected] of cases){
   await blank(lang);await catalogue();await ctl('source').selectOption('stock');
   await ctl('query').fill(ref.split(':')[1].split('@')[0]);assert.equal(await ctl('catalog-ref').count(),1);
   await reveal(ref);
   const preview=row(ref).locator('[data-logic-component-preview]');
   assert.equal(await preview.locator('[data-logic-preview-node]').count(),nodes);
   assert.equal(await preview.locator('[data-logic-preview-edge]').count(),edges);
   const rendered=await preview.boundingBox();assert(rendered&&rendered.width>50&&rendered.height>40);
   await row(ref).getByText('LicenseRef-BAGYT-Local',{exact:true}).waitFor();
   await shot('01-'+lang+'-true-topology',preview);
   await add(ref,nodes);assert.equal(await lg('edge').count(),edges);
   assert.equal(await q('[data-logic-component-origin="'+ref+'"]').count(),1);
   assert.deepEqual(await observe(inputs),expected);
   if(lang==='SFC'){
    assert.equal(await item('insert',ref).isDisabled(),true);
    await row(ref).locator('[data-component-placement-reason]').filter({hasText:/один начальный шаг/}).waitFor();assert.equal(await lg('node').count(),3);
   }
   await ctl('query').fill('');
   checks.push({language:lang,nodes,edges,actualOutput:expected});
  }
  await ctl('source').selectOption('local');assert.equal(await inventory(),null);await selected().click();
  const exact1=await savePart('Музейная логика'),v1=await download(exact1,'museum-v1');
  const graph=q('[data-logic-node]').filter({hasText:'XOR'});
  await graph.locator('button.sl-node-title').click({modifiers:['Alt']});await lg('label').fill('Проверка версии 2');
  await q('[data-logic-group-id] > button').click();await ctl('base').selectOption(exact1);
  const exact2=await savePart('Музейная логика',2);assert.equal(exact2,exact1.replace('@1','@2'));
  const v2=await download(exact2,'museum-v2');
  assert.equal(JSON.parse(v2).payload.nodes.find(n=>n.kind==='XOR').label,'Проверка версии 2');
  assert.deepEqual(await download(exact1,'museum-v1-unchanged'),v1);
  await q('[data-logic-node]').filter({hasText:'OUTPUT'}).locator('button.sl-node-title').click({modifiers:['Alt']});
  await lg('signal').fill('AUX');
  await q('[data-logic-group-id] > button').click();await ctl('requires').selectOption(exact1);
  const pack=await savePart('Пара музейных ламп'),packageBytes=await download(pack,'museum-with-pinned-dependency');
  assert.deepEqual(JSON.parse(packageBytes).dependencies,[exact1]);
  await reveal(exact1);await item('enable',exact1).press('Enter');
  await state(exact1,'disabled');await state(exact2,'ready');await state(pack,'missing');
  await reveal(pack);assert.equal(await item('insert',pack).isDisabled(),true);assert.equal(await lg('node').count(),4);
  await reveal(exact1);await item('enable',exact1).press('Enter');await state(pack,'ready');
  await blank('GATES');await add(pack,8);assert.equal(await lg('edge').count(),6);
  assert.equal(await q('[data-logic-component-origin="'+exact1+'"]').count(),1);
  assert.equal(await q('[data-logic-component-origin="'+pack+'"]').count(),1);
  assert.deepEqual(await observe([{A:true,B:false},{A:true,B:true}],'AUX'),[1,0]);
  assert.equal(await q('[data-logic-output=LAMP]').innerText(),'0');
  await shot('02-two-recovered-exact-groups',lg('canvas'));
  await p.keyboard.press('Escape');await q('[data-logic-expanded=false]').waitFor();
  await sp('save').click();await sp('save-status').getByText('Сохранено',{exact:true}).waitFor();
  const saved=p.url();await c.close();c=null;

  await open(first,'kk',1120,saved);await lg('node').last().waitFor();
  assert.equal(await lg('node').count(),8);assert.equal(await lg('edge').count(),6);
  assert.equal(await q('[data-logic-component-origin="'+exact1+'"]').count(),1);
  assert.equal(await q('[data-logic-component-origin="'+pack+'"]').count(),1);
  await catalogue();await ctl('source').selectOption('local');await state(exact1,'ready');await state(exact2,'ready');
  await ctl('query').fill('не существует');await q('[data-component-result-count="0"]').waitFor();
  await ctl('query').fill('');await reveal(pack);assert.equal(await item('insert',pack).isDisabled(),true); // AUX already exists
  await row(pack).locator('[data-component-placement-reason]').filter({hasText:/осы атаулы шығыс/}).waitFor();
  assert.deepEqual(await observe([{A:true,B:false}],'AUX'),[1]);await shot('03-cold-kk-pinned-groups',lg('canvas'));
  await c.close();c=null;

  const legacy=JSON.stringify([{schema:1,id:'legacy-circuit',name:'Прежняя собственная цепь',program:JSON.parse(v1).payload}]);
  await open(second,'kk',1120,web.href,legacy);await blank('GATES');await catalogue();await ctl('source').selectOption('local');
  await state('legacy-circuit@1','ready');assert.equal(await inventory(),null);
  await reveal('legacy-circuit@1');const vLegacy=await download('legacy-circuit@1','legacy-portable-v1');assert.deepEqual(JSON.parse(vLegacy).payload,JSON.parse(v1).payload);
  await item('paper','legacy-circuit@1').press('Enter');assert.equal(await ctl('paste').inputValue(),vLegacy.toString());
  await ctl('paste').fill(JSON.stringify({...JSON.parse(vLegacy),ports:[]}));
  await ctl('import-paste').press('Enter');await q('[data-component-shelf-issue=invalid]').waitFor();assert.equal(await inventory(),null);
  await ctl('paste').fill(vLegacy.toString());await ctl('import-paste').press('Enter');
  await ctl('paste').and(q('textarea')).waitFor();await p.waitForFunction(()=>document.querySelector('[data-component-paste]')?.value==='');
  const installed=JSON.parse(await inventory());assert.equal(installed.entries.length,1);
  assert.equal(legacy,await p.evaluate(key=>localStorage.getItem(key),oldKey));
  await add('legacy-circuit@1',4);assert.deepEqual(await observe([{A:true,B:false},{A:true,B:true}]),[1,0]);
  checks.push({exactVersionAndFailedDependency:true,immutableVersionBytes:true,legacyKeyUntouched:true,explicitLegacyMigration:true,
   invalidPortDescriptorRefusedWithoutWrite:true,coldChromium:true,kkReopenedSameTwoGroups:true});
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({outcome:'PASS Web logic catalogue subset',url:web.href,browser:version,checks,errors,outside,
   notCovered:['physical PLC or external connection','native/mobile','remaining Space and Intelligence catalogue groups']},null,2)+'\n');
  console.log('PASS four virtual component groups and migration',JSON.stringify(checks));
 }catch(error){if(p)await shot('failure').catch(()=>{});await fs.writeFile(path.join(out,'failure.json'),
  JSON.stringify({url:web.href,checks,error:String(error.stack??error),errors,outside},null,2)+'\n');throw error;}
 finally{await c?.close();for(const dir of [first,second])await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
