// Exercise the real production Web entry. No seeded projects, altered clocks,
// direct simulator calls or writes to storage. Touch mode is still Web, not Android.
// BAGYT_URL=http://127.0.0.1:4179 BAGYT_SPACE_SHOTS=.cache/space-qa node tests/space-browser.cjs [--orbit | --guided | --partial | --touch | --drafts | --practice | --practice-touch]
// BAGYT_SPACE_PORTABLE=1 also tests export/import of the saved comparison while offline.
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict')
const {join} = require('node:path')
const {mkdirSync,writeFileSync} = require('node:fs')
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const {guest} = require('./lunar-guests.cjs')

const url = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179')
assert.match(url.href, /^http:\/\/127\.0\.0\.1(?::\d+)?\/$/)
const shots = process.env.BAGYT_SPACE_SHOTS
const option=process.argv[2]
assert(process.argv.length<=3 && [undefined,'--orbit','--guided','--partial','--touch','--drafts','--practice','--practice-touch'].includes(option))
const orbit=option==='--orbit', guided=option==='--guided'
const partial=option==='--partial', touch=option==='--touch'||option==='--practice-touch'
const practice=option==='--practice'||option==='--practice-touch'
// Optional: write the exact locally committed guided guest heads once. The same
// immutable inputs can be opened by tests/space-visual.cjs on two client builds.
const records=guided && process.env.BAGYT_SPACE_RECORDINGS
// Optional public path: Home → Earth Atlas → new guest project → experiment.
// BAGYT_SPACE_VIDEO_DIR records this UI separately from performance runs.
const atlas=process.env.BAGYT_ATLAS_ORIGIN
const video=process.env.BAGYT_SPACE_VIDEO_DIR
const portable=process.env.BAGYT_SPACE_PORTABLE==='1'
assert(!atlas||atlas==='earth')
assert(option!=='--drafts'||(!portable&&!atlas&&!video),'Draft regression uses a separate guest, never the portable/video trial')
assert(!video||(atlas&&!option&&process.env.BAGYT_SPACE_SHOTS),'Only record the Atlas control experiment with screenshots')
assert(!portable||(!option&&!video),'Offline export/import uses the comparative experiment without recording')
const mode=practice?option.slice(2):touch?'touch-web':option?.slice(2)??'experiment'
const stage = '[data-space-flight-status]'
const throttle = '[data-space-throttle]'
const save = '[data-space-save]'

