const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_SITE_ORIGIN);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/site-exhibit');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const position=p=>p.locator('.exhibit-sample').evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).m41);
const move=p=>p.locator('[data-site-play]');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage']});
 const checks=[],outside=[],errors=[];
 async function context(w,h,lang,rm){
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale:lang,
   reducedMotion:rm,hasTouch:w<500,serviceWorkers:'block',colorScheme:'light'});
  await c.route('**/*',r=>{
   const address=new URL(r.request().url());
   if(address.origin===u.origin)return r.continue();
   outside.push(address.origin);return r.abort();
  });
  const p=await c.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(new URL('?lang='+lang,u).href);
  await p.locator('[data-site-distance="9"]').waitFor();
  return {c,p};
 }
 async function shot(p,name){await p.screenshot({path:path.join(out,name+'.png')});}
 try{
  for(const lang of ['ru','kk']){
   const {c,p}=await context(lang==='ru'?1440:390,lang==='ru'?900:844,lang,'reduce');
   const slider=p.locator('[data-site-speed]'),record=p.locator('[data-site-record]'),clear=p.locator('[data-site-clear]');
   assert.equal(await move(p).count(),0);
   assert.equal(await p.locator('.exhibit-sample').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
   const initial=await position(p);assert.equal(initial,450);
   await record.press('Enter');await slider.press('End');
   assert.equal(await position(p),828);
   assert.equal(await p.locator('[data-site-comparison]').getAttribute('data-site-comparison'),'9');
   assert.equal(await p.locator('.exhibit-series').count(),3);
   assert.equal(await p.locator('.exhibit-reference').evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).m41),450);
   await shot(p,lang+'-before-and-after-visible-together');
   await clear.press('Enter');assert(await record.evaluate(e=>e===document.activeElement));
   assert.equal(await position(p),828);
   const more=p.locator('.exhibit-assumption summary');
   const signs=await more.evaluate(e=>[getComputedStyle(e).color,getComputedStyle(e,'::after').color,getComputedStyle(e,'::after').textDecorationLine]);
   assert.equal(signs[0],signs[1]);assert.equal(signs[2],'none');
   await more.press('Enter');assert(await p.locator('.exhibit-assumption').evaluate(e=>e.open));
   await shot(p,lang+'-explanation');
   const link=p.locator('[data-site-handoff="conveyor"] a[href$="#learn/conveyor-motion"]');
   await link.press('Enter');await p.locator('[data-lesson=conveyor-motion]').waitFor();
   assert.equal(new URL(p.url()).searchParams.get('lang'),lang);
   checks.push({lang,initial,keptSpeedAfterClear:true,glanceContrast:'same text and icon RGB',lesson:'conveyor-motion'});
   await c.close();
  }
  const {c,p}=await context(1440,900,'ru','no-preference');
  await move(p).click();await p.waitForFunction(()=>document.querySelector('[data-site-play]')?.getAttribute('aria-pressed')==='true');
  const start=await position(p);assert.ok(start<175,start);
  await shot(p,'motion-early');
  await p.waitForTimeout(970);
  const mid=await position(p);assert(mid>start&&mid<402,mid);
  await shot(p,'motion-middle');
  await p.waitForFunction(()=>document.querySelector('[data-site-play]')?.getAttribute('aria-pressed')==='false');
  assert.equal(await position(p),450);
  await shot(p,'motion-finished');
  await move(p).click();await p.waitForTimeout(220);await move(p).click();
  assert.equal(await position(p),450);
  const motion={start,mid,end:450,stopRestored:true};
  await c.close();
  const zoom=[];
  for(const lang of ['ru','kk']){
   const {c,p}=await context(320,844,lang,'reduce');
   // Text-only enlargement, not claimed as a physical phone or zoomed OS.
   await p.addStyleTag({content:'html{font-size:200%}'});
   const faq=p.locator('#family .answers summary').first();
   await faq.press('Enter');
   assert(await faq.evaluate(e=>e.parentElement.open));
   const scope=await p.locator('.exhibit-inner').evaluate(e=>({outer:e.clientWidth,content:e.scrollWidth,body:document.documentElement.scrollWidth,viewport:innerWidth}));
   if(scope.body>scope.viewport+1){
    scope.overflows=await p.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>!(e instanceof SVGElement)).map(e=>{
     const r=e.getBoundingClientRect();return {tag:e.tagName,cls:e.className,right:Math.round(r.right),width:Math.round(r.width)};
    }).filter(r=>r.right>innerWidth+2&&r.width>0).sort((a,b)=>b.right-a.right).slice(0,12));
   }
   zoom.push({lang,...scope});
   await shot(p,lang+'-320-text-200');
   assert(scope.content<=scope.outer+1&&scope.body<=scope.viewport+1,JSON.stringify(scope));
   // The tour of the workshops and the Earth stand on the page of activities.
   await p.goto(new URL('/features/?lang='+lang,p.url()).href);await p.addStyleTag({content:'html{font-size:200%}'});
   const tour=p.locator('#workspaces .tour-capture > div button');
   await tour.press('Enter');
   const dialog=p.locator('#workspaces dialog[open]');
   await dialog.waitFor();
   const bounds=await dialog.boundingBox();
   assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=321,JSON.stringify(bounds));
   await p.keyboard.press('Escape');
   assert(await tour.evaluate(e=>e===document.activeElement));
   await p.locator('#earth').scrollIntoViewIfNeeded();
   await p.locator('#earth-view [data-earth=motion]').waitFor();
   assert(await p.locator('[data-earth-view=model]').evaluate(e=>e.getAttribute('aria-pressed')==='true'));
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'activities are wider than the screen');
   await c.close();
  }
  assert.deepEqual(outside,[]);
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),checks,motion,zoom,outside,errors},null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
