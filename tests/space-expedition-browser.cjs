// By default: the builder, validation, manual interruption and switches.
// The whole flight to the Moon and back, about three minutes on a graphics card:
// BAGYT_GPU=1 BAGYT_URL=http://127.0.0.1:4179/ node tests/space-expedition-browser.cjs
// Walk the fictional space-lunar-expedition.mjs experiment in a new Web guest,
// with actual controls, no imported files, clock mocks or injected state.
// This tests feasibility of input, NOT independent human discovery of a route.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const {guest}=require('./lunar-guests.cjs')
const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4179')
assert.match(url.href,/^http:\/\/127\.0\.0\.1(?::\d+)?\/$/)
const quick=!process.env.BAGYT_GPU
const shots=process.env.BAGYT_SPACE_SHOTS

async function main(){
  const browser=await chromium.launch({args:process.env.BAGYT_GPU?['--enable-gpu','--ignore-gpu-blocklist','--use-angle=gl-egl']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const context=await browser.newContext({viewport:{width:1280,height:880}})
  const errors=[]
  await context.route(u=>u.origin!==url.origin&&!['blob:','data:'].includes(u.protocol),r=>{
    errors.push('unexpected origin');return r.abort()
  })
  const page=openHidden(await context.newPage())
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',()=>errors.push('unexpected websocket'))
  page.setDefaultTimeout(9000)
  const q=s=>page.locator(s),click=s=>q(s).click()
  const hud=q('[data-space-time]'),clock=async()=>Number(await hud.getAttribute('data-space-time'))
  const play=q('[data-space-play]'),start=performance.now()
  const seconds=()=>Math.round((performance.now()-start)/100)/10
  const duration=q('[data-space-duration]'),run=q('[data-space-run-for]')
  async function shot(name,focus){
    if(!shots)return
    if(focus)await q(focus).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await page.screenshot({path:join(shots,'expedition-'+name+'.png')})
  }
  async function build(){
    await page.goto(url.href+'#workshop')
    await click('[data-v1-start-tool=lunar]')
    await q('[data-space-count="0"]').waitFor()
    const bundle=await q('script[type=module][src]').first().getAttribute('src')
    if(!quick)assert.match(bundle,/^\/assets\/.*-[\w-]+\.js$/)
    console.log({bundle,quick,chromium:browser.version()})
    let count=0
    async function add(kind,fill){
      await click('[data-add-part='+kind+']')
      await q('[data-space-count="'+(++count)+'"]').waitFor()
      if(fill){
        const input=q('[data-inspector-fill]')
        await input.fill(String(fill));await input.press('Tab')
      }
    }
    for(const kind of ['command','parachute','shield','separator','dock','tank','engine',
      'separator','lander','tank','engine','separator','tank','engine','separator',
      'tank','engine','separator','tank','body','engine'])await add(kind,count===5?7:count===9?18:undefined)
    for(const sign of ['−','+']){
      for(const [kind,row,axis='X'] of [['solar',6],['legs',9],['science',10],['tank',16],['engine',17],
        ['tank',19],['engine',20],['engine',21],['tank',19,'Z'],['engine',21,'Z']]){
        await add(kind)
        const menu='.sb-inspect details:has([data-move-to])'
        if(!await q(menu+'[open]').count())await click(menu+' > summary')
        const target=sign+axis+' на p'+row
        const list=q('[data-move-to]')
        assert((await list.locator('option').allTextContents()).includes(target),kind+' → '+target)
        await list.selectOption({label:target})
      }
    }
    assert.equal(count,41)
    await shot('build','[data-space-builder]')
    await click('[data-space-begin]');await click('[data-space-start]')
    await q('[data-space-flight-status=pad]').waitFor()
    assert.equal(await clock(),0)
    await q('[data-space-warp]').selectOption('5000')
    await click('[data-space-timer] > summary')
    for(const bad of ['','0','-1','0,04','0.051','604800.05','1e3']){
      await duration.fill(bad)
      assert(await run.isDisabled(),bad+' must not silently round')
    }
    await duration.fill('0,05')
    assert(await run.isEnabled())
    console.log({assembled:count,elapsed:seconds()})
  }

  let ticks=0
  const commands=[]
  async function power(percent){
    const ignite=q('[data-space-ignite]'),throttle=q('[data-space-throttle]')
    if(percent>0&&+await throttle.inputValue()!==percent){
      // Use ordinary keyboard increments on the visible slider.
      await throttle.press('End')
      for(let d=100-percent;d>=10;d-=10)await throttle.press('PageDown')
      for(let i=0;i<(100-percent)%10;i++)await throttle.press('ArrowLeft')
      assert.equal(+await throttle.inputValue(),percent)
    }
    if((await ignite.getAttribute('aria-pressed')==='true')!==(percent>0))await ignite.click()
  }
  async function check(delta,percent,pitch,flags){
    ticks+=Math.round(delta*20)
    await q('[data-space-play][aria-pressed=false]').waitFor({timeout:delta>86400?220000:30000})
    assert.equal(await clock(),ticks*.05,'paused time after '+delta+' s')
    assert.notEqual(await hud.getAttribute('data-space-flight-status'),'crashed')
    commands.push([ticks,percent/100,pitch,0,0,9|flags])
  }
  async function hold(delta,percent=0,pitch=0,science=false){
    await power(percent)
    const dir=q('[data-space-direction]')
    await dir.selectOption(pitch>0?'KeyW':pitch<0?'KeyS':'')
    if(pitch)await q('[data-space-deflection]').selectOption(String(Math.abs(pitch)*8))
    await duration.fill(String(delta))
    if(pitch===-.625)await shot('fraction','[data-space-timer]')
    await run.click()
    await check(delta,percent,pitch,science?16:0)
  }
  async function action(kind,bit,percent=0){
    await power(percent)
    await click('[data-space-'+kind+']')
    await check(.05,percent,0,bit)
  }
  async function phase(name){
    const selector='[data-space-lunar-phase='+name+']'
    await q(selector).waitFor()
    console.log({name,ticks,seconds:await clock(),elapsed:seconds()})
    await shot(name,selector)
  }
  async function archive(){
    await click('[data-space-finish]');await click('[data-space-save]')
    await q('[data-space-save]:disabled').waitFor()
    await q('[data-save=saved]').waitFor({state:'attached'})
    const rows=await guest(page)
    assert.equal(rows.length,1)
    const lab=JSON.parse(rows[0].text).extensions['space-lab-v1']
    assert.equal(lab.current,null)
    assert.equal(lab.attempts.length,1)
    const [attempt]=lab.attempts
    assert.equal(attempt.source,null)
    assert.equal(attempt.design.parts.length,41)
    assert.equal(attempt.ticks,ticks)
    assert.deepEqual(attempt.commands,commands)
    assert.deepEqual(errors,[])
    console.log({ticks,commands:commands.length,revision:rows[0].revision,elapsed:seconds()})
  }
  try{
    if(shots)mkdirSync(shots,{recursive:true})
    await build()
    if(quick){
      await hold(.05,46,-.625)
      await action('stage',2,100)
      await q('[data-space-warp]').selectOption('1')
      await duration.fill('60')
      await run.click()
      await q('[data-space-play][aria-pressed=true]').waitFor()
      await page.waitForFunction(()=>+document.querySelector('[data-space-time]').dataset.spaceTime>.2)
      await play.click()
      const paused=await clock()
      assert(paused>.2&&paused<60)
      await page.waitForTimeout(300)
      assert.equal(await clock(),paused)
      ticks=Math.round(paused*20)
      commands.push([ticks,1,-.625,0,0,9])
      // Normal play after cancellation must have no held virtual axis.
      await play.click()
      await page.waitForFunction(t=>+document.querySelector('[data-space-time]').dataset.spaceTime>t,paused)
      await play.click()
      ticks=Math.round(await clock()*20)
      commands.push([ticks,1,0,0,0,9])
      await archive()
      return
    }
    await hold(157,100);await hold(8.7,100,1);await hold(37.5,100)
    await action('stage',2,100);await hold(284.45,100)
    await action('stage',2,100);await hold(80.25,100)
    assert.equal(await hud.getAttribute('data-space-orbit'),'yes')
    console.log({earthOrbit:ticks,elapsed:seconds()})
    await shot('earth-orbit','[data-space-timer]')
    await hold(3062);await hold(13.1,0,-1);await hold(11.9);await hold(153.5,100);await hold(.05,46)
    await hold(240881.45)
    await phase('capture')
    await hold(10.15,0,-1);await hold(.05,0,-.625);await hold(49.8)
    await hold(31.2,100);await hold(.05,50);await action('stage',2)
    await phase('orbit')
    await action('lunar-separate',32)
    await hold(.4,100);await hold(2268.25);await hold(12.15,0,1);await hold(19.6)
    await hold(24.9,80);await hold(.05,32);await hold(9,0,1);await hold(22.4);await hold(1.55,79);await hold(5)
    await phase('surface')
    const science=q('[data-space-lunar-phase=surface] input[type=checkbox]')
    await science.check();await hold(60,0,0,true);await science.uncheck()
    assert.equal(Number(await q('[data-space-reading=samples]').getAttribute('data-value')),60)
    await shot('research','[data-space-lunar-phase=surface]')
    await hold(6649.3);await hold(6.6,80);await hold(.05,48);await hold(9,0,1)
    await hold(343.35);await hold(1.5,49);await hold(24.1,50);await hold(.05,30)
    await phase('rendezvous')
    await action('lunar-dock',64)
    await phase('docked')
    await action('stage',2);await hold(7.4,0,1);await hold(1388.6);await hold(10.8,80)
    await hold(282354.5)
    await phase('returning')
    await hold(15,0,-1);await hold(5);await hold(.55,50);await action('stage',2);await hold(1657.5)
    await action('deploy',4)
    await play.click()
    await check(701.4,0,0,0)
    await phase('landed')
    assert.equal(ticks,10807591)
    assert(await play.isDisabled())
    assert.equal(Number(await q('[data-space-reading=samples]').getAttribute('data-value')),60)
    await archive()
  } catch(error){
    console.error({ticks,errors,screen:(await q('.space-console').innerText({timeout:500}).catch(()=>'')).slice(0,800)})
    await shot('failed').catch(()=>{})
    throw error
  } finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
