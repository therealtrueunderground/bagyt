// Real local browser navigation with no access to a production profile.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/site-action-return-focus');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const baseline=process.env.BAGYT_RESUME_BASELINE==='1';
(async()=>{
 await fs.mkdir(out,{recursive:true});const browser=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const checks=[];
 try{for(const [lang,width] of baseline?[['ru',1440]]:[['ru',1440],['kk',390]]){
  const ctx=await browser.newContext({viewport:{width,height:910},locale:lang,reducedMotion:'reduce',serviceWorkers:'block'});
  const outside=[],errors=[];
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:')return r.continue();outside.push(u.origin);return r.abort();});
  const p=await ctx.newPage(),q=s=>p.locator(s);
  p.setDefaultTimeout(11000);p.on('pageerror',e=>errors.push(e.message));
  const getFocus=()=>p.evaluate(()=>({tag:document.activeElement.tagName,id:document.activeElement.id,
   href:document.activeElement.getAttribute('href'),light:document.activeElement.matches('[data-probe-distance]'),
   nav:performance.getEntriesByType('navigation')[0]?.type}));
  const shot=n=>p.screenshot({path:path.join(out,lang+'-'+n+'.png'),animations:'disabled'});
  const activate=sel=>q(sel).press('Enter');
  const publicPath=(part)=>new URL('/'+(part?part+'/':'')+'?lang='+lang,web).href;
  const depth=()=>q('[data-probe-distance]').inputValue();
  const selected=()=>q('.tour-compare [aria-pressed=true]').innerText();
  const fromLight=q('#tour-work .tour-copy a.action');
  const cleanQuery=()=>!new URL(p.url()).searchParams.has('depth');
  try{
   await p.goto(publicPath('apps'));
   await q('.tour-compare').getByRole('button',{name:'40 см',exact:true}).press('Enter');
   const siteURL=p.url(),from=await fromLight.getAttribute('href');assert.equal(new URL(from).searchParams.get('depth'),'40');
   await fromLight.press('Enter');await q('[data-probe-distance]').waitFor();
   const arrived={distance:await depth(),width:await q('[data-probe-width]').innerText(),focus:await getFocus()};
   if(!baseline){
    assert.equal(arrived.distance,'40');assert.match(arrived.width,/^48\s/);assert(cleanQuery());
    await p.waitForFunction(()=>document.activeElement.matches('[data-probe-distance]'));
   }
   await p.goBack();await q('.tour-compare [aria-pressed=true]').waitFor();
   assert.equal(p.url(),siteURL);
   const returned={selected:await selected(),focus:await getFocus()};
   if(!baseline){
    assert.equal(returned.selected,'40 см');
    await p.waitForFunction(href=>document.activeElement.href===href,from);
    returned.focus=await getFocus();
   }
   await shot('01-light-back');
   await p.goForward();await q('[data-probe-distance]').waitFor();
   const forwarded={distance:await depth(),focus:await getFocus()};
   if(!baseline){
    assert.equal(forwarded.distance,'40');assert(cleanQuery());
    await p.waitForFunction(()=>document.activeElement.matches('[data-probe-distance]'));
    forwarded.focus=await getFocus();
   }
   await shot('02-light-forward');
   const direct=async value=>{
    const u=new URL(from);u.searchParams.set('depth',value);
    if(value==='ambiguous')u.searchParams.append('depth','60');
    await p.goto(u.href);await q('[data-probe-distance]').waitFor();
    const got=await depth();assert(cleanQuery());return got;
   };
   if(!baseline){
    assert.equal(await direct('40'),'40');assert.equal(await direct('60'),'60');
    assert.equal(await direct('42'),'60');assert.equal(await direct('ambiguous'),'60');
    assert.equal(await direct('40'),'40');
    const other=q('[data-atlas-node="phenomenon:light"] [data-atlas-link]').first();
    const chosen=await other.getAttribute('data-atlas-link');assert.notEqual(chosen,'phenomenon:light');
    await other.press('Enter');await q('[data-atlas-node="'+chosen+'"]').waitFor();assert(cleanQuery());
    await p.goBack();await q('[data-probe-distance]').waitFor();assert.equal(await depth(),'40');
    await p.goForward();await q('[data-atlas-node="'+chosen+'"]').waitFor();assert(cleanQuery());
    await p.goBack();await q('[data-probe-distance]').waitFor();
    assert.equal(await p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project')),null);
    await activate('[data-probe-continue]');await q('[data-light-depth]').waitFor();
    assert.equal(await q('[data-light-depth]').inputValue(),'40');assert(cleanQuery());
   }
   await p.goto(publicPath(''));await activate('[data-site-story=earth]');
   await q('#earth [data-earth-place]').selectOption('1');
   await q('#earth [data-earth-day]').last().press('Enter');
   await q('#earth [data-earth-hour]').press('Home');await q('#earth [data-earth-hour]').press('ArrowRight');
   await activate('#earth [data-earth-tilt]');
   const measure=async(sel)=>{
    const el=q(sel);return {place:await el.locator('[data-earth-place]').inputValue(),hour:await el.locator('[data-earth-hour]').inputValue(),
      day:await el.locator('[data-earth-day][aria-pressed=true]').getAttribute('data-earth-day'),
      tilt:await el.locator('[data-earth-tilt]').getAttribute('aria-pressed')};
   };
   // The link follows the globe a moment later: read its address only when the last change is in it.
   await p.waitForFunction(()=>new URL(document.querySelector('#earth .earth-routes > a').href).searchParams.get('earth')?.endsWith(':0.5:0'));
   const earthIn=await measure('#earth'),seasons='[data-atlas-node="concept:space-seasons"]';
   const earthLink=q('#earth .earth-routes > a').first(),destination=await earthLink.getAttribute('href');
   await earthLink.press('Enter');await q(seasons).waitFor();
   const earthWeb=await measure(seasons);assert.deepEqual(earthWeb,earthIn);
   await p.goBack();await q('#earth [data-earth=motion]').waitFor();
   const earthReturned=await measure('#earth');
   if(!baseline){
    assert.deepEqual(earthReturned,earthIn);
    await p.waitForFunction(href=>document.activeElement.href===href,destination);
   }
   const earthFocus=await getFocus();
   await shot('03-earth-back');
   await p.goForward();await q(seasons).waitFor();
   assert.deepEqual(await measure(seasons),earthIn);
   assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
   checks.push({lang,width,light:{arrived,returned,forwarded,directBothAndInvalidChecked:!baseline,isolatedToIntendedHistoryEntry:!baseline},
    earth:{site:earthIn,received:earthWeb,returned:earthReturned,focus:earthFocus,forwardExact:true}});
  }finally{await ctx.close()}
 }}finally{await browser.close()}
 await fs.writeFile(path.join(out,baseline?'before.json':'result.json'),JSON.stringify({build:web.href,browser:browser.version(),baseline,checks},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
