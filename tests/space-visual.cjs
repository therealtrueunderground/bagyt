// Opt-in production Web A/B. Use the same immutable BAGYT_SPACE_RECORDINGS
// from space-browser.cjs --guided and BAGYT_LUNAR_PROJECTS from
// space-lunar-expedition.mjs on both builds. BAGYT_SPACE_SHOTS is an output
// directory. Run --baseline and --baseline-return first, then point BAGYT_SPACE_BASELINE to it.
// --touch covers 360px RU + KK touch Web (not Android), --no-gl the real
// Chromium --disable-webgl fallback, --return the long restore pause test,
// --cadence a separate 5 s unrecorded browser rAF sample while coasting,
// --liftoff an uncut recording through the first visible lesson checkpoint.
// --baseline-sky reopens the 16 km reference to sample actual canvas rows.
// --preview checks a new project before starting the first experiment.
// --touch-focus opens a new lesson in Web fullscreen via taps (RU + KK).
// UI import only: no simulator, storage, request response or clock injection.
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs')
const {join}=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const {guest}=require('./lunar-guests.cjs')
const {BAGYT_SPACE_RECORDINGS:earth,BAGYT_LUNAR_PROJECTS:moon,
  BAGYT_SPACE_SHOTS:out,BAGYT_SPACE_BASELINE:reference}=process.env
const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4179')
assert.match(url.href,/^http:\/\/127\.0\.0\.1(?::\d+)?\/$/)
const mode=process.argv[2]
assert(process.argv.length<=3 && [undefined,'--baseline','--baseline-return','--baseline-sky','--no-gl','--touch','--return','--cadence','--liftoff','--preview','--touch-focus'].includes(mode))
const fresh=mode==='--preview'||mode==='--touch-focus'
const baseline=mode?.startsWith('--baseline'), touch=mode?.startsWith('--touch')??false, fallback=mode==='--no-gl'
const viewport=touch?{width:360,height:740}:{width:1440,height:900}
const digest=text=>createHash('sha256').update(text).digest('hex')
const nextPaint=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
const same=(a,b)=>assert(Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),a+' vs '+b)

async function cycle(p){
  // Measure retained JS state after GC, not total process or GPU memory.
  const cdp=await p.context().newCDPSession(p)
  const q=s=>p.locator(s)
  const usage=async()=>{
    await cdp.send('HeapProfiler.collectGarbage')
    const {usedSize}=await cdp.send('Runtime.getHeapUsage')
    return {usedSize,...await cdp.send('Memory.getDOMCounters')}
  }
  const sample=[]
  for(let i=1;i<=10;i++){
    await q('[data-space-tab=build]').click()
    await q('[data-space-viewport]').waitFor()
    await q('[data-space-tab=flight]').click()
    await q('[data-space-play][aria-pressed=false]').waitFor()
    await nextPaint(p)
    assert.equal(await q('[data-space-console]').count(),1)
    assert.equal(await q('.space-craft').count(),1)
    if([1,5,10].includes(i))sample.push({cycle:i,...await usage()})
  }
  console.log({retained:sample})
  await cdp.detach()
}

// Sample the existing backdrop canvas, not a screenshot or a synthetic frame.
// Avoid the limb itself. Centre and flanking strips make a striped gradient
// distinguishable from a smooth 8-bit ramp even behind the separate craft.
async function inspectRamp(p){
  const ramp=await p.locator('.space-screen > canvas').first().evaluate(c=>{
    const {width:w,height:h}=c
    const top=Math.floor(h*.30),bottom=Math.floor(h*.60)
    const columns=[.30,.50,.70].map(frac=>{
      const x=Math.floor(w*frac)
      const rgba=c.getContext('2d').getImageData(x,top,1,bottom-top).data
      const rgb=Array.from({length:bottom-top},(_,i)=>Array.from(rgba.slice(i*4,i*4+3)))
      const jumps=rgb.slice(1).map((row,i)=>Math.max(...row.map((v,k)=>Math.abs(v-rgb[i][k]))))
      return {x,worst:Math.max(...jumps),overTwo:jumps.filter(d=>d>2).length,colors:new Set(rgb.map(String)).size,rgb}
    })
    return {w,h,top,bottom,columns}
  })
  console.log('16km ramp',ramp.columns.map(({rgb,...stats})=>stats))
  writeFileSync(join(out,'high-ramp.json'),JSON.stringify(ramp))
}

