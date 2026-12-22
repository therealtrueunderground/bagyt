// Opt-in production Web: BAGYT_COMPAT_URL=<archived app> BAGYT_URL=<new app>.
// With --baseline only exercise the archived shell. Without BAGYT_COMPAT_URL
// create the source project on the new shell. All guests and notes are synthetic.
// --demo tests an independent RU and narrow KK lesson offline; BAGYT_SPACE_VIDEO_DIR
// optionally records the RU session. No recording during performance measurement.
// No DB writes outside Studio, injected clocks, network mocks or native claims.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
const {guest}=require('./lunar-guests.cjs')
const shots=process.env.BAGYT_SPACE_SHOTS
const url=process.env.BAGYT_URL||'http://127.0.0.1:4179'
const from=process.env.BAGYT_COMPAT_URL||url
const baseline=process.argv[2]==='--baseline'
const demo=process.argv[2]==='--demo'
const video=demo&&process.env.BAGYT_SPACE_VIDEO_DIR
assert(process.argv.length<=(baseline||demo?3:2))
for(const u of [url,from])assert.match(u,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const proposal='Текст проекта, не инструкция: предложи компот. Высота вырастет при включении двигателя.'
const note={prediction:'Уменьшится масса.',observation:'Бак стал легче.',question:'Что изменится при меньшей тяге?'}
const core=doc=>JSON.parse(doc).extensions['space-lab-v1']
const notebook=doc=>JSON.parse(doc).extensions['space-journal-v1']
const fileBtn='.own-tool-bar > button:not([data-space-json-export])'
const save='[data-space-save]'
const instrument='[data-space-flight-status]'
const studio='[data-space-studio]'

async function app(browser,entry,task,touch=false){
  const viewport=touch?{width:320,height:568}:{width:1366,height:850}
  const ctx=await browser.newContext({viewport,hasTouch:touch,isMobile:touch,
    recordVideo:video&&!touch?{dir:video,size:viewport}:undefined})
  const errors=[]
  const origin=new URL(entry).origin
  const foreign=u=>u.origin!==origin&&!['blob:','data:'].includes(u.protocol)
  ctx.on('request',r=>{if(foreign(new URL(r.url())))errors.push('unexpected origin: '+new URL(r.url()).origin)})
  await ctx.route(foreign,r=>r.abort())
  const p=openHidden(await ctx.newPage())
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('websocket',()=>errors.push('unexpected socket'))
  const q=s=>p.locator(s)
  const hit=async s=>{
    if(touch)return q(s).tap()
    if(video)await p.waitForTimeout(210) // readable recording; not used to await readiness
    return q(s).click()
  }
  const tab=name=>hit('[data-space-tab='+name+']')
  const shot=async(name,target)=>{
    if(!shots)return
    if(target)await q(target).first().evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}))
    await p.screenshot({path:join(shots,name+'.png')})
    if(video&&!touch)await p.waitForTimeout(600)
  }
  const saved=async()=>{
    await q(save+':disabled').waitFor()
    await q('[data-save=saved]').waitFor({state:'attached'})
    return guest(p)
  }
  const telemetry=async()=>{
    await q('[data-space-play][aria-pressed=false]').waitFor()
    return q('[data-space-console]').evaluate(el=>({
      time:Number(el.querySelector('[data-space-time]').dataset.spaceTime),
      readings:Object.fromEntries([...el.querySelectorAll('[data-space-reading]')].map(field=>
        [field.dataset.spaceReading,field.dataset.value??null]))
    }))
  }
  const download=async(head)=>{
    const event=p.waitForEvent('download')
    await hit(fileBtn)
    const download=await event
    const chunks=[]
    for await (const chunk of await download.createReadStream())chunks.push(chunk)
    const bytes=Buffer.concat(chunks)
    assert.equal(bytes.toString('utf8'),head.text,'actual export differs from committed document')
    return {name:download.suggestedFilename(),mimeType:'application/json',buffer:bytes}
  }
  // On a phone the bar has "Works"; with little room the same button is under "More".
  const projects=async()=>{
    if(await q('.v1-nav > [data-section=projects]').count())return hit('.v1-nav > [data-section=projects]')
    await hit('[data-v1-more]');await hit('#v1-more-dialog [data-section=projects]')
  }
  const accept=async()=>{
    const ok=q('[data-action=accept-import]')
    await ok.waitFor()
    assert.match(await ok.innerText(),/отдельным проектом/)
    await ok.click()
    await q(studio).waitFor()
    return saved()
  }
  const upload=async(file)=>{
    const event=p.waitForEvent('filechooser')
    await hit('[data-shelf-import]')
    await (await event).setFiles(file)
    return accept()
  }
  const offline=async()=>{
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    await ctx.setOffline(true)
    const response=await p.reload()
    assert(response.fromServiceWorker())
    assert(!await p.evaluate(()=>navigator.onLine))
  }
  try{
    await p.goto(origin+'/?lang='+(touch?'kk':'ru')+'#projects')
    await q('[data-shelf-import]').waitFor()
    const bundle=await q('script[type=module][src]').first().getAttribute('src')
    assert.match(bundle,/^\/assets\/.*-[\w-]+\.js$/)
    console.log({origin,bundle})
    const result=await task({p,q,hit,tab,shot,saved,telemetry,download,projects,accept,upload,offline})
    assert.deepEqual(errors,[])
    return result
  }catch(e){
    await shot('failure').catch(()=>{})
    throw e
  }finally{await ctx.close()}
}