async function run(browser) {
  const viewport = touch ? {width:360,height:740} : {width:1440,height:900}
  const ctx = await browser.newContext({viewport,hasTouch:touch,isMobile:touch,
    recordVideo:video?{dir:video,size:viewport}:undefined})
  const errors = []
  await ctx.route(u => u.origin!==url.origin && !['blob:','data:'].includes(u.protocol), r=>{
    errors.push('unexpected origin: '+new URL(r.request().url()).origin)
    return r.abort()
  })
  ctx.on('page', p=>{
    p.on('pageerror',e=>errors.push(e.message))
    p.on('websocket',()=>errors.push('unexpected websocket'))
  })
  let page=openHidden(await ctx.newPage())
  ctx.setDefaultTimeout(12000)
  const q = selector=>page.locator(selector)
  const hit = selector=>touch ? q(selector).tap() : q(selector).click()
  const tab = name=>hit('[data-space-tab='+name+']')
  const reading = key=>metric('[data-space-reading='+key+']')
  const engineering = key=>metric('[data-engineering='+key+']')
  const target=orbit || guided ? 150000 : partial ? 250 : 40
  const reserve=orbit ? 300 : partial ? 6000 : 100
  const maxLoad=orbit ? 16 : partial ? 2 : 4
  const predicted=orbit ? 12250 : partial ? 300 : 260
  const repeated=partial ? 320 : 270
  const throttleFraction=partial ? .5 : 1
  const changedFill=partial ? 60 : 50
  async function metric(selector) {
    const attr = await q(selector).first().getAttribute('data-value')
    assert(attr!==null && attr!=='' && Number.isFinite(+attr), 'missing reading: '+selector)
    return +attr
  }
  const until = t=>page.waitForFunction(t=>Number(document.querySelector('[data-space-time]')?.dataset.spaceTime)>=t,t,{timeout:45000})
  async function shot(name) {
    if (touch) {
      // A CSS aspect-ratio plus min-height used to push the HUD off a phone.
      const clipped=await q('[data-space-studio]').evaluate(root=>
        [...root.querySelectorAll('.sb-surface,.space-screen,.space-hud,.space-console,.sa-grid')]
          .filter(el=>{const {left,right}=el.getBoundingClientRect();return left<-.5 || right>innerWidth+.5})
          .map(el=>el.className))
      assert.deepEqual(clipped,[],'offscreen touch content: '+clipped.join(', '))
    }
    if (!shots) return
    if(!name.startsWith('atlas-'))await q('[data-space-studio]').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    await page.screenshot({path:join(shots,mode+'-'+name+'.png')})
    if(video)await page.waitForTimeout(850)
  }
  async function show(selector,name) {
    await q(selector).first().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await shot(name)
  }
  async function chooseGoal() {
    const panel='[data-mission-goal]'
    if(!await q(panel).evaluate(el=>el.open)) await hit(panel+' > summary')
    await q('[data-mission-name]').fill(orbit?'Проверка земной орбиты':'Как меняется старт при разной заправке?')
    await q('[data-mission-kind]').selectOption(orbit?'orbit':'altitude')
    for(const [key,value] of Object.entries({altitude:target,reserve,'max-load':maxLoad,'predicted-fuel':predicted}))
      await q('[data-mission-'+key+']').fill(String(value))
    await hit('[data-mission-apply]')
    await q('[data-mission-apply]:disabled').waitFor()
    assert(await metric('[data-mission-dv]')>0)
    await show('[data-mission-requirements]','goal')
    await hit(panel+' > summary')
  }
  async function mission() {
    const panel='[data-mission-goal]'
    await hit(panel+' > summary')
    const dv=await metric('[data-mission-dv]')
    const burn=await metric('[data-mission-ideal-burn]')
    const twr=await metric('[data-mission-pad-twr]')
    const minimum=await metric('[data-mission-minimum]')
    const remaining=await metric('[data-mission-remaining]')
    assert(minimum>reserve)
    assert(Math.abs(remaining+burn-await engineering('fuel'))<1e-6)
    assert(dv>0 && burn>0)
    assert(Math.abs(twr-await engineering('twr'))<1e-6)
    await show('[data-mission-requirements]','requirements')
    await hit('[data-mission-equations]')
    const spendable=await metric('[data-mission-spendable]')
    const available=await metric('[data-mission-available]')
    assert.equal(spendable,await engineering('fuel')-reserve)
    assert(available>=dv && available<await engineering('deltaV'))
    const pad=twr<1 ? await metric('[data-mission-pad-fuel]') : 0
    if(twr<1) assert(pad>1000 && pad<1100)
    await show('[data-mission-spendable]','equations')
    await hit('[data-mission-equations]')
    await hit(panel+' > summary')
    console.log({target,reserve,maxLoad,predicted,dv,burn,twr,minimum,remaining,spendable,available,pad})
  }
  async function outcome(success,prediction) {
    await q('[data-analysis-goal='+(success?'met':'missed')+']').waitFor()
    const actual={}
    for(const [name,limit] of Object.entries({target,reserve,load:maxLoad})) {
      const selector='[data-analysis-'+name+']'
      assert.equal(Number(await q(selector).getAttribute('data-limit')),limit)
      const value=await metric(selector)
      const pass=name==='load'? value<=limit : value>=limit
      assert.equal(pass,success || name!=='target')
      assert.equal(await q(selector).getAttribute('data-met'),pass?'yes':'no')
      actual[name]=value
    }
    const burned=await metric('[data-analysis-burned]')
    const delta=await metric('[data-analysis-fuel-delta]')
    assert.equal(Number(await q('[data-analysis-fuel-delta]').getAttribute('data-predicted')),prediction)
    assert(Math.abs(delta-(burned-prediction))<1e-6)
    console.log({actual,prediction,burned,delta,success})
  }
  async function checkCamera() {
    // Freeze once via the visible control, then compare every HUD value and
    // control at the same flight instant. Do not touch the integration clock.
    await hit('[data-space-play]')
    const snapshot=()=>q('[data-space-console]').evaluate(el=>({
      clock:el.querySelector('[data-space-time]').dataset.spaceTime,
      values:[...el.querySelectorAll('[data-space-reading]')].map(e=>[e.dataset.spaceReading,e.dataset.value]),
      controls:[...el.querySelectorAll('.space-pilot :is(input,select,button)')].map(e=>[e.value,e.checked,e.getAttribute('aria-pressed')])
    }))
    const before=await snapshot()
    for (const camera of ['map','near']) {
      await hit('[data-space-camera='+camera+']')
      await q('[data-space-camera='+camera+'][aria-pressed=true]').waitFor()
      assert.deepEqual(await snapshot(),before)
      if(camera==='map') await shot('trajectory')
    }
    await hit('[data-space-play]')
  }
  async function commit() {
    const [before] = await guest(page)
    await hit(save)
    await q('[data-space-save]:disabled').waitFor()
    await q('[data-save=saved]').waitFor({state:'attached'})
    const rows=await guest(page)
    assert.equal(rows.length,1)
    const [head]=rows
    assert.equal(head.slot,before.slot)
    assert.equal(head.revision,before.revision+1)
    const doc=JSON.parse(head.text)
    assert.equal(doc.v,2)
    const lab=doc.extensions['space-lab-v1']
    assert.equal(lab.version,1)
    if(atlas)assert.equal(lab.origin,atlas)
    return {head,lab}
  }
  async function record(name,head) {
    if (!records) return
    mkdirSync(records,{recursive:true})
    writeFileSync(join(records,name+'.json'),(head??(await commit()).head).text,{flag:'wx'})
  }
  // A new Chromium target may report navigator.onLine=true even while the
  // browser context is offline. A query is outside the service worker cache.
  // Check the same no-store request before and after actual disconnection.
  async function originReachable() {
    return page.evaluate(async()=>{
      try {
        const response=await fetch('/index.html?bagyt=space-network-check',{cache:'no-store'})
        return response.ok
      }catch(error){
        if(error instanceof TypeError)return false
        throw error
      }
    })
  }
  async function reopen(head) {
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
    assert(await originReachable(),'expect a cold network request to work before disconnect')
    let response
    if(video){
      // One uncut recording; reload the same tab from the offline worker.
      await ctx.setOffline(true)
      response=await page.reload()
      await hit('.v1-nav [data-section=projects]')
      await q('[data-project-slot]').first().waitFor()
      await shot('atlas-offline')
    }else{
      await page.close()
      await ctx.setOffline(true)
      page=openHidden(await ctx.newPage())
      response=await page.goto(url.href+'#projects')
    }
    assert(response.fromServiceWorker(),'offline navigation must use the installed shell')
    assert.equal(await originReachable(),false,'an uncached request must fail in the reopened tab')
    await hit('[data-project-slot="'+head.slot+'"]')
    await q('[data-space-studio]').waitFor()
    if(atlas)await q('[data-space-origin=earth]').waitFor()
    assert.deepEqual(await guest(page),[head])
    await fullscreen()
  }
  async function fullscreen() {
    const toggle='.space-top-actions button:not([data-space-save])'
    if (touch || !await q(toggle).count()) return
    await hit(toggle)
    await page.waitForFunction(()=>document.fullscreenElement?.matches('[data-space-studio]'))
  }
  async function offlineRoundTrip(head,altitude) {
    assert.equal(await originReachable(),false)
    if(await page.evaluate(()=>!!document.fullscreenElement)){
      await page.getByRole('button',{name:'Выйти из полноэкранного режима',exact:true}).click()
      await page.waitForFunction(()=>!document.fullscreenElement)
    }
    const downloaded=page.waitForEvent('download')
    await page.getByRole('button',{name:'Скачать проект',exact:true}).click()
    const chunks=[]
    for await(const chunk of await (await downloaded).createReadStream())chunks.push(chunk)
    const file=Buffer.concat(chunks)
    assert.equal(file.toString('utf8'),head.text,'Export must contain the committed project')
    await hit('.v1-nav [data-section=projects]')
    const chooser=page.waitForEvent('filechooser')
    await hit('[data-shelf-import]')
    await (await chooser).setFiles({name:'bagyt-project.json',mimeType:'application/json',buffer:file})
    const confirm=q('[data-action=accept-import]')
    await confirm.waitFor()
    assert.match(await confirm.innerText(),/отдельным проектом/)
    await confirm.click()
    await q('[data-space-studio]').waitFor()
    await q('[data-save=saved]').waitFor({state:'attached'})
    const rows=await guest(page)
    assert.equal(rows.length,2)
    assert.deepEqual(rows.find(row=>row.slot===head.slot),head,'Import changed the original project')
    const copy=rows.find(row=>row.slot!==head.slot)
    assert.deepEqual(JSON.parse(copy.text).extensions,JSON.parse(head.text).extensions)
    await tab('analysis')
    await q('[data-analysis-compare=controlled]').waitFor()
    assert.equal(await metric('[data-analysis-max]'),altitude)
    console.log({offlineExportImport:true,bytes:file.length,revisions:rows.map(row=>row.revision)})
  }
  async function add(parts) {
    for (const [i,kind] of parts.entries()) {
      const part='[data-add-part="'+kind+'"]'
      if(orbit && kind==='engine') {
        // Hold over the lower axial connector, then release; use only pointer input.
        const {x,y,width,height}=await q('[data-space-viewport]').boundingBox()
        await q(part).hover()
        await page.mouse.down()
        await page.mouse.move(x+width/2,y+height*.87,{steps:24})
        await shot('placement')
        await page.mouse.up()
      } else await hit(part)
      await q('[data-space-count="'+(i+1)+'"]').waitFor()
    }
  }
  async function checkBalance() {
    const data=async key=>{
      const val=await q('[data-balance]').getAttribute('data-'+key)
      assert(val!==null && val!=='' && Number.isFinite(+val),key)
      return +val
    }
    const mass=await engineering('mass')
    await hit('[data-measure]')
    await hit('[data-add-part=payload]')
    await q('[data-space-count="4"]').waitFor()
    const x=await data('x'),arm=await data('arm'),payloadMass=await engineering('mass')
    assert(x>0 && arm>0 && await data('z')===0 && await data('torque')>0)
    assert(payloadMass>mass)
    await show('[data-balance]','balance')
    await hit('.sb-inspect details:has([data-move-to]) > summary')
    await q('[data-move-to]').selectOption('0')
    assert(await data('x')<0)
    assert.equal(await data('prev-x'),x)
    assert.equal(await data('arm'),arm)
    assert.equal(await engineering('mass'),payloadMass)
    await hit('[data-balance-why] summary')
    await show('[data-balance]','balance-moved')
    await hit('[data-undo]')
    assert.equal(await data('x'),x)
    await hit('[data-undo]')
    await q('[data-space-count="3"]').waitFor()
    assert.equal(await engineering('mass'),mass)
    await hit('[data-measure]')
    console.log({x,arm,payloadMass,mass})
  }
  async function begin() {
    await hit('[data-space-begin]')
    await q('.space-preflight input[type=number]').fill(orbit||guided?'210000':'80')
    await q('.space-preflight textarea').fill(orbit||guided?'Поворот даст горизонтальную скорость.':
      touch?'Қозғалтқыш қосылса, аппарат көтеріледі.':'Больший запас может помешать старту.')
    if(!touch) {
      await q('[data-space-goal-summary]').waitFor()
      await shot('preflight')
    }
    await hit('[data-space-start]')
    await q('[data-space-flight-status=pad]').waitFor()
    if(guided) {
      await q('[data-space-training-step=ready]').waitFor()
      assert.equal(await q('[data-space-steer]').count(),6)
      assert.equal(await q('[data-space-attitude]').getAttribute('data-track'),null)
    }
    assert.equal(await reading('altitude'),0)
    assert.equal(await reading('speed'),0)
    if(records) await record('pad')
    if (touch) {
      await q(throttle).scrollIntoViewIfNeeded()
      const {x,y,width,height}=await q(throttle).boundingBox()
      await page.touchscreen.tap(x+width-3,y+height/2)
    } else if (partial) {
      await q(throttle).scrollIntoViewIfNeeded()
      const {x,y,width,height}=await q(throttle).boundingBox()
      await page.mouse.click(x+width/2,y+height/2)
    } else await q(throttle).press('End')
    assert.equal(Number(await q(throttle).inputValue()),100*throttleFraction)
    await hit('[data-space-ignite]')
    await shot('start')
    await hit('[data-space-play]')
  }
  async function actualTwr(mass,selector='[data-analysis-twr]') {
    const twr=await metric(selector)
    const field=async key=>Number(await q(selector).getAttribute('data-'+key))
    const thrust=await field('thrust'),weight=await field('weight')
    assert.equal(await field('tick'),1)
    assert.equal(await field('throttle'),throttleFraction)
    assert.equal(thrust,260000*throttleFraction)
    assert(Math.abs(weight-mass*3.98600435507e14/6371000**2)<1e-6)
    assert(Math.abs(twr-thrust/weight)<1e-9)
    console.log({mass,twr,thrust,weight})
    return twr
  }
  async function replayTrial() {
    const parts=partial ? ['command','tank','engine'] : ['command','tank','tank','engine']
    await add(parts)
    await hit('[data-undo]')
    await q('[data-space-count="'+(parts.length-1)+'"]').waitFor()
    await hit('[data-redo]')
    await q('[data-space-count="'+parts.length+'"]').waitFor()
    const mass=await engineering('mass'),fuel=await engineering('fuel')
    const nominal=await engineering('twr')
    assert.equal(nominal>1,partial)
    assert(nominal*throttleFraction<1)
    await shot('constructor')
    await mission()
    await show('[data-engineering=twr]','engineering')
    await q('[data-fuel-plan] summary').click()
    await q('[data-target-dv]').fill('1000')
    await q('[data-fuel-used]').waitFor()
    const used=await metric('[data-fuel-used]')
    assert(used>0 && Math.abs(used+await metric('[data-fuel-left]')-fuel)<1e-6)
    await show('[data-fuel-plan]','fuel-calculation')
    await hit('[data-lab-calculator] summary')
    await q('[data-formula]').fill('F/m-g')
    assert(Math.abs(await metric('[data-formula-result]')-await engineering('acceleration'))<1e-6)
    await show('[data-lab-calculator]','calculator')
    await q('[data-formula]').fill('sin(pi/2)')
    assert.equal(await metric('[data-formula-result]'),1)
    await hit('[data-unit-converter] summary')
    assert(Math.abs(await metric('[data-converted]')-3.6)<1e-6)
    await q('[data-unit-converter] input').fill('10')
    assert(Math.abs(await metric('[data-converted]')-36)<1e-6)
    await show('[data-unit-converter]','conversion')
    await begin()
    await until(partial?14.25:6)
    await hit('[data-space-play]')
    assert.equal(await q(stage).getAttribute('data-space-flight-status'),'pad')
    assert.equal(await reading('altitude'),0)
    assert(await reading('fuel')<fuel)
    assert(await reading('mass')<mass)
    await q('[data-space-pad-diagnosis]').waitFor()
    await shot('weak-thrust')
    // The legacy Web baseline predates Guide. The Studio build must explain
    // why an armed engine can spend propellant without clearing the pad.
    if(await q('[data-space-depth]').count()){
      await hit('[data-space-knowledge] > summary')
      const lesson=q('[data-knowledge-topic=weak]')
      await lesson.waitFor()
      if(shots)await lesson.screenshot({path:join(shots,mode+'-guide-weak.png')})
      await hit('[data-space-knowledge] > summary')
    }
    await hit('[data-space-finish]')
    const {lab}=await commit()
    assert.equal(lab.attempts.length,1)
    assert.equal(lab.attempts[0].forecast,80)
    await tab('analysis')
    assert.equal(await metric('[data-analysis-max]'),0)
    const burned=await metric('[data-analysis-burned]')
    assert(burned>0)
    assert.equal(burned,lab.attempts[0].ticks*2.25*throttleFraction)
    assert(await actualTwr(mass)<1)
    await outcome(false,predicted)
    await shot('telemetry')
    await show('[data-analysis-goal]','failure')
    await tab('build')
    const tank=lab.design.parts.filter(p=>p.kind==='tank').at(-1)
    await hit('.sb-details > details:has([data-part-select]) > summary')
    await hit('[data-part-select="'+tank.id+'"]')
    const fill=q('[data-inspector-fill]')
    await fill.fill(String(changedFill))
    await fill.press('Tab')
    assert(await engineering('twr')*throttleFraction>1)
    const revisedMass=await engineering('mass')
    assert(revisedMass<mass)
    await shot('changed')
    await tab('analysis')
    await hit('.sa-prediction > summary')
    await q('[data-analysis-predicted-fuel]').fill(String(repeated))
    await hit('.sa-prediction > summary')
    await hit('[data-analysis-repeat]')
    await q('[data-analysis-compare=controlled]').waitFor()
    const altitude=await metric('[data-analysis-max]')
    assert(altitude>0)
    assert(Math.abs(await metric('[data-analysis-burned]')-burned)<1e-6)
    assert(await actualTwr(revisedMass)>1)
    assert(await actualTwr(mass,'[data-analysis-twr-base]')<1)
    await q('[data-analysis-lift]').waitFor()
    await outcome(true,repeated)
    await q('[data-analysis-metric]').selectOption('altitude')
    await q('[data-analysis-scrub]').press('Home')
    await q('[data-analysis-scrub]').press('End')
    await shot('comparison')
    await show('[data-analysis-compare=controlled]','comparison-detail')
    const trial=await commit()
    const [a,b]=trial.lab.attempts
    assert.equal(b.source,a.id)
    assert.deepEqual(b.design,trial.lab.design)
    assert.notDeepEqual(b.design,a.design)
    assert.deepEqual(b.commands,a.commands)
    assert.equal(b.ticks,a.ticks)
    const edited=structuredClone(a.design)
    edited.parts.find(p=>p.id===tank.id).fill=changedFill/100
    assert.deepEqual(b.design,edited)
    assert.deepEqual(a.plan.goal,b.plan.goal)
    assert.equal(a.plan.goal.altitude,target)
    assert.equal(a.plan.predictedFuel,predicted)
    assert.equal(b.plan.predictedFuel,repeated)
    await reopen(trial.head)
    await tab('analysis')
    await q('[data-analysis-compare=controlled]').waitFor()
    assert.equal(await metric('[data-analysis-max]'),altitude)
    await outcome(true,repeated)
    if(portable)await offlineRoundTrip(trial.head,altitude)
    if(option==='--drafts')await checkDraftIsolation(a,b)
    if(atlas){
      await show('[data-analysis-compare=controlled]','restored-comparison')
      await hit('[data-space-origin=earth] button')
      await q('[data-atlas-node="phenomenon:space-earth"] [data-earth=surface]').waitFor()
      if(!portable)assert.deepEqual(await guest(page),[trial.head])
      await shot('atlas-return')
    }
    console.log({ticks:a.ticks,burned,altitude,revision:trial.head.revision,offline:true})
  }
  // Opt-in only: delete a synthetic repeat, then inspect the next saved
  // revision. No storage writes or hidden simulator settings in the harness.
  async function checkDraftIsolation(original,deleted) {
    const source=q('[data-analysis-attempt]'), repeat='[data-analysis-repeat]'
    const height=q('.sa-prediction input[type=number]').first()
    const fuel=q('[data-analysis-predicted-fuel]'), question=q('.sa-prediction textarea')
    const values=()=>Promise.all([height.inputValue(),fuel.inputValue(),question.inputValue()])
    async function edit(h,f,text) {
      await hit('.sa-prediction > summary')
      await height.fill(h);await fuel.fill(f);await question.fill(text)
    }
    async function remove() {
      await hit('[data-analysis-delete]')
      await hit('.sa-remove button:last-child')
      await q('[data-analysis-compare]').waitFor({state:'detached'})
      assert.equal(await source.inputValue(),original.id)
    }
    assert.equal(await source.inputValue(),deleted.id)
    await edit('840','37','Только для удаляемого опыта')
    await remove()
    assert.equal(await q('.sa-prediction[open]').count(),0)
    await hit(repeat)
    await q('[data-analysis-compare=controlled]').waitFor()
    const {lab,head}=await commit()
    const [a,b]=lab.attempts
    assert.equal(lab.attempts.length,2)
    assert.deepEqual(a,original)
    assert.equal(b.source,a.id)
    assert.notEqual(b.id,deleted.id)
    assert.deepEqual([b.forecast,b.plan.predictedFuel,b.hypothesis],[null,null,''])
    await edit('12','-1','Неверный прогноз')
    assert.equal(await q(repeat).isDisabled(),true)
    await source.selectOption(a.id)
    await q(repeat+':enabled').waitFor()
    assert.deepEqual(await values(),['','',''])
    await edit('24','31','Мой прогноз')
    await source.selectOption(b.id)
    assert.deepEqual(await values(),['12','-1','Неверный прогноз'])
    await remove()
    await q(repeat+':enabled').waitFor()
    assert.deepEqual(await values(),['24','31','Мой прогноз'])
    await hit(repeat)
    await q('[data-analysis-compare=controlled]').waitFor()
    const final=await commit()
    const [kept,trial]=final.lab.attempts
    assert.deepEqual(kept,original)
    assert.deepEqual([trial.forecast,trial.plan.predictedFuel,trial.hypothesis],[24,31,'Мой прогноз'])
    await source.selectOption(a.id)
    assert.deepEqual(await values(),['','',''])
    console.log({draftIsolation:true,offline:true,revisions:[head.revision,final.head.revision]})
  }
  async function guidedTrial() {
    // Follow only the on-screen lesson transitions. There is no timed turn,
    // scripted cutoff instant, seeded craft or access to the simulator.
    const play='[data-space-play]',ignite='[data-space-ignite]',warp='[data-space-warp]'
    const step=s=>q('[data-space-training-step='+s+']').waitFor({timeout:45000})
    async function checkpoint(name) {
      await step(name)
      await q('[data-space-play][aria-pressed=false]').waitFor()
      assert.equal(await q(ignite).getAttribute('aria-pressed'),'true')
      assert.equal(await q(throttle).inputValue(),'100')
      console.log(name,{altitude:await reading('altitude'),speed:await reading('speed'),fuel:await reading('fuel')})
      await shot(name)
    }
    await hit('[data-space-training-toggle]')
    await q('[data-space-training-toggle][aria-pressed=true]').waitFor()
    await q('[data-space-count="0"]').waitFor()
    await shot('goal')
    await add(['command','tank','engine'])
    await shot('constructor')
    await begin()
    await step('climb')
    await q(warp).selectOption('20')
    if(records) {
      // Sample an actual climb through the atmosphere; no synthetic positions.
      for(const [name,height] of [['ascent',1800],['high',15000]]) {
        await page.waitForFunction(h=>Number(document.querySelector('[data-space-reading=altitude]')?.dataset.value)>=h,height)
        await hit(play)
        await record(name)
        await hit(play)
      }
    }
    await checkpoint('turn')
    if(records) await record('thin')
    assert(await reading('altitude')>=71000)
    assert(Number(await q('[data-space-attitude]').getAttribute('data-nose'))>89)
    assert.equal(await q(warp).inputValue(),'1')
    await hit(play)
    await page.keyboard.down('w')
    try { await step('accelerate') } finally { await page.keyboard.up('w') }
    await checkpoint('accelerate')
    assert(Number(await q('[data-space-attitude]').getAttribute('data-error'))>65)
    await q(warp).selectOption('20')
    await hit(play)
    await checkpoint('cut')
    const periapsis=await reading('periapsis')
    assert(periapsis>=target)
    assert.equal(await q(stage).getAttribute('data-space-orbit'),'yes')
    await hit(ignite)
    await hit(play)
    await step('coast')
    await hit(play)
    assert.equal(await reading('flow'),0)
    assert(await reading('fuel')>=300)
    await hit('[data-space-camera=map]')
    await shot('coast')
    const paused=await reading('altitude')
    const {head,lab}=await commit()
    assert.equal(lab.training,'orbit')
    if(records) await record('orbit',head)
    const {commands,ticks}=lab.current
    assert.equal(commands[0][1],1)
    assert(commands.some(row=>row[2]>0))
    assert.equal(commands.at(-1)[1],0)
    await reopen(head)
    await q('[data-space-play][aria-pressed=false]').waitFor()
    assert.equal(await reading('altitude'),paused)
    await step('coast')
    await shot('restored')
    await hit('[data-space-finish]')
    await tab('analysis')
    await q('[data-analysis-goal=met]').waitFor()
    assert(await metric('[data-analysis-target]')>=target)
    await shot('telemetry')
    console.log({target,periapsis,paused,ticks,commands:commands.length,offline:true})
  }
  async function flightTrial() {
    await add(['command','tank','engine'])
    await shot('constructor')
    if(orbit) {
      await checkBalance()
      await mission()
    }
    const mass=await engineering('mass')
    await begin()
    // Read-only sample: browser frame scheduling, not GPU or WebView FPS.
    const timing=orbit && page.evaluate(()=>new Promise(resolve=>{
      const gaps=[]
      const rendered=new Set()
      let start,previous
      function frame(t) {
        start??=t
        if (previous!==undefined) gaps.push(t-previous)
        previous=t
        rendered.add(document.querySelector('[data-space-time]')?.dataset.spaceTime)
        if (t-start<30000) return requestAnimationFrame(frame)
        gaps.sort((a,b)=>a-b)
        const ms=q=>Number(gaps[Math.ceil(gaps.length*q)-1].toFixed(2))
        resolve({durationMs:Math.round(t-start), intervals:gaps.length, hudUpdates:rendered.size,
          rafMedian:ms(.5), rafP95:ms(.95), rafP99:ms(.99), rafMax:ms(1)})
      }
      requestAnimationFrame(frame)
    })).catch(()=>null)
    await q('[data-space-flight-status=flight]').waitFor()
    await until(2)
    assert(await reading('altitude')>0 && await reading('mass')<mass)
    assert(await reading('speed')>0 && await reading('flow')>0)
    await shot('ascent')
    if (orbit) {
      // Read the rendered flight clock; never set it. Perform the turn at 1×.
      const accelerate = async t=>{
        await q('[data-space-warp]').selectOption('20')
        await until(t-8)
        await q('[data-space-warp]').selectOption('1')
        await q('.space-screen canvas').first().click({position:{x:30,y:100}})
        await until(t)
      }
      await accelerate(120)
      await page.keyboard.down('w')
      await until(129.5)
      await page.keyboard.up('w')
      await until(132)
      const pitch=await reading('pitch')
      assert(pitch>87 && pitch<102,'turn did not register: '+pitch)
      await shot('flight')
      await checkCamera()
      await accelerate(273)
      await hit('[data-space-ignite]')
      await until(275)
      console.log('Flight timing',await timing)
      assert.equal(await reading('flow'),0)
      const speed=await reading('speed')
      const periapsis=await reading('periapsis')
      console.log({pitch,speed,periapsis,fuel:await reading('fuel')})
      assert(periapsis>120000 && await reading('apoapsis')>=periapsis)
      assert.equal(await q(stage).getAttribute('data-space-orbit'),'yes')
      await hit('[data-space-camera=map]')
      await q('[data-space-warp]').selectOption('50')
      await until(600)
      assert(await reading('speed')>0)
      await shot('orbit')
      await hit('.space-pilot input[type=checkbox]')
      assert(!await q('.space-pilot input[type=checkbox]').isChecked())
      await until(Number(await q('[data-space-time]').getAttribute('data-space-time'))+1)
    }
    await hit('[data-space-play]')
    const paused=await reading('altitude')
    const {lab,head}=await commit()
    assert(lab.current?.ticks>0)
    if(orbit) {
      assert.equal(lab.current.plan.goal.kind,'orbit')
      assert.equal(lab.current.plan.predictedFuel,predicted)
    }
    await reopen(head)
    await q('[data-space-play][aria-pressed=false]').waitFor()
    assert.equal(await reading('altitude'),paused)
    if (orbit) assert(!await q('.space-pilot input[type=checkbox]').isChecked())
    await shot('restored')
    await hit('[data-space-finish]')
    await tab('analysis')
    await q('[data-space-chart]').waitFor()
    if(orbit) await outcome(true,predicted)
    await shot('telemetry')
    console.log({altitude:paused, ticks:lab.current.ticks, offline:true})
  }
  async function practiceTrial(){
    // Exercise a real blank user's project, in the same UI as the other
    // trials. The examples come from the lesson, never from the saved craft.
    const [before]=await guest(page)
    const pick=q('[data-challenge-subject]')
    const field=q('[data-challenge-answer]')
    const question='[data-challenge-question]'
    const start=async()=>{
      await tab('research')
      await hit('[data-space-challenges] > summary')
      await q('[data-challenge-subject]').waitFor()
      assert.equal(await q('[data-challenge-subject] option').count(),10)
      assert.match(await q('[data-space-challenges] > summary').innerText(),touch?/Ғарыш есептері/:/Космические задачи/)
    }
    const submit=async(value,state)=>{
      await q('[data-challenge-answer]').fill(value)
      await hit('[data-challenge-check]')
      await q('[data-challenge-feedback='+state+']').waitFor()
    }
    await start()
    await submit('1 + 2','invalid')
    await submit('6','retry')
    await q('[data-challenge-hint]').waitFor()
    assert(!await q('[data-challenge-feedback]').innerText().then(s=>s.includes('18')))
    const cases={maths:'18',physics:'12',geometry:'75',volume:'72',area:'13',measure:'25',gravity:'20',graph:'10',signal:'2,4',data:'12'}
    for(const [id,expected] of Object.entries(cases)){
      await pick.selectOption(id)
      assert.equal(await q(question).getAttribute('data-challenge-question'),id)
      await submit(expected,'correct')
      if(id==='graph'){
        assert.equal(await q('.sk-observation').count(),5)
        await q('.sk-practice figure').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
        if(shots)await page.screenshot({path:join(shots,mode+'-chart.png')})
      }
      if(id==='signal'){
        await hit('[data-challenge-variant]')
        await q('[data-challenge-question]:focus').waitFor()
        assert.equal(await field.inputValue(),'')
        await submit('2.6','correct')
      }
      assert.deepEqual(await q('[data-space-challenges]').evaluate(el=>[el,...el.querySelectorAll('button,input,select,figure')]
        .filter(node=>node.getBoundingClientRect().left<-.5||node.getBoundingClientRect().right>innerWidth+.5)
        .map(node=>node.tagName)),[])
    }
    await hit('[data-challenge-read]')
    await q('[data-knowledge-topic=experiment] h3:focus').waitFor()
    await hit('[data-challenge-next]')
    await q('[data-challenge-question=maths]').waitFor()
    await q('[data-space-save]:disabled').waitFor()
    assert.deepEqual(await guest(page),[before])
    await reopen(before)
    await start()
    await q('[data-challenge-subject]').selectOption('measure')
    await submit('25','correct')
    assert.deepEqual(await guest(page),[before])
    console.log({locale:touch?'kk':'ru',subjects:10,offline:true,unchanged:true})
  }
  try {
    await page.goto(url.href)
    await q('.v1-shell[data-platform=web]').waitFor()
    const bundle=await q('script[type=module][src]').first().getAttribute('src')
    assert.match(bundle,/^\/assets\/.*-[\w-]+\.js$/,'production assets required')
    console.log(mode,viewport,browser.version(),bundle)
    if (touch) {
      await hit('.v1-top > button:last-child')
      await q('.web-settings select').selectOption('kk')
      await q('.v1-shell[lang=kk]').waitFor()
    }
    if(atlas){
      const reveal='[data-compare-open="phenomenon:space-earth"],[data-guided-open="phenomenon:space-earth"]'
      await q(reveal).first().scrollIntoViewIfNeeded()
      await shot('atlas-home')
      await hit(reveal)
      const globe=q('[data-atlas-node="phenomenon:space-earth"] [data-earth=surface]')
      await globe.waitFor()
      await globe.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await shot('atlas-earth')
      await q('[data-atlas-start-flight]').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await shot('atlas-handoff')
      await hit('[data-atlas-start-flight]')
      await q('[data-space-origin=earth]').waitFor()
    }else{
      await hit('.v1-nav [data-section=workshop]')
      await hit('[data-v1-start-tool=lunar]')
    }
    await q('[data-space-count="0"]').waitFor()
    await q('[data-save=saved]').waitFor({state:'attached'})
    await q('[data-space-viewport]').waitFor()
    await fullscreen()
    await shot('empty')
    if(practice)await practiceTrial()
    else if(guided)await guidedTrial()
    else {
      if (!touch) await chooseGoal()
      if (orbit || touch) await flightTrial()
      else await replayTrial()
    }
    assert.deepEqual(errors,[])
  } catch (e) {
    console.error({mode,errors,screen:(await page.locator('body').innerText().catch(()=>'')).slice(-1100)})
    if (shots) await page.screenshot({path:join(shots,mode+'-failed.png')}).catch(()=>{})
    throw e
  } finally {
    await ctx.close()
    if(video)console.log('uninterrupted browser capture',await page.video().path())
  }
}

;(async()=>{
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try { await run(browser) } finally { await browser.close() }
})().catch(e=>{ console.error(e);process.exitCode=1 })
