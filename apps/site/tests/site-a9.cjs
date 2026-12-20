const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const before=new URL(process.env.BAGYT_SITE_BEFORE||'http://127.0.0.1:4181/');
const after=new URL(process.env.BAGYT_SITE_ORIGIN||'http://127.0.0.1:46443/');
const evidence=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a9/site';
for(const u of [before,after])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1');
const nasa='abd85fa8a10f016f5bb8fdc154d9f72e41ef11197d95953a7fcfa41bc8c7c810';
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const variants={
 'instrument-first':'.site-hero .introduction{grid-template-columns:minmax(0,1.18fr) minmax(0,.82fr);}.site-hero .site-demo{grid-column:1;grid-row:1}.site-hero .editorial-intro{grid-column:2;grid-row:1}.site-hero{background:#e3ebe7}.editorial-intro h1{font-size:clamp(2.4rem,4.4vw,4.5rem)!important}@media(max-width:820px){.site-hero .introduction{grid-template-columns:1fr}.site-hero .site-demo,.site-hero .editorial-intro{grid-column:auto;grid-row:auto}.site-hero .site-demo{order:-1}}',
 'route-first':'.editorial-path{position:relative;background:#ecf0e7;border:1px solid #b8c9be;padding:clamp(.85rem,3vw,2.1rem);margin-block:1rem;}.editorial-path h2{font-size:clamp(2rem,4.7vw,4.2rem)}.site-hero .introduction{padding-block:1.05rem}.site-hero .introduction h1{font-size:clamp(1.7rem,3.1vw,3rem)!important}.site-hero .site-demo{border-top:1px solid #b8c9be}',
};
;(async()=>{
 await fs.mkdir(evidence,{recursive:true});
 const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const frames=[],results=[];
 const context=async(base,lang,width,height)=>{
   const ctx=await b.newContext({viewport:{width,height},locale:lang==='kk'?'kk-KZ':'ru-RU',reducedMotion:'reduce',serviceWorkers:'block'});
   const page=await ctx.newPage(),foreign=[],errors=[];
   await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin)return r.continue();foreign.push(u.origin);return r.abort()});
   page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(11500);
   const enter=()=>page.goto(new URL('?lang='+lang+'&project=guide',base).href);
   return {ctx,page,foreign,errors,enter};
 };
 const dims=page=>page.evaluate(()=>{
   const rect=(s)=>document.querySelector(s).getBoundingClientRect();
   return {window:innerWidth,body:document.documentElement.scrollWidth,
      titleTop:Math.round(rect('#mission').top),rangeTop:Math.round(rect('[data-site-speed]').top),
      modelBottom:Math.round(rect('[data-site-demo]').bottom),firstListTop:Math.round(rect('.site-product-path').top)};
 });
 const shot=(p,name)=>p.screenshot({path:path.join(evidence,name+'.png'),animations:'disabled'});
 try {
  for(const lang of ['ru','kk'])for(const width of [320,390,1440]){
   const height=width>400?900:844, key=lang+'-'+width;
   for(const [stage,base] of [['a8',before],['a9',after]]){
    const c=await context(base,lang,width,height); const {page:p}=c;const q=s=>p.locator(s);
    try {
     await c.enter();await q('[data-site-speed]').waitFor();await p.evaluate(()=>document.fonts.ready);
     const fit=await dims(p);assert(fit.body<=width,key+' horizontal overflow');
     const first=await shot(p,stage+'-'+key+'-first-fold');const repeat=await shot(p,stage+'-'+key+'-first-fold-repeat');
     frames.push({stage,lang,width,...fit,stableBeforeDiff:hash(first)===hash(repeat)});
     if(stage==='a8')continue;
     assert(fit.rangeTop<Math.min(height*.70,595),'no first actionable model at '+key+': '+fit.rangeTop);
     const value=q('[data-site-distance]');
     assert.equal(await value.getAttribute('data-site-distance'),'9');
     await q('[data-site-speed]').press('Home');assert.equal(await value.getAttribute('data-site-distance'),'3');
     await q('[data-site-record]').press('Enter');
     assert.equal(await q('[data-site-comparison]').getAttribute('data-site-comparison'),'0');
     await q('[data-site-speed]').press('End');assert.equal(await value.getAttribute('data-site-distance'),'18');
     assert.equal(await q('[data-site-comparison]').getAttribute('data-site-comparison'),'15');
     await q('[data-site-speed]').press('Home');await q('[data-site-speed]').press('ArrowRight');
     await q('[data-site-record]').press('Enter');
     await q('[data-site-speed]').press('Home');
     assert.equal(await q('[data-site-comparison]').getAttribute('data-site-comparison'),'-3');
     await q('[data-site-demo]').scrollIntoViewIfNeeded();await shot(p,'a9-'+key+'-measured-delta');
     assert((await dims(p)).body<=width);
     await q('[data-site-clear]').press('Enter');
     assert.equal(await q('[data-site-comparison]').getAttribute('data-site-comparison'),'none');
     assert.equal(await value.getAttribute('data-site-distance'),'3','Clearing comparison changed working parameter');
     await q('[data-site-story=earth]').click();await q('#earth:focus').waitFor();
     await q('[data-earth-view=photo]').press('Enter');
     const photo=q('#earth-view .earth-archive img');
     await photo.evaluate(img=>img.decode());
     assert.equal(await photo.evaluate(img=>img.naturalWidth),540);
     const asset=new URL(await q('[data-earth-original]').getAttribute('href'),after);
     assert.equal(asset.origin,after.origin);
     const res=await c.ctx.request.get(asset.href);assert.equal(hash(await res.body()),nasa);
     assert((await photo.evaluate(img=>getComputedStyle(img).clipPath)).startsWith('circle('));
     await q('.earth-study').scrollIntoViewIfNeeded();await shot(p,'a9-'+key+'-archive');
     await q('[data-earth-view=model]').press('Enter');
     await q('#earth-view [data-earth=motion][data-compact]').waitFor();
     await c.enter();
     const dst=q('.introduction .entry a.action');
     assert((await dst.getAttribute('href')).includes('/app/'));
     await dst.press('Enter');await q('[data-lesson=conveyor-motion]').waitFor();
     assert.equal(new URL(p.url()).searchParams.get('lang'),lang);
     assert.deepEqual(c.foreign,[]);assert.deepEqual(c.errors,[]);
     results.push({lang,width,from9to3to18:true,delta15:true,negativeDelta:true,resetKeepsSpeed:true,originalNasaUnchanged:true,returnedToWorkingModel:true,continuedLesson:true});
    }finally{await c.ctx.close()}
   }
  }
  const concepts=[{name:'editorial-first',design:'production A9 candidate; visible value and working gesture, then route'}];
  for(const [name,style] of Object.entries(variants)){
   const measure=[];
   for(const width of [390,1440]){
    const c=await context(after,'ru',width,900);const p=c.page;
    try{
     await c.enter();await p.locator('[data-site-demo]').waitFor();
     if(name==='route-first')await p.evaluate(()=>{
      const path=document.querySelector('.editorial-path'),hero=document.querySelector('.site-hero');
      hero.before(path);
     });
     await p.addStyleTag({content:style});await p.evaluate(()=>document.fonts.ready);
     measure.push(await dims(p));await shot(p,'concept-'+name+'-'+width);
    }finally{await c.ctx.close()}
   }
   concepts.push({name,design:'temporary study using the working page, not a shipped route or a final build',measure});
  }
  await fs.writeFile(path.join(evidence,'result.json'),JSON.stringify({browser:b.version(),before:before.href,after:after.href,results,frames,concepts},null,2)+'\n');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
