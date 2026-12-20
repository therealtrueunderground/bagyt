// NFR-03 Web: lose the HTTP listener mid-work, save, cold reopen and reconnect.
const assert=require('node:assert/strict'), fs=require('node:fs'), io=require('node:fs/promises');
const http=require('node:http'), os=require('node:os'), path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const root=path.resolve('.cache');
const build=path.resolve(process.env.BAGYT_PROD_APP||'.cache/launch/personal-46689/app');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/offline-labs-roundtrip');
assert([build,out].every(p=>p.startsWith(root+path.sep)));
const files=new Map([['/app/','index.html'],['/app/index.html','index.html'],['/app/sw.js','sw.js']]);
for(const entry of fs.readdirSync(path.join(build,'assets'),{withFileTypes:true})){
 assert(entry.isFile()&&/^[a-z0-9_.-]+$/i.test(entry.name));
 files.set('/app/assets/'+entry.name,'assets/'+entry.name);
}
for(const file of files.values()){
 const location=path.join(build,file);
 assert.equal(fs.realpathSync(location),location);
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml',
 '.jpg':'image/jpeg','.webm':'video/webm','.mp4':'video/mp4','.ogv':'video/ogg','.woff2':'font/woff2'};
let httpd,port=0;
async function listen(){
 httpd=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname;
  res.setHeader('Cache-Control','no-store');
  if(name==='/app/network-check')return res.end('listener-online');
  const file=files.get(name);
  if(!file){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(path.join(build,file)).pipe(res);
 });
 await new Promise((resolve,reject)=>{httpd.once('error',reject);httpd.listen(port,'127.0.0.1',resolve);});
 port=httpd.address().port;
}
async function disconnect(){
 if(!httpd?.listening)return;
 const stopped=new Promise(resolve=>httpd.close(resolve));httpd.closeAllConnections();await stopped;
}
const origin=()=>'http://127.0.0.1:'+port;
const go=(p,lang,hash)=>p.goto(origin()+'/app/?lang='+lang+'#'+hash);
const q=(p,s)=>p.locator(s), id=(p,s)=>p.getByTestId(s), saved=/^(Сохранено|Сақталды)$/;
async function editInput(l,text){await l.fill(String(text));await l.press('Tab');}
async function setPosition(p,x){
 const box=q(p,'[data-sp-object=box]');
 await box.waitFor();
 if(await box.getAttribute('aria-pressed')!=='true')await box.click();
 const toggle=q(p,'[data-sp-inspector]');
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
 const field=q(p,'[data-sp-field=positionX]');
 if(!await field.isVisible()){
  const precision=field.locator('xpath=ancestor::details[1]');
  if(await precision.count()&&await precision.getAttribute('open')===null)await precision.locator(':scope > summary').click();
 }
 if(x!==undefined)await editInput(field,x);
 return field;
}
const work=[
 {id:'engineering',route:'studio/engineering/scene',kind:'spatial',host:'[data-sp-studio]',
  start:async p=>{await q(p,'[data-sp-add]').click();await q(p,'[data-sp-insert=box]').click();},
  change:(p,i)=>setPosition(p,1+2*i),
  async view(p){
   const field=await setPosition(p);
   return {boxes:await q(p,'[data-sp-object=box]').count(),x:await field.inputValue()};
  },
  baseline:{boxes:1,x:'1'},final:{boxes:1,x:'3'},
  async persist(p){await q(p,'[data-sp-save]').click();await q(p,'[data-sp-save-status]').getByText(saved).waitFor();}},
 {id:'space',route:'studio/space/observations',kind:'astro-research',host:'[data-testid=astronomy-workspace]',
  async change(p,i){await id(p,'astronomy-angle-a-'+(i?'90':'0')).click();await id(p,'astronomy-angle-b-'+(i?'270':'180')).click();},
  async view(p){
   return {a:await id(p,'astronomy-angle-a').inputValue(),b:await id(p,'astronomy-angle-b').inputValue(),
    portions:await Promise.all(['a','b'].map(k=>id(p,'astronomy-fraction-'+k).getAttribute('data-value')))};
  },
  baseline:{a:'0',b:'180',portions:['0.000000','1.000000']},final:{a:'90',b:'270',portions:['0.500000','0.500000']},
  async persist(p){await id(p,'astronomy-save').click();await id(p,'astronomy-status').getByText(/^Проект сохранён\.$|^Жоба сақталды\.$/).waitFor();}},
 {id:'intelligence',route:'studio/intelligence/data',kind:'int-research',host:'[data-int-workspace]',
  async change(p,i){await editInput(q(p,'[data-int-expression]'),'a*x^2+b');await editInput(q(p,'[data-int-field=a]'),i?4:2);await editInput(q(p,'[data-int-field=point]'),1);},
  async view(p){
   return {formula:await q(p,'[data-int-expression]').inputValue(),a:await q(p,'[data-int-field=a]').inputValue(),derivative:await q(p,'[data-int-derivative]').textContent()};
  },
  baseline:{formula:'a*x^2+b',a:'2',derivative:'4'},final:{formula:'a*x^2+b',a:'4',derivative:'8'},
  async persist(p){await q(p,'[data-int-save]').click();await q(p,'[data-int-save-status]').getByText(saved).waitFor();}},
];
const proof={client:'Linux Chromium Web, real stopped local HTTP listener',syntheticProfiles:true,checks:[],external:[],errors:[]};
async function run(lab){
 const profile=await io.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-offline-lab-'));
 const row={id:lab.id,stage:'settings'};proof.checks.push(row);
 let c,p;
 const narrow=lab.id!=='engineering';
 async function launch(lang,width){
  c=await chromium.launchPersistentContext(profile,{locale:lang,viewport:{width,height:900},reducedMotion:'reduce',
   hasTouch:width<500,args:['--disable-dev-shm-usage','--disable-webgl']});
  c.on('request',r=>{const u=new URL(r.url());if(u.origin!==origin()&&!['blob:','data:'].includes(u.protocol))proof.external.push(u.origin);});
  p=await c.newPage();p.setDefaultTimeout(11000);
  p.on('pageerror',e=>proof.errors.push(e.message));
  proof.browser??=c.browser().version();
 }
 const shot=label=>p.screenshot({path:path.join(out,lab.id+'-'+label+'.png'),animations:'disabled'});
 const assertOnline=async()=>assert.equal(await (await fetch(origin()+'/app/network-check',{cache:'no-store',signal:AbortSignal.timeout(2500)})).text(),'listener-online');
 try{
  await launch('ru',narrow?390:1440);
  await go(p,'ru','settings');await q(p,'[data-offline-readiness=ready]').waitFor();
  assert.equal(await p.evaluate(()=>Boolean(navigator.serviceWorker.controller)),true);
  row.stage='online baseline';
  await go(p,'ru',lab.route);
  const host=q(p,lab.host),start=q(p,'[data-start-work='+lab.kind+']');
  await host.or(start).first().waitFor();
  if(await start.isVisible())await start.click();
  await host.waitFor();
  await lab.start?.(p);await lab.change(p,0);row.baseline=await lab.view(p);
  assert.deepEqual(row.baseline,lab.baseline);
  await lab.persist(p);await assertOnline();
  row.stage='disconnect while active';
  await disconnect();
  await assert.rejects(fetch(origin()+'/app/network-check',{signal:AbortSignal.timeout(2500)}));
  await lab.change(p,1);row.savedOffline=await lab.view(p);
  assert.deepEqual(row.savedOffline,lab.final);await lab.persist(p);await shot('01-saved-with-server-stopped');
  row.stage='identify saved project';
  await go(p,'ru','projects');
  const tile=q(p,'[data-project-slot]');await tile.first().waitFor();assert.equal(await tile.count(),1);
  const slot=await tile.getAttribute('data-project-slot');assert.match(slot,/^[\w:-]+$/);row.slot=slot;
  await c.close();c=undefined;
  row.stage='cold Kazakh, listener still stopped';
  await launch('kk',narrow?390:1440);
  const cold=await go(p,'kk','projects');
  assert(cold.fromServiceWorker());assert.equal(await q(p,'html').getAttribute('lang'),'kk');
  const same=q(p,'[data-project-slot='+JSON.stringify(slot)+']');await same.waitFor();await same.click();
  await q(p,lab.host).waitFor();row.cold=await lab.view(p);
  assert.deepEqual(row.cold,lab.final);await shot('02-cold-KK-confirmed-project');
  row.stage='reconnect in same work';
  await listen();await assertOnline();
  const online=await p.evaluate(()=>fetch('/app/network-check',{cache:'no-store'}).then(r=>r.text()));
  assert.equal(online,'listener-online');
  row.reconnected=await lab.view(p);assert.deepEqual(row.reconnected,lab.final);
  row.stage='verified';
 }catch(e){
  row.error=e.message;
  await shot('failure').catch(()=>{});
  throw e;
 }finally{await c?.close();await io.rm(profile,{force:true,recursive:true});}
}
(async()=>{
 await io.mkdir(out,{recursive:true});
 try{
  await listen();
  for(const lab of work){await run(lab);console.log(lab.id,'loss → save → cold KK → reconnect verified');}
  assert.deepEqual(proof.errors,[]);assert.deepEqual(proof.external,[]);
 }finally{
  await disconnect();await io.writeFile(path.join(out,'result.json'),JSON.stringify(proof,null,2)+'\n');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
