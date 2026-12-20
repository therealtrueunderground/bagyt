// Compare real, immutable production bundles on loopback with guest data only.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'), path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const urls=[['before',process.env.BAGYT_BEFORE],['after',process.env.BAGYT_URL]].filter(([,value])=>value)
 .map(([stage,value])=>[stage,new URL(value)]);
assert(urls.length>0 && urls.every(([,u])=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/'));
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/qa-1712-a10/visual-workspace-r1/browser');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const profiles=[
 {lang:'ru',width:1440,height:900,touch:false},
 {lang:'kk',width:390,height:844,touch:true},
 {lang:'ru',width:320,height:650,touch:true,textPercent:200},
];
const settings=process.argv.includes('--primary')?profiles.slice(0,2):profiles;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const archiveSha='abd85fa8a10f016f5bb8fdc154d9f72e41ef11197d95953a7fcfa41bc8c7c810';
const round=n=>Math.round(n*10)/10;

async function examineTarget(locator) {
 return locator.evaluate(el=>{
  const box=el.getBoundingClientRect(), lineTops=new Set(), broken=[];
  const text=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{
   acceptNode(n){return n.parentElement.closest('[aria-hidden=true]')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT;}
  });
  while(text.nextNode()){
   const node=text.currentNode;
   for(const match of node.textContent.matchAll(/\p{L}+/gu)){
    const r=document.createRange();
    r.setStart(node,match.index);r.setEnd(node,match.index+match[0].length);
    const pieces=[...r.getClientRects()].filter(v=>v.width>0);
    for(const piece of pieces)lineTops.add(Math.round(piece.y));
    if(new Set(pieces.map(v=>Math.round(v.y))).size>1)broken.push(match[0]);
   }
  }
  const atCenter=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
  return {width:box.width,height:box.height,y:box.y,bottom:box.bottom,lines:lineTops.size,broken,
   visibleHit:!!atCenter&&(el===atCenter||el.contains(atCenter)),focused:document.activeElement===el};
 });
}

