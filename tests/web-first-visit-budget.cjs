// Compare cold first visit of two production bundles over an uncompressed loopback server.
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const [before,after] = process.argv.slice(2);
assert.ok(before && after,'Usage: node tests/web-first-visit-budget.cjs BASELINE_DIST CURRENT_DIST');
const contentType={'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
async function sample(browser,dist,cacheControl,verifyOffline=false) {
  const files=new Map(['index.html','sw.js',...fs.readdirSync(path.join(dist,'assets')).map(name=>'assets/'+name)].map(name=>[name,fs.readFileSync(path.join(dist,name))]));
  const requests=[];
  const server=http.createServer((req,res)=>{
    const {pathname,search}=new URL(req.url,'http://127.0.0.1');
    const name=pathname==='/'?'index.html':pathname.slice(1);
    const data=files.get(name);
    if(req.method!=='GET'||!data){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':contentType[path.extname(name)]||'application/octet-stream','Cache-Control':cacheControl,'Content-Length':data.length});
    res.on('finish',()=>requests.push({path:pathname+search,name,bytes:data.length}));
    res.end(data);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const context=await browser.newContext({viewport:{width:360,height:740},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  const errors=[], foreign=[];
  context.on('request',req=>{const url=new URL(req.url());if(/^https?:$/.test(url.protocol)&&url.origin!==origin)foreign.push(url.hostname);});
  const watch=page=>page.on('pageerror',error=>errors.push(error.message));
  const stop=()=>new Promise(resolve=>{if(!server.listening){resolve();return;}server.close(resolve);server.closeAllConnections();});
  try {
    const page=await context.newPage();watch(page);
    await page.goto(origin+'/?lang=kk#home');
    await page.locator('[data-entry-trial=charyn]').waitFor();
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker?.controller),{},{timeout:20_000});
    const cache=await page.evaluate(async()=>{
      const names=(await caches.keys()).filter(name=>name.startsWith('bagyt-shell-'));
      const resources=(await Promise.all(names.map(async name=>(await (await caches.open(name)).keys()).map(request=>new URL(request.url).pathname)))).flat().sort();
      return {names,resources};
    });
    const totals={requests:requests.length,bytes:requests.reduce((v,n)=>v+n.bytes,0),duplicates:requests.map(x=>x.name).filter((n,i,arr)=>arr.indexOf(n)!==i)};
    if(verifyOffline){
      await stop();await page.close();
      const p=await context.newPage();watch(p);p.setDefaultTimeout(12_000);
      assert.equal((await p.goto(origin+'/?lang=kk#atlas/charyn',{waitUntil:'domcontentloaded'})).fromServiceWorker(),true);
      await p.locator('[data-charyn-question=visitors]').click();
      assert.match(await p.locator('[data-charyn-verdict]').innerText(),/Дереккөздер әзірге тексерілген жоқ/);
      await p.locator('[data-charyn-first]').click();
      assert.match(await p.locator('[data-charyn-verdict]').innerText(),/Таңдалған деректерде алғашқы келушілердің келген күні жоқ/);
      await p.goto(origin+'/?lang=kk#atlas/moon',{waitUntil:'domcontentloaded'});
      await p.locator('[data-moon-phase=first]').click();
      await p.locator('[data-flagship-moon] button').filter({hasText:'Салыстыру үшін белгілеу'}).click();
      await p.locator('[data-moon-comparison=same]').waitFor();
      await p.locator('[data-moon-phase=third]').click();
      await p.locator('[data-moon-comparison=mirrored]').waitFor();
      await p.locator('[data-moon-phase=full]').click();
      await p.locator('[data-moon-comparison=different]').waitFor();
    }
    assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
    return {...totals,cacheEntries:cache.resources.length,cacheNames:cache.names,hasBook:cache.resources.filter(n=>n.includes('reading-corpus')).length,serverShutdownProbes:verifyOffline};
  }finally{await context.close();await stop();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
 try {
  const baseline=await sample(browser,before,'no-cache');
  const current=await sample(browser,after,'no-cache',true);
  const noStore=await sample(browser,after,'no-store');
  assert.equal(baseline.cacheEntries,current.cacheEntries,'same offline resource count');
  assert.equal(current.hasBook,5,'full book available in precache');
  assert.equal(noStore.cacheEntries,current.cacheEntries);
  const result={browser:browser.version(),scope:'cold Chromium, KK 360×740, local HTTP without compression',baseline,current,noStore,savingBytes:baseline.bytes-current.bytes,savingPercent:(baseline.bytes-current.bytes)*100/baseline.bytes};
  if(process.env.BAGYT_PERF_RESULT){fs.mkdirSync(path.dirname(process.env.BAGYT_PERF_RESULT),{recursive:true});fs.writeFileSync(process.env.BAGYT_PERF_RESULT,JSON.stringify(result,null,2)+'\n');}
  console.log(JSON.stringify(result));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
