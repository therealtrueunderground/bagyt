const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const site = new URL(process.env.BAGYT_SITE_ORIGIN || 'http://127.0.0.1:46238/')
const web = new URL(process.env.BAGYT_WEB_ORIGIN || 'http://127.0.0.1:46235/app/')
for (const url of [site,web]) assert.equal(url.hostname,'127.0.0.1')
;(async () => {
  const browser = await chromium.launch()
  try {
    for (const lang of ['ru','kk']) {
      for (const width of [1440, 390, 320]) {
        const context = await browser.newContext({viewport:{width,height:900}})
        try {
          await context.route(url=>![site.origin,web.origin].includes(url.origin), route=>route.abort())
          const p=await context.newPage()
          const url=new URL('/?lang='+lang,site)
          await p.goto(url.href)
          assert.equal(await p.locator('h1').count(),1)
          assert.equal(await p.locator('html').getAttribute('lang'),lang)
          const model=p.locator('[data-site-demo]');
          if (await model.count()) await model.locator('[data-site-speed]').waitFor();
          else {
            const img=p.locator('.site-hero .site-lesson-figure img')
            assert.equal(await img.evaluate(async e=>{await e.decode(); return e.naturalWidth}),904)
          }
          if (width<500) {
            const menu=p.locator('.menu-toggle')
            await menu.press('Enter')
            assert.equal(await menu.getAttribute('aria-expanded'),'true')
            await p.locator('nav a[href*="/downloads/"]').first().focus()
            await p.keyboard.press('Escape')
            assert.equal(await menu.getAttribute('aria-expanded'),'false')
            assert.equal(await menu.evaluate(e=>document.activeElement===e),true)
          }
          const workshop=p.locator('.site-product-path a[href$="#workshop"]')
          await workshop.click()
          await p.locator('.v1-shell[data-platform=web]').waitFor()
          assert.equal(new URL(p.url()).hash,'#workshop')
          assert.equal(await p.locator('html').getAttribute('lang'),lang)
          assert.equal(new URL(p.url()).pathname,web.pathname)
          await p.goBack()
          await p.locator('.site-install-link').click()
          await p.locator('[data-native-release-state=unavailable]').waitFor()
          assert.equal(await p.locator('main a[download]').count(),0)
          console.log({lang,width,realEditorCapture:true,keyboardMenu:width<500,directWorkshop:true,releaseGate:true})
        } finally { await context.close() }
      }
    }
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
