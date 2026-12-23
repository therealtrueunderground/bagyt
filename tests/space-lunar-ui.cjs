// Opt-in: serve the production Web build on loopback, and use a project
// exported by space-lunar-expedition.mjs at the lunar landing (default) or
// before docking (BAGYT_LUNAR_PHASE=rendezvous) or after Earth landing
// (BAGYT_LUNAR_PHASE=return). At rendezvous BAGYT_DOCK_AT_PAUSE=1 checks
// the precise one-step action, offline resume and archived trace. The app
// imports and replays the real commands; no coordinates or storage are seeded.
const siteSection=require('./site-section.cjs')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const {guest}=require('./lunar-guests.cjs')

async function main(){
  const fixture=process.env.BAGYT_LUNAR_PROJECT
  if(!fixture)throw new Error('Set BAGYT_LUNAR_PROJECT to a recorded lunar checkpoint JSON')
  const phase=process.env.BAGYT_LUNAR_PHASE||'surface'
  assert(['surface','rendezvous','return'].includes(phase))
  const atPause=process.env.BAGYT_DOCK_AT_PAUSE==='1'
  assert(!atPause || phase==='rendezvous')
  const extensions=JSON.parse(readFileSync(fixture,'utf8')).extensions
  assert.equal(extensions['bagyt-work-kind-v1'],'lunar')
  const initial=extensions['space-lab-v1'].current
  const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4179')
  assert.match(url.href,/^http:\/\/127\.0\.0\.1(?::\d+)?\/$/)
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    const context=await browser.newContext({viewport:{width:1280,height:880}})
    const p=await context.newPage()
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(url.href+'#projects')
    await p.locator('input[type=file][accept*=".json"]').setInputFiles(fixture)
    await p.locator('[data-action=accept-import]').click()
    const station=p.locator(`[data-space-lunar-phase=${phase==='return'?'landed':phase}]`)
    const started=performance.now()
    await station.waitFor({timeout:90000})
    const elapsed=performance.now()-started
    const hud=p.locator(`[data-space-flight-status=${phase==='rendezvous'?'flight':'landed'}]`)
    const initialTime=Number(await hud.getAttribute('data-space-time'))
    assert.equal(initialTime,initial.ticks*.05)
    if(phase==='return'){
      assert.equal(await p.locator('[data-space-play]').isEnabled(),false,'Earth touchdown must stop the flight')
      if(process.env.BAGYT_LUNAR_SHOT)await p.screenshot({path:process.env.BAGYT_LUNAR_SHOT})
      await p.locator('[data-space-finish]').click()
      await p.locator('[data-space-save]').click()
      await p.locator('[data-space-save]:disabled').waitFor()
      await p.locator('[data-save=saved]').waitFor({state:'attached'})
      const rows=await guest(p)
      assert.equal(rows.length,1)
      const lab=JSON.parse(rows[0].text).extensions['space-lab-v1']
      assert.equal(lab.current,null)
      assert.deepEqual(lab.attempts,[initial])
      assert.deepEqual(errors,[])
      console.log({phase,archivedTicks:initial.ticks,checkpointRestoreMs:Math.round(elapsed),revision:rows[0].revision})
      return
    }
    assert.equal(await station.locator('[data-space-lunar-dock]').isEnabled(),phase==='rendezvous')
    if(phase==='surface'){
      const samples=station.locator('p').filter({hasText:'Время замеров:'})
      const measurement=async()=>Number((await samples.innerText()).match(/:\s*([\d,.]+)\s*с/u)?.[1].replace(',','.'))
      const before=await measurement()
      assert(Number.isFinite(before))
      await station.locator('input[type=checkbox]').check()
      await p.locator('[data-space-play]').click()
      await p.waitForFunction(t=>Number(document.querySelector('[data-space-time]')?.dataset.spaceTime)>=t+.75,initialTime)
      await p.locator('[data-space-play]').click()
      assert(await measurement()>before,'surface instrument must accumulate measured time')
    }else if(atPause){
      const play=p.locator('[data-space-play]')
      assert.equal(await play.getAttribute('aria-pressed'),'false')
      await p.locator('[data-space-warp]').selectOption('5000')
      await p.locator('[data-space-throttle]').press('End')
      await p.locator('[data-space-ignite]').click()
      assert.equal(await p.locator('[data-space-ignite]').getAttribute('aria-pressed'),'true')
      await station.locator('[data-space-dock-paused]').waitFor()
      await station.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      if(process.env.BAGYT_LUNAR_SHOT)await p.screenshot({path:process.env.BAGYT_LUNAR_SHOT+'.before.png'})
      await station.locator('[data-space-lunar-dock]').click()
      await p.locator('[data-space-lunar-phase=docked]').waitFor({timeout:5000})
      assert.equal(await p.locator('[data-space-ignite]').getAttribute('aria-pressed'),'false')
      assert.equal(await p.locator('[data-space-lunar-dock]').isEnabled(),false)
      assert.equal(await play.getAttribute('aria-pressed'),'false')
      assert.equal(await p.locator('[data-space-warp]').inputValue(),'5000')
      assert.equal(Number(await hud.getAttribute('data-space-time')),(initial.ticks+1)*.05)
      assert.equal(Number(await p.locator('[data-space-reading=flow]').getAttribute('data-value')),0)
    }else{
      await p.locator('[data-space-throttle]').press('Home')
      await p.locator('[data-space-play]').click()
      await station.locator('[data-space-lunar-dock]').click({timeout:5000})
      await p.locator('[data-space-lunar-phase=docked]').waitFor({timeout:5000})
      await p.locator('[data-space-play]').click()
    }
    await p.locator('[data-space-save]').click()
    await p.locator('[data-space-save]:disabled').waitFor()
    await p.locator('[data-save=saved]').waitFor({state:'attached'})
    const rows=await guest(p)
    assert.equal(rows.length,1)
    const {current}=JSON.parse(rows[0].text).extensions['space-lab-v1']
    assert(current.ticks>initial.ticks)
    assert.equal(current.id,initial.id)
    assert.deepEqual(current.design,initial.design)
    const bit=phase==='surface'?4:6
    assert(current.commands.some(c=>c[0]>initial.ticks&&c[5]&(1<<bit)),'the new operation was recorded as a flight command')
    if(process.env.BAGYT_LUNAR_SHOT){
      if(atPause)await p.locator('[data-space-lunar-phase=docked]').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await p.screenshot({path:process.env.BAGYT_LUNAR_SHOT})
    }
    if(atPause){
      const last=initial.commands.at(-1)
      const dockFlags=(last[5]&25)|64 // preserve stabilization, solar and science
      assert.deepEqual(current,{...initial,ticks:initial.ticks+1,
        commands:[...initial.commands,[initial.ticks+1,0,0,0,0,dockFlags]]})
      await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
      await context.setOffline(true)
      const response=await p.reload()
      assert.ok(response.fromServiceWorker() && !await p.evaluate(()=>navigator.onLine))
      await siteSection(p,'projects')
      await p.locator('[data-project-slot="'+rows[0].slot+'"]').click()
      await p.locator('[data-space-lunar-phase=docked]').waitFor({timeout:60000})
      assert.deepEqual(await guest(p),rows)
      assert.equal(Number(await hud.getAttribute('data-space-time')),current.ticks*.05)
      await p.locator('[data-space-finish]').click()
      await p.locator('[data-space-save]').click()
      await p.locator('[data-space-save]:disabled').waitFor()
      await p.locator('[data-save=saved]').waitFor({state:'attached'})
      const [archive]=await guest(p)
      assert.equal(archive.slot,rows[0].slot)
      assert.equal(archive.revision,rows[0].revision+1)
      const lab=JSON.parse(archive.text).extensions['space-lab-v1']
      assert.equal(lab.current,null)
      assert.deepEqual(lab.attempts,[current])
      console.log({oneStepDock:current.commands.at(-1),offlineArchive:archive.revision})
    }
    assert.deepEqual(errors,[])
    console.log({phase,initialTicks:initial.ticks,savedTicks:current.ticks,checkpointRestoreMs:Math.round(elapsed),revision:rows[0].revision})
  }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