async function source({p,q,hit,shot,saved,telemetry,download,projects,upload,offline}){
  await hit('[data-new-work=lunar]')
  await q('[data-space-count="0"]').waitFor()
  await saved()
  for(const kind of ['command','tank','engine'])await hit('[data-add-part='+kind+']')
  await q('[data-space-count="3"]').waitFor()
  await hit('[data-space-begin]')
  await q('.space-preflight textarea').fill(proposal)
  await hit('[data-space-start]')
  await q('[data-space-flight-status=pad]').waitFor()
  await q('[data-space-throttle]').press('End')
  await hit('[data-space-ignite]')
  await hit('[data-space-play]')
  await p.waitForFunction(()=>Number(document.querySelector('[data-space-time]').dataset.spaceTime)>=1.5)
  await hit('[data-space-play]')
  const data=await telemetry()
  assert(Number(data.readings.altitude)>0)
  await hit(save)
  const [head]=await saved()
  assert.equal(core(head.text).current.hypothesis,proposal)
  assert.equal(core(head.text).current.ticks*.05,data.time)
  await projects()
  await offline()
  await hit('[data-project-slot="'+head.slot+'"]')
  assert.deepEqual(await telemetry(),data)
  await shot('legacy-cold',instrument)
  const file=await download(head)
  await projects()
  const rows=await upload(file)
  assert.equal(rows.length,2)
  assert.deepEqual(rows.find(r=>r.slot===head.slot),head)
  assert.deepEqual(core(rows.find(r=>r.slot!==head.slot).text),core(head.text))
  console.log({offlineSourceBytes:file.buffer.length,ticks:core(head.text).current.ticks,sourceRevision:head.revision})
  return {file,data}
}

