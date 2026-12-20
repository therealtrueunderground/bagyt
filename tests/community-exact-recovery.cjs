// Uses only the bundled teaching kit and a newly authored synthetic local
// edition. Packages flow through the real catalogue and the staged import UI.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/community-exact-recovery');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const outside=[],errors=[];
const goto=(p,lang,hash)=>p.goto(new URL('?lang='+lang+'#'+hash,web).href);
const id=(p,n)=>p.getByTestId(n);
const key=(p,n)=>id(p,n).press('Enter');
const lab=p=>id(p,'lab-project').waitFor();
const saved=p=>p.locator('[data-testid=lab-save-state][data-state=saved]').waitFor();
const catalog=p=>id(p,'community').waitFor();
const card=(p,id,version)=>p.locator('[data-package-id='+JSON.stringify(id)+'][data-version='+JSON.stringify(version)+']');
const dependency=(p,ref,state)=>p.locator('[data-lab-dependency='+JSON.stringify(ref)+'][data-lab-dependency-state='+state+']');
const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
async function open(dir,lang,width){
 const c=await chromium.launchPersistentContext(dir,{locale:lang,viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true,
  args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 c.setDefaultTimeout(14500);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='data:'||u.protocol==='blob:')return r.continue();
  outside.push(u.origin);return r.abort();});
 return c;
}
const record=(p,name)=>p.evaluate(async key=>{
 const request=indexedDB.open('bagyt-learning-records-v1');
 const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
 try{
  const row=db.transaction('records','readonly').objectStore('records').get(key);
  return await new Promise((resolve,reject)=>{row.onsuccess=()=>resolve(JSON.parse(row.result??'null'));row.onerror=()=>reject(row.error);});
 }finally{db.close();}
},name);
const projectDB=p=>record(p,'bagyt.workbench.system.v1');
const kits=p=>record(p,'bagyt.community.v1');
const position=p=>p.locator('[data-lab-trace-step]').getAttribute('data-lab-trace-step').then(Number);
const imports=(p,bytes)=>id(p,'community-import').setInputFiles({name:'synthetic.bagyt.json',mimeType:'application/json',buffer:bytes});
const at=(value,pack,version)=>value?.installed.find(x=>x.manifest.id===pack&&x.manifest.version===version);
const current=async(p,kit,v)=>{
 await lab(p);
 await key(p,'lab-finish');await key(p,'lab-save');await saved(p);
 const snapshot=await projectDB(p),item=snapshot.projects.find(x=>x.id===snapshot.active);
 assert(item.parts.some(part=>part.kit?.packageId===kit&&part.kit?.version===v));
 return {id:item.id,snapshot,position:snapshot.positions[item.id],result:await id(p,'lab-output').innerText()};
};
async function remove(p,cardId,version,testId){
 await card(p,cardId,version).waitFor();
 const selected=card(p,cardId,version).locator('[data-open-kit]');await selected.press('Enter');
 await id(p,'community-details').waitFor();
 await key(p,testId);await key(p,'community-confirm-remove');
 await card(p,cardId,version).waitFor({state:'hidden'});
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const own=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-own-community-exact-'));
 let c,p;
 try{
  c=await open(own,'ru',1440);p=await c.newPage();
  await goto(p,'ru','community');await catalog(p);
  await p.locator('[data-community-check-project]').press('Enter');
  await p.locator('[data-community-project-empty]').waitFor();
  assert.equal(await projectDB(p),null);
  const official='bagyt.conveyor';
  await key(p,'community-details-'+official);await id(p,'community-details').waitFor();
  await p.locator('.bc-detail [data-testid="community-install-bagyt.conveyor"]:enabled').press('Enter');
  await id(p,'community-example-'+official).waitFor();
  const drawer=id(p,'community-restore-legacy').locator('xpath=..');
  await drawer.locator('summary').press('Enter');await key(p,'community-restore-legacy');
  await id(p,'community-restore-legacy').waitFor({state:'detached'});
  await key(p,'community-back');
  await card(p,official,'1.0.0').waitFor();
  await key(p,'community-example-'+official+'-legacy');
  const earlier=await current(p,official,'1.0.0');
  await goto(p,'ru','community');await catalog(p);
  await remove(p,official,'1.0.0','community-remove-'+official+'-legacy');

  await goto(p,'ru','studio/engineering');await lab(p);
  let problem=dependency(p,official+'@1.0.0','built-in');await problem.waitFor();
  await problem.getByText('2.0.0',{exact:false}).waitFor();assert(await id(p,'lab-run').isDisabled());
  assert.equal((await kits(p)).installed.filter(x=>x.manifest.id===official).length,1);
  assert.deepEqual(await projectDB(p),earlier.snapshot);
  await shot(p,'01-exact-built-in-missing');
  await problem.locator('[data-lab-recover-dependency]').press('Enter');
  await p.locator('[data-lab-repair-notice]').getByText('Точная версия подключена.',{exact:false}).waitFor();
  await p.locator('[data-testid=lab-run]:enabled').waitFor();assert.equal(await position(p),earlier.position);
  assert.equal(await id(p,'lab-output').innerText(),earlier.result);
  assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'lab-run');
  assert.equal(at(await kits(p),official,'1.0.0').enabled,true);
  assert.equal(at(await kits(p),official,'2.0.0').enabled,true);
  assert.deepEqual(await projectDB(p),earlier.snapshot);

  await goto(p,'ru','community');await catalog(p);
  await card(p,official,'2.0.0').locator('[data-open-kit]').press('Enter');
  await key(p,'community-clone-assembly');await id(p,'community-editor').waitFor();
  // The product authored a personal derivative, not an untrusted download.
  const editor=id(p,'community-editor');
  await editor.getByLabel('Название набора · RU').fill('Своя испытательная линия');
  await editor.getByLabel('Жинақ атауы · KK').fill('Өзімнің сынақ желім');
  await key(p,'community-save');await id(p,'community-editor').waitFor({state:'detached'});
  const ownCard=p.locator('[data-package-id^="local."]');await ownCard.waitFor();
  const local=await ownCard.getAttribute('data-package-id'),version=await ownCard.getAttribute('data-version');
  assert(local&&version);
  const download=p.waitForEvent('download');
  await key(p,'community-export-'+local);const savedFile=await download;
  const bytes=await fs.readFile(await savedFile.path()),manifest=JSON.parse(bytes);
  assert.equal(manifest.id,local);assert.equal(manifest.version,version);assert.equal(manifest.api,2);
  const wrong=structuredClone(manifest);wrong.version='7.1.0';
  await imports(p,Buffer.from(JSON.stringify(wrong)));await id(p,'community-import-preview').waitFor();
  await key(p,'community-confirm-import');await card(p,local,wrong.version).waitFor();

  await card(p,local,version).getByTestId('community-example-'+local).press('Enter');
  const mine=await current(p,local,version);assert.notEqual(mine.id,earlier.id);
  await goto(p,'ru','community');await catalog(p);
  await card(p,local,version).getByTestId('community-toggle-'+local).press('Enter');
  await card(p,local,version).and(p.locator('[data-enabled=false]')).waitFor();
  await goto(p,'ru','studio/engineering');await lab(p);
  problem=dependency(p,local+'@'+version,'disabled');await problem.waitFor();
  assert(await id(p,'lab-run').isDisabled());assert.deepEqual(await projectDB(p),mine.snapshot);
  await problem.locator('[data-lab-recover-dependency]').press('Enter');
  await p.locator('[data-testid=lab-run]:enabled').waitFor();
  assert.equal(await position(p),mine.position);assert.deepEqual(await projectDB(p),mine.snapshot);
  await goto(p,'ru','community');await catalog(p);
  await remove(p,local,version,'community-remove-'+local);

  await goto(p,'ru','studio/engineering');await lab(p);
  problem=dependency(p,local+'@'+version,'wrong-version');await problem.waitFor();
  await problem.getByText(wrong.version,{exact:false}).waitFor();
  assert.equal(await problem.locator('[data-lab-recover-dependency]').count(),0);
  assert(await id(p,'lab-run').isDisabled());assert.deepEqual(await projectDB(p),mine.snapshot);
  await shot(p,'02-rival-version-refused');
  await problem.locator('[data-lab-import-dependency]').press('Enter');await catalog(p);
  await p.locator('[data-community-check-project]').press('Enter');
  await p.locator('[data-community-inspected-project='+JSON.stringify(String(mine.id))+']').waitFor();
  const missingInCatalog=dependency(p,local+'@'+version,'wrong-version');
  await missingInCatalog.waitFor();
  assert.equal(await missingInCatalog.locator('[data-lab-recover-dependency]').count(),0);
  await missingInCatalog.locator('[data-lab-import-dependency]:enabled').waitFor();
  assert.deepEqual(await projectDB(p),mine.snapshot);
  const otherBefore=await kits(p);
  const bad=structuredClone(manifest);bad.meta.requires=['loop'];
  await imports(p,Buffer.from(JSON.stringify(bad)));
  await id(p,'community-error').waitFor();
  assert.equal(await id(p,'community-error').getAttribute('data-error-code'),'dependency');
  assert.deepEqual(await kits(p),otherBefore);assert.deepEqual(await projectDB(p),mine.snapshot);
  await imports(p,bytes);await id(p,'community-import-preview').waitFor();
  await id(p,'community-import-preview').getByRole('button',{name:'Отмена',exact:true}).press('Enter');
  await id(p,'community-import-preview').waitFor({state:'detached'});
  assert.deepEqual(await kits(p),otherBefore);
  await imports(p,bytes);await id(p,'community-import-preview').waitFor();
  await key(p,'community-confirm-import');await card(p,local,version).waitFor();
  assert.deepEqual(at(await kits(p),local,version).manifest,manifest);
  assert.equal(at(await kits(p),local,wrong.version).enabled,true);
  assert.deepEqual(await projectDB(p),mine.snapshot);

  await c.close();c=null;
  c=await open(own,'kk',390);p=await c.newPage();await goto(p,'kk','studio/engineering');await lab(p);
  await p.locator('[data-testid=lab-run]:enabled').waitFor();
  assert.equal(await id(p,'lab-project').inputValue(),String(mine.id));
  assert.equal(await position(p),mine.position);assert.deepEqual(await projectDB(p),mine.snapshot);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await shot(p,'03-cold-reopened-kk');
  await c.close();c=null;

  // QA-H also requires both kit types in one actual project, not two
  // independent demonstrations of Run. Preview both exact releases first.
  c=await open(own,'ru',1440);p=await c.newPage();
  for(const [pack,edition,label] of [[official,'2.0.0','built-in'],[local,version,'local']]){
   await goto(p,'ru','community');await catalog(p);
   if(await id(p,'community-details').isVisible())await key(p,'community-back');
   await card(p,pack,edition).locator('[data-open-kit]').press('Enter');await id(p,'community-details').waitFor();
   await key(p,'community-view-conveyor');
   const canvas=id(p,'community-details').locator('.bc-gallery canvas[role=img]');
   const digest=()=>canvas.evaluate(el=>el.toDataURL());
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   const before=await digest();
   await canvas.focus();await p.keyboard.press('ArrowRight');
   await p.waitForFunction(before=>document.querySelector('.bc-gallery canvas[role=img]').toDataURL()!==before,before);
   await shot(p,'04-'+label+'-real-preview');
   await p.keyboard.press('0');await p.waitForFunction(before=>document.querySelector('.bc-gallery canvas[role=img]').toDataURL()===before,before);
  }
  await goto(p,'ru','studio/engineering');await lab(p);
  await key(p,'lab-empty');await saved(p);
  const assembled=(pack,v)=>p.locator('[data-testid='+JSON.stringify('lab-assembly-'+pack)+'][data-version='+JSON.stringify(v)+']');
  await assembled(official,'2.0.0').press('Enter');await saved(p);
  await assembled(local,version).press('Enter');await saved(p);
  await key(p,'lab-finish');await key(p,'lab-save');await saved(p);
  const mixed=await projectDB(p),scene=mixed.projects.find(row=>row.id===mixed.active);
  assert.equal(scene.parts.filter(n=>n.kit?.packageId===official&&n.kit?.version==='2.0.0').length,6);
  assert.equal(scene.parts.filter(n=>n.kit?.packageId===local&&n.kit?.version===version).length,6);
  assert.equal(new Set(scene.parts.map(n=>n.col+':'+n.row)).size,12);
  assert.equal(scene.wires.length,10);
  const mixedReading=await id(p,'lab-output').innerText();assert.match(mixedReading,/A: [1-9]/);
  await shot(p,'05-two-kits-in-one-work');
  const unrelated=structuredClone(at(await kits(p),official,'2.0.0'));
  await goto(p,'ru','community');await catalog(p);
  await p.locator('[data-community-check-project]').press('Enter');
  await p.locator('[data-community-inspected-project='+JSON.stringify(String(mixed.active))+']').waitFor();
  await dependency(p,official+'@2.0.0','available').waitFor();
  await dependency(p,local+'@'+version,'available').waitFor();
  assert.deepEqual(await projectDB(p),mixed);
  await card(p,local,version).getByTestId('community-toggle-'+local).press('Enter');
  await card(p,local,version).and(p.locator('[data-enabled=false]')).waitFor();
  assert.deepEqual(at(await kits(p),official,'2.0.0'),unrelated);
  assert.equal(at(await kits(p),local,wrong.version).enabled,true);
  await dependency(p,local+'@'+version,'disabled').locator('[data-lab-recover-dependency]:enabled').waitFor();
  await dependency(p,official+'@2.0.0','available').waitFor();
  await shot(p,'06-catalog-only-exact-local-disabled');
  await goto(p,'ru','studio/engineering');await lab(p);
  problem=dependency(p,local+'@'+version,'disabled');await problem.waitFor();
  assert(await id(p,'lab-run').isDisabled());assert.deepEqual(await projectDB(p),mixed);
  await goto(p,'ru','community');await catalog(p);
  await p.locator('[data-community-check-project]').press('Enter');
  await p.locator('[data-community-inspected-project='+JSON.stringify(String(mixed.active))+']').waitFor();
  await dependency(p,local+'@'+version,'disabled').locator('[data-lab-recover-dependency]:enabled').press('Enter');
  await dependency(p,local+'@'+version,'available').waitFor();
  await dependency(p,official+'@2.0.0','available').waitFor();
  assert.deepEqual(await projectDB(p),mixed);
  assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-lab-dependency')),local+'@'+version);
  await shot(p,'07-catalog-restored-exact-local');
  await goto(p,'ru','studio/engineering');await lab(p);
  await p.locator('[data-testid=lab-run]:enabled').waitFor();
  assert.equal(await id(p,'lab-output').innerText(),mixedReading);assert.deepEqual(await projectDB(p),mixed);
  assert.deepEqual(at(await kits(p),official,'2.0.0'),unrelated);
  await c.close();c=null;
  c=await open(own,'kk',390);p=await c.newPage();await goto(p,'kk','studio/engineering');await lab(p);
  await p.locator('[data-testid=lab-run]:enabled').waitFor();
  assert.equal(await id(p,'lab-project').inputValue(),String(mixed.active));
  assert.equal(await position(p),mixed.positions[mixed.active]);assert.deepEqual(await projectDB(p),mixed);
  assert.deepEqual(at(await kits(p),official,'2.0.0'),unrelated);
  assert.equal(at(await kits(p),local,version).enabled,true);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  await shot(p,'08-mixed-cold-kk');
  await goto(p,'kk','community');await catalog(p);
  await p.locator('[data-community-check-project]').press('Enter');
  await p.locator('[data-community-inspected-project='+JSON.stringify(String(mixed.active))+']').waitFor();
  await dependency(p,official+'@2.0.0','available').getByText('Дәл нұсқа қосулы.').waitFor();
  await dependency(p,local+'@'+version,'available').waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(await projectDB(p),mixed);
  await shot(p,'09-community-cold-kk');
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:web.href,browser:c.browser()?.version(),
   builtIn:{restored:'1.0.0',didNotReplace:'2.0.0',dependentProjectUnchanged:true,visibleKeyboardFocus:true},
   local:{authoredVersion:version,otherVersion:wrong.version,exactEnable:true,otherVersionRejected:true,
    malformedImportRejected:true,cancelMakesNoChange:true,exactFileRestored:true,sameSavedCursor:mine.position,
    dependentProjectBytesUnchanged:true,coldChromiumKk390:true},
   mixedQA:{bothRealPreviewCamerasAndReset:true,usableParts:12,wires:10,reading:mixedReading,
    sameProjectBlockedUntilExactDependencyRestored:true,snapshotUnchanged:true,otherKitUnaffected:true,coldReopenKk390:true,
    communityReadsExactActiveSlotOnlyOnRequest:true,wrongEditionHasImportOnly:true,explicitRecoveryInsideCommunity:true,keyboardFocusOnRestoredDependency:true,communityProofKk390:true},externalRequests:0},null,2)+'\n');
 }catch(e){if(p)await shot(p,'failure').catch(()=>{});throw e;}
 finally{if(c)await c.close();await fs.rm(own,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
