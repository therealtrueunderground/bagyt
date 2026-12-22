// Serve the production Web build on loopback. Never points at a user's profile.
// BAGYT_URL=http://127.0.0.1:4179 node tests/draft-recovery-browser.cjs [chromium|firefox|webkit] [--crash] [--path-only]
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict')
const {chromium,firefox,webkit} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const url = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179')
const crash = process.argv.includes('--crash')
const engine = process.argv.slice(2).find(arg=>!arg.startsWith('--')) || 'chromium'
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname))
assert.ok(!crash || engine === 'chromium')

const field = '[data-guide-text=ru]'
// The editor shows one language at a time; the other one is behind its button.
const script = async (page,lang) => {
  const tab=page.locator('[data-guide-language='+lang+']')
  if(await tab.count()&&await tab.getAttribute('aria-pressed')!=='true')await tab.click()
  return page.locator('[data-guide-text='+lang+']')
}
const saved = async page => page.locator('[data-save=saved]').waitFor()
const prompt = (page,tool) => page.locator('[data-draft-prompt="'+tool+'"]')
const decide = (page,tool,choice) => prompt(page,tool).locator('[data-draft-'+choice+']').click()
const close = page => page.close({runBeforeUnload:false})

async function raw(page,slot) {
  return page.evaluate(key=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('bagyt:guest')
    request.onupgradeneeded=()=>request.transaction.abort()
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result, tx=db.transaction(['heads','snapshots'])
      const head=tx.objectStore('heads').get(key)
      let snapshot
      head.onsuccess=()=>{if(head.result)snapshot=tx.objectStore('snapshots').get([key,head.result.revision])}
      tx.oncomplete=()=>{db.close(); resolve([head.result??null,snapshot?.result??null])}
      tx.onabort=()=>{db.close(); reject(tx.error)}
    }
  }),slot)
}

// Hold a real IDB lock via reads; do not replace the application store or its promise.
async function delayCommit(page) {
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('bagyt:guest')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result, tx=db.transaction(['heads','snapshots'],'readwrite')
      const deadline=performance.now()+8000
      window.releaseDraftLock=false
      tx.oncomplete=()=>db.close()
      const lock=()=>{
        resolve()
        if(!window.releaseDraftLock && performance.now()<deadline)tx.objectStore('heads').get('test-lock').onsuccess=lock
      }
      tx.objectStore('heads').get('test-lock').onsuccess=lock
    }
  }))
}

