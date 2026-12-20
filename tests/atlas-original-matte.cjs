const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const old=new URL(process.env.BAGYT_BEFORE||'http://127.0.0.1:46453/app/');
const now=new URL(process.env.BAGYT_URL);
for(const u of [old,now])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/atlas-original-matte');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const original='abd85fa8a10f016f5bb8fdc154d9f72e41ef11197d95953a7fcfa41bc8c7c810';
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage']});
 const results=[];
 try{
  for(const [version,u] of [['before',old],['after',now]])for(const [lang,width] of [['ru',1440],['kk',390]]){
   const c=await b.newContext({viewport:{width,height:900},deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
   await c.route('**/*',r=>new URL(r.request().url()).origin===u.origin?r.continue():r.abort());
   const p=await c.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   try{
    await p.goto(new URL('?lang='+lang+'#atlas',u).href);
    const image=p.locator('[data-atlas-open="interest:space"] img');
    await image.waitFor();await image.evaluate(e=>e.decode());
    const dims=await image.evaluate(e=>({clip:getComputedStyle(e).clipPath,natural:e.naturalWidth,screen:innerWidth,document:document.documentElement.scrollWidth,src:e.currentSrc}));
    assert.equal(dims.natural,540);
    assert.equal(dims.screen,dims.document);
    const asset=new URL(dims.src);
    assert.equal(asset.origin,u.origin);
    const previous=await c.request.get(asset.href);
    assert.equal(createHash('sha256').update(await previous.body()).digest('hex'),original);
    await p.screenshot({path:path.join(out,version+'-'+lang+'-'+width+'-catalog.png'),animations:'disabled'});
    if(version==='after'){
     assert.match(dims.clip,/^circle\(46% at 49.5% 49.8%\)$/);
     const link=p.locator('[data-atlas-original-photo]');
     assert.equal(new URL(await link.getAttribute('href'),u).href,asset.href);
     assert.match(await p.locator('.va-archive-source').innerText(),/NASA Johnson Space Center/);
     await p.locator('[data-atlas-via="phenomenon:space-earth"]').press('Enter');
     await p.locator('[data-atlas-node="phenomenon:space-earth"] [data-earth=surface]').waitFor();
     await p.screenshot({path:path.join(out,'after-'+lang+'-'+width+'-live-earth.png'),animations:'disabled'});
     assert.deepEqual(errors,[]);
    }
    results.push({version,lang,width,clip:dims.clip,natural:dims.natural,sha256:original,liveModel:version==='after'});
   }finally{await c.close();}
  }
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),results},null,2));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
