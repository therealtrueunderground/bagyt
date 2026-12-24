// Real same-origin public handoffs. Each scenario starts with a new synthetic profile.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_URL);
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/site-atlas-history');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const red=process.env.BAGYT_HISTORY_BASELINE==='1';
const seasons='concept:space-seasons', orbit='phenomenon:space-orbit';
const pick=(l,id)=>l.locator('[data-atlas-node="'+id+'"]');
const save=(name,data)=>fs.writeFile(path.join(out,name+'.json'),JSON.stringify(data,null,2)+'\n');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const results=[];
 try{for(const [lang,width] of red?[['ru',1440]]:[['ru',1440],['kk',390]]){
  const ctx=await b.newContext({viewport:{width,height:900},locale:lang,serviceWorkers:'block',reducedMotion:'reduce'});
  const denied=[],errors=[];
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin)return r.continue();denied.push(u.origin);return r.abort();});
  const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  const q=s=>p.locator(s), url=()=>new URL(p.url());
  const shot=name=>p.screenshot({path:path.join(out,lang+'-'+name+'.png'),animations:'disabled'});
  const topic=async(id)=>{await pick(p,id).waitFor();assert.equal(await p.locator('html').getAttribute('lang'),lang);};
  const slot=()=>p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
  const view=async()=>{
   await q('[data-earth=motion]').waitFor();
   return {place:await q('[data-earth-place]').inputValue(),day:await q('[data-earth-day][aria-pressed=true]').getAttribute('data-earth-day'),
    hour:await q('[data-earth-hour]').inputValue(),tilt:await q('[data-earth-tilt]').getAttribute('aria-pressed'),light:Number(await q('[data-earth-daylight]').getAttribute('data-earth-daylight'))};
  };

  try{
   await p.goto(new URL('/?lang='+lang,base).href);
   await q('[data-site-story=earth]').press('Enter');
   await q('#earth [data-earth=motion]').waitFor();
   await q('#earth [data-earth-place]').selectOption('1');
   await q('#earth [data-earth-day]').last().click();await q('#earth [data-earth-tilt]').click();
   await q('#earth [data-earth-hour]').press('Home');await q('#earth [data-earth-hour]').press('ArrowRight');
   const fromSite=await view();assert.equal(fromSite.hour,'0.5');assert.equal(fromSite.tilt,'true');
   const siteAddress=p.url(), launch=q('#earth .earth-routes a[href*="topic=concept%3Aspace-seasons"]');
   assert(await launch.count());
   await launch.first().press('Enter');await topic(seasons);assert.deepEqual(await view(),fromSite);
   assert.equal(await slot(),null,'public experiment created a project');
   const enteredAddress=p.url(), priorHistory=await p.evaluate(()=>history.length);
   await shot('01-arrival');
   // Reach a distinct public object through the visible related controls, not a test URL.
   await q('[data-space-home]').press('Enter');await topic('interest:space');
   const spaceAddress=p.url(), afterHistory=await p.evaluate(()=>history.length);
   await p.goBack();
   if(red){
    const measured={build:base.href,enteredAddress,spaceAddress,afterOneBack:p.url(),priorHistory,afterHistory,
     restoredSeason:await pick(p,seasons).isVisible(),fromSite};
    assert.equal(priorHistory,afterHistory);assert.equal(measured.restoredSeason,false);
    await shot('02-history-lost');await save('before-fix',measured);continue;
   }
   assert.equal(afterHistory,priorHistory+1);await topic(seasons);
   assert.equal(p.url(),enteredAddress);assert.deepEqual(await view(),fromSite);
   await p.goForward();await topic('interest:space');assert.equal(p.url(),spaceAddress);
   assert.equal(url().searchParams.has('earth'),false);
   await p.goBack();await topic(seasons);await p.goBack();
   assert.equal(p.url(),siteAddress);await q('#earth [data-earth=motion]').waitFor();
   await p.goForward();await topic(seasons);assert.deepEqual(await view(),fromSite);
   await shot('02-from-site-back-forward');
   // An editable work is created only via the real capture command, and stores an authored value.
   await q('[data-earth-capture]').click();
   await q('[data-guide-text='+lang+']').waitFor();await q('[data-save=saved]').waitFor();
   const marker=await slot();assert(marker);
   const authored=lang==='ru'?'Запись о сравнении длины дня.':'Күн ұзақтығын салыстырған жазба.';
   await q('[data-guide-text='+lang+']').fill(authored);await q('[data-guide-save]').click();
   await q('[data-save=saved]').waitFor();
   const work=p.url();assert(!work.includes(marker));assert(!work.includes(encodeURIComponent(marker)));
   await p.goBack();await topic(seasons);assert.deepEqual(await view(),fromSite);
   await p.goForward();assert.equal(await q('[data-guide-text='+lang+']').inputValue(),authored);
   assert.equal(await slot(),marker);await p.reload();assert.equal(await q('[data-guide-text='+lang+']').inputValue(),authored);
   await q('[data-earth-reopen]').click();await topic('phenomenon:space-earth');
   await q('[data-earth-replay]').waitFor();assert.deepEqual(await view(),fromSite);
   assert.equal(url().searchParams.has('earth'),false);
   const cdp=await ctx.newCDPSession(p);
   const beforeReplayBack=await cdp.send('Page.getNavigationHistory');
   await p.goBack();
   const afterReplayBack=await cdp.send('Page.getNavigationHistory');
   if(!p.url().endsWith('#guide'))await save('replay-back-'+lang,{url:p.url(),work,beforeReplayBack,afterReplayBack});
   assert.equal(await q('[data-guide-text='+lang+']').inputValue(),authored);
   await p.goForward();await q('[data-earth-replay]').waitFor();assert.deepEqual(await view(),fromSite);
   await shot('03-verified-project-replay');
   // Chapter links retain their exact named history entry; related pages do not overwrite it.
   await p.goto(new URL('?lang='+lang+'#atlas/moon',base).href);await topic('interest:space');
   await pick(p,'interest:space').locator('[data-atlas-link="phenomenon:space-earth"]').first().click();await topic('phenomenon:space-earth');
   await p.goBack();await topic('interest:space');assert.equal(url().hash,'#atlas/moon');
   await p.goForward();await topic('phenomenon:space-earth');
   // An unsolicited invalid hint cannot reinterpret whichever work happens to be active.
   await p.goto(new URL('?lang='+lang+'&topic=phantom&topic='+encodeURIComponent(orbit)+'#atlas',base).href);
   await q('.v1-atlas').waitFor();assert.equal(await q('[data-atlas-node]').count(),0);assert.equal(await slot(),marker);
   assert.deepEqual(errors,[]);assert.deepEqual(denied,[]);
   results.push({lang,width,siteAddress,enteredAddress,spaceAddress,fromSite,historyEntriesAdded:1,originalSiteRestored:true,
    namedChapterRestored:true,duplicateInvalidIgnored:true,existingSavedWorkUnchanged:true,explicitCaptureReplayBackForward:true,recordReopened:true});
  }finally{await ctx.close();}
 }}finally{await b.close();}
 if(!red)await save('result',{build:base.href,browser:b.version(),scope:'Chromium Web, Site ↔ specific Atlas launch/selection ↔ authored Guide; not all APP-01 routes',results});
})().catch(e=>{console.error(e);process.exitCode=1;});