async function run(browser) {
  const context=await browser.newContext({viewport:{width:390,height:820},reducedMotion:'reduce'})
  const issues=[]
  const launch=async (hash,search='')=>{
    const page=openHidden(await context.newPage())
    page.setDefaultTimeout(6500)
    page.on('pageerror',err=>issues.push(err.message))
    await page.goto(url.origin+'/'+search+'#'+hash)
    return page
  }
  const start=async tool=>{
    const page=await launch('workshop')
    await page.locator('[data-v1-start-tool='+tool+']').click()
    await page.locator(tool==='plan'?'.v1-plan-room':'[data-'+tool+'-save]').waitFor()
    await saved(page)
    return page
  }
  const noPrompt=async (page,tool)=>{
    await page.locator(tool==='plan-room'?'.v1-plan-room':'[data-'+tool+'-save]').waitFor()
    assert.equal(await prompt(page,tool).count(),0)
  }
  try {
    // A deep link uses a regenerated document ID until the first commit.
    let page=await launch('guide')
    const title='#tool-project-title'
    await page.locator('.tool-file summary').click()
    await page.locator(title).fill('Первая прогулка по городу')
    await close(page)
    page=await launch('light')
    await noPrompt(page,'light')
    assert.equal(await prompt(page,'title').count(),0,'guide title leaked into a blank light project')
    await close(page)
    page=await launch('guide')
    await decide(page,'title','restore')
    assert.equal(await page.locator(title).inputValue(),'Первая прогулка по городу')
    assert.deepEqual(await raw(page,'bagyt-spatial-v1'),[null,null])
    await close(page)
    page=await launch('guide')
    await decide(page,'title','discard')
    await page.locator(field).fill('До первой версии')
    await close(page)
    page=await launch('guide')
    await decide(page,'guide','restore')
    assert.equal(await page.locator(field).inputValue(),'До первой версии')
    assert.deepEqual(await raw(page,'bagyt-spatial-v1'),[null,null])
    await close(page)
    // Another CTA changes the remembered active project before the first
    // draft has a shelf revision. It must still be reachable from Projects.
    page=await start('light')
    await page.locator('.v1-nav [data-section=projects]').click()
    await page.locator('[data-legacy-draft=guide]').click()
    await decide(page,'guide','discard')
    assert.equal(await page.locator(field).inputValue(),'')
    assert.deepEqual(await raw(page,'bagyt-spatial-v1'),[null,null])
    await page.locator(field).fill('У первой работы пока нет версии')
    await close(page)
    page=await launch('light')
    await page.locator('[data-light-note]').fill('Сохранённый свет')
    await page.locator('[data-light-save]').click()
    await saved(page)
    const occupied=await raw(page,'bagyt-spatial-v1')
    assert.match(occupied[1],/Сохранённый свет/)
    await page.locator('.v1-nav [data-section=projects]').click()
    await page.locator('[data-legacy-draft=guide]').click()
    await decide(page,'guide','restore')
    assert.equal(await page.locator(field).inputValue(),'У первой работы пока нет версии')
    assert.deepEqual(await raw(page,'bagyt-spatial-v1'),occupied)
    await page.locator('[data-guide-save]').click()
    await saved(page)
    await close(page)

    page=await start('guide')
    const slot=await page.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'))
    assert.ok(slot?.startsWith('project:'))
    await page.locator(field).fill('Чистовая запись')
    await page.locator('[data-guide-save]').click()
    await saved(page)
    const original=await raw(page,slot)
    await page.locator('[data-guide-add]').click()
    await page.locator('[data-guide-title]').fill('Личная пометка')
    await (await script(page,'kk')).fill('Мұнда өзен қалай өзгерді?')
    await page.locator('[data-guide-note]').fill('Не читать вслух')
    await (await script(page,'ru')).fill('Откуда пришла вода?')
    if(crash){
      const client=await context.newCDPSession(page)
      const crashed=page.waitForEvent('crash')
      void client.send('Page.crash').catch(()=>{})
      await crashed
    }
    await close(page)
    page=await launch('guide')
    await prompt(page,'guide').waitFor()
    assert.equal(await page.locator(field).inputValue(),'Чистовая запись')
    assert.deepEqual(await raw(page,slot),original)
    await decide(page,'guide','restore')
    assert.equal(await page.locator(field).inputValue(),'Откуда пришла вода?')
    assert.equal(await page.locator('[data-guide-note]').inputValue(),'Не читать вслух')
    assert.equal(await (await script(page,'kk')).inputValue(),'Мұнда өзен қалай өзгерді?')
    assert.equal(await page.locator('[data-family-prepare]').count(),0)
    assert.ok(await page.locator('.own-tool-bar .btn.plain').isDisabled())
    assert.deepEqual(await raw(page,slot),original)
    await close(page)
    page=await start('guide')
    await noPrompt(page,'guide')
    assert.equal(await page.locator(field).inputValue(),'')
    await page.locator('.v1-nav [data-section=projects]').click()
    await page.locator('[data-project-slot="'+slot+'"]').click()
    await decide(page,'guide','discard')
    assert.equal(await page.locator(field).inputValue(),'Чистовая запись')
    assert.deepEqual(await raw(page,slot),original)
    await page.reload()
    await noPrompt(page,'guide')
    console.log('Guide: first visit, '+(crash?'renderer crash':'forced tab close')+', bilingual notes, separate revision, project isolation, discard')

    await page.locator(field).fill('Применяю эту запись')
    await delayCommit(page)
    await page.locator('[data-guide-save]').click()
    await page.locator('[data-save=saving]').waitFor()
    await page.locator(field).fill('А эту ещё нет')
    await page.evaluate(()=>{window.releaseDraftLock=true})
    const committed=await raw(page,slot)
    assert.match(committed[1],/Применяю эту запись/)
    assert.doesNotMatch(committed[1],/А эту ещё нет/)
    await close(page)
    page=await launch('guide')
    await decide(page,'guide','restore')
    assert.equal(await page.locator(field).inputValue(),'А эту ещё нет')
    await page.locator('[data-guide-save]').click()
    await saved(page)
    await page.reload()
    await noPrompt(page,'guide')
    assert.equal(await page.locator(field).inputValue(),'А эту ещё нет')
    console.log('Guide: delayed successful write retains subsequent input; applying the new edit clears only its receipt')

    const rival=await launch('guide')
    await noPrompt(rival,'guide')
    await page.locator(field).fill('Первая вкладка')
    await rival.locator(field).fill('Вторая вкладка')
    await page.locator('[data-guide-save]').click()
    await saved(page)
    await rival.locator('[data-guide-save]').click()
    await rival.locator('[data-save=storeConflict]').waitFor()
    await close(rival); await close(page)
    page=await launch('guide')
    await decide(page,'guide','restore')
    assert.equal(await page.locator(field).inputValue(),'Вторая вкладка')
    assert.ok(await page.locator('[data-guide-save]').isDisabled())
    await page.locator('[data-guide-discard]').click()
    await page.locator('[data-guide-confirm]').click()
    assert.equal(await page.locator(field).inputValue(),'Первая вкладка')
    await close(page)
    console.log('Guide: rejected second-tab CAS kept recoverable, explicit discard preserved newer revision')

    page=await start('light')
    await page.locator('[data-light-add]').click()
    await page.locator('[data-light-depth]').fill('42')
    await page.locator('[data-light-note]').fill('Силуэт')
    await close(page)
    page=await launch('light')
    await decide(page,'light','restore')
    assert.equal(await page.locator('[data-light-depth]').inputValue(),'42')
    assert.equal(await page.locator('[data-light-note]').inputValue(),'Силуэт')
    await page.locator('[data-light-save]').click()
    await saved(page)
    await page.reload()
    await noPrompt(page,'light')
    assert.equal(await page.locator('[data-light-depth]').inputValue(),'42')
    await close(page)

    page=await start('plan')
    await page.locator('.v1-plan-room summary').click()
    await page.locator('[data-plan-room-width]').fill('712')
    await page.locator('[data-plan-room-depth]').fill('498')
    await close(page)
    page=await launch('plan')
    await decide(page,'plan-room','restore')
    await page.locator('[data-save=changed]').waitFor({state:'attached'})
    assert.ok(await page.locator('[data-v1-pin-project]').isDisabled())
    assert.equal(await page.locator('[data-plan-room-width]').inputValue(),'712')
    assert.equal(await page.locator('[data-plan-room-depth]').inputValue(),'498')
    await page.locator('[data-plan-room-apply]').click()
    await saved(page)
    await page.reload()
    await noPrompt(page,'plan-room')
    assert.match(await page.locator('.measurement b').textContent(),/712 × 498/)
    console.log('Light: scene+note, Plan: unsubmitted dimensions, commit, reload')

    const active=()=>page.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'))
    const planSlot=await active()
    const planBytes=await raw(page,planSlot)
    await page.locator('.compact-tools').click()
    await page.locator('#project-title').fill('Мой двор')
    await close(page)
    page=await launch('plan')
    await decide(page,'title','restore')
    assert.equal(await page.locator('#project-title').inputValue(),'Мой двор')
    assert.deepEqual(await raw(page,planSlot),planBytes)
    assert.ok(await page.locator('[data-v1-pin-project]').isDisabled())
    assert.ok(await page.locator('.project-actions button.solid').isDisabled())
    await delayCommit(page)
    await page.locator('#project-title').press('Enter')
    await page.locator('[data-save=saving]').waitFor({state:'attached'})
    await page.locator('#project-title').fill('Мой двор летом')
    await page.evaluate(()=>{window.releaseDraftLock=true})
    const firstTitle=await raw(page,planSlot)
    assert.equal(JSON.parse(firstTitle[1]).title,'Мой двор')
    await close(page)
    page=await launch('plan')
    await decide(page,'title','restore')
    assert.equal(await page.locator('#project-title').inputValue(),'Мой двор летом')
    assert.deepEqual(await raw(page,planSlot),firstTitle)
    await page.locator('#project-title').press('Enter')
    await saved(page)
    await page.reload()
    await saved(page)
    assert.equal(await prompt(page,'title').count(),0)
    assert.equal(await page.locator('#project-title').inputValue(),'Мой двор летом')
    const afterTitle=await raw(page,planSlot)
    await page.evaluate(()=>localStorage.setItem('bagyt-help-mode','studio'))
    await close(page)
    console.log('Title: isolated legacy tool, explicit discard, Plan restore, delayed acknowledgment preserves later input')

    const guide='?topic=profession%3Aguide'
    const canyon=guide+'&source=charyn'
    const probe='[data-probe-text=ru]'
    page=await launch('atlas',canyon)
    await page.locator(probe).fill('Изгиб дороги')
    await page.locator('[data-probe-text=kk]').fill('Жолдың бұрылысы')
    await page.locator('[data-probe-note]').fill('Что видно на снимке?')
    await close(page)
    page=await launch('atlas',guide)
    assert.match(await page.locator(probe).inputValue(),/шаңырақ/i)
    assert.equal(await prompt(page,'guide').count(),0,'different source must not inherit a private trial')
    await close(page)
    page=await launch('atlas',canyon)
    await prompt(page,'guide').waitFor()
    assert.ok(await page.locator('[data-probe-continue]').isDisabled())
    await decide(page,'guide','restore')
    assert.equal(await page.locator(probe).inputValue(),'Изгиб дороги')
    assert.equal(await page.locator('[data-probe-text=kk]').inputValue(),'Жолдың бұрылысы')
    assert.equal(await page.locator('[data-probe-note]').inputValue(),'Что видно на снимке?')
    assert.deepEqual(await raw(page,planSlot),afterTitle)
    await page.locator('[data-probe-continue]').click()
    await page.locator(field).waitFor()
    await saved(page)
    assert.equal(await page.locator(field).inputValue(),'Изгиб дороги')
    assert.notEqual(await active(),planSlot)
    assert.deepEqual(await raw(page,planSlot),afterTitle)
    await close(page)
    page=await launch('atlas',canyon)
    await page.locator(probe).waitFor()
    assert.equal(await prompt(page,'guide').count(),0)
    await close(page)

    const light='?topic=phenomenon%3Alight'
    page=await launch('atlas',light+'&depth=40')
    assert.equal(await page.locator('[data-probe-distance]').inputValue(),'40')
    await page.locator('[data-probe-pin]').click()
    await page.locator('[data-probe-distance]').fill('49')
    await page.locator('[data-probe-size]').fill('23')
    await close(page)
    page=await launch('atlas',light)
    assert.equal(await page.locator('[data-probe-distance]').inputValue(),'60')
    await decide(page,'light','restore')
    assert.equal(await page.locator('[data-probe-distance]').inputValue(),'49')
    assert.equal(await page.locator('[data-probe-size]').inputValue(),'23')
    assert.match(await page.locator('[data-probe-baseline]').innerText(),/48/)
    await page.locator('[data-probe-continue]').click()
    await page.locator('[data-light-depth]').waitFor()
    await saved(page)
    const transferred=JSON.parse((await raw(page,await active()))[1]).extensions['light-theatre-v1']
    assert.equal(transferred.scene.pieces.at(-1).z,49)
    assert.equal(transferred.scene.pieces.at(-1).width,23)
    assert.equal(transferred.before.pieces.at(-1).z,40)
    await close(page)
    page=await launch('atlas',light)
    await page.locator('[data-probe-distance]').waitFor()
    assert.equal(await prompt(page,'light').count(),0)
    assert.deepEqual(issues,[])
    console.log('Atlas: guide sources, bilingual text, note, light depth, size, comparison and verified handoff to distinct projects')
  } finally { await context.close() }
}

