// End-to-end on BAĞYT's actual local Web and Site. Synthetic profiles only.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4252');
const site=new URL(process.env.BAGYT_SITE||'http://127.0.0.1:4253');
assert.ok([web,site].every(u=>['127.0.0.1','localhost','[::1]'].includes(u.hostname)));
const out=process.env.BAGYT_EVIDENCE||'.cache/coherent-journey';
fs.mkdirSync(out,{recursive:true});
const cases=[{lang:'ru',width:1366,height:768},{lang:'kk',width:360,height:740},{lang:'ru',width:320,height:650}];
async function test(browser,{lang,width,height}){
 const touch=width<500;
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1,acceptDownloads:true});
 const page=openHidden(await ctx.newPage()), err=[],external=[];
 page.on('pageerror',e=>err.push(e.message));ctx.on('request',r=>{
  const u=new URL(r.url()); if(/^https?:$/.test(u.protocol)&& ![web.origin,site.origin].includes(u.origin))external.push(u.hostname);
 });
 page.setDefaultTimeout(13000);
 const at=(hash)=>new URL('?lang='+lang+hash,web).href;
 const q=x=>page.locator(x);
 const click=async s=>touch?q(s).tap():q(s).click();
 const shot=async id=>{
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow: '+id);
  await page.screenshot({path:path.join(out,lang+'-'+width+'-'+id+'.png'),animations:'disabled'});
 };
 const coverTitle=()=>q('[data-cover-play] [data-cover-title]').inputValue();
 const canvas=()=>q('[data-cover-play] canvas').evaluate(c=>c.toDataURL('image/png'));
 const ensureCover=async(title,pixels)=>{await q('[data-cover-play]').waitFor();assert.equal(await coverTitle(),title);assert.equal(await canvas(),pixels);};
 const card='[data-create-entry=cover]';
 const goBackCover=async(title,pixels)=>{await click('[data-return-cover]');await ensureCover(title,pixels);};
 const atHome=async()=>{await q(card).waitFor();assert.equal(await q('[data-return-cover]').count(),0);};
 const isClear=async locator=>locator.evaluate(el=>{
   const r=el.getBoundingClientRect(), pad=3;
   const hit=document.elementFromPoint(Math.max(0,Math.min(innerWidth-1,r.right-pad)),Math.max(0,Math.min(innerHeight-1,r.bottom-pad)));
   return el.contains(hit);
 });
 try{
  await page.goto(new URL('?lang='+lang,site).href);
  if(await q('.menu-toggle').isVisible())await q('.menu-toggle').click();
  await q('.header a[href$="#home"]:visible').click();
  await atHome();assert.equal(new URL(page.url()).hash,'#home');
  assert.equal(await page.evaluate(()=>localStorage.getItem('bagyt-private-path-v1')),null);
  await shot('01-home-from-site');
  await click('[data-entry-other] summary');
  assert.equal(new URL(page.url()).hash,'#home','declining is not an automatic route');
  await click('[data-entry-other] button:nth-of-type(1)');
  await q('[data-atlas-catalog=interest][aria-selected=true]').waitFor();
  await page.goBack();await atHome();
  await click('[data-entry-other] summary');
  await click('[data-entry-other] button:nth-of-type(2)');
  await q('[data-atlas-catalog=profession][aria-selected=true]').waitFor();
  await click('[data-atlas-open="profession:print-art"]');
  await q('[data-atlas-node="profession:print-art"] [data-atlas-cover]').waitFor();
  await shot('02-profession-to-action');
  await click('[data-atlas-node="profession:print-art"] [data-atlas-cover]');
  await q('[data-cover-play]').waitFor();
  const tile='[data-print-cell="5"]';
  if(touch){
    await q('#compact-guide-target [data-testid=guide-toggle]').waitFor();
    assert.equal(await q('.bg-floating-guide > .bg-floating-guide__trigger').count(),0);
  }
  await click(tile);
  const title=lang==='ru'?'Тихий узор':'Тыныш өрнек';
  await q('[data-cover-title]').fill(title);
  const painted=await canvas();
  await click('[data-cover-geometry] summary');
  await click('[data-cover-mirror]');
  assert.notEqual(await canvas(),painted);
  await click('[data-cover-undo]');
  assert.equal(await canvas(),painted);
  await click('[data-cover-detour=lesson]');
  await q('[data-lesson=station-scale]').waitFor();
  assert.equal(await q('[data-cover-play]').isVisible(),false);
  await goBackCover(title,painted);
  await q('[data-print-cell="0"]:focus').waitFor();
  await click('[data-cover-color] summary');
  await click('[data-cover-detour=contrast]');
  await q('[data-atlas-node="concept:print-contrast"]').waitFor();
  await shot('03-atlas-with-return');
  await goBackCover(title,painted);
  await click('[data-cover-design] summary');
  await click('[data-cover-detour=design]');
  await q('[data-atlas-node="profession:print-art"] [data-atlas-cover]').waitFor();
  await click('[data-atlas-node="profession:print-art"] [data-atlas-cover]');
  await ensureCover(title,painted);
  await click('[data-cover-outside] summary');
  assert.match(await q('[data-cover-library]').getAttribute('href'),/^https:\/\/atyraulib.kz\//);
  assert.equal(await q('[data-cover-library]').getAttribute('rel'),'noreferrer noopener');
  await shot('04-paper-and-library');
  await click('[data-cover-detour=path]');
  const note=q('#v1-path-note');
  await note.waitFor();assert.equal(await note.inputValue(),'');
  assert.equal(await page.evaluate(()=>localStorage.getItem('bagyt-private-path-v1')),null,'no automatic personal data');
  await note.scrollIntoViewIfNeeded();
  assert(await isClear(note),'Guide does not cover the note');
  const question=lang==='ru'?'Какая фигура выделится на маленькой обложке?':'Шағын мұқабада қай пішін көзге түседі?';
  await note.fill(question);
  await click('[data-path-save]');
  assert.equal(await note.inputValue(),question);
  await shot('05-my-private-question');
  await goBackCover(title,painted);
  if(width===360){
    await page.waitForFunction(()=>!!navigator.serviceWorker?.controller,{},{timeout:20000});
    await ctx.setOffline(true);
    await click('[data-cover-color] summary');
    // The details open state remains unchanged through a detour; opening is explicit.
    if(!await q('[data-cover-detour=contrast]').isVisible())await click('[data-cover-color] summary');
    await click('[data-cover-detour=contrast]');
    await q('[data-atlas-node="concept:print-contrast"]').waitFor();await goBackCover(title,painted);
    const [download]=await Promise.all([page.waitForEvent('download'),click('[data-print-png]')]);
    assert.ok(await download.path());
    await ctx.setOffline(false);
  }
  await click('[data-cover-exit]');await atHome();
  await page.goto(at('#workshop'));
  await q('[data-workshop-cover]').waitFor();
  await click('[data-workshop-cover]');
  await q('[data-cover-play]').waitFor();assert.notEqual(await coverTitle(),title,'exit was an actual discard');
  await page.goto(at('#projects'));
  await q('[data-projects-try-cover]').waitFor();
  await q('.vp-empty').first().waitFor();
  assert.equal(await q('[data-project-slot]').count(),0,'an unsaved cover never appears as a project');
  await q('.vp-import-tools summary').first().click();
  await q('[data-shelf-import]').first().waitFor();
  await page.goto(at('#atlas/charyn'));
  await click('[data-charyn-source=decree]');
  await click('[data-charyn-question=park]');
  await click('[data-charyn-guide]');
  await q('[data-v1-pin-project]').waitFor();
  if(await q('[data-v1-pin-project]').getAttribute('aria-pressed')!=='true')await click('[data-v1-pin-project]');
  await q('[data-v1-pin-project][aria-pressed=true]').waitFor();
  await page.goto(at('#path'));
  assert.equal(await note.inputValue(),question,'saved local note persists');
  await click('[data-v1-path-project]');
  await q('[data-charyn-reopen]').waitFor();
  await shot('06-reopened-real-project');
  await page.goto(at('#atlas/moon'));await click('[data-moon-phase=full]');
  assert.equal(Number(await q('[data-moon-light]').getAttribute('data-moon-light')),1);
  assert.deepEqual(err,[]);assert.deepEqual(external,[]);
  return {lang,width,height,siteEntry:true,decline:true,atlasProfession:true,coverPreserved:true,lessons:true,privateNote:true,mobileGuide:touch,offline:width===360,projectRoundtrip:true,moon:true,external,errors:err};
 } finally {await ctx.close();}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
 try{
  const results=[];for(const c of cases){const r=await test(b,c);results.push(r);console.log(c.lang,c.width,'PASS');}
  fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({browser:b.version(),results},null,2)+'\n');
 } finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