async function scene(browser,name,lang='ru'){
  const lunar=['surface','capture','return'].includes(name)
  const prefix=(touch?lang+'-':fallback?'fallback-':'')+name
  const ctx=await browser.newContext({viewport,hasTouch:touch,isMobile:touch,
    recordVideo:mode==='--liftoff'?{dir:join(out,'recording'),size:viewport}:undefined})
  const errors=[]
  const foreign=u=>u.origin!==url.origin && !['blob:','data:'].includes(u.protocol)
  ctx.on('request',r=>{if(foreign(new URL(r.url())))errors.push('external request '+r.url())})
  await ctx.route(foreign,r=>r.abort())
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  p.on('websocket',()=>errors.push('unexpected socket'))
  const q=s=>p.locator(s)
  const hit=s=>touch?q(s).tap():q(s).click()
  const shot=async camera=>{
    if(!out)return
    if(camera==='details'||camera==='credits'){
      await q(camera==='details'?'[data-space-sky]':'[data-space-sky-credits]').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    }else await q('[data-space-studio]').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
    await nextPaint(p)
    await p.screenshot({path:join(out,prefix+'-'+camera+'.png')})
  }
  const state=()=>q('[data-space-console]').evaluate(console=>({
    time: Number(console.querySelector('[data-space-time]').dataset.spaceTime),
    instruments:Object.fromEntries([...console.querySelectorAll('[data-space-reading]')].map(e=>
      [e.dataset.spaceReading,e.dataset.value===undefined?null:Number(e.dataset.value)])),
    controls:[...console.querySelectorAll('.space-pilot :is(input,select,button)')].map(e=>
      [e.value,e.checked??null,e.getAttribute('aria-pressed')])
  }))
  try{
    await p.goto(url.href+'#projects')
    if(lang==='kk'){
      await hit('.v1-top > button:last-child')
      await q('.web-settings select').selectOption('kk')
      await q('.v1-shell[lang=kk]').waitFor()
      await p.goto(url.href+'#projects')
    }
    const bundle=await q('script[type=module][src]').first().getAttribute('src')
    assert.match(bundle,/^\/assets\/.*-[\w-]+\.js$/)
    if(fresh){
      await hit('.v1-nav [data-section=workshop]')
      await hit('[data-v1-start-tool=lunar]')
      await q('[data-space-count="0"]').waitFor()
      await q('[data-save=saved]').waitFor({state:'attached'})
      await hit('.space-top-actions button:not([data-space-save])')
      await p.waitForFunction(()=>document.fullscreenElement?.matches('[data-space-studio]'))
      await hit('[data-space-training-toggle]')
      for(const kind of ['command','tank','engine'])await hit('[data-add-part='+kind+']')
      await q('[data-space-count="3"]').waitFor()
      if(lang==='kk'){
        assert.match(await q('[data-space-begin]').innerText(),/Стартқа/)
        assert.match(await q('.space-lesson-banner:has([data-space-training-toggle])').innerText(),/Стартқа/)
      }
      await hit('[data-space-begin]')
      await q('[data-space-start]:enabled').waitFor()
      await q('[data-space-celestial-body=earth]').waitFor()
      assert.equal(await q('[data-space-flight-status]').count(),0)
      assert.equal(await q('[data-sky-pad]').count(),0)
      await shot('preview')
      await hit('[data-space-start]')
      await q('[data-space-flight-status=pad]').waitFor()
      await hit('[data-space-save]')
      await q('[data-space-save]:disabled').waitFor()
      await q('[data-save=saved]').waitFor({state:'attached'})
      const [head]=await guest(p)
      const lab=JSON.parse(head.text).extensions['space-lab-v1']
      assert.equal(lab.goal.name,'')
      assert.equal(lab.current.ticks,0)
      await shot('fresh')
      if(touch){
        const exit='.space-top-actions button:not([data-space-save])'
        assert.equal(await q(exit).innerText(),lang==='ru'?'Выйти':'Шығу')
        const before=await state()
        const scene=await q('.space-screen').boundingBox()
        const steer='[data-space-steer=KeyW]'
        await q(steer).scrollIntoViewIfNeeded()
        await nextPaint(p)
        assert(await q('.space-console').evaluate(el=>el.scrollTop>0))
        assert.deepEqual(await q('.space-screen').boundingBox(),scene)
        for(const selector of [exit,'[data-space-tab=build]','[data-space-tab=analysis]',steer,'.space-hud']){
          const visible=await q(selector).evaluate(el=>{
            const r=el.getBoundingClientRect()
            return r.left>=0&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth&&
              el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
          })
          assert(visible,'obscured fullscreen control: '+selector)
        }
        await p.screenshot({path:join(out,prefix+'-steering.png')})
        await hit('[data-space-camera=map]')
        await hit('[data-space-camera=near]')
        await hit('[data-space-tab=analysis]')
        await q('[data-space-tab=analysis][aria-pressed=true]').waitFor()
        await hit('[data-space-tab=flight]')
        await q('[data-space-flight-status=pad]').waitFor()
        assert.deepEqual(await state(),before)
        await hit(exit)
        await p.waitForFunction(()=>!document.fullscreenElement)
        assert.deepEqual(await guest(p),[head])
        console.log({lang,fullscreen:scene,restored:true})
      }
      assert.deepEqual(errors,[])
      console.log({bundle,newLesson:lab.training,goalName:lab.goal.name,ticks:lab.current.ticks})
      return
    }
    const path=join(lunar?moon:earth,name+'.json')
    const source=readFileSync(path,'utf8')
    const initial=JSON.parse(source).extensions['space-lab-v1']
    assert.equal(JSON.parse(source).extensions['bagyt-work-kind-v1'],'lunar')
    await q('input[type=file][accept*=".json"]').setInputFiles(path)
    await hit('[data-action=accept-import]')
    const started=performance.now()
    if(name==='return'&&!baseline){
      const toggle='[data-space-restore-toggle]', progress='[data-space-restore-ticks]'
      await q(toggle).waitFor()
      await p.waitForFunction(()=>document.querySelector('[data-space-restore-ticks]')?.position>=.2)
      await hit(toggle)
      await q(toggle+'[aria-pressed=true]').waitFor()
      assert.equal(await q('.space-screen-restoring').textContent(),await q('.space-restore [role=status]').textContent())
      const tick=await q(progress).getAttribute('data-space-restore-ticks')
      assert(Number(tick)>0&&Number(tick)<initial.current.ticks)
      await shot('pause')
      await p.waitForTimeout(600)
      assert.equal(await q(progress).getAttribute('data-space-restore-ticks'),tick)
      await hit(toggle)
      console.log({pausedAt:tick,total:initial.current.ticks})
    }
    await q('[data-space-play][aria-pressed=false]').waitFor({timeout:90000})
    const restoreMs=Math.round(performance.now()-started)
    if(!touch)await hit('.space-top-actions button:not([data-space-save])')
    await q('[data-space-camera=near][aria-pressed=true]').waitFor()
    await nextPaint(p)
    const heads=await guest(p)
    assert.equal(heads.length,1)
    assert.deepEqual(JSON.parse(heads[0].text).extensions['space-lab-v1'],initial)
    const before=await state()
    assert.equal(before.time,initial.current.ticks*.05)
    if(!baseline){
      const site=q('[data-space-launch-site=baikonur]')
      await site.waitFor()
      const label=lang==='ru'?/Байконур.*Казахстан/u:/Байқоңыр.*Қазақстан/u
      assert.match(await site.innerText(),label)
      const isPad=await q('[data-space-flight-status=pad]').count()===1
      assert.equal(isPad,name==='pad')
      assert.equal(await q('[data-sky-pad]').count(),Number(isPad))
      if(isPad)assert.match(await q('[data-sky-pad]').textContent(),lang==='ru'?/Байконур/u:/Байқоңыр/u)
    }
    if(name==='capture'||name==='orbit')assert.equal(await q('[data-space-orbit]').getAttribute('data-space-orbit'),'yes')
    if(lunar)await q('[data-space-lunar-phase='+(name==='capture'?'orbit':name==='return'?'landed':'surface')+']').waitFor()
    if(name==='return'&&!baseline){
      assert.equal(await q('[data-space-ignite]').isEnabled(),false)
      assert.doesNotMatch(await q('.space-console').innerText(),/включи его вручную/i)
    }
    const {altitude,speed}=before.instruments
    const pair={source:digest(source),viewport,...before}
    if(reference&&!baseline){
      const old=JSON.parse(readFileSync(join(reference,name+'.json'),'utf8'))
      assert.deepEqual(pair,{...old,viewport},'state drift at '+prefix)
    }
    if(out)writeFileSync(join(out,prefix+'.json'),JSON.stringify(pair))
    if(touch){
      const clipped=await q('[data-space-studio]').evaluate(el=>[...el.querySelectorAll('.space-scope,[data-space-launch-site],.space-screen,.space-hud,.space-console,.space-camera button')]
        .filter(e=>{const {left,right}=e.getBoundingClientRect();return left<-.5||right>innerWidth+.5}).map(e=>e.className))
      assert.deepEqual(clipped,[])
    }
    if(fallback){
      const pixels=await q('.space-craft').evaluate(c=>{
        const ctx=c.getContext('2d')
        if(!ctx)return 0
        const data=ctx.getImageData(0,0,c.width,c.height).data
        let filled=0
        for(let i=3;i<data.length;i+=4)if(data[i])filled++
        return filled
      })
      assert(pixels>200,'software craft empty')
    }
    await shot('near')
    if(name==='high')await inspectRamp(p)
    if(mode==='--liftoff'){
      // The imported lesson is at tick zero. Use real UI, not a movie made
      // from stills. Only the visible warp switch changes the time scale.
      assert.equal(before.time,0)
      await q('[data-space-throttle]').press('End')
      await hit('[data-space-ignite]')
      await hit('[data-space-play]')
      await q('[data-space-flight-status=flight]').waitFor()
      await q('[data-sky-pad]').waitFor({state:'detached'})
      await p.waitForFunction(()=>Number(document.querySelector('[data-space-time]').dataset.spaceTime)>1.5)
      await q('[data-space-warp]').selectOption('5')
      await p.waitForFunction(()=>Number(document.querySelector('[data-space-time]').dataset.spaceTime)>9)
      await q('[data-space-warp]').selectOption('20')
      await q('[data-space-training-step=turn]').waitFor({timeout:30000})
      await q('[data-space-play][aria-pressed=false]').waitFor()
      const terminal=await state()
      assert(terminal.instruments.altitude>=71000)
      if(reference)assert.deepEqual(terminal.instruments,JSON.parse(readFileSync(join(reference,'thin.json'),'utf8')).instruments)
      await shot('turn')
      await p.waitForTimeout(700)
      assert.deepEqual(await guest(p),heads)
      assert.deepEqual(errors,[])
      console.log({bundle,time:terminal.time,altitude:terminal.instruments.altitude,speed:terminal.instruments.speed})
      return
    }
    if(!baseline)await inspectSky(p,name,altitude,speed,shot,touch)
    for(const cam of ['map','transfer','near']){
      await hit('[data-space-camera='+cam+']')
      await q('[data-space-camera='+cam+'][aria-pressed=true]').waitFor()
      assert.deepEqual(await state(),before)
      if(cam==='map'&&['orbit','surface','capture'].includes(name))await shot(cam)
    }
    if(!mode&&name==='orbit'){
      await cycle(p)
      assert.deepEqual(await state(),before)
      await shot('cycles')
    }
    if(!mode&&name==='ascent'){
      // Continue the imported attempt on the real controls. This is deliberately
      // after A/B comparison, in an isolated profile with no manual save.
      const summary=q('[data-space-sky] > summary')
      await summary.press('Enter')
      const read=async key=>Number(await q('[data-sky-'+key+']').getAttribute('data-value'))
      const density=await read('density'),pressure=await read('pressure')
      await hit('[data-space-ignite]')
      await hit('[data-space-play]')
      await p.waitForFunction(t=>Number(document.querySelector('[data-space-time]').dataset.spaceTime)>t+1,before.time)
      await hit('[data-space-play]')
      await q('[data-space-sky][open]').waitFor()
      assert((await state()).instruments.altitude>altitude)
      assert(await read('density')<density)
      assert.notEqual(await read('pressure'),pressure)
    }
    if(mode==='--cadence'){
      await hit('[data-space-play]')
      const cadence=await p.evaluate(()=>new Promise(resolve=>{
        const gaps=[],readings=new Set()
        let start,last
        function sample(ts){
          start??=ts
          if(last!==undefined)gaps.push(ts-last)
          last=ts
          readings.add(Number(document.querySelector('[data-space-time]').dataset.spaceTime))
          if(ts-start<5000)return requestAnimationFrame(sample)
          gaps.sort((a,b)=>a-b)
          const ms=q=>Number(gaps[Math.ceil(q*gaps.length)-1].toFixed(2))
          resolve({duration:Math.round(ts-start),intervals:gaps.length,hudUpdates:readings.size,
            median:ms(.5),p95:ms(.95),p99:ms(.99),max:ms(1)})
        }
        requestAnimationFrame(sample)
      }))
      await hit('[data-space-play]')
      assert((await state()).time>before.time&&cadence.hudUpdates>1)
      console.log({cadence})
    }
    assert.deepEqual(await guest(p),heads)
    assert.deepEqual(errors,[])
    console.log(prefix,{bundle,restoreMs,ticks:initial.current.ticks,altitude,speed})
  }catch(e){
    console.error(prefix,errors,(await p.locator('body').innerText()).slice(-550))
    await p.screenshot({path:join(out,prefix+'-failed.png')}).catch(()=>{})
    throw e
  }finally{
    await ctx.close()
    if(mode==='--liftoff')console.log('UI recording',await p.video().path())
  }
}

