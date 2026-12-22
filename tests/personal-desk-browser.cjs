// Real paired Web views. Writes occur only inside owned Chromium profiles.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const pages=['settings','path','community','floating-guide'];
const base=[['before',process.env.BAGYT_PERSONAL_BEFORE],['after',process.env.BAGYT_URL]]
 .filter(([,href])=>href).map(([stage,href])=>[stage,new URL(href)]);
assert(base.some(([stage])=>stage==='after')&&base.every(([,u])=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/'));
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/private-personal-desk');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const scenarios=[['ru',1440,900,100,'none'],['kk',390,844,100,'none'],['ru',320,700,200,'active'],['kk',320,700,200,'none']];
const result={profiles:[],outside:[],errors:[]};
const legacy='{"v":1,"pins":[],"note":"Учебный пример: личная заметка. Оқу мысалы."}';
const key='bagyt-private-path-v1';
const privateText='47 см: край тени сместился. Тек осы профильдегі жазба.';
const view=(u,lang,hash,topic)=>{const next=new URL(u);next.searchParams.set('lang',lang);if(topic)next.searchParams.set('topic',topic);next.hash=hash;return next.href};
const hitInViewport=(el)=>{
 const r=el.getBoundingClientRect(),x=(Math.max(r.left,1)+Math.min(r.right,innerWidth-1))/2,y=(Math.max(r.top,1)+Math.min(r.bottom,innerHeight-1))/2;
 return {w:r.width,h:r.height,x:r.x,y:r.y,inViewport:r.top>=0&&r.bottom<=innerHeight,
  chosen:el.contains(document.elementFromPoint(x,y)),focus:getComputedStyle(el).outlineStyle};
};
async function run(stage,u,[lang,w,h,text,forcedColors]){
 const want=stage==='after',mobile=w<500;
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-personal-desk-'));
 const opts={viewport:{width:w,height:h},locale:lang,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,
  reducedMotion:'reduce',forcedColors,serviceWorkers:'block',args:['--disable-dev-shm-usage']};
 const row={stage,base:u.href,lang,w,h,text,forcedColors,shots:{},measurements:{}};
 let ctx;
 async function open(){
  ctx=await chromium.launchPersistentContext(temp,opts);
  await ctx.route('**/*',r=>{
   const url=new URL(r.request().url());if(url.origin===u.origin||['blob:','data:'].includes(url.protocol))return r.continue();
   result.outside.push(url.origin);return r.abort();
  });
  if(text===200)await ctx.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
   document.documentElement.style.fontSize='200%';
  },{once:true}));
  const p=openHidden(ctx.pages()[0]);p.setDefaultTimeout(8500);p.on('pageerror',e=>result.errors.push(e.message));result.browser??=await p.evaluate(()=>navigator.userAgent);
  return p;
 }
 try{
  let p=await open();
  const go=(fragment,locale=lang,topic)=>p.goto(view(u,locale,fragment,topic));
  const q=s=>p.locator(s),store=()=>p.evaluate(k=>localStorage.getItem(k),key);
  const activate=async el=>{if(mobile&&forcedColors!=='active')await el.tap();else await el.press('Enter')};
  const fit=()=>p.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth,font:getComputedStyle(document.documentElement).fontSize}));
  const focus=async el=>{await p.waitForFunction(node=>document.activeElement===node,await el.elementHandle());return el.evaluate(hitInViewport)};
  async function capture(id){
   await p.evaluate(()=>document.fonts.ready);
   const name=[stage,lang,w,text,forcedColors,id].join('-')+'.png',bytes=await p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
   await fs.writeFile(path.join(out,name),bytes);row.shots[id]={name,sha256:createHash('sha256').update(bytes).digest('hex')};
  }
  for(const page of pages){
   await go(page==='floating-guide'?'studio':page);
   await q('main h1').waitFor();
   if(page==='path')await q('[data-v1-path] #v1-path-note').waitFor();
   if(page==='community'){
    // The hidden first canvas is reserved for WebGL; the actual catalogue preview is the labelled 2D canvas.
    const preview=q('.bc-grid [data-layout-nodes] canvas[role=img]').first();
    await preview.waitFor();
    await p.waitForFunction(node=>{
     const pixels=node.getContext('2d').getImageData(0,0,node.width,node.height).data;
     for(let i=3;i<pixels.length;i+=4)if(pixels[i]>0)return true;
     return false;
    },await preview.elementHandle());
   }
   if(page==='floating-guide'){
    await activate(p.getByTestId('guide-toggle'));
    await p.getByTestId('guide-local-only').waitFor();
   }
   if(page==='settings')await q('[data-offline-readiness=not-ready]').waitFor();
   assert.equal(await q('html').getAttribute('lang'),lang);
   row.measurements[page]=await fit();
   await capture(page);
   if(page==='floating-guide'){
    await p.keyboard.press('Escape');await p.getByTestId('guide-panel').waitFor({state:'hidden'});
   }
   if(want){assert.equal(row.measurements[page].width,w);assert(row.measurements[page].document<=w+1,JSON.stringify(row.measurements[page]));}
  }
  if(!want){result.profiles.push(row);return;}
  await go('path');
  const note=q('#v1-path-note'),reflection=q('[data-path-entry-text]'),newRecord=q('[data-path-jump=reflection]'),myNote=q('[data-path-jump=note]');
  for(const el of [newRecord,myNote]){
   const geometry=await el.evaluate(hitInViewport);
   assert(geometry.w>=44&&geometry.h>=44&&geometry.chosen&&geometry.inViewport,JSON.stringify(geometry));
  }
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,legacy]);
  await p.reload();await newRecord.waitFor();
  await activate(newRecord);let measured=await focus(reflection);
  assert(measured.chosen,JSON.stringify(measured));assert.equal(await store(),legacy);
  await reflection.fill('  ');assert(await q('[data-path-entry-save]').isDisabled());
  await reflection.fill(privateText);
  // Choosing another focus shortcut must not erase or save the active draft.
  await activate(myNote);
  measured=await focus(note);assert(measured.chosen,JSON.stringify(measured));
  assert.equal(await note.inputValue(),JSON.parse(legacy).note);
  assert.equal(await reflection.inputValue(),privateText);assert.equal(await store(),legacy);
  await activate(newRecord);await focus(reflection);
  await q('[data-path-entry-kind]').selectOption('result');
  await activate(q('[data-path-entry-save]'));
  await q('[data-path-entry=result]').getByText(privateText,{exact:true}).waitFor();
  const confirmed=await store();assert.equal(JSON.parse(confirmed).journal[0].text,privateText);
  await capture('saved-record');
  await go('settings');const language=q('.settings-controls select');
  const advanced=q('.settings-controls input[value=studio]');
  await language.waitFor();
  assert.equal(await language.inputValue(),lang);
  await advanced.press('Space');assert(await advanced.isChecked());
  await p.waitForFunction(()=>localStorage.getItem('bagyt-help-mode')==='studio');
  assert.equal(await store(),confirmed);
  const disclosure=q('.offline-scope summary');
  await activate(disclosure);assert.equal(await q('.offline-scope[open]').count(),1);
  assert.equal(await q('[data-offline-readiness=ready]').count(),0);
  await activate(disclosure);assert.equal(await q('.offline-scope[open]').count(),0);
  await activate(q('[data-settings-projects]'));
  await q('main #my-projects').waitFor();
  assert.equal(await store(),confirmed);
  await go('settings');await q('.settings-controls select').waitFor();
  const switched=lang==='ru'?'kk':'ru';
  // Browser history queues hashchange. Choose another locale while the old
  // view is still on screen, to make this short race repeatable.
  await q('.settings-controls select').evaluate((select,next)=>{
   location.hash='#projects';select.value=next;
   select.dispatchEvent(new Event('change',{bubbles:true}));
  },switched);
  await q('main #my-projects').waitFor();
  await p.waitForFunction(value=>document.documentElement.lang===value,switched);
  assert.equal(await store(),confirmed);
  await go('community');
  const search=q('#bc-catalog-search'),check=q('[data-community-check-project]');
  await search.waitFor();await q('.bc-grid [data-package-id]').first().waitFor();
  await q('[data-community-project-dependencies=idle]').waitFor({state:'hidden'});
  assert.equal(await q('.bc-grid [data-package-id]').count(),3);
  assert((await search.evaluate(hitInViewport)).h>=44);
  await search.fill('fixture-no-such-kit-1696');
  assert.equal(await q('.bc-grid [data-package-id]').count(),0);
  await activate(q('[data-community-reset]'));await focus(search);
  assert.equal(await search.inputValue(),'');
  assert.equal(await q('.bc-grid [data-package-id]').count(),3);
  const liveCheck=q('[data-community-check-status]'),report=q('#bc-project-versions');
  const channel=await liveCheck.elementHandle();assert(channel);
  await activate(check);
  const empty=q('[data-community-project-empty]');
  await empty.waitFor();
  const checkedHeading=await focus(report),checkedText=await empty.evaluate(hitInViewport);
  assert(checkedHeading.inViewport&&checkedHeading.chosen&&checkedText.inViewport&&checkedText.chosen,
    JSON.stringify({heading:checkedHeading,message:checkedText}));
  assert.equal(await liveCheck.evaluate((item,previous)=>item===previous,channel),true);
  assert.equal(await liveCheck.innerText(),await empty.innerText());
  assert.equal(await store(),confirmed);
  await capture('community-read-only-result');
  const kit=p.getByTestId('community-details-bagyt.conveyor');
  await activate(kit);await p.getByTestId('community-details').waitFor();
  const frame=p.getByTestId('community-frame');
  await frame.press('End');assert.equal(await frame.inputValue(),await frame.getAttribute('max'));
  await activate(p.getByTestId('community-back'));await focus(kit);
  await go('studio');
  const guideToggle=p.getByTestId('guide-toggle'),panel=p.getByTestId('guide-panel'),input=p.getByTestId('guide-input');
  await activate(guideToggle);await p.getByTestId('guide-local-only').waitFor();
  const writeGuide=p.getByTestId('guide-write');
  const writer=await writeGuide.evaluate(hitInViewport);
  row.measurements.guideWrite=writer;
  assert(writer.h>=44&&writer.chosen&&writer.inViewport,JSON.stringify(writer));
  const fragments=await panel.locator('.bg-guide__prompts button').evaluateAll(buttons=>buttons.flatMap(button=>{
   const divided=[],walk=document.createTreeWalker(button,NodeFilter.SHOW_TEXT);
   while(walk.nextNode()){
    const node=walk.currentNode;
    for(const m of node.textContent.matchAll(/\p{L}[\p{L}\p{M}]*/gu)){
     const r=document.createRange();r.setStart(node,m.index);r.setEnd(node,m.index+m[0].length);
     if(new Set([...r.getClientRects()].map(rect=>Math.round(rect.top))).size>1)divided.push(m[0]);
    }
   }
   return divided;
  }));
  row.measurements.guideBrokenWords=fragments;
  assert.deepEqual(fragments,[]);
  await activate(writeGuide);const question=await focus(input);
  assert(question.chosen,JSON.stringify(question));
  const neutral='fixture-unrecognized-school-tool-n-1696';
  await input.fill(neutral);await activate(p.getByTestId('guide-send'));
  const reply=p.getByTestId('guide-reply');
  await reply.waitFor();
  assert.equal(await reply.getAttribute('data-guide-unverified'),'true');
  assert.equal(await input.inputValue(),'');
  await p.keyboard.press('Escape');await panel.waitFor({state:'hidden'});await focus(guideToggle);
  assert.equal(await store(),confirmed);
  const alternate=lang==='ru'?'kk':'ru';
  await ctx.close();ctx=undefined;
  p=await open();
  await go('settings',alternate);
  // Use fresh locators owned by the new browser process, not the closed page.
  const restoredAdvanced=q('.settings-controls input[value=studio]');
  await restoredAdvanced.waitFor();
  assert(await restoredAdvanced.isChecked());assert.equal(await q('.settings-controls select').inputValue(),alternate);
  await go('path',alternate);await q('[data-path-entry=result]').getByText(privateText,{exact:true}).waitFor();
  assert.equal(await store(),confirmed);assert.equal(await q('#v1-path-note').inputValue(),JSON.parse(legacy).note);
  await go('family',alternate);await q('[data-family-viewer]').waitFor();
  assert.equal(await p.getByText(privateText,{exact:true}).count(),0);
  assert.equal(await store(),confirmed);
  row.exercise={focusBothFields:true,noWriteOnVisitOrSelection:true,negativeBlankAndUnconfirmedDraft:true,storedOnce:true,
   settingsNoNotebookChanges:true,browserUnpreparedClearlyShown:true,disclosureAndRealProjectShelf:true,
   independentChromiumReopensSameSettingsAndNote:true,noPrivateTextOnFamily:true,
   communitySearchResetAndFocus:true,readOnlyDependencyEmptyNotFabricated:true,resultActuallyVisibleWithStableLiveStatus:true,
   conveyorTimelineAndReturnedFocus:true,guideWriteFocusAndUnknownHelpGuard:true};
  result.profiles.push(row);
 }finally{if(ctx)await ctx.close();await fs.rm(temp,{force:true,recursive:true});}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 try{
  for(const [stage,u] of base)for(const scenario of scenarios){
   await run(stage,u,scenario);console.log(stage,...scenario);
  }
  assert.deepEqual(result.errors,[]);assert.deepEqual(result.outside,[]);
 }finally{await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');}
})().catch(e=>{console.error(e);process.exitCode=1;});