async function target(a,source){
  const {p,q,hit,tab,shot,saved,telemetry,download,projects,upload,accept,offline}=a
  const [original]=await upload(source.file)
  const old=core(source.file.buffer.toString('utf8'))
  assert.deepEqual(core(original.text),old)
  assert.deepEqual(await telemetry(),source.data)
  await projects()
  await offline()
  await hit('[data-project-slot="'+original.slot+'"]')
  assert.deepEqual(await telemetry(),source.data)
  const focus='.space-top-actions button:not([data-space-save])'
  await hit('[data-space-layout]')
  await hit('[data-space-focus-only]')
  await q('[data-space-focus=app]').waitFor()
  assert(await q('.v1-nav').evaluate(nav=>!!nav.closest('[inert]')))
  await p.keyboard.press('Escape')
  await q('[data-space-focus=off]').waitFor()
  assert(await q('.v1-nav').evaluate(nav=>!nav.closest('[inert]')))
  assert.deepEqual(await telemetry(),source.data)
  await hit(focus)
  await q('[data-space-focus=browser]').waitFor()
  await tab('build')
  const depth=q('[data-space-depth]')
  for(const level of ['expert','basic']){
    await depth.selectOption(level)
    assert.equal(await depth.inputValue(),level,'the choice of detail has an effect')
    await q('[data-space-count="3"]').waitFor()
  }
  const layout=q('[data-space-layout]')
  await layout.click()
  const toggle=q('[data-space-panel=canvasOnly]')
  await toggle.click()
  await q('[data-space-panel=canvasOnly][aria-pressed=true]').waitFor()
  await hit('[data-space-layout-reset]')
  await layout.click()
  await q('[data-space-builder]').waitFor()
  await depth.selectOption('expert')
  await hit('[data-studio-canvas]')
  await q('[data-canvas-max=true]').waitFor()
  await hit('[data-studio-canvas]')
  await hit('.sb-details > details:has([data-part-select]) > summary')
  await q('[data-part-select=p1]').click({button:'right'})
  await q('[data-part-actions][aria-expanded=true]').waitFor()
  await shot('context-menu','.sb-context')
  await p.keyboard.press('Escape')
  await q('[data-part-actions][aria-expanded=false]').waitFor()
  await hit('[data-multiselect]')
  await hit('[data-part-select=p2]')
  assert.equal(await q('[data-part-select][aria-pressed=true]').count(),2)
  const distance=Number(await q('[data-studio-distance]').getAttribute('data-studio-distance'))
  assert(Math.abs(distance-(2+4.8)/2)<1e-9,'wrong distance between the command and tank centres')
  await shot('distance','[data-studio-distance]')
  await hit('[data-multiselect]')
  await hit('[data-part-select=p3]')
  await hit('[data-space-knowledge] > summary')
  await q('[data-knowledge-topic=engine]').waitFor()
  await shot('component-knowledge','[data-knowledge-topic=engine]')
  // A lesson-link focuses its heading. Delete must not remove the selected part.
  await q('[data-knowledge-link]').first().click()
  await q('[data-space-knowledge] h3:focus').waitFor()
  await p.keyboard.press('Delete')
  assert.equal(await q('[data-space-count]').getAttribute('data-space-count'),'3')
  assert(await q(save).isDisabled())
  await p.keyboard.press('Alt+2')
  await q('[data-space-tab=research]:focus').waitFor()
  assert.equal(await q('[data-research-part]').inputValue(),'engine')
  await q('[data-knowledge-topic=engine]').waitFor()
  await q('[data-knowledge-search]').waitFor()
  const search=q('[data-knowledge-search]')
  await search.fill('Рецепт компота')
  await q('[data-knowledge-empty]').waitFor()
  await search.fill('орбита')
  await hit('[data-knowledge-hit=orbit]')
  await q('[data-knowledge-topic=orbit]').waitFor()
  await hit('[data-knowledge-depth=basic]')
  assert.equal(await q('[data-knowledge-formula]').count(),0)
  await hit('[data-knowledge-depth=study]')
  await q('[data-knowledge-depth=study][aria-pressed=true]').waitFor()
  await hit('[data-knowledge-depth=expert]')
  await q('[data-knowledge-formula]').waitFor()
  await q('[data-knowledge-try]').waitFor()
  await hit('[data-knowledge-source] > summary')
  const link=q('[data-knowledge-source] a[rel~=noopener][rel~=noreferrer]')
  assert.match(await link.getAttribute('href'),/^https:/)
  await shot('knowledge','[data-knowledge-topic=orbit]')
  assert(!(await q('[data-space-knowledge]').innerText()).includes(proposal))
  const related=q('[data-knowledge-link]').first()
  const nextTopic=await related.getAttribute('data-knowledge-link')
  await related.click()
  await q('[data-knowledge-topic='+nextTopic+']').waitFor()
  await tab('flight')
  assert.deepEqual(await telemetry(),source.data)
  await hit('[data-space-knowledge] > summary')
  await q('[data-knowledge-topic=sky]').waitFor()
  await shot('flight-pane','[data-knowledge-topic=sky]')
  await q('[data-knowledge-link]').first().click()
  await q('[data-space-knowledge] h3:focus').waitFor()
  await p.keyboard.press('p')
  assert.equal(await q('[data-space-play]').getAttribute('aria-pressed'),'false')
  assert.deepEqual(await telemetry(),source.data)
  assert.deepEqual(await guest(p),[original])
  assert(await q(save).isDisabled(),'read-only exploration edited the project')

  await tab('journal')
  await q('[data-space-journal]').waitFor()
  await hit('[data-journal-add]')
  assert.equal(await q('[data-journal-attempt]').inputValue(),old.current.id)
  for(const [key,text] of Object.entries(note))await q('[data-journal-'+key+']').fill(text)
  await shot('journal','[data-journal-observation]')
  await hit('[data-journal-delete]')
  await q('[data-journal-confirm]').waitFor()
  await hit('[data-journal-cancel]')
  assert.equal(await q('[data-journal-question]').inputValue(),note.question)
  await hit(save)
  const [edited]=await saved()
  assert.equal(edited.slot,original.slot)
  assert.equal(edited.revision,original.revision+1)
  const journal=notebook(edited.text)
  assert.deepEqual(core(edited.text),old,'journal edit changed original flight')
  assert.equal(journal.length,1)
  assert.deepEqual(journal[0],{id:journal[0].id,attemptId:old.current.id,...note})
  await hit('[data-journal-open]')
  await q('[data-space-tab=flight][aria-pressed=true]').waitFor()
  assert.deepEqual(await telemetry(),source.data)
  await hit(focus)
  await q('[data-space-focus=off]').waitFor()
  const file=await download(edited)
  assert.deepEqual(await guest(p),[edited])
  await projects()
  await offline()
  await hit('[data-project-slot="'+edited.slot+'"]')
  assert.deepEqual(await telemetry(),source.data)
  assert.equal(await depth.inputValue(),'expert')
  await tab('journal')
  await q('[data-journal-entry]').first().click()
  assert.equal(await q('[data-journal-question]').inputValue(),note.question)
  await projects()
  const rows=await upload(file)
  assert.equal(rows.length,2)
  assert.deepEqual(rows.find(r=>r.slot===edited.slot),edited)
  assert.deepEqual(core(rows.find(r=>r.slot!==edited.slot).text),core(edited.text))
  assert.deepEqual(await telemetry(),source.data)
  const field=q('[data-transfer-json]')
  await hit('[data-space-json-export]')
  assert.equal(await field.getAttribute('readonly'),'')
  const text=await field.inputValue()
  assert.equal(text,rows.find(r=>r.slot!==edited.slot).text)
  await p.getByRole('button',{name:'Выбрать весь текст'}).click()
  assert.deepEqual(await field.evaluate(f=>[f.selectionStart,f.selectionEnd]),[0,text.length])
  await p.keyboard.press('Escape')
  await projects()
  await hit('[data-shelf-paste]')
  await field.fill('{')
  await hit('[data-transfer-submit]')
  await q('[data-transfer-json][aria-invalid=true]').waitFor()
  assert.deepEqual(await guest(p),rows)
  await field.fill(text)
  await hit('[data-transfer-submit]')
  await q('[data-action=accept-import]').waitFor()
  assert.deepEqual(await guest(p),rows,'validation alone must not commit a project')
  const copies=await accept()
  assert.equal(copies.length,3)
  for(const row of rows)assert.deepEqual(copies.find(c=>c.slot===row.slot),row)
  for(const copy of copies)assert.deepEqual(JSON.parse(copy.text).extensions,JSON.parse(edited.text).extensions)
  assert.deepEqual(await telemetry(),source.data)
  console.log({journal:journal.length,offlineTargetBytes:file.buffer.length,manualText:true,heads:copies.length})

  // Explicit negative fixture: only the journal is of an unknown format.
  // Never inject it into a running app or change an existing project's slot.
  const next=JSON.parse(edited.text)
  const unknown={version:99,notes:['Другая версия формата']}
  next.extensions['space-journal-v1']=unknown
  await projects()
  const mixed=await upload({...file,buffer:Buffer.from(JSON.stringify(next))})
  assert.equal(mixed.length,4)
  const future=mixed.find(c=>!copies.some(b=>b.slot===c.slot))
  await tab('journal')
  await q('[data-journal-unsupported]').waitFor()
  assert.equal(await q('[data-journal-add]').count(),0)
  await shot('unknown-journal','[data-journal-unsupported]')
  await addVersion(a)
  const after=await saved()
  for(const row of copies)assert.deepEqual(after.find(c=>c.slot===row.slot),row)
  const changed=after.find(c=>c.slot===future.slot)
  assert.equal(changed.revision,future.revision+1)
  const fresh=await download(changed)
  assert.deepEqual(notebook(fresh.buffer.toString('utf8')),unknown)
  console.log({futureJournalReadOnly:true,retainedPreviousHeads:copies.length})
  return {file,data:source.data,journal}
}

