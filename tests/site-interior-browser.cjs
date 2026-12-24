// Paired shots of the real public pages, then real local actions, no release claims.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const stages=[['now',process.env.BAGYT_SITE]]
 .filter(([,u])=>u).map(([stage,u])=>[stage,new URL(u)]);
assert(stages.length&&stages.every(([,u])=>u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/'));
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/site-interior');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const sections={
 'how-it-works':['learning-route'],features:['topics'],apps:['platforms','workspaces'],
 parents:['conversation-options','family-privacy'],support:['support-answers'],
 about:['about-notes'],legal:['legal-notes'],downloads:['platform-choice','all-devices'],
};
const configs=[['ru',1440,900,100],['kk',390,844,100],['ru',320,700,200],['kk',320,700,200]];
const profiles=[],errors=[],outside=[];
const rect=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height};};
async function run(b,stage,base,[lang,w,h,text]){
 const c=await b.newContext({viewport:{width:w,height:h},locale:lang,deviceScaleFactor:1,isMobile:w<500,hasTouch:w<500,
  reducedMotion:'reduce',serviceWorkers:'block'});
 await c.route('**/*',r=>{
  const u=new URL(r.request().url());if(u.origin===base.origin||['blob:','data:'].includes(u.protocol))return r.continue();
  outside.push(u.origin);return r.abort();
 });
 const p=await c.newPage(),q=s=>p.locator(s),press=async s=>q(s).press('Enter');
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 if(text===200)await c.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
  document.documentElement.style.fontSize='200%';
 },{once:true}));
 const routes=[];
 async function fit(){
  const result=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.equal(result[0],w,'mobile viewport widened: '+result+' '+p.url());assert(result[1]<=w+1,'overflow: '+result+' '+p.url());
 }
 async function waitFocus(id){
  await p.waitForFunction(id=>{
   const item=document.getElementById(id);
   return item&&item.contains(document.activeElement);
  },id);
 }
 try{
  for(const [page,jumps] of Object.entries(sections)){
   const u=new URL(page+'/?lang='+lang,base);
   await p.goto(u.href);await q('main [data-page='+page+'] h1').waitFor();await fit();
   assert.equal(await q('html').getAttribute('lang'),lang);
   assert.equal(await q('main h1').count(),1);
   const title=await q('main h1').innerText(),measure=await q('.page-heading h1, .availability > h1').first().evaluate(rect);
   await p.evaluate(()=>document.fonts.ready);
   const shot=[stage,lang,w,text,page].join('-')+'.png';
   const bytes=await p.screenshot({animations:'disabled',caret:'hide',scale:'css'});
   await fs.writeFile(path.join(out,shot),bytes);
   const ran={page,title,measure,shot,shotSha256:createHash('sha256').update(bytes).digest('hex')};
   routes.push(ran);

   const links=q('main .detail-index [data-detail-jump]');
   assert.deepEqual(await links.evaluateAll(a=>a.map(a=>a.dataset.detailJump)),jumps);
   for(const id of jumps){
    const link=q('[data-detail-jump='+id+']'),bounds=await link.evaluate(rect);
    assert(bounds.h>=44&&bounds.w>=44,JSON.stringify({page,id,bounds}));
    if(text===100||id===jumps[0]){
     assert(bounds.y>=0&&bounds.y+bounds.h<h,'section action below fold: '+page+' '+JSON.stringify(bounds));
     assert(await link.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
     }),'first-viewport action is covered: '+page+' #'+id);
    }
    if(w<=390)await link.tap();else await link.press('Enter');
    await p.waitForURL(z=>z.hash==='#'+id);await waitFocus(id);await fit();
    await p.goBack();await p.waitForURL(z=>z.hash==='');
   }
   if(page==='features'){
    const search=q('#find-topic');
    await search.fill('synthetic-no-activity-7931');assert.equal(await q('#matching [data-topic]').count(),0);
    await press('.filters .tally button');assert.equal(await q('#matching [data-topic]').count(),13);
   }else if(page==='how-it-works'){
    await q('.reader .choices button').nth(1).press('Enter');
    assert.equal(await q('#route').getAttribute('data-site-action-view'),'translation');
    assert.equal(await q('#route a[data-site-web-action]').count(),4);
   }else if(page==='apps'){
    await q('.devices [role=group] button').nth(0).press('Enter');
    await q('.devices[data-device=web]').waitFor();
    await q('[data-screen=light]').press('Enter');
    await q('.tour-compare').getByRole('button',{name:'40 см',exact:true}).press('Enter');
    const u=new URL(await q('#tour-work a[data-site-web-action]').getAttribute('href'));
    assert.equal(u.origin,base.origin);assert.equal(u.searchParams.get('depth'),'40');
   }else if(page==='parents'){
    await q('[aria-controls=conversation]').last().press('Enter');
    assert.equal(await q('#conversation').getAttribute('data-site-action-view'),'14–18');
    assert(await q('#conversation a[data-site-web-action]').isVisible());
   }else if(page==='support'){
    await q('#support-answers summary').first().press('Enter');
    assert.equal(await q('#support-answers details[open]').count(),1);
   }else if(page==='downloads'){
    // Whatever the device, there is a way in right now and three steps to follow; a file only ever comes from our releases.
    for(const system of ['android','ios','windows','macos','linux','chromeos']){
     await q('[data-download-platform]').selectOption(system);assert.equal(await q('[data-system]').getAttribute('data-system'),system);
     assert.equal(await q('#platform-choice a[data-site-web-action]').count(),1);assert.equal(await q('#platform-choice ol li').count(),3);await fit();
    }
    for(const href of await q('[data-download]').evaluateAll(all=>all.map(a=>a.href)))
     assert.match(href,/^https:\/\/github\.com\/therealtrueunderground\/bagyt\/releases\/download\/v[\d.]+\/bagyt-[\w.-]+$/);
    assert.equal(await q('#all-devices li').count(),3+new Set(await q('#all-devices [data-download]').evaluateAll(all=>all.map(a=>a.dataset.download))).size);
    await q('#all-devices li button').first().press('Enter');await waitFocus('platform-choice');assert.equal(await q('[data-system]').getAttribute('data-system'),'ios');
    // A lazy Downloads route must also focus a fragment on a completely fresh document.
    await p.goto(new URL('downloads/?lang='+lang+'#all-devices',base).href);
    await waitFocus('all-devices');
   }
   ran.realActions=true;
  }
  {
   await p.goto(new URL('?lang='+lang,base).href);
   const slider=q('[data-optics-range]');await slider.waitFor();
   assert.equal(await slider.getAttribute('aria-valuetext'),'2,0 r₀');
   assert.equal(await q('.optics-readout strong').innerText(),'0,25 F₀');
   const lineCount=await q('.optics-ruler label').evaluate(e=>{
    const r=document.createRange();r.selectNodeContents(e);
    return new Set([...r.getClientRects()].map(b=>Math.round(b.top))).size;
   });
   if(text===100)assert.equal(lineCount,1);
   await slider.press('End');await q('[data-optics-frame="20"]').waitFor();
   assert.equal(await q('.optics-readout strong').innerText(),'0,0625 F₀');
   assert.equal(await q('.optics-compare b').innerText(),'0,25 F₀');
  }
  return {stage,base:base.href,lang,w,h,text,routes};
 }finally{await c.close();}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage']});
 try{
  for(const [stage,u] of stages)for(const item of configs){

   const p=await run(b,stage,u,item);profiles.push(p);console.log(p.stage,p.lang,p.w,p.routes.length);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 }finally{
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),profiles,errors,outside},null,2)+'\n');
  await b.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
