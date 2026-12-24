// Production Web: Atlas, live experiments and measurements, without a Site server.
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const origin=(process.env.BAGYT_URL||'http://127.0.0.1:4179').replace(/\/$/,'')
const shots=process.env.BAGYT_SPACE_SHOTS
if(shots)require('node:fs').mkdirSync(shots,{recursive:true})
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
;(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    for(const lang of ['ru','kk']){
      const touch=lang==='kk'
      const ctx=await browser.newContext({viewport:touch?{width:360,height:740}:{width:1366,height:850},hasTouch:touch,isMobile:touch})
      const errors=[]
      await ctx.route(u=>u.origin!==origin&&!['blob:','data:'].includes(u.protocol),r=>{errors.push('external request');return r.abort()})
      const p=await ctx.newPage()
      p.on('pageerror',e=>errors.push(e.message))
      p.setDefaultTimeout(7500)
      const q=s=>p.locator(s)
      const click=async s=>{
        if(touch){await q(s).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await q(s).tap()}
        else await q(s).click()
      }
      const shot=async(name,s)=>{
        if(!shots)return
        await q(s).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
        await p.screenshot({path:join(shots,'preserved-'+lang+'-'+name+'.png')})
      }
      try{
        await p.goto(origin+'/?lang='+lang+'&topic=interest%3Aspace#atlas')
        await q('[data-space-flagship]').waitFor()
        assert.equal(await q('[data-flagship-tab]').count(),5)
        console.log(lang,await q('script[type=module][src]').first().getAttribute('src'))
        await click('[data-flagship-earth]')
        await q('[data-earth-globe]').waitFor()
        await click('[data-earth-mode=interior]')
        await click('[data-earth-layer=outer-core]')
        await q('[data-earth-layer=outer-core][aria-pressed=true]').waitFor()
        await shot('cut','[data-earth=interior]')
        await click('[data-earth-mode=motion]')
        await click('[data-earth-day="353.75"]')
        assert(Math.abs(Number(await q('[data-earth-daylight]').getAttribute('data-earth-daylight'))-7.65)<.04)
        await click('[data-space-home]')
        console.log(lang,'Earth interior and motion')
        await click('[data-flagship-tab=solar]')
        const planet=q('[data-solar-select]')
        for(const id of ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']){
          await planet.selectOption(id)
          await q('[data-bs-solar][data-planet='+id+']').waitFor()
        }
        await planet.selectOption('mars')
        await click('[data-solar-view=system]')
        await click('[data-solar-scale=linear]')
        await q('[data-bs-solar][data-distance=linear]').waitFor()
        await shot('solar','[data-bs-solar] canvas')
        const scene=q('[data-bs-solar] canvas')
        const yaw=await scene.getAttribute('data-yaw')
        await scene.press('ArrowRight')
        assert.notEqual(await scene.getAttribute('data-yaw'),yaw)
        await click('[data-solar-view=focus]')
        await q('[data-bs-solar][data-view=focus]').waitFor()
        await click('[data-solar-view=compare]')
        await q('[data-solar-pair]').selectOption('earth')
        assert.match(await q('[data-solar-ratio]').innerText(),/687\s*\/\s*365/)
        await shot('compare','[data-solar-ratio]')
        console.log(lang,'8 planet selections, linear system, change of camera, compare')
        await click('[data-flagship-tab=moon]')
        for(const [phase,lit] of [['new',0],['first',.5],['full',1],['third',.5]]){
          await click('[data-moon-phase='+phase+']')
          assert.equal(Number(await q('[data-moon-light]').getAttribute('data-moon-light')),lit)
        }
        await shot('moon','[data-flagship-moon] canvas')
        console.log(lang,'four phases')
        await click('[data-flagship-tab=lab]')
        const bench=q('canvas[data-lab-scene]')
        const before=await bench.screenshot()
        await bench.press('ArrowRight')
        assert(!before.equals(await bench.screenshot()))
        await click('[data-lab-sensor=camera]')
        await q('[data-lab-exposure]').press('Home')
        await q('[data-lab-forecast]').fill('6')
        await click('[data-lab-measure]')
        assert.match(await q('[data-lab-reading]').innerText(),/\b4\b/)
        await click('[data-lab-compare]')
        await click('[data-lab-point=mountain]')
        await q('[data-lab-forecast]').fill('18')
        await click('[data-lab-measure]')
        assert.match(await q('[data-lab-reading]').innerText(),/\b21\b/)
        assert.match(await q('[data-lab-comparison]').innerText(),/\+17\b/)
        await shot('observatory','[data-lab-comparison]')
        assert.deepEqual(errors,[])
        console.log(lang,'observatory: 4 to 21 (+17), no page errors')
      }catch(e){
        // The picture is for later; when it fails too, the reason itself must still be seen.
        console.log(lang,errors,String(e).slice(0,600))
        if(shots)await p.screenshot({path:join(shots,'preserved-'+lang+'-failed.png')}).catch(()=>{})
        console.log((await p.locator('body').innerText()).slice(-500))
        throw e
      }finally{await ctx.close()}
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
