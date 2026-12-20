const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const root=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-module-manifests');
assert(root.protocol==='http:'&&root.hostname==='127.0.0.1'&&root.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const fixture=require('../docs/architecture/studio-module-manifest-example.json');
const error=[],external=[],results=[];
let c,p,version;
const q=s=>p.locator(s),catalog=()=>q('[data-hub-discovery]');
const geo='[data-geo-workspace]';
const hub=()=>q('.studio-hub');
const route=(lang,hash)=>new URL('?lang='+lang+'#'+hash,root).href;
const shot=(mark)=>p.screenshot({path:path.join(out,mark+'.png'),animations:'disabled'});
async function start(profile,lang,width){
 c=await chromium.launchPersistentContext(profile,{locale:lang,viewport:{width,height:900},args:['--disable-dev-shm-usage','--disable-background-networking'],
  serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true});
 version??=c.browser()?.version();
 p=c.pages()[0]??await c.newPage();p.on('pageerror',e=>error.push(String(e)));
 await c.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin===root.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
  external.push(u.href);return r.abort();
 });
 c.setDefaultTimeout(10000);
}
const payload=buffer=>q('[data-hub-discovery-file]').setInputFiles({name:'museum-passport.json',mimeType:'application/json',
 buffer:Buffer.isBuffer(buffer)?buffer:Buffer.from(typeof buffer==='string'?buffer:JSON.stringify(buffer))});
const heads=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('bagyt:guest');r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>reject(r.error);
 r.onsuccess=()=>{
  const db=r.result,tx=db.transaction(['heads','snapshots'],'readonly');
  const h=tx.objectStore('heads').getAll(),s=tx.objectStore('snapshots').getAll();
  tx.oncomplete=()=>{db.close();resolve([h.result,s.result]);};tx.onabort=()=>{db.close();reject(tx.error);};
 };
}));
async function readPublished(lang,width){
 await p.goto(route(lang,'studio'));await hub().waitFor();
 for(const [id,key,matcher] of [
  ['spatial','rotation',/36(?:,)?000/],['astro-research','moon.angle',/360/],
  ['int-research','training.epochs',/500/],['motion-lab','coordinate',/16/],
 ]){
  const facts=q('[data-hub-manifest="'+id+'"]');await facts.locator(':scope > summary').press('Enter');
  assert.equal(await facts.locator('[data-hub-verification=bundled]').isVisible(),true);
  assert.equal(await facts.locator('[data-hub-compatible=true]').isVisible(),true);
  if(id==='motion-lab')assert.match(await facts.locator('[data-hub-document-formats]').innerText(),/v1, v2/);
  await facts.locator('.studio-hub-property > summary').press('Enter');
  assert.match((await facts.locator('[data-hub-property="'+key+'"]').innerText()).replace(/\s/g,''),matcher);
  await facts.locator(':scope > summary').press('Enter');
 }
 if(width===390)assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
}
async function readCandidate(lang){
 await catalog().locator(':scope > summary').press('Enter');
 await payload(fixture);
 const candidate=q('[data-hub-discovered=museum-measures]');
 await candidate.waitFor();
 const status=lang==='ru'?'Последний прочитанный паспорт':'Соңғы оқылған төлқұжат';
 assert.match(await candidate.getByRole('status').innerText(),new RegExp(status));
 assert.match(await candidate.innerText(),/Synthetic museum exercise · CC-BY-4.0/);
 assert.match(await candidate.locator('[data-hub-required]').innerText(),/motion-lab@2/);
 assert.equal(await candidate.locator('[data-hub-verification=unreviewed]').isVisible(),true);
 await candidate.locator('.studio-hub-property > summary').press('Enter');
 assert.match(await candidate.locator('[data-hub-property=angle]').innerText(),/90 °/);
 assert.equal(await candidate.getByRole('link').count(),0);
 assert.equal(await candidate.getByRole('button').count(),1); // clear preview, no install
 assert.equal(await q('[data-studio-module=museum-measures]').count(),0);
 const tests=[
  ['dependency',{...fixture,dependencies:[{id:'motion-lab',version:1}]}],
  ['compatibility',{...fixture,kernel:2}],
  ['collision',{...fixture,route:'studio/geometry'}],
  ['policy',{...fixture,verification:'bundled'}],
  ['format',{...fixture,properties:{angle:{...fixture.properties.angle,numeric:{unit:'degree',min:'0',max:90,step:1}}}}],
 ];
 for(const [code,input] of tests){
  await payload(input);await q('[data-hub-discovery-issue="'+code+'"]').waitFor();await candidate.waitFor();
 }
 await payload(fixture);await q('[data-hub-discovery-issue]').waitFor({state:'detached'});
 await payload(Buffer.from([123,255,125]));await q('[data-hub-discovery-issue=format]').waitFor();
 await shot(lang+'-passport-visible-and-previous-preserved');
 await candidate.getByRole('button').press('Enter');await candidate.waitFor({state:'detached'});
 assert.equal(await q('[data-hub-discovery-issue]').count(),0);
 return tests.map(x=>x[0]);
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-manifest-owned-'));
 try{
  await start(profile,'ru',1440);
  await p.goto(route('ru','studio/geometry'));
  const create=q('[data-start-work=motion-lab]');
  await create.or(q(geo)).first().waitFor();
  if(await create.isVisible())await create.click();
  await q(geo).waitFor();
  await q('[data-geo-coordinate=bx]').fill('-4');await q('[data-geo-coordinate=bx]').press('Enter');
  const value=await q('[data-geo-projection]').innerText();
  assert.equal(value,'-1');await q('[data-geo-save]').click();
  await q('[data-geo-save-state]').getByText('Сохранено',{exact:true}).waitFor();
  const saved=p.url(),before=await heads();assert.equal(before[0].length,1);
  await readPublished('ru',1440);results.push({lang:'ru',width:1440,rejections:await readCandidate('ru')});
  assert.deepEqual(await heads(),before);
  await c.close();c=null;
  await start(profile,'kk',390);
  const kk=new URL(saved);kk.searchParams.set('lang','kk');
  await p.goto(kk.href);await q(geo).waitFor();assert.equal(await q('[data-geo-projection]').innerText(),value);
  assert.equal(await q('[data-geo-coordinate=bx]').inputValue(),'-4');
  await readPublished('kk',390);
  assert.equal(await q('[data-hub-discovered]').count(),0); // no persistence or silent install
  results.push({lang:'kk',width:390,rejections:await readCandidate('kk')});
  assert.deepEqual(await heads(),before);
  assert.deepEqual(error,[]);assert.deepEqual(external,[]);
  await fs.writeFile(path.join(out,'candidate.json'),JSON.stringify(fixture,null,2)+'\n');
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({url:root.href,browser:version,results,coldPreviousProjectUnchanged:true,
   fileCannotLoadModule:true,filesAndRevisionsUnchanged:true,external,error},null,2)+'\n');
 }catch(e){await shot('failure').catch(()=>{});throw e;}
 finally{await c?.close();await fs.rm(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
