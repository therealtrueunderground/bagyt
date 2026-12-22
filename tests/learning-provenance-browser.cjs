const openHidden = require('./lesson-steps.cjs');
const {expectCatalog}=require('./learning-catalog-expectations.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {verifyCareer}=require('./studio-career-helper.cjs');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/learning-provenance');
const cache=path.resolve('.cache')+path.sep;
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(cache));
const address=(base,lang,id)=>new URL('?lang='+lang+'#learn/'+id,base).href;
const passport=p=>p.locator('[data-learning-provenance]');
const opened=async p=>{const info=passport(p);await info.waitFor();
 if(!await info.evaluate(e=>e.open))await info.locator('summary').press('Enter');
 return info;
};
const task=(p,id)=>p.locator('form[data-learning-point="task:'+id+'"]');
const edit=f=>f.locator('input[type=text]');
const check=f=>f.locator('button[type=submit]');
const progress='bagyt.learning.progress.v1';
const raw=p=>p.evaluate(k=>localStorage.getItem(k),progress);
const formAnswer=async(f,input,status)=>{
 await edit(f).fill(input);await check(f).press('Enter');await f.locator('[data-status='+status+']').waitFor();
};
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.woff2':'font/woff2','.webp':'image/webp'};
const outside=[],errors=[],checkFormats=process.env.BAGYT_EDITORIAL_FORMATS==='1',checkCareer=process.env.BAGYT_CAREER_TRIALS==='1';
async function profile(browser,base,lang,width){
 const ctx=await browser.newContext({locale:lang,viewport:{width,height:890},serviceWorkers:'block',reducedMotion:'reduce'});
 ctx.setDefaultTimeout(12000);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin===base.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
  outside.push(u.origin);return r.abort();
 });return ctx;
}
const numeric=[
 ['station-scale','area','4800 cm²','0,48 м','unit'],
 ['station-volume','free-volume','27000 L','27 м²','unit'],
 ['station-resources','reserve','450 min','7,5 м','unit'],
 ['signal-delay','one-way','1280 мс','1,28 км','unit'],
 ['observation-data','median','17 нүкте','17,5 нүкте','range'],
 ['virtual-circuit','current','250 mA','0,25 м','unit'],
 ['conveyor-motion','belt-distance','600 см','−6 м','range'],
 ['plan-scale','ground','30000 см','300 см²','unit'],
 ['time-limit','hours','30 мин','0,5 м','unit'],
];
const shot=(locator,file)=>locator.screenshot({path:path.join(out,file+'.png'),animations:'disabled'});
async function production(browser){
 const passports=[],checks=[],formats=[];
 for(const [lang,width] of [['ru',1440],['kk',390]]){
  const ctx=await profile(browser,web,lang,width);
  try{
   const p=openHidden(await ctx.newPage());await p.goto(address(web,lang,'station-scale'));
   await passport(p).waitFor();
   const ids=await p.locator('.lesson-course a[href^="#learn/"]').evaluateAll(links=>[...new Set(links.map(a=>a.hash.slice(7)))]);
   expectCatalog(ids);
   for(const id of ids){
    await p.goto(address(web,lang,id));const info=await opened(p);
    assert.equal(await p.locator('[data-lesson]').getAttribute('lang'),lang);
    assert.equal(await info.locator('[data-learning-material=authored]').count(),1);
    assert.equal(await info.locator('[data-learning-citation-unavailable]').count(),0,id);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,id);
    const citations=await info.locator('[data-learning-citation]').evaluateAll(links=>links.map(a=>[a.href,a.referrerPolicy]));
    assert(citations.every(([href,policy])=>href.startsWith('https://')&&policy==='no-referrer'));
    const materials=await info.locator('[data-learning-material]').evaluateAll(nodes=>nodes.map(n=>n.dataset.learningMaterial));
    passports.push({lang,id,materials,attributedLinks:citations.length});
    if(id==='signal-delay'||id==='sample-variation'||id==='moon-phases'||id==='earth-layers')
     await shot(info,lang+'-'+id+'-provenance');
    if(id==='moon-phases'){
     assert(materials.includes('official-stream')&&materials.includes('map'));
     assert.equal(await p.locator('video, iframe[src*="youtube"]').count(),0);
    }
    if(id==='earth-layers'){
     assert(materials.includes('public-domain-local'));
     await p.waitForFunction(()=>{const v=document.querySelector('#learning-video + * video,.bagyt-learning__player video');return v&&v.readyState>=2&&v.videoWidth>0;});
    }
   }
   for(const [id,taskId,valid,invalid,why]of numeric){
    await p.goto(address(web,lang,id));
    const f=task(p,taskId);
    const desc=await edit(f).getAttribute('aria-describedby');assert(desc);
    await f.locator('[data-learning-unit-note]').waitFor();assert(await f.locator('#'+desc).isVisible());
    await formAnswer(f,invalid,why);await formAnswer(f,valid,'correct');
    checks.push({lang,id,unitInterpreted:true,wrongInput:why});
   }
   await p.goto(address(web,lang,'station-scale'));const f=task(p,'area');
   await formAnswer(f,'0,485 м²','correct');await formAnswer(f,'0,485001 м²','incorrect');
   await shot(f,lang+'-numeric-boundary');
   if(checkFormats)formats.push(await mixedMaterials(p,lang,width));
  }finally{await ctx.close();}
 }
 return {passports,numericChecks:checks,toleranceExactInBothLocales:true,...(checkFormats?{formats}:{})};
}
async function mixedMaterials(p,lang,width){
 await p.goto(address(web,lang,'moon-phases'));
 const map=p.locator('[data-learning-material-block=figure]');
 const image=map.locator('img');await image.scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.querySelector('[data-learning-material-block=figure] img')?.naturalWidth===1024);
 assert.equal(await image.getAttribute('height'),'512');
 assert.equal(await map.locator('[data-learning-material-source]').getAttribute('href'),'https://svs.gsfc.nasa.gov/4720/');
 assert.equal(await map.locator('[data-learning-artwork-rights] a').getAttribute('href'),'https://www.nasa.gov/nasa-brand-center/images-and-media/');
 assert((await image.getAttribute('alt')).trim().length>25);
 await shot(map,lang+'-actual-lunar-map');
 const chart=p.locator('[data-learning-material-block=chart]');
 const values=await chart.locator('[data-learning-chart-value]').evaluateAll(cells=>cells.map(e=>Number(e.dataset.learningChartValue)));
 assert.deepEqual(values,[0,50,100,50,0]);assert.equal(await chart.locator('svg[role=img] polyline').count(),1);
 await p.locator('[data-lesson-moon-select="2"]').press('Enter');
 assert.equal(await p.locator('[data-lesson-moon-disc]').getAttribute('data-lesson-moon-disc'),'2');
 assert.deepEqual(await chart.locator('[data-learning-chart-value]').evaluateAll(cells=>cells.map(e=>Number(e.dataset.learningChartValue))),values);
 await shot(chart,lang+'-chart-and-readable-data');
 // The absence of a local image is not an external request and must not
 // turn the independent visualization or an answer into a broken state.
 await p.route(/lunar-lroc-[^/]+\.jpg$/,r=>r.fulfill({status:404,body:'synthetic missing image'}));
 await p.reload();await map.locator('figure').scrollIntoViewIfNeeded();
 await map.locator('[data-learning-image-unavailable]').waitFor();
 assert.equal(await chart.locator('[data-learning-chart-value]').count(),5);
 const answer=task(p,'origin');await answer.locator('input[value=view]').check();
 await check(answer).press('Enter');await answer.locator('[data-status=correct]').waitFor();
 await p.unroute(/lunar-lroc-[^/]+\.jpg$/);

 await p.goto(address(web,lang,'earth-layers'));
 const table=p.locator('[data-learning-material-block=table]');await table.waitFor();
 assert.equal(await table.locator('table th[scope=col]').count(),3);
 assert.equal(await table.locator('table th[scope=row]').count(),3);
 assert.equal(await table.locator('[data-learning-material-source]').getAttribute('href'),'https://pubs.usgs.gov/gip/interior/');
 const chain=p.locator('[data-learning-material-block=sequence]');assert.equal(await chain.locator('ol li').count(),4);
 const video=p.locator('.bagyt-learning__player video');await video.waitFor();
 await video.evaluate(el=>el.play());
 await p.waitForFunction(()=>{const v=document.querySelector('.bagyt-learning__player video');return v?.currentTime>.15&&v.videoWidth>0;});
 const frames=await video.evaluate(el=>el.getVideoPlaybackQuality().totalVideoFrames);assert(frames>0);
 await video.evaluate(el=>el.pause());await shot(table,lang+'-scientific-table');await shot(chain,lang+'-scientific-diagram');
 const shown=p.locator('[data-learning-editorial=reviewed]');
 await shown.locator('xpath=..').locator('summary').press('Enter');assert(await shown.isVisible());
 await chain.locator('xpath=..').locator('[data-learning-mark-step]').press('Enter');
 assert.equal(JSON.parse(await raw(p)).lessons['earth-layers'].position,'step:trace-wave-evidence');
 const practice=task(p,'observe-cut');
 await check(practice).press('Enter');await practice.locator('[data-status=incomplete]').waitFor();
 await p.locator('.lesson-experiment > .bagyt-learning__model').press('Enter');
 await p.locator('[data-earth-mode=interior]').press('Enter');
 await p.locator('[data-earth-globe=webgl2]').waitFor();
 await p.locator('[data-earth-canvas]').press('ArrowRight');
 await p.getByRole('button',{name:lang==='kk'?'Сабаққа оралу':'Вернуться в урок',exact:true}).press('Enter');
 await p.locator('[data-lesson=earth-layers]').waitFor();
 await check(practice).press('Enter');await practice.locator('[data-status=correct]').waitFor();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 await shot(practice,lang+'-real-atlas-activity-result');
 return {lang,width,actualMapResolution:[1024,512],sourceAndTermsVisible:true,chartValues:values,missingImageFellBack:true,
  localVideoDecodedFrames:frames,alignedTableAndDiagram:true,completedRealAtlasActivity:true};
}
async function careerWithMissingMaterial(p,base){
 const heads=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('bagyt:guest');open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,txn=db.transaction(['heads','snapshots'],'readonly'),a=txn.objectStore('heads').getAll(),b=txn.objectStore('snapshots').getAll();
   txn.oncomplete=()=>{db.close();resolve([a.result,b.result]);};txn.onabort=()=>{db.close();reject(txn.error);};
  };
 }));
 const station=id=>p.getByTestId('station-'+id);
 const set=async(el,v)=>{await el.fill(v);await el.press('Enter');};
 await p.goto(new URL('?lang=ru#studio',base).href);
 await p.locator('[data-hub-action=space]').press('Enter');await p.getByTestId('astronomy-station-tab').press('Enter');
 await station('add-optics').press('Enter');await set(station('x'),'-1.15');
 await station('add-sample').press('Enter');await set(station('x'),'0.65');await set(station('y'),'0.85');
 await station('add-panel').press('Enter');await station('select-sample').press('Enter');
 await station('measure').press('Enter');await station('result').waitFor();assert.equal(await station('result').getAttribute('data-result'),'clear');
 const before=await heads(),url=p.url(),slot=await p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
 const open=station('study-object');await open.press('Enter');
 const d=p.locator('dialog[data-sp-study=station][open]');await d.waitFor();
 await d.locator('[data-sp-study-level=math]').press('Enter');
 const delta=d.locator('[data-sp-study-trial-value]');await set(d.locator('[data-sp-study-input=exposure]'),'6');
 const value=Number(await delta.getAttribute('data-sp-study-trial-value'));assert(value>0);
 const result=await verifyCareer(p,d,{cases:[{value:6,guess:'more',outcome:'more',number:value}],missing:true,
  shot:()=>shot(d,'fixture-profession-keeps-work-without-material')});
 await d.locator('[data-sp-study-return]').press('Enter');await d.waitFor({state:'hidden'});
 await p.waitForFunction(()=>document.activeElement?.dataset.testid==='station-study-object');
 assert.equal(await station('exposure').inputValue(),'4');assert.equal(await station('y').inputValue(),'0.85');
 assert.equal(await station('select-sample').getAttribute('aria-pressed'),'true');
 assert.deepEqual(await heads(),before);assert.equal(p.url(),url);
 assert.equal(await p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project')),slot);
 return {...result,sameExperimentAndProject:true,noImplicitSaves:true};
}
async function fixture(browser){
 const normal=path.resolve(process.env.BAGYT_WEB_DIST),broken=path.resolve(process.env.BAGYT_PROVENANCE_FIXTURE);
 assert(normal.startsWith(cache)&&broken.startsWith(cache)&&normal!==broken);
 const fixture=JSON.parse(await fs.readFile(path.join(broken,'fixture.json'),'utf8'));
 assert.equal(fixture.kind,'synthetic-declared-source-removal');
 let folder=normal;
 const server=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://127.0.0.1');
   if(req.method!=='GET'||!/^\/app\/[a-zA-Z0-9/._-]*$/.test(u.pathname))throw Error('unsupported');
   const target=path.resolve(folder,u.pathname.slice(5)||'index.html');
   if(!target.startsWith(folder+path.sep))throw Error('outside');
   const body=await fs.readFile(target);res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);
  }catch{res.writeHead(404);res.end();}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base=new URL('http://127.0.0.1:'+server.address().port+'/app/');
 let ctx;
 try{
  ctx=await profile(browser,base,'ru',1440);const p=openHidden(await ctx.newPage());
  let savedProgram,savedHistory;
  if(checkFormats){
   await p.goto(address(base,'ru','logic-condition'));
   const code=task(p,'threshold-code');
   await code.locator('[data-learning-code]').fill('x > 4');await check(code).press('Enter');
   await code.locator('[data-status=correct]').waitFor();
   savedProgram=JSON.parse(await raw(p)).lessons['logic-condition'];
   await p.goto(address(base,'ru','history-draft'));
   const historical=task(p,'evidence-set');
   await historical.locator('input[value=two-copies]').check();await historical.locator('input[value=earliest-known]').check();
   await check(historical).press('Enter');await historical.locator('[data-status=correct]').waitFor();
   savedHistory=JSON.parse(await raw(p)).lessons['history-draft'];
  }
  await p.goto(address(base,'ru','stellar-distance'));
  const photometry=task(p,'twice-distance');
  await photometry.locator('input[value=quarter]').check();await check(photometry).press('Enter');
  await photometry.locator('[data-status=correct]').waitFor();
  const earlierPhoto=JSON.parse(await raw(p)).lessons['stellar-distance'];
  await p.goto(address(base,'ru','signal-delay'));
  const light=task(p,'one-way');await formAnswer(light,'1280 мс','correct');
  await edit(light).fill('1,28 с');
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).lessons['signal-delay'].tasks['one-way'].draft==='1,28 с',progress);
  const good=await raw(p);const first=JSON.parse(good).lessons['signal-delay'];
  folder=broken;await p.reload();
  await light.locator('[data-learning-quantity-unavailable]').waitFor();assert(await check(light).isDisabled());
  assert.equal(await light.locator('[data-status=correct]').count(),0);
  assert.equal(await edit(light).inputValue(),'1,28 с');await edit(light).press('Enter');
  assert.equal(await raw(p),good);
  const info=await opened(p);await info.locator('[data-learning-citation-unavailable]').waitFor();
  assert.equal(await info.locator('[data-learning-citation=nist]').count(),1);
  assert.equal(await info.locator('[data-learning-citation=nasa]').count(),0);
  assert.equal(await info.locator('[data-learning-material=reference-calculation]').count(),0);
  await shot(light,'fixture-reference-declined-ru');
  await p.goto(address(base,'ru','moon-phases'));await p.locator('[data-learning-media-unavailable]').waitFor();
  assert.equal(await p.locator('.lesson-film-cover, video, iframe[src*="youtube"]').count(),0);
  assert.equal(await p.locator('[data-lesson-moon-select]').count(),3);
  if(checkFormats)assert.equal(await p.locator('[data-learning-editorial=resource-withheld]').count(),1);
  await shot(p.locator('[data-learning-media-unavailable]'),'fixture-media-falls-back-ru');
  const preMissing=await raw(p);
  if(checkFormats){
   for(const item of ['logic-condition','history-draft']){
    await p.goto(address(base,'ru',item));await p.locator('[data-learning-missing]').waitFor();
    assert.equal(await raw(p),preMissing);
   }
  }
  await p.goto(address(base,'ru','stellar-distance'));await p.locator('[data-learning-missing]').waitFor();
  assert.equal(await raw(p),preMissing);assert.deepEqual(JSON.parse(preMissing).lessons['stellar-distance'],earlierPhoto);
  await p.goto(address(base,'kk','station-resources'));
  const unlinked=task(p,'reserve');await formAnswer(unlinked,'450 мин','correct');
  const independent=await opened(p);await independent.locator('[data-learning-material=classroom]').waitFor();
  await shot(unlinked,'fixture-independent-practice-kk');
  const career=checkCareer?await careerWithMissingMaterial(p,base):undefined;
  folder=normal;
  // A new document is required when switching the served edition. A hash-only
  // transition would deliberately keep the old JS and a dirty isolated project.
  await p.goto(new URL('?lang=ru&qa-edition=restored#learn/signal-delay',base).href);
  await check(light).waitFor();assert(await check(light).isEnabled());
  assert.deepEqual(JSON.parse(await raw(p)).lessons['signal-delay'],first);
  await p.goto(address(base,'ru','stellar-distance'));await photometry.locator('[data-status=correct]').waitFor();
  assert.deepEqual(JSON.parse(await raw(p)).lessons['stellar-distance'],earlierPhoto);
  if(checkFormats){
   await p.goto(address(base,'ru','logic-condition'));
   await task(p,'threshold-code').locator('[data-status=correct]').waitFor();
   assert.deepEqual(JSON.parse(await raw(p)).lessons['logic-condition'],savedProgram);
   await p.goto(address(base,'ru','history-draft'));
   await task(p,'evidence-set').locator('[data-status=correct]').waitFor();
   assert.deepEqual(JSON.parse(await raw(p)).lessons['history-draft'],savedHistory);
  }
  return {fixture,...(career?{career}:{}),...(checkFormats?{withdrawnAndInReviewHidden:true,storedCodeAndHistoricalAttemptsNotLost:true}:{}),originalResultSHA256:createHash('sha256').update(good).digest('hex'),
   exactDraftAndPriorResultKept:true,unknownReferenceNotShown:true,referenceBasedGradingClosed:true,
   uncitedPlayerNotOffered:true,localMoonVisualizationStillWorks:true,unknownCourseNotLoaded:true,
   independentClassroomCorrectResult:true,originalCourseRestoresBothOldResults:true};
 }finally{if(ctx)await ctx.close();await new Promise(r=>server.close(r));}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});let result;
 try{
  result={build:web.href,browser:browser.version(),...(await production(browser))};
  if(process.env.BAGYT_PROVENANCE_FIXTURE)result.negative=await fixture(browser);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);result.externalRequests=0;
 }finally{await browser.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
