const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const before=new URL(process.env.BAGYT_A6_BEFORE||'http://127.0.0.1:46375/'),after=new URL(process.env.BAGYT_A6_AFTER||'http://127.0.0.1:46384/'),web=new URL(process.env.BAGYT_WEB_ORIGIN||'http://127.0.0.1:46375/app/');
for(const u of [before,after,web])assert.equal(u.hostname,'127.0.0.1');
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a6/site';fs.mkdirSync(out,{recursive:true});
const bounds=async (p,q)=>p.locator(q).evaluateAll(elements=>elements.filter(e=>e.getClientRects().length).map(e=>{
 const walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
 let node;const lines=new Set(),broken=[];
 while(node=walker.nextNode()) for(const word of node.data.matchAll(/[\p{L}\p{N}]{2,}/gu)){
  const range=new Range();range.setStart(node,word.index);range.setEnd(node,word.index+word[0].length);
  const boxes=[...range.getClientRects()].filter(r=>r.width); boxes.forEach(r=>lines.add(Math.round(r.top)));
  if(boxes.length>1)broken.push(word[0]);
 }
 const r=e.getBoundingClientRect();return {label:e.innerText.trim(),width:r.width,height:r.height,lines:lines.size,broken};
}));
(async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const results=[];
try{for(const [w,h] of [[1440,900],[1280,800],[390,844],[320,640]])for(const lang of ['ru','kk']){
  for(const [stage,base] of [['before',before],['after',after]]){
   const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,reducedMotion:'reduce'}),p=await c.newPage();
   p.setDefaultTimeout(10000);await c.route(u=>![base.origin,web.origin].includes(u.origin),route=>route.abort());
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const prefix=stage+'-'+lang+'-'+w+'x'+h;
   const snap=async (name,q)=>{if(q)await p.locator(q).first().screenshot({path:path.join(out,prefix+'-'+name+'.png')});else await p.screenshot({path:path.join(out,prefix+'-'+name+'.png')})};
   try{
    await p.goto(new URL('?lang='+lang,base).href);
    await p.locator('.site-hero h1').waitFor();
    if(stage==='before'&&await p.locator('.site-hero img').count())await p.locator('.site-hero img').evaluate(img=>img.decode());
    await snap('hero');
    const labels=await bounds(p,'.header > .action, .site-hero .entry a, .site-product-path a, .site-studio-section .entry a, .openings a');
    const metrics={stage,lang,w,h,labels};
    if(stage==='after'){
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
      assert(labels.every(x=>!x.broken.length),JSON.stringify(labels.filter(x=>x.broken.length)));
      const keyActions=await bounds(p,'.header > .action, .site-hero .entry a, .site-product-path a, .site-studio-section .entry a');
      assert(keyActions.every(x=>x.lines<=1&&x.height>=44),JSON.stringify(keyActions));
      const speed=p.locator('[data-site-speed]'),output=p.locator('[data-site-distance]');
      assert.equal(await output.getAttribute('data-site-distance'),'9');
      await speed.press('End');assert.equal(await speed.getAttribute('aria-valuetext'),'6 м/с');
      assert.equal(await output.getAttribute('data-site-distance'),'18');
      await snap('model-active');
      await speed.press('Home');assert.equal(await output.getAttribute('data-site-distance'),'3');
      assert.equal(await p.locator('.demo-runner').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
      await p.locator('#earth').scrollIntoViewIfNeeded();
      await p.locator('#earth-view [data-earth=motion]').waitFor();
      const renderer=p.locator('#earth-view :is([data-earth-globe=webgl2],[data-earth-globe=flat])');
      await renderer.waitFor();metrics.earth=await renderer.getAttribute('data-earth-globe');
      const day=p.locator('[data-earth-daylight]');const v=await day.getAttribute('data-earth-daylight');
      await p.locator('[data-earth-day]').last().press('Enter');
      await p.waitForFunction(x=>document.querySelector('[data-earth-daylight]').dataset.earthDaylight!==x,v);
      const changed=await day.getAttribute('data-earth-daylight');metrics.earthChange=[v,changed];
      await snap('earth-live','#earth-view');
      await p.locator('[data-earth-view=photo]').click();
      await p.locator('.earth-archive img').evaluate(img=>img.decode());
      await snap('earth-archive','#earth-view');
      await p.locator('[data-earth-view=model]').click();
      await p.locator('[data-earth-daylight]').waitFor();
      assert.equal(await day.getAttribute('data-earth-daylight'),changed);
      await snap('paths','.site-product-path');
      await snap('topics','.other-paths .openings');
      await snap('studio','.site-studio-section');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
      const task=p.locator('.site-hero .entry a.action');
      await task.press('Enter');assert.equal(new URL(p.url()).hash,'#learn/conveyor-motion');
      const form=p.locator('[data-lesson=conveyor-motion] form'),answer=form.getByRole('textbox');
      await p.locator('[data-learning-step=practice]').press('Enter');
      await answer.fill(lang==='ru'?'6 м':'600 см');await form.locator('[type=submit]').press('Enter');
      await form.locator('[data-status=correct]').waitFor();await snap('lesson-pass');
      await p.goBack();await p.locator('.site-hero .entry a[href$="#create/cover"]').press('Enter');
      await p.locator('[data-cover-play] [data-print-canvas]').waitFor();
      assert.deepEqual(errors,[]);
    }else{
      await p.locator('#earth').scrollIntoViewIfNeeded();
      const photo=p.locator('#earth-view img').first();if(await photo.count())await photo.evaluate(img=>img.decode());
      await snap('earth-default','#earth-view');
      await snap('paths','.site-product-path');
      await snap('topics','.other-paths .openings');
      await snap('studio','.site-studio-section');
    }
    results.push(metrics);console.log(stage,lang,w,'PASS',metrics.earth||'',metrics.earthChange||'');
   }catch(e){await snap('failure').catch(()=>{});throw e}finally{await c.close();}
  }
}}finally{fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify({browser:b.version(),results},null,2)+'\n');await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