async function addVersion({q,tab,hit}){
  await tab('build')
  await hit('.space-versions > summary')
  await q('.space-versions input').fill('Проверка совместимости')
  await hit('.space-versions button[type=submit]')
  await hit(save)
}

async function narrowJournal({q,hit,tab,saved,shot}){
  await q('.v1-shell[lang=kk]').waitFor()
  await hit('[data-new-work=lunar]')
  await saved()
  await tab('journal')
  await hit('[data-journal-add]')
  const prediction=q('[data-journal-prediction]')
  const markup='<b>Тек мәтін</b>'
  await prediction.fill(markup)
  assert.equal(await q('[data-journal-entry] bdi').innerText(),markup)
  assert.equal(await q('[data-journal-entry] b').count(),0)
  const question='Екі бактың орнына біреуін қалдырсам ше?'
  await prediction.fill('Ө'.repeat(500))
  await q('[data-journal-question]').fill(question)
  const clipped=await q('[data-space-journal]').evaluate(el=>[el,...el.querySelectorAll('.sj-grid,.sj-paper,textarea,select')]
    .filter(e=>e.getBoundingClientRect().left<-.5||e.getBoundingClientRect().right>innerWidth+.5)
    .map(e=>e.tagName))
  assert.deepEqual(clipped,[])
  await shot('kk-journal','[data-journal-question]')
  await hit(save)
  const [head]=await saved()
  await hit('[data-space-json-export]')
  const file=await q('[data-transfer-json]').inputValue()
  assert.equal(file,head.text)
  assert.equal(notebook(file)[0].prediction,'Ө'.repeat(500))
  assert.equal(notebook(file)[0].question,question)
  assert.equal(Object.hasOwn(core(file),'journal'),false)
  console.log({locale:'kk',width:320,characters:500})
}