async function walk(browser, stage, base, profile) {
 const {lang,width,height,touch,textPercent}=profile;
 const ctx=await browser.newContext({viewport:{width,height},locale:lang==='ru'?'ru-KZ':'kk-KZ',
  hasTouch:touch,isMobile:touch,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
 const foreign=[],errors=[],results={},frames={};
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin===base.origin)return r.continue();
  foreign.push(u.origin);return r.abort();
 });
 const p=await ctx.newPage(),q=s=>p.locator(s);
 const dest=id=>q('nav.v1-nav button[data-section='+id+']');
 const go=hash=>p.goto(new URL('?lang='+lang+hash,base).href);
 p.setDefaultTimeout(8500);
 p.on('pageerror',e=>errors.push(e.message));
 const basename=[stage,lang,width,textPercent||100].join('-');
 async function assertWidth(surface) {
  const geom=await p.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
  assert.equal(geom.w,width,surface+' viewport');
  assert(geom.scroll<=geom.w+1,surface+' overflow '+JSON.stringify(geom));
 }
 async function shot(name,repeat=false) {
  await p.evaluate(()=>document.fonts.ready);
  const tag=basename+'-'+name;
  const frame=()=>p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
  const one=await frame();
  await fs.writeFile(path.join(out,tag+'.png'),one);
  frames[name]={file:tag+'.png',sha256:sha(one)};
  if(repeat){
   const duplicate=await frame();
   await fs.writeFile(path.join(out,tag+'-repeat.png'),duplicate);
   frames[name].repeatSha256=sha(duplicate);
   frames[name].unchangedEqual=one.equals(duplicate);
  }
 }
 async function navigate(id) {
  assert.equal(await dest(id).count(),1,id+' must not have duplicate focus stops');
  if(!await dest(id).isVisible())await q('[data-v1-more]').press('Enter');
  await dest(id).press('Enter');
  await q('.v1-shell[data-section='+id+']').waitFor();
 }
 try {
  if(textPercent)await ctx.addInitScript(n=>document.addEventListener('DOMContentLoaded',()=>{
   document.documentElement.style.fontSize=n+'%';
  },{once:true}),textPercent);
  await go('#home');
  const swap=q('[data-entry-swap]'),handoff=q('[data-create-entry=cover]'),canvas=q('[data-entry-art]');
  const png=locator=>locator.evaluate(c=>c.toDataURL());
  await canvas.waitFor();
  await assertWidth('Home');
  await shot('01-home',true);
  const home={swap:await examineTarget(swap),handoff:await examineTarget(handoff)};
  if(stage==='after'){
   for(const target of [home.swap,home.handoff]) {
    assert(target.width>=44&&target.height>=44,'main action needs a 44px hit area');
    assert.deepEqual(target.broken,[],'whole words in actions');
    if(!textPercent){assert.equal(target.lines,1,'short control wraps at ordinary size');assert(target.visibleHit,'hidden first action');}
   }
  }
  const original=await png(canvas);
  await swap.press('Enter');
  assert.equal(await swap.getAttribute('aria-pressed'),'true');
  const fresh=await png(canvas);
  assert.notEqual(fresh,original,'actual specimen changes');
  assert.equal(await handoff.getAttribute('href'),'#create/cover/swapped');
  await shot('02-home-swap');
  if(!textPercent){
   await handoff.press('Enter');
   await q('[data-cover-swap]').waitFor();
   assert.equal(await png(q('[data-cover-play] [data-print-canvas]')),fresh,'same artwork, not a mock');
   await q('[data-cover-exit]').press('Enter');
   await canvas.waitFor();
  }
  results.home={swapY:round(home.swap.y),handoffLines:home.handoff.lines,
   brokenWords:[...home.swap.broken,...home.handoff.broken],canvasChanged:true,exactHandoff:!textPercent};
  if(!textPercent){
   const older=q('main > details.v1-local:has(.v1-home) > summary');
   await older.press('Enter');
   const earthPreview=q('.v1-earth-entry:visible img');
   await earthPreview.waitFor();
   await earthPreview.evaluate(async el=>{el.scrollIntoView({block:'center'});await el.decode();});
   const apollo=await earthPreview.evaluate(el=>({src:el.currentSrc,clip:getComputedStyle(el).clipPath}));
   const full=new URL(apollo.src,base);assert.equal(full.origin,base.origin);
   assert.equal(sha(await (await ctx.request.get(full.href)).body()),archiveSha);
   await shot('02b-home-earth-original');
   if(stage==='after'){
    assert.equal(apollo.clip,'circle(46% at 49.5% 49.8%)');
    const link=q('[data-home-apollo-original]');
    assert.equal(new URL(await link.getAttribute('href'),base).href,full.href);
   }
   results.home.archiveClip=apollo.clip;
   await older.press('Enter');
   await p.evaluate(()=>window.scrollTo(0,0));
  }

  const more=q('[data-v1-more]'),menu=q('#v1-more-dialog');
  if(touch){
   await more.tap();
   await q('#v1-more-dialog[open]').waitFor();
   await shot('03-mobile-menu',true);
   await assertWidth('Other sections');
   const packed=await q('.v1-nav').getAttribute('data-packed')!==null;
   const targets=async()=>{
    for(const name of ['home','atlas','workshop','projects']){
     if(packed)await dest(name).scrollIntoViewIfNeeded();
     const b=await examineTarget(dest(name));
     assert(b.width>=44&&b.height>=44,'short section target '+name);
     if(stage==='after')assert.deepEqual(b.broken,[],'phone broke label '+name);
    }
   };
   if(packed)await targets();
   assert.equal(await more.getAttribute('aria-expanded'),'true');
   const menuFocus=await menu.evaluate(el=>el.contains(document.activeElement));
   assert(menuFocus,'focus outside modal');
   await p.keyboard.press('Escape');
   await q('#v1-more-dialog:not([open])').waitFor({state:'attached'});
   assert(await menu.isHidden(),'closed navigation dialog must be hidden');
   assert(await more.evaluate(el=>document.activeElement===el),'menu must restore opener');
   if(!packed)await targets();
   results.menu={dismissalRestoredFocus:true,packed,captions:stage==='after'};
  }

  await navigate('atlas');
  const photo=q('[data-atlas-matte=apollo17] img'),filter=q('[data-atlas-filter]:visible'),live=q('[data-atlas-via="phenomenon:space-earth"]');
  await photo.waitFor();await photo.evaluate(el=>el.decode());
  await assertWidth('Atlas');
  await shot('04-atlas',true);
  const archived=await photo.evaluate(e=>({src:e.currentSrc,width:e.naturalWidth,clip:getComputedStyle(e).clipPath,
   matte:getComputedStyle(e.parentElement).backgroundColor}));
  assert.equal(archived.width,540);
  assert.equal(archived.clip,'circle(46% at 49.5% 49.8%)');
  const archive=new URL(archived.src);
  assert.equal(archive.origin,base.origin);
  assert.equal(sha(await (await ctx.request.get(archive.href)).body()),archiveSha,'archive was changed');
  assert.equal(new URL(await q('[data-atlas-original-photo]').getAttribute('href'),base).href,archive.href);
  await filter.fill('bagyt-synthetic-no-topic-8894');
  assert.equal(await q('[data-atlas-open]:visible').count(),0);
  const reset=q('.va-filter button:visible');
  await reset.press('Enter');await photo.waitFor();
  const filterRestored=await filter.evaluate(el=>document.activeElement===el);
  if(stage==='after')assert(filterRestored,'clear loses input focus');
  if(!textPercent){
   await live.press('Enter');
   await q('[data-atlas-node="phenomenon:space-earth"] [data-earth=surface]').waitFor();
   const mode=q('[data-earth-mode=motion]:visible');
   await mode.first().press('Enter');
   await q('[data-earth=motion]:visible').waitFor();
   await assertWidth('Earth model');
   await shot('05-earth-model');
   await p.goBack();await photo.waitFor();
   await p.goForward();await q('[data-atlas-node="phenomenon:space-earth"]').waitFor();
  }
  results.atlas={archiveSha,matte:archived.matte,filterRestored,interactiveEarth:!textPercent,history:!textPercent};

  if(stage==='after'&&!touch)assert(await dest('studio').isVisible(),'wide Studio destination should be visible');
  await navigate('studio');
  const hub=q('.studio-hub');
  await hub.waitFor();
  await assertWidth('Studio directory');
  await shot('06-studio',true);
  const empty=q('[data-hub-action=engineering-empty]'),sample=q('[data-hub-action=engineering-sample]');
  const hubActions=[await examineTarget(empty),await examineTarget(sample)];
  if(stage==='after')for(const a of hubActions){assert(a.height>=44);assert.deepEqual(a.broken,[]);}
  const manifest=q('[data-hub-manifest=spatial]');
  await manifest.locator(':scope > summary').press('Enter');
  await manifest.locator('[data-hub-compatible=true]').waitFor();
  await manifest.locator(':scope > summary').press('Enter');
  if(!textPercent){
   await sample.press('Enter');
   await q('[data-sp-studio]').waitFor();
   const lanes=q('[data-sp-object=conveyor]');
   await lanes.first().waitFor({state:'attached'});
   assert((await lanes.count())>=2,'actual sample with conveyor bodies is missing');
   await assertWidth('Engineering sample');
   await p.evaluate(()=>window.scrollTo(0,0));
   await shot('07-actual-conveyor');
   results.studio={directoryAndManifest:true,actualConveyors:await lanes.count()};
  } else results.studio={directoryAndManifest:true};
  assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);
  return {stage,base:base.href,lang,width,height,textPercent:textPercent||100,...results,frames};
 }catch(error){await shot('failure').catch(()=>{});throw error;}
 finally{await ctx.close();}
}

(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const outFile=path.join(out,'result.json'),scenarios=[];
 try{
  for(const [stage,base] of urls)for(const profile of settings){
   const proof=await walk(browser,stage,base,profile);
   scenarios.push(proof);
   await fs.writeFile(outFile,JSON.stringify({browser:browser.version(),profile:'Chromium Web, reduced motion, no external traffic',scenarios},null,2)+'\n');
   console.log(proof.stage,proof.lang,proof.width,proof.textPercent,'passed');
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
