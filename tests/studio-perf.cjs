// Local synthetic UI only. Run this separately from the video/test suites.
// BAGYT_URL=http://127.0.0.1:4179 node tests/studio-perf.cjs [--keys]
// --keys: actual keyboard-only expand + restore, resize and no-WebGL path.
// Default: one unrecorded 30 s active-flight rAF sample; forced GC is confined
// to a separate navigation stress sample. Not hardware FPS, RSS or GPU memory.
const assert=require('node:assert/strict')
const {mkdirSync,writeFileSync}=require('node:fs')
const {join}=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const {guest}=require('./lunar-guests.cjs')
const url=process.env.BAGYT_URL||'http://127.0.0.1:4179'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const shots=process.env.BAGYT_SPACE_SHOTS
const keys=process.argv[2]==='--keys'
assert(process.argv.length<=(keys?3:2))
const report={test:keys?'keyboard':'profile',url}
const saved='[data-space-save]:disabled', stage='[data-space-viewport][data-yaw]'

async function test(browser){
  const context=await browser.newContext({viewport:{width:1280,height:800}})
  const errors=[]
  const origin=new URL(url).origin
  const foreign=u=>u.origin!==origin&&!['blob:','data:'].includes(u.protocol)
  context.on('request',r=>{if(foreign(new URL(r.url())))errors.push('foreign request')})
  await context.route(foreign,r=>r.abort())
  const p=await context.newPage()
  p.setDefaultTimeout(6500)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('websocket',()=>errors.push('unexpected socket'))
  const q=s=>p.locator(s)
  const hit=s=>q(s).click()
  const shot=async name=>{if(shots)await p.screenshot({path:join(shots,name+'.png')})}
  const paint=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(performance.now())))))
  const tab=async name=>{
    await hit('[data-space-tab='+name+']')
    await q('[data-space-tab='+name+'][aria-pressed=true]').waitFor()
  }
  try{
    await p.goto(origin+'/?lang=ru#projects',{waitUntil:'domcontentloaded'})
    await q('[data-new-work=lunar]:enabled').waitFor()
    const shelfMs=await paint()
    report.bundle=await q('script[type=module][src]').first().getAttribute('src')
    const before=await p.evaluate(()=>performance.now())
    await hit('[data-new-work=lunar]')
    await q(stage).waitFor()
    await q('[data-add-part=command]:enabled').waitFor()
    await q(saved).waitFor()
    const entered=await paint()
    report.startup={shelfMs:Math.round(shelfMs),clickToStudioMs:Math.round(entered-before),samples:1}
    report.renderer=await q(stage).evaluate(el=>el.getContext('webgl2')?'webgl2':el.getContext('2d')?'canvas2d':'unknown')
    if(keys){
      assert.equal(report.renderer,'canvas2d')
      // Enter on a part inside the catalogue, then hide that very catalogue.
      await q('[data-add-part=command]').press('Enter')
      await q('[data-space-count="1"]').waitFor()
      await q('[data-add-part=command]:focus').waitFor()
      await p.keyboard.press('Alt+0')
      await q('[data-canvas-max=true]').waitFor()
      await paint()
      report.focus=await p.evaluate(()=>({tag:document.activeElement.tagName,
        studio:!!document.activeElement.closest('[data-space-studio]')}))
      await shot('keyboard-max')
      await p.keyboard.press('Alt+0')
      await paint()
      report.restored=await q('[data-canvas-max=false]').isVisible()
      if(!report.restored)await hit('[data-studio-canvas]') // recover, but still fail at end
      for(const part of ['tank','engine'])await hit('[data-add-part='+part+']')
      await q('[data-space-count="3"]').waitFor()
      await hit('[data-undo]')
      await q('[data-space-count="2"]').waitFor()
      await hit('[data-redo]')
      await hit('[data-space-save]')
      await q(saved).waitFor()
      const first=await guest(p)
      assert.equal(JSON.parse(first[0].text).extensions['space-lab-v1'].design.parts.length,3)
      report.dimensions=[]
      for(const [width,height] of [[320,568],[740,360],[1280,800]]){
        await p.setViewportSize({width,height})
        await q(stage).scrollIntoViewIfNeeded()
        await paint()
        const bounds=await q(stage).boundingBox()
        assert(bounds.x>=-.5&&bounds.width>100&&bounds.x+bounds.width<=width+.5)
        assert(await q('[data-space-count="3"]').isVisible())
        report.dimensions.push({width,height,canvas:Math.round(bounds.width)})
        await shot('fallback-'+width)
      }
      assert.deepEqual(await guest(p),first)
      assert(report.focus.studio&&report.restored,'Alt+0 hid the focused item and lost keyboard access to Studio')
    }else{
      await profile({context,p,q,hit,tab,paint})
    }
    assert.deepEqual(errors,[])
  }catch(error){
    await shot('failure').catch(()=>{})
    throw error
  }finally{await context.close()}
}