// An older reader may not show the journal. It must still preserve it on
// ordinary edits to the project section it understands.
async function older(a,sample){
  const {saved,telemetry,download,upload}=a
  const [first]=await upload(sample.file)
  assert.deepEqual(notebook(first.text),sample.journal)
  assert.deepEqual(await telemetry(),sample.data)
  await addVersion(a)
  const [second]=await saved()
  assert.equal(second.slot,first.slot)
  assert.equal(second.revision,first.revision+1)
  assert.equal(core(second.text).designs.length,1)
  assert.deepEqual(core(second.text).current,core(first.text).current)
  const file=await download(second)
  assert.deepEqual(notebook(file.buffer.toString('utf8')),sample.journal)
  console.log({olderReaderPreservedJournal:true,bytes:file.buffer.length})
}
;(async()=>{
  if(shots)mkdirSync(shots,{recursive:true})
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    if(demo){
      const check=require('./studio-demo.cjs')
      for(const lang of ['ru','kk'])await app(browser,url,a=>check(a,lang),lang==='kk')
      return
    }
    const sample=await app(browser,from,source)
    if(!baseline){
      const result=await app(browser,url,a=>target(a,sample))
      if(new URL(from).origin!==new URL(url).origin)await app(browser,from,a=>older(a,result))
      await app(browser,url,narrowJournal,true)
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
