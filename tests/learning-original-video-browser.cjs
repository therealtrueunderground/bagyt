// Production Web: local authored files, real HTMLVideo playback, fake guest identity only.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const openLessonSteps=require('./lesson-steps.cjs');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/edu-original-video');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const cases=[
 {lesson:'stellar-distance',task:'twice-distance',answer:'quarter',id:'original-distance-signal',source:'photometry',
  first:{ru:'Два одинаковых источника.',kk:'Екі бірдей жарық көзі.'},second:{ru:'одинаковый фон',kk:'бірдей фон'}},
 {lesson:'sample-variation',task:'sample-result',answer:'rows',id:'original-sample-means',source:'sampling',
  first:{ru:'В наборе восемь условных строк.',kk:'Жинақта сегіз шартты жол бар.'},second:{ru:'отберём строки',kk:'жолды таңдайық'}},
];
const report={url:web.href,paths:[],fallback:[],old:[],errors:[],external:[]};
let stage='start';
const write=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify({...report,stage},null,2)+'\n');
const goto=(page,lang,id)=>page.goto(new URL('?lang='+lang+'#learn/'+id,web).href);
const active=page=>page.locator('[data-original-video] video');
const local=page=>page.locator('[data-original-video]');
const check=(el,n,type)=>el.getAttribute(type).then(v=>assert.equal(v,n));
const action=(el,width)=>width===390?el.tap():el.press('Enter');
const button=(page,i)=>local(page).locator('[data-original-clip="'+i+'"]');
const play=(page,w)=>action(local(page).locator('[data-original-play]'),w);
const shot=async(page,name,node)=>{
 if(node)await node.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
};
const outline=page=>page.locator('[data-learning-provenance]');
async function revealOutline(page,width){
 const notes=outline(page);await notes.waitFor();
 if(await notes.getAttribute('open')===null)await action(notes.locator(':scope > summary'),width);
 await notes.and(page.locator('details[open]')).waitFor();
}
const localMp4=r=>/\/(?:photometry|sampling)-[A-Za-z0-9_-]+\.mp4$/.test(new URL(r).pathname);
const lessonForm=(page,id)=>page.locator('form[data-learning-point='+JSON.stringify('task:'+id)+']');
const attempts=(page,[lesson,task])=>page.evaluate(([id,t])=>JSON.parse(localStorage.getItem('bagyt.learning.progress.v1')).lessons[id]?.tasks[t],[lesson,task]);
async function pageFor(browser,lang,width){
 const ctx=await browser.newContext({locale:lang,viewport:{width,height:900},hasTouch:width===390,reducedMotion:'reduce',serviceWorkers:'block'});
 ctx.setDefaultTimeout(12000);
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin===web.origin||u.protocol==='data:'||u.protocol==='blob:')return r.continue();
  report.external.push(u.origin);return r.abort();
 });
 const p=openLessonSteps(await ctx.newPage());p.on('pageerror',error=>report.errors.push(error.message));
 return {ctx,p};
}
async function waitMedia(p,time,delta=.02){
 await local(p).locator('[data-original-play]').waitFor();
 await p.waitForFunction(({time,delta})=>{
  const v=document.querySelector('[data-original-video] video');
  return v&&v.videoWidth===960&&v.videoHeight===540&&v.readyState>=2&&!v.seeking&&Math.abs(v.currentTime-time)<=delta;
 },{time,delta});
}
async function cue(p,lang,contains){
 await p.waitForFunction(({lang,contains})=>{
  const v=document.querySelector('[data-original-video] video');
  if(!v)return false;
  const all=Array.from(v.textTracks),show=all.filter(t=>t.mode==='showing');
  return show.length===1&&show[0].language===lang&&Array.from(show[0].activeCues??[]).some(c=>c.text.includes(contains));
 },{lang,contains});
 return active(p).evaluate(v=>Array.from(v.textTracks).filter(t=>t.mode==='showing').map(t=>({
  language:t.language,cues:Array.from(t.activeCues??[]).map(c=>({text:c.text,start:c.startTime,end:c.endTime}))
 })));
}
const seek=(p,sec)=>active(p).evaluate((v,t)=>{v.currentTime=t;},sec);
async function verifyStop(p,stop){
 await local(p).locator('[data-original-finished]').waitFor();
 const status=await active(p).evaluate(v=>({t:v.currentTime,paused:v.paused,ended:v.ended}));
 assert(status.paused&&Math.abs(status.t-stop)<.025,JSON.stringify(status));
 const held=await active(p).evaluate(v=>new Promise(ok=>setTimeout(()=>ok(v.currentTime),210)));
 assert.equal(held,status.t,'Player must stop advancing');
 return status;
}
async function scenario(browser,lang,width,spec){
 const {ctx,p}=await pageFor(browser,lang,width);
 const requests=[];p.on('request',r=>{if(localMp4(r.url()))requests.push(r.url());});
 const marker=lang+'-'+width+'-'+spec.source;
 try{
  stage=marker+' origin and manual open';
  await goto(p,lang,spec.lesson);await local(p).waitFor();await check(local(p),spec.id,'data-original-video');
  assert.equal(await active(p).count(),0);assert.deepEqual(requests,[]);
  const chapters=await local(p).locator('[data-original-clip]').evaluateAll(nodes=>nodes.map(b=>{
   const box=r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width});
   const range=document.createRange();range.selectNodeContents(b.querySelector('time'));
   const time=box(range.getBoundingClientRect());range.selectNodeContents(b.querySelector('span'));
   return {time,lines:Array.from(range.getClientRects(),box),button:box(b.getBoundingClientRect())};
  }));
  assert.equal(chapters.length,2);
  assert(chapters.every(({time,lines,button})=>time.width>0&&lines.length>0&&lines.every(line=>
   line.width>0&&line.left>=button.left&&line.right<=button.right+1&&line.bottom<=button.bottom+1&&
   (line.left>=time.right+4||line.top>=time.bottom))),JSON.stringify(chapters));
  await shot(p,marker+'-chapter-list',local(p).locator('ul').first());
  await revealOutline(p,width);
  const provenance=outline(p).locator('[data-learning-material=original-local]');
  await provenance.waitFor();assert.match(await provenance.innerText(),/BAĞYT/);
  assert(!/USGS|Public Domain/.test(await provenance.innerText()));
  assert.equal(new URL(await provenance.locator('a').getAttribute('href'),web).origin,web.origin);
  const f=lessonForm(p,spec.task);await f.locator('input[value='+spec.answer+']').check();
  await action(f.locator('button[type=submit]'),width);await f.locator('[data-status=correct]').waitFor();
  const before=await attempts(p,[spec.lesson,spec.task]);
  // Second clip: honest chapter seek, its localized caption, and real frame advance.
  stage=marker+' second interval';
  await action(button(p,1),width);await waitMedia(p,20);
  assert(requests.some(r=>r.includes('/'+spec.source+'-')));
  const ccSecond=await cue(p,lang,spec.second[lang]);
  await seek(p,3);await waitMedia(p,20);
  await play(p,width);
  await p.waitForFunction(()=>{const v=document.querySelector('[data-original-video] video');return !v?.paused&&v.currentTime>=20.17;});
  const frame=await active(p).evaluate(v=>new Promise(ok=>v.requestVideoFrameCallback((_t,m)=>ok({mediaTime:m.mediaTime,presentedFrames:m.presentedFrames}))));
  assert(frame.mediaTime>=20&&frame.mediaTime<21&&frame.presentedFrames>0,JSON.stringify(frame));
  await shot(p,marker+'-second-real-caption',active(p));
  await seek(p,39.55);const stopSecond=await verifyStop(p,39.96);
  // First clip upper clamping and same-chapter repeat; also test actual natural end.
  stage=marker+' first interval and repeat';
  await action(button(p,0),width);await waitMedia(p,0);
  const ccFirst=await cue(p,lang,spec.first[lang]);
  await seek(p,23);const clamped=await verifyStop(p,19.96);
  await play(p,width);await p.waitForFunction(()=>{const v=document.querySelector('[data-original-video] video');return !v?.paused&&v.currentTime>=.15&&v.currentTime<2;});
  await seek(p,19.55);const stopFirst=await verifyStop(p,19.96);
  // Selecting the same chapter creates a fresh, paused opening, not a stuck loading state.
  await action(button(p,0),width);await waitMedia(p,0);
  await cue(p,lang,spec.first[lang]);
  await shot(p,marker+'-first-real-caption',active(p));
  stage=marker+' next original task';
  await action(local(p).locator('[data-original-next]'),width);
  await f.evaluate(node=>{if(!node.dataset.learningPoint)throw new Error('Missing original task');});
  await p.waitForFunction(key=>document.activeElement?.getAttribute('data-learning-point')==='task:'+key,spec.task);
  assert.deepEqual(await attempts(p,[spec.lesson,spec.task]),before);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,stage);
  report.paths.push({lesson:spec.lesson,task:spec.task,lang,width,source:spec.source,ccFirst,ccSecond,frame,clamped,stopFirst,stopSecond,
   chapters,chapterLabelsSeparated:true,preservedAnswer:true,manualStart:true,matchingProvenance:true,realNextFocus:true});
  console.log(lang,spec.lesson,'real playback, both bounds, correct captions, original task preserved');
  await write();
 }catch(e){
  await shot(p,marker+'-failure').catch(()=>{});throw e;
 }finally{await ctx.close();}
}
async function fallback(browser,lang,width,spec){
 const {ctx,p}=await pageFor(browser,lang,width);
 try{
  stage=lang+' no media '+spec.lesson;
  await goto(p,lang,spec.lesson);await local(p).waitFor();
  await ctx.setOffline(true);assert(!await p.evaluate(()=>navigator.onLine));
  await action(button(p,0),width);
  await local(p).locator('[data-original-fallback]').waitFor();
  assert.equal(await active(p).count(),0);
  const captions=local(p).locator('[data-original-transcript][open]');await captions.waitFor();
  assert.equal(await captions.locator('li').count(),8);
  assert((await captions.innerText()).includes(spec.first[lang]));
  await captions.locator('img').evaluate(async img=>{await img.decode();if(!img.naturalWidth)throw Error('Local diagram missing');});
  await shot(p,lang+'-'+spec.source+'-offline-fallback',captions);
  await action(local(p).locator('[data-original-next]'),width);
  await p.waitForFunction(key=>document.activeElement?.getAttribute('data-learning-point')==='task:'+key,spec.task);
  report.fallback.push({lesson:spec.lesson,lang,text:true,localDiagram:true,originalTaskFocus:true,networkDisabled:true});
  await write();
 }finally{await ctx.close();}
}
async function oldMedia(browser,lang,width){
 const {ctx,p}=await pageFor(browser,lang,width);
 try{
  stage=lang+' previous USGS and NASA';
  await goto(p,lang,'earth-layers');
  await p.waitForFunction(()=>{const v=document.querySelector('.bagyt-learning__player video');return v&&v.readyState>=2&&v.videoWidth>0;});
  await revealOutline(p,width);
  await outline(p).locator('[data-learning-material=public-domain-local]').waitFor();
  const old=await p.locator('.bagyt-learning__player video').evaluate(v=>({width:v.videoWidth,duration:v.duration}));
  assert(old.width>0&&old.duration>5);
  await goto(p,lang,'moon-phases');
  assert.equal(await p.locator('video,iframe[src*="youtube"]').count(),0);
  await revealOutline(p,width);
  await outline(p).locator('[data-learning-material=official-stream]').waitFor();
  await p.locator('[data-learning-step=video]').click();
  await ctx.setOffline(true);
  const chapters=p.getByRole('list',{name:lang==='ru'?'Фрагменты NASA eClips':'NASA eClips үзінділері'});
  await chapters.locator('button:disabled').first().waitFor();
  assert.equal(await chapters.locator('button:disabled').count(),2);
  assert.equal(await p.locator('video,iframe[src*="youtube"]').count(),0);
  report.old.push({lang,usgsDecoded:old,nasaStartsOnlyByRequest:true,nasaOfflineDisabled:true,nasaExternalPlaybackNotRun:true});
  await write();
 }finally{await ctx.close();}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 report.browser=browser.version();
 try{
  for(const [lang,width] of [['ru',1440],['kk',390]]){
   if(process.env.BAGYT_VIDEO_LOCALE&&process.env.BAGYT_VIDEO_LOCALE!==lang)continue;
   for(const spec of cases){
    if(process.env.BAGYT_VIDEO_ASSET&&process.env.BAGYT_VIDEO_ASSET!==spec.source)continue;
    await scenario(browser,lang,width,spec);await fallback(browser,lang,width,spec);
   }
   if(!process.env.BAGYT_VIDEO_ASSET)await oldMedia(browser,lang,width);
  }
 }finally{await browser.close();}
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 stage='complete';await write();
})().catch(async e=>{console.error(stage,e);await write();process.exitCode=1;});