async function profile({context,p,q,hit,tab,paint}){
  for(const kind of ['command','tank','engine'])await hit('[data-add-part='+kind+']')
  await hit('[data-space-begin]')
  await hit('[data-space-start]')
  await q('[data-space-flight-status=pad]').waitFor()
  await q('[data-space-throttle]').press('End')
  await hit('[data-space-ignite]')
  await hit('[data-space-play]')
  await p.waitForFunction(()=>Number(document.querySelector('[data-space-time]').dataset.spaceTime)>=1)
  report.cadence=await p.evaluate(()=>new Promise(done=>{
    const time=()=>Number(document.querySelector('[data-space-time]').dataset.spaceTime)
    const startTime=time()
    let startTimestamp=null,last
    const deltas=[]
    function tick(ts){
      if(startTimestamp===null)startTimestamp=ts
      else deltas.push(ts-last)
      last=ts
      if(ts-startTimestamp<30000){requestAnimationFrame(tick);return}
      const n=deltas.length
      deltas.sort((a,b)=>a-b)
      const quantile=q=>Number(deltas[Math.ceil(q*n)-1].toFixed(2))
      done({startTime,endTime:time(),n,durationMs:Math.round(ts-startTimestamp),
        callbackHz:Number((1000*n/(ts-startTimestamp)).toFixed(2)),medianMs:quantile(.5),p95Ms:quantile(.95),
        p99Ms:quantile(.99),maxMs:quantile(1),over50ms:deltas.filter(t=>t>50).length})
    }
    requestAnimationFrame(tick)
  }))
  assert(report.cadence.endTime>report.cadence.startTime)
  await hit('[data-space-play]')
  await hit('[data-space-save]')
  await q(saved).waitFor()
  const head=await guest(p)
  const cdp=await context.newCDPSession(p)
  async function measure(cycles){
    await paint()
    await cdp.send('HeapProfiler.collectGarbage')
    await paint()
    await cdp.send('HeapProfiler.collectGarbage')
    const heap=await cdp.send('Runtime.getHeapUsage')
    const {documents,nodes,jsEventListeners}=await cdp.send('Memory.getDOMCounters')
    return {cycles,usedJSBytes:heap.usedSize,documents,nodes,jsEventListeners}
  }
  async function cycle(){
    for(const name of ['research','analysis','journal','flight','build']){
      await tab(name)
      if(name==='flight')await q('[data-space-play][aria-pressed=false]').waitFor()
      if(name==='build')await q(stage).waitFor()
    }
  }
  await cycle() // preload tabs; all snapshots are taken on the same screen
  report.memory=[await measure(0)]
  for(let i=1;i<=20;i++){
    await cycle()
    if(i%5===0)report.memory.push(await measure(i))
  }
  await cdp.detach()
  assert.deepEqual(await guest(p),head)
  assert(await q(saved).isVisible())
}

;(async()=>{
  if(shots)mkdirSync(shots,{recursive:true})
  const browser=await chromium.launch({args:keys?['--disable-webgl']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  report.chromium=browser.version()
  try{await test(browser);report.pass=true}
  finally{
    await browser.close()
    console.log(report)
    if(shots)writeFileSync(join(shots,report.test+'.json'),JSON.stringify(report,null,2)+'\n')
  }
})().catch(e=>{console.error(e);process.exitCode=1})