async function inspectSky(p,name,h,v,shot,touch){
  const moon=name==='surface'||name==='capture'
  const q=s=>p.locator(s)
  const sky='[data-space-sky]'
  const target=moon?'moon':h>=120000?'vacuum':'air'
  assert.equal(await q(sky).getAttribute('data-space-sky'),target)
  async function measure(key){
    const field=await q('[data-sky-'+key+']').getAttribute('data-value')
    assert(field!==null&&field!==''&&Number.isFinite(+field))
    return Number(field)
  }
  const rho=target==='air'?1.225*Math.exp(-h/7400):0
  same(await measure('density'),rho)
  same(await measure('pressure'),.5*rho*v*v)
  // A few nanometres of radial rounding produce centimetres at the horizon.
  const distance=await measure('horizon')
  if(h<1e-6)assert(distance<4)
  else same(distance,Math.sqrt(h*(h+2*(moon?1737400:6371000))))
  same(await measure(moon?'moon':'earth'),h)
  if(moon)assert(await measure('earth')>370000000)
  const canvas=q('[data-space-celestial-body]')
  assert.equal(await canvas.getAttribute('data-space-celestial-body'),moon?'moon':'earth')
  const scene=await canvas.evaluate(c=>{
    const {spaceCelestialDensity,spaceCelestialAltitude,spaceCelestialHorizon,spaceCelestialStars}=c.dataset
    const rgb=c.getContext('2d').getImageData(0,0,14,9).data
    const median=i=>rgb.filter((_,k)=>k%4===i).sort()[63]
    return {altitude:Number(spaceCelestialAltitude),density:Number(spaceCelestialDensity),
      stars:Number(spaceCelestialStars),horizon:Number(spaceCelestialHorizon),sky:[0,1,2].map(median)}
  })
  same(scene.altitude,h)
  same(scene.density,rho)
  assert(scene.horizon>0&&scene.horizon<1)
  assert(scene.stars>=0&&scene.stars<=1)
  if(name==='pad')assert(scene.sky[2]>120&&scene.sky[0]<scene.sky[2]&&scene.stars===0)
  if(target!=='air')assert(scene.sky.every(c=>c<8)&&scene.stars>0)
  console.log(name,scene)
  const summary=q(sky+' > summary')
  if(touch)await summary.tap()
  else await summary.press('Enter')
  await q(sky+'[open]').waitFor()
  if(name==='pad'||!touch&&['ascent','capture'].includes(name))await shot('details')
  await summary.click()
  if(name==='pad'){
    const credit=q('[data-space-sky-credits]')
    const heading=credit.locator('summary')
    await heading.press('Enter')
    await q('[data-space-sky-credits][open]').waitFor()
    const links=await credit.locator('a').count()
    assert(links>=3)
    assert.equal(await credit.locator('a[rel~="noopener"][rel~="noreferrer"]').count(),links)
    await shot('credits')
    await heading.press('Enter')
  }
}

;(async()=>{
  assert(out,'Set BAGYT_SPACE_SHOTS to a new test output directory')
  mkdirSync(out,{recursive:true})
  const browser=await chromium.launch({args:fallback?['--disable-webgl']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    console.log({browser:browser.version(),viewport})
    const names=mode==='--baseline-sky'?['high']:mode?.endsWith('-return')?['return']:mode==='--cadence'?['orbit']:mode==='--liftoff'||fresh?['pad']:
      touch||fallback?['pad','ascent','thin','orbit','surface']:['pad','ascent','high','thin','orbit','capture','surface']
    for(const lang of touch?['ru','kk']:['ru'])for(const name of names)await scene(browser,name,lang)
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})