async function pathNotes(browser) {
  const ctx=await browser.newContext({viewport:{width:320,height:740},reducedMotion:'reduce'})
  const errors=[]
  const start=async(hash='path')=>{
    const page=openHidden(await ctx.newPage())
    page.setDefaultTimeout(7000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto(url.origin+'/#'+hash)
    return page
  }
  const note=p=>p.locator('#v1-path-note')
  const clean=p=>p.evaluate(()=>localStorage.getItem('bagyt-private-path-v1'))
  const submit=async p=>{
    await p.locator('[data-path-save]').click()
    await p.locator('[data-v1-path] form [role=status]').waitFor()
  }
  try {
    let p=await start('workshop')
    await p.locator('[data-v1-start-tool=guide]').click()
    await p.locator(field).fill('Открытая работа')
    await p.locator('[data-guide-save]').click()
    await saved(p)
    const slot=await p.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'))
    assert.ok(slot?.startsWith('project:'))
    const original=await raw(p,slot)
    assert.ok(original[0]&&original[1])
    await p.locator('[data-v1-pin-project][aria-pressed=false]').click()
    await p.locator('.v1-nav [data-section=path]').click()
    const committed='Что изменилось за неделю?', changes='Измерить длину тени.\nТүсте тағы тексеру.'
    await note(p).fill(committed)
    await submit(p)
    const before=await clean(p)
    assert.deepEqual(JSON.parse(before).pins,[slot])
    assert.equal(JSON.parse(before).note,committed)
    await note(p).fill(changes)
    if(crash) {
      const cdp=await ctx.newCDPSession(p), crashed=p.waitForEvent('crash')
      void cdp.send('Page.crash').catch(()=>{})
      await crashed
    }
    await close(p)
    p=await start()
    await prompt(p,'path-note').waitFor()
    assert.equal(await note(p).inputValue(),committed)
    assert.ok(!await note(p).isEditable())
    assert.equal(await clean(p),before)
    await decide(p,'path-note','restore')
    assert.equal(await note(p).inputValue(),changes)
    assert.equal(await clean(p),before)
    assert.deepEqual(await raw(p,slot),original)
    const pinned='[data-v1-path-project="'+slot+'"]'
    const dialog=p.waitForEvent('dialog')
    const opening=p.locator(pinned).click()
    await (await dialog).dismiss()
    await opening
    assert.equal(await note(p).inputValue(),changes)
    await close(p)
    p=await start()
    await decide(p,'path-note','discard')
    assert.equal(await note(p).inputValue(),committed)
    assert.equal(await clean(p),before)
    // Keep another client open before the accepted edit. Entering Path must
    // read the current note without a page reload or polling during typing.
    const returning=await start('projects')
    await returning.locator('[data-project-slot="'+slot+'"]').waitFor()
    await note(p).fill(changes)
    await p.reload()
    await decide(p,'path-note','restore')
    await submit(p)
    const after=JSON.parse(await clean(p))
    assert.equal(after.note,changes)
    assert.equal(after.noteRevision,JSON.parse(before).noteRevision+1)
    assert.deepEqual(after.pins,[slot])
    await returning.locator('.v1-nav [data-section=path]').click()
    await returning.waitForFunction(text=>document.querySelector('#v1-path-note')?.value===text,changes)
    await close(returning)
    // ABA: a second tab sees exactly the same text but its base revision is obsolete.
    const rival=await start()
    await note(rival).fill('Параллельная заметка')
    await note(p).fill('Временное изменение')
    await submit(p)
    await note(p).fill(changes)
    await submit(p)
    const latest=await clean(p)
    assert.equal(JSON.parse(latest).noteRevision,after.noteRevision+2)
    // The other tab has heard about the change: it warns at once and does not offer to save over it.
    await rival.locator('[data-path-conflict]').waitFor()
    assert.ok(await rival.locator('[data-path-save]').isDisabled())
    assert.equal(await note(rival).inputValue(),'Параллельная заметка')
    await close(rival)
    await p.reload()
    await decide(p,'path-note','restore')
    await p.locator('[data-path-conflict]').waitFor()
    assert.ok(await p.locator('[data-path-save]').isDisabled())
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
    await p.locator('[data-path-discard]').click()
    assert.equal(await note(p).inputValue(),changes)
    assert.equal(await clean(p),latest)
    await p.locator(pinned).click()
    await saved(p)
    assert.equal(await p.locator(field).inputValue(),'Открытая работа')
    assert.deepEqual(await raw(p,slot),original)
    assert.deepEqual(errors,[])
    console.log('My Path: '+(crash?'renderer crash':'forced close')+', RU/KK restore/discard, stale ABA refusal, pinned Guide byte-for-byte unchanged')
  } finally {await ctx.close()}
}

;(async()=>{
  const browser=await ({chromium,firefox,webkit})[engine].launch()
  try {
    if (!process.argv.includes('--path-only')) await run(browser)
    await pathNotes(browser)
  } finally { await browser.close() }
})().catch(error=>{console.error(error);process.exitCode=1})
