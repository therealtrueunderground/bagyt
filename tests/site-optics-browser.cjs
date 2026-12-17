const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const urls=[['before',process.env.BAGYT_SITE_BEFORE],['after',process.env.BAGYT_SITE_ORIGIN]]
 .filter(([,url])=>url).map(([stage,url])=>[stage,new URL(url)]);
assert(urls.length&&urls.every(([,url])=>url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/'));
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/qa-1712-a10/immersive-light-r1/browser');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const outside=[],errors=[],results=[];
const viewports=[['ru',1440,900],['kk',390,844]];
const headless=['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'];

async function run(browser,stage,u,lang,w,h,{motion='reduce',zoom=false,poor=false}={}){
 const compact=w<=390, c=await browser.newContext({locale:lang,viewport:{width:w,height:h},hasTouch:compact,isMobile:compact,
  deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:motion});
 const load=[];
 await c.route('**/*',req=>{
  const url=new URL(req.request().url());
  if(url.origin!==u.origin&&!['data:','blob:'].includes(url.protocol)){outside.push(url.origin);return req.abort();}
  load.push({type:req.request().resourceType(),path:url.pathname});return req.continue();
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8500);
 const q=s=>p.locator(s),to=async s=>compact?await q(s).tap():await q(s).press('Enter');
 const result={stage,lang,w,h,motion,zoom,poor,build:u.href,frames:{}};
 const screen=async (name,stable=false)=>{
  const tail=[stage,lang,w,zoom?'200':motion==='reduce'?'static':'motion',poor?'fallback':'normal',name].join('-');
  await p.evaluate(()=>document.fonts.ready);
  const shot=async suffix=>{
   const bytes=await p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
   await fs.writeFile(path.join(out,tail+suffix+'.png'),bytes);return digest(bytes);
  };
  const hash=await shot('');
  result.frames[name]={file:tail+'.png',sha256:hash};
  if(stable){
   const repeat=await shot('-repeat');result.frames[name].repeatSha256=repeat;result.frames[name].stable=repeat===hash;
  }
 };
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document overflow');
 const geometry=async loc=>{
  const b=await loc.boundingBox();assert(b);
  return {x:b.x,y:b.y,w:b.width,h:b.height};
 };
 const assertFrame=async n=>q('[data-optics-frame="'+n+'"]').waitFor();
 const flux=async()=>Number(await q('[data-optics-flux]').getAttribute('data-optics-flux'));
 const rail=q('[data-optics-range]'),phase='[data-optics-playing=true]';
 const cta='[data-optics-continue] a';
 try{
  if(poor)await p.addInitScript(()=>{
   Object.defineProperty(window,'IntersectionObserver',{value:undefined,configurable:true});
  });
  await p.goto(new URL('?lang='+lang+'&project=guide',u).href);
  if(zoom)await p.addStyleTag({content:'html{font-size:200%}'});
  await q('main h1').waitFor();await fit();
  assert.equal(await q('main h1').count(),1);
  await screen('01-opening',true);
  result.metrics=await p.evaluate(()=>({
   domContentLoadedMs:performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd,
   encodedResourceBytes:performance.getEntriesByType('resource').reduce((sum,r)=>sum+r.encodedBodySize,0),
  }));
  if(stage==='before'){
   assert.equal(await q('[data-site-distance]').getAttribute('data-site-distance'),'9');
   result.hero=await geometry(q('main h1'));return result;
  }
  result.hero=await geometry(q('main h1'));result.slider=await geometry(rail);result.cta=await geometry(q(cta));
  if(!zoom){
   assert(result.slider.y+result.slider.h<=h,'first control is below the fold');
   assert(result.cta.y+44<=h,'lesson entry is below the fold');
   assert.equal(await q(cta+' .site-action-label').evaluate(el=>{
    const r=document.createRange();r.selectNodeContents(el);
    return new Set([...r.getClientRects()].map(b=>Math.round(b.top))).size;
   }),1,'a short lesson label wrapped at the regular text size');
  }
  assert(result.slider.h>=44&&result.cta.h>=44);
  result.readout=await geometry(q('.optics-readout'));
  assert(result.slider.x+result.slider.w<=result.readout.x || result.readout.x+result.readout.w<=result.slider.x ||
   result.slider.y+result.slider.h<=result.readout.y || result.readout.y+result.readout.h<=result.slider.y,
   'measurement overlaps the slider at the tested text size');
  assert.equal((await q('[data-optics-scene]').locator('video,img,canvas').count()),0);
  await assertFrame(0);assert.equal(await flux(),.25);
  assert.equal(await q('[data-optics-scene]').getAttribute('data-optics-playing'),'false');
  assert.equal(load.filter(x=>x.type==='media').length,0);
  if(motion==='reduce')assert.equal(await q('[data-optics-play]').count(),0);
  const detector=Number(await q('[data-optics-detector]').getAttribute('data-optics-detector'));
  const source=Number(await q('[data-optics-source]').getAttribute('data-optics-source'));
  if(compact){
   await rail.tap({position:{x:result.slider.w-2,y:result.slider.h/2}});await assertFrame(20);
  }else await rail.press('End');
  await assertFrame(20);assert.equal(await flux(),.0625);
  assert.equal(Number(await q('[data-optics-detector]').getAttribute('data-optics-detector'))-source,2*(detector-source));
  await rail.press('ArrowLeft');await assertFrame(19);assert(await flux()>.0625);
  await to('[data-optics-reset]');await assertFrame(0);
  assert.equal(await flux(),.25);
  await rail.press('End');await assertFrame(20);await screen('02-far');
  if(zoom||poor) {
   await c.setOffline(true);
   await rail.press('Home');await assertFrame(0);assert.equal(await flux(),.25);
   await rail.press('End');await assertFrame(20);
   await to('.optics-proof summary');assert(await q('.optics-proof').evaluate(e=>e.open));await fit();
   assert.equal(await flux(),.0625);return {...result,manualFallback:true};
  }
  if(motion==='no-preference'){
   await to('[data-optics-reset]');await to('[data-optics-play]');await q(phase).waitFor();
   await p.waitForFunction(()=>Number(document.querySelector('[data-optics-frame]').dataset.opticsFrame)>=3);
   await to('[data-optics-play]');await q(phase).waitFor({state:'hidden'});
   const paused=await rail.inputValue();await p.waitForTimeout(210);assert.equal(await rail.inputValue(),paused);
   assert(Number(paused)>=3&&Number(paused)<20);
   await to('[data-optics-play]');await assertFrame(20);await q(phase).waitFor({state:'hidden'});
   await to('[data-optics-reset]');await to('[data-optics-play]');await q(phase).waitFor();
   await q('footer').scrollIntoViewIfNeeded();await q(phase).waitFor({state:'hidden'});
   const away=await rail.inputValue();await p.waitForTimeout(210);assert.equal(await rail.inputValue(),away);
   return {...result,explicitPauseFrame:Number(paused),heldOutOfView:away,autoEndedAt20:true};
  }
  const other=lang==='ru'?'kk':'ru';
  await to('.languages button[lang='+other+']');await q('html[lang='+other+']').waitFor();await assertFrame(20);
  await to('.languages button[lang='+lang+']');await q('html[lang='+lang+']').waitFor();assert.equal(await flux(),.0625);
  const link=await q(cta).getAttribute('href'), canonical=new URL(link);
  assert.equal(canonical.origin,u.origin);assert.equal(canonical.searchParams.get('lang'),lang);
  assert.equal(canonical.hash,'#learn/stellar-distance');assert.deepEqual([...canonical.searchParams.keys()],['lang']);
  await to(cta);
  await q('[data-lesson=stellar-distance]').waitFor();
  await q('[data-learning-open-studio]').click();
  await p.getByTestId('photometry-workspace').waitFor();
  await q('[data-studio-field=photo-subtract]').check();
  assert.equal(await p.getByTestId('photometry-value-a').getAttribute('data-value'),'0.25');
  assert.equal(await p.getByTestId('photometry-value-b').getAttribute('data-value'),'0.0625');
  assert.equal(await p.getByTestId('photometry-ratio').getAttribute('data-value'),'4');
  await screen('03-real-photometry');
  // An edited light condition is a draft. Use the project's real explicit
  // Save before Back; the product protects an unsaved change from navigation.
  await p.getByTestId('astronomy-save').click();
  await p.getByTestId('astronomy-status').getByText(lang==='ru'?'Проект сохранён.':'Жоба сақталды.',{exact:true}).waitFor();
  // Reverse the actual scene navigation, then return to the Site's exact frame.
  await p.goBack();await q('[data-lesson=stellar-distance]').waitFor();
  await p.goBack();await assertFrame(20);
  await p.waitForFunction(s=>document.activeElement===document.querySelector(s),cta);
  assert.equal(await flux(),.0625);
  return {...result,cameraAndModelLinked:true,lessonAndRealLab:true,sameScience:[.25,.0625,4],sameReturnFrame:true,noAutoplay:true};
 }catch(e){
  await screen('failure').catch(()=>{});
  await fs.writeFile(path.join(out,[stage,lang,w,'failure.json'].join('-')),JSON.stringify({url:p.url(),result,outside,errors},null,2)+'\n');
  throw e;
 }finally{await c.close();}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:headless});try{
  async function save(item){results.push(item);await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),results,outside,errors},null,2)+'\n');
   console.log(item.stage,item.lang,item.w,item.motion,item.zoom?'200%':'100%',item.sameScience??'geometry');}
  for(const [stage,url] of urls)for(const [lang,w,h] of viewports)await save(await run(b,stage,url,lang,w,h));
  const after=urls.find(([s])=>s==='after')?.[1];
  if(after){
   await save(await run(b,'after',after,'ru',1440,900,{motion:'no-preference'}));
   for(const lang of ['ru','kk'])await save(await run(b,'after',after,lang,320,844,{zoom:true,poor:true}));
  }
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
