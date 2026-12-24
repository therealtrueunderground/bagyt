// Honest product routes from rendered marketing surfaces, on loopback only.
// No real installer, external link, participant or production profile is used.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/site-announced-actions');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const paths=['home','how-it-works','features','apps','downloads','parents','support','about','legal'];
const sections=['#home','#atlas','#workshop','#projects','#path'];
const filterOptions=['linux','windows','macos','android','ios'];
const selector={
 '#home':'[data-home-trial=sorting]', '#atlas':'[data-atlas-catalog=interest]',
 '#workshop':'[data-v1-start-tool=light]', '#projects':'[data-shelf-import]', '#path':'[data-v1-path] #v1-path-note',
 '#lunar':'[data-space-studio],[data-start-work=lunar]', '#settings':'.web-settings .preference-language select', '#learn/conveyor-motion':'[data-lesson=conveyor-motion]',
 '#learn':'main a[href^="#learn/"]', '#learn/stellar-distance':'[data-lesson=stellar-distance]', '#create/cover':'[data-cover-play] [data-cover-title]', '#studio/engineering/scene':'[data-sp-studio],[data-start-work=spatial]',
 // The board on the first page leads to a real shift, not to a description of one.
 ...Object.fromEntries(['line','moon','apples','news','robot','lamps','sumo','leak','bug','cut'].map(id=>['#shift/'+id,'[data-shift-page='+id+']'])),
};
const appLink='a[href*="/app/?"]';
const verifyHistory=process.env.BAGYT_PROVE_HISTORY==='1';
const shot=(p,name,sel)=>p.locator(sel).screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const runs=[];
 try{for(const [lang,width] of [['ru',1440],['kk',360]]){
  const ctx=await b.newContext({viewport:{width,height:880},locale:lang,serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:false});
  ctx.setDefaultTimeout(11500);
  const outside=[],errors=[],http=[],downloaded=[];
  ctx.on('page',p=>{
   p.on('pageerror',e=>errors.push(e.message));
   p.on('response',res=>{if(res.status()>=400)http.push(new URL(res.url()).pathname)});
   p.on('download',d=>downloaded.push(d.suggestedFilename()));
  });
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
   outside.push(u.origin);return r.abort();
  });
  const p=await ctx.newPage(),q=s=>p.locator(s);
  const exposed=new Map(),sitePages=[],native=new Set(),checked=[];
  const appTags=[];let checking,realLunarOpened=false;
  async function readLinks(label,scope='main'){
   const links=await q(scope+' '+appLink+':visible').evaluateAll(a=>a.map(e=>({label:e.innerText.trim(),href:e.href})));
   for(const link of links){
    const url=new URL(link.href);assert.equal(url.origin,web.origin);assert.equal(url.pathname,'/app/');
    assert.equal(url.searchParams.get('lang'),lang);assert(link.label);
    assert(!url.username&&!url.password);assert(!url.searchParams.has('project')&&!url.searchParams.has('slot'));
    if(!exposed.has(link.href))exposed.set(link.href,{from:new Set(),source:p.url(),state:label});
    exposed.get(link.href).from.add(label);
   }
   return links;
  }
  async function visit(part){
   const query=new URL('/'+(part==='home'?'':part+'/'),web);
   query.searchParams.set('lang',lang);
   const res=await p.goto(query.href);assert.equal(res.status(),200);
   await q('main h1').waitFor();assert.equal(await q('html').getAttribute('lang'),lang);
   assert.equal(await q('main h1').count(),1);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   sitePages.push(part);await readLinks(part);
  }
  async function locate(u,page){
   const topic=u.searchParams.get('topic');
   const target=topic?'[data-atlas-node="'+topic+'"]':selector[u.hash];
   assert(target,'unclassified action '+u.hash);
   if(u.hash==='#projects'){
    const group=page.locator('.vp-import-tools');await group.waitFor();
    if(await group.getAttribute('open')===null)await group.locator('summary').press('Enter');
    await page.locator(target).click({trial:true});
   }
   const active=page.locator(target).first();await active.waitFor();
   assert.equal(await page.locator('html').getAttribute('lang'),lang);
   assert(!(await active.evaluate(el=>el.hasAttribute('disabled'))),u.pathname+u.hash);
   const landed=new URL(page.url());assert.equal(landed.hash,u.hash);
   if(topic)assert.equal(landed.searchParams.get('topic'),topic);
   if(u.searchParams.has('depth')){
    const expected=u.searchParams.get('depth');
    assert.equal(await page.locator('[data-probe-distance]').inputValue(),expected);
   }
  }
  try{
   for(const part of paths){
    await visit(part);
    if(part==='home'){
     await readLinks('home-header','.header');
     const enter=q('[data-optics-continue] a.action').first(),target=new URL(await enter.getAttribute('href'),web);
     await enter.press('Enter');await locate(target,p);
     await p.goBack();await q('main h1').waitFor();
     assert.equal(new URL(p.url()).pathname,'/');
     // This story used to say "Lunar Lab" but lead to the generic workshop.
     // Verify the actual existing tool, not a name on a card.
     const lunar=q('[data-site-story=lunar] a'),moon=new URL(await lunar.getAttribute('href'),web);
     assert.equal(moon.hash,'#lunar');
     const space=await ctx.newPage();await space.goto(p.url());
     await space.locator('[data-site-story=lunar] a').press('Enter');await locate(moon,space);
     assert.equal(await space.evaluate(()=>localStorage.getItem('bagyt-active-guest-project')),null);
     const lunarStudio=space.locator('[data-space-studio]');await lunarStudio.waitFor();
     await lunarStudio.locator('[data-space-tab=research]').press('Enter');
     await lunarStudio.locator('[data-space-tab=research][aria-pressed=true]').waitFor();
     assert.equal(await space.evaluate(()=>localStorage.getItem('bagyt-active-guest-project')),null);
     realLunarOpened=true;await space.close();await readLinks('distinct-lunar-action','[data-site-story=lunar]');
    }
    if(part==='how-it-works'){
     await q('.reader .choices button').nth(1).press('Enter');
     await readLinks('how-it-works-translation','#route');
    }
    if(part==='features'){
     // Longer things to look into stand below the list of topics.
     await q('#earth').scrollIntoViewIfNeeded();
     for(const id of ['reading','orbit','sky','year']){
      await q('[aria-controls=answer-'+id+']').press('Enter');await readLinks('earth-'+id,'#answer-'+id);
     }
     await q('[data-earth-view=photo]').press('Enter');await readLinks('earth-archive','.earth-routes');
     for(const id of ['guide','nature','print']){
      const index=['guide','nature','print'].indexOf(id);
      await q('.study .choices button').nth(index).press('Enter');
      await readLinks('canyon-'+id,'#decision');
     }
     assert.equal(await q('#matching [data-topic]').count(),13);
     assert.equal((await readLinks('all-thirteen-topics','#matching')).length,13);
     await q('#find-topic').fill('— not-a-published-topic —');
     await q('#matching [data-topic]').first().waitFor({state:'hidden'});assert.equal(await q('#matching a').count(),0);
    }
    if(part==='apps'){
     for(const id of ['web','arch','mobile']){
      await q('.devices [role=group] button').nth(['web','arch','mobile'].indexOf(id)).press('Enter');
      await q('.devices[data-device='+id+']').waitFor();
      if(id==='arch'){
       const install=q('.devices a[href^="/downloads/"]');await install.waitFor();
       const dest=new URL(await install.getAttribute('href'),web);assert.equal(dest.origin,web.origin);assert.equal(dest.pathname,'/downloads/');
       assert.equal(await q('.devices '+appLink).count(),0);
      }else await readLinks('device-'+id,'.devices');
     }
     for(const button of await q('[data-screen]').all()){
      await button.press('Enter');const active=await button.getAttribute('data-screen');
      const links=await readLinks('tour-'+active,'#tour-work');assert.equal(links.length,1);
      if(active==='light'){
       await q('.tour-compare').getByRole('button',{name:'40 см',exact:true}).press('Enter');
       const near=await readLinks('tour-light-near','#tour-work');assert.equal(new URL(near[0].href).searchParams.get('depth'),'40');
      }
     }
     appTags.push(...(await readLinks('explicit-app-sections','.app-destination')).map(x=>new URL(x.href).hash));
     assert.deepEqual(appTags,sections);
    }
    if(part==='downloads'){
     // Every device gets a way in that works today: the page opens in a browser, and a file only ever comes from our own releases.
     const select=q('[data-download-platform]');
     for(const k of filterOptions){
      await select.selectOption(k);await q('#platform-choice[data-system='+k+']').waitFor();
      assert.equal(await q('#platform-choice a[data-site-web-action]').count(),1);assert.equal(await q('#platform-choice ol li').count(),3);native.add(k);
     }
     for(const href of await q('[data-download]').evaluateAll(all=>all.map(a=>a.href)))assert(href.startsWith('https://github.com/therealtrueunderground/bagyt/releases/download/v'),href);
     await shot(p,lang+'-install','.availability');
     const launch=q('#platform-choice a[data-site-web-action]'),target=new URL(await launch.getAttribute('href'),web);
     await launch.press('Enter');await locate(target,p);await p.goBack();await q('[data-download-platform]').waitFor();
    }
   }
   async function restoreSource(page,label){
    const by=s=>page.locator(s);
    if(label.startsWith('earth-')){
     const id=label.slice(6);
     if(id==='archive')await by('[data-earth-view=photo]').press('Enter');
     else await by('[aria-controls=answer-'+id+']').press('Enter');
    }
    if(label==='home-header'&&await by('.menu-toggle').isVisible()&&await by('.menu-toggle').getAttribute('aria-expanded')==='false')await by('.menu-toggle').click();
    if(label==='how-it-works-translation')await by('.reader .choices button').nth(1).press('Enter');
    if(label.startsWith('device-')){
     const index=['web','arch','mobile'].indexOf(label.slice(7));
     await by('.devices [role=group] button').nth(index).press('Enter');
    }
    if(label.startsWith('tour-')){
     await by('[data-screen='+ (label==='tour-light-near'?'light':label.slice(5)) +']').press('Enter');
     if(label==='tour-light-near')await by('.tour-compare').getByRole('button',{name:'40 см',exact:true}).press('Enter');
    }
   }
   // Follow every unique localized destination actually emitted by these
   // screens, not guessed URLs. The same origin opens the actual tool/record.
   const direct=await ctx.newPage();
   for(const [href,observation] of exposed){
    const u=new URL(href);checking=u.href;
    if(verifyHistory){
     await direct.goto(observation.source);await direct.locator('main h1').waitFor();
     await restoreSource(direct,observation.state);
     const source=direct.url();
     // Select the href actually emitted by the original screen and activate
     // it as a keyboard user. No history or app state is injected.
     const loc=direct.locator('a[href='+JSON.stringify(href)+']:visible').first();
     await loc.press('Enter');await locate(u,direct);
     const accepted=new URL(href);accepted.searchParams.delete('depth');assert.equal(direct.url(),accepted.href);
     await direct.goBack();await direct.locator('main h1').waitFor();assert.equal(direct.url(),source);
     assert.equal(await direct.locator('html').getAttribute('lang'),lang);
     await direct.waitForFunction(expected=>document.activeElement?.matches('a[data-site-web-action]')&&document.activeElement.href===expected,href);
     await direct.goForward();await locate(u,direct);assert.equal(direct.url(),accepted.href);
     await direct.waitForFunction(()=>document.querySelector('#main')?.contains(document.activeElement));
    }else{
     const res=await direct.goto(u.href);assert(!res||res.status()===200);
     await locate(u,direct);
    }
    checked.push({hash:u.hash,topic:u.searchParams.get('topic'),depth:u.searchParams.get('depth'),from:[...observation.from],
     ...(verifyHistory?{realLinkBackForward:true}:{})});
   }
   assert(checked.length>=41,{count:checked.length});assert(realLunarOpened);
   assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);assert.deepEqual(downloaded,[]);assert.deepEqual(http,[]);
   runs.push({lang,width,sitePages,distinctActionDestinations:checked.length,nativeInstallersUnavailable:[...native],checked,realLunarOpened,realPrimaryAndFallbackClick:true});
  }catch(error){
    console.error({lang,url:p.url(),checking,targetsCompleted:checked.length,errors,outside,http});
    await p.screenshot({path:path.join(out,lang+'-failure.png'),animations:'disabled'}).catch(()=>{});
    throw error;
  }finally{await ctx.close()}
 }}finally{await b.close()}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:web.href,browser:b.version(),runs},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
