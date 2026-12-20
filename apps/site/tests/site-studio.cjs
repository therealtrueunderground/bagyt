const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const site = new URL(process.env.BAGYT_SITE_ORIGIN || 'http://127.0.0.1:46343/')
const web = new URL(process.env.BAGYT_WEB_ORIGIN || 'http://127.0.0.1:46339/app/')
const evidence = process.env.BAGYT_EVIDENCE
for (const url of [site,web]) assert.equal(url.hostname,'127.0.0.1')
if(evidence) mkdirSync(evidence,{recursive:true})
;(async () => {
  const browser = await chromium.launch()
  try {
    for (const lang of ['ru','kk']) for (const width of [1440,390]) {
      const context = await browser.newContext({viewport:{width,height:900}})
      try {
        await context.route(u=>![site.origin,web.origin].includes(u.origin), route=>route.abort())
        const p=await context.newPage(), url=new URL('/?lang='+lang,site)
        p.setDefaultTimeout(9000)
        await p.goto(url.href)
        const intro=p.locator('#studio-preview'), image=intro.locator('img')
        await image.scrollIntoViewIfNeeded()
        assert.equal(await image.evaluate(async img=>{await img.decode(); return img.naturalWidth}),1440)
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
        if(evidence) await intro.screenshot({path:join(evidence,lang+'-'+width+'-site-studio.png')})
        await intro.locator('a[href$="#studio/engineering/scene"]').click()
        const studio=p.locator('[data-sp-studio]')
        await studio.waitFor()
        assert.equal(new URL(p.url()).searchParams.get('lang'),lang)
        assert.equal(new URL(p.url()).pathname,web.pathname)
        await p.goBack()
        await intro.locator('a[href$="#learn/conveyor-motion"]').click()
        const lesson=p.locator('[data-lesson=conveyor-motion]')
        await lesson.locator('[data-learning-step=project]').click()
        await lesson.locator('[data-learning-open-studio]').click()
        await studio.waitFor()
        await studio.locator('[data-sp-object=conveyor]').first().waitFor()
        assert.equal(await studio.locator('[data-sp-object=conveyor]').count(),2)
        console.log({lang,width,studio:true,actualLessonExample:true})
      } finally { await context.close() }
    }
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
