// Rehearse the jury path on a running production build. Optional WebM records
// the actual browser, not a rendered mockup. Separate fresh profiles, no network
// except the loopback app, no existing work, no claims about native Android.
const assert = require('node:assert/strict')
const {setTimeout: delay} = require('node:timers/promises')
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
function loopback(input) {
  const url=new URL(input)
  assert.equal(url.protocol,'http:')
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname + url.search + url.hash,'/')
  assert.equal(url.username + url.password,'')
  return url
}
const root=loopback(process.env.BAGYT_URL || 'http://127.0.0.1:4179/')
const site=process.env.BAGYT_DEMO_SITE_URL ? loopback(process.env.BAGYT_DEMO_SITE_URL) : null
const dir = process.env.BAGYT_DEMO_DIR

async function demonstrate(browser,name,steps) {
  const viewport = {width:1280,height:800}
  const ctx = await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block',
    ...(dir && {recordVideo:{dir,size:viewport}})})
  const failures = []
  const started = Date.now()
  await ctx.route('**/*',r=>{
    const url = new URL(r.request().url())
    if (url.origin===root.origin || url.origin===site?.origin || url.protocol==='blob:') return r.continue()
    failures.push(url.origin)
    return r.abort()
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(6500)
  page.on('pageerror',e=>failures.push(e.message))
  const q = selector=>page.locator(selector)
  const beat = async label => {
    console.log(name,((Date.now()-started)/1000).toFixed(1),label)
    if (dir) await delay(2300)
  }
  try {
    await steps(page,q,beat)
    assert.deepEqual(failures,[])
  } finally { await ctx.close() }
  if (dir) {
    const recording=page.video()
    await recording.saveAs(require('node:path').join(dir,name+'.webm'))
    await recording.delete()
  }
}

;(async()=>{
  const b = await chromium.launch({executablePath:process.env.BAGYT_BROWSER || undefined})
  try {
    await demonstrate(b,'01-earth-guide',async(p,q,beat)=>{
      if (site) {
        await p.goto(new URL('?lang=ru',site).href)
        await q('[data-site-story=earth]').waitFor()
        await beat('BAĞYT: зачем мне школьные знания?')
        await q('[data-site-story=earth]').click()
        await q('[data-earth-view=model]').click()
        await q('[data-earth-place]').selectOption('1')
        await q('[data-earth-day="353.75"]').click()
        await p.waitForFunction(()=>document.querySelector('.earth-routes > .action')?.href.includes('353.75'))
        await beat('На сайте можно начать с собственного вопроса об освещении Земли')
        await q('.earth-routes > .action').click()
        await q('[data-earth=motion]').waitFor()
        assert.equal(await q('[data-earth-place]').inputValue(),'1')
        await beat('Сайт передал выбранный опыт в Атлас')
        await q('[data-earth-mode=surface]').click()
      } else {
        await p.goto(new URL('?lang=ru',root).href)
        await q('[data-compare-open="phenomenon:space-earth"]').click()
      }
      await q('[data-earth=surface]').waitFor()
      const globe=q('[data-earth-canvas]')
      if (await globe.count()) {
        const at=await globe.boundingBox()
        if (at) {
          await p.mouse.move(at.x+at.width*.49,at.y+at.height*.45)
          await p.mouse.down()
          await p.mouse.move(at.x+at.width*.62,at.y+at.height*.47,{steps:12})
          await p.mouse.up()
        }
      }
      await beat('На одном снимке видна не вся Земля')
      await q('[data-earth-mode=motion]').click()
      await q('[data-evidence-predict=parallel]').click()
      await beat('Прогноз: в декабре день короче везде?')
      await q('[data-evidence-run]').click()
      await q('[data-evidence-row=first]').waitFor()
      await q('[data-evidence-counter=control]').click()
      const control = q('[data-evidence-row=second]')
      await control.waitFor()
      assert.ok(Math.abs(Number(await control.getAttribute('data-after'))-12)<.01,'zero tilt control')
      await beat('Контроль: без наклона в модели 12 часов')
      await q('[data-evidence-counter=contrast]').click()
      const second = q('[data-evidence-row=second]')
      await second.waitFor()
      const hours=Number(await second.getAttribute('data-after'))
      assert.ok(Math.abs(hours-14.26)<.04,'December Cape Town')
      await beat('Кейптаун опровергает обобщение')
      assert.match(await q('[data-evidence-application]').innerText(),/маршрут засветло/)
      await q('[data-evidence-application]').scrollIntoViewIfNeeded()
      await beat('Задача гида: спланировать время на маршруте')
      await q('[data-evidence-continue]').click()
      await q('[data-earth-source]').waitFor()
      const text=q('[data-guide-text=ru]')
      const original=await text.inputValue()
      assert.match(original,/Астана/)
      assert.match(original,/Кейптаун/)
      const added=' Для вечерней экскурсии я сверю местное время захода по календарю.'
      await text.fill(original+added)
      await q('[data-guide-save]').click()
      await q('[data-save=saved]').waitFor()
      await text.press('Control+End')
      await beat('Практический вывод в своём сценарии аудиогида')
      await q('.v1-nav [data-section=projects]').click()
      await q('[data-project-slot]').first().waitFor()
      await p.reload()
      await q('[data-project-slot]').first().click()
      await q('[data-guide-text=ru]').waitFor()
      assert.equal(await q('[data-guide-text=ru]').inputValue(),original+added)
      await beat('Работа открылась после перезапуска страницы')
      await q('[data-v1-pin-project][aria-pressed=false]').click()
      await q('.v1-nav [data-section=path]').click()
      await q('[data-v1-path-project]').waitFor()
      await beat('Гид добавлен в личный путь для возвращения к вопросу')
    })
    await demonstrate(b,'02-charyn-sources',async(p,q,beat)=>{
      if (site) {
        await p.goto(new URL('?lang=ru',site).href)
        await q('[data-site-story=charyn] a').scrollIntoViewIfNeeded()
        await beat('Другая точка входа: чему можно верить в истории Чарына?')
        await q('[data-site-story=charyn] a').click()
      } else await p.goto(new URL('?lang=ru&topic=phenomenon%3Aevidence-charyn#atlas',root).href)
      await q('[data-charyn-question=reserve]').click()
      await q('[data-charyn-source=photo]').click()
      await q('[data-charyn-verdict=unsupported]').waitFor()
      await beat('Фотография не датирует появление статуса биосферного резервата')
      await q('[data-charyn-source=unesco]').click()
      assert.match(await q('[data-charyn-verdict=supported]').innerText(),/2018/)
      await beat('Официальная запись подтверждает только конкретное утверждение')
      await q('[data-charyn-question=visitors]').click()
      await q('[data-charyn-verdict=unsupported]').waitFor()
      await q('[data-charyn-question=reserve]').click()
      await q('[data-charyn-verdict=supported]').waitFor()
      await q('[data-charyn-guide]').click()
      await q('[data-field-work=charyn]').waitFor()
      const text=q('[data-guide-text=ru]')
      await text.fill((await text.inputValue())+' Год включения — не дата первой поездки.')
      await q('[data-guide-save]').click()
      await q('[data-save=saved]').waitFor()
      await beat('Свой аудиогид с проверенным источником')
    })
  } finally { await b.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
