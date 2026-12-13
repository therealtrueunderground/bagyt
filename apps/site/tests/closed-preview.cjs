// Simulated HTTPS origins for exact built assets; no DNS, server publication,
// authentication claims, or connection to an external service.
const assert = require('node:assert/strict')
const {join, resolve, sep} = require('node:path')
const {stat} = require('node:fs/promises')
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const site = 'https://site.preview.invalid'
const web = 'https://web.preview.invalid'
for (const key of ['BAGYT_PREVIEW_SITE_DIST','BAGYT_LOCAL_ONLY_SITE_DIST','BAGYT_WEB_DIST'])
  assert.ok(process.env[key],key+' must name a built output directory')

async function check(browser, siteDist, allow) {
  const ctx = await browser.newContext({serviceWorkers:'block'})
  const page = await ctx.newPage()
  const unexpected = []
  const broken = []
  try {
    ctx.on('page',p=>p.on('pageerror',e=>broken.push(e.message)))
    page.on('pageerror',e=>broken.push(e.message))
    await ctx.route('**/*',async route=>{
      const u = new URL(route.request().url())
      const folder = u.origin===site ? siteDist : u.origin===web ? process.env.BAGYT_WEB_DIST : undefined
      if (!folder) {unexpected.push(u.origin);return route.abort()}
      const root=resolve(folder)
      const resource=resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''))
      if (!resource.startsWith(root+sep) || !(await stat(resource).catch(()=>null))?.isFile()) {
        broken.push(resource)
        return route.fulfill({status:404})
      }
      await route.fulfill({path:resource})
    })
    await page.goto(site+'/?lang=kk&token=not-forwarded')
    await page.locator('.introduction h1').waitFor()
    if (!allow) {
      assert.equal(await page.locator('.introduction .entry > a.action').count(),0)
      assert.equal(await page.locator('a[href*="127.0.0.1"]').count(),0)
    } else {
      await page.locator('[data-earth-view=model]').click()
      await page.locator('[data-earth-place]').selectOption('1')
      await page.locator('[data-earth-day="353.75"]').click()
      const launch=page.locator('.earth-routes > .action')
      await page.waitForFunction(()=>document.querySelector('.earth-routes > .action')?.href.includes('353.75'))
      const url=new URL(await launch.getAttribute('href'))
      assert.equal(url.origin,web)
      assert.equal(url.searchParams.get('lang'),'kk')
      assert.equal(url.searchParams.has('token'),false)
      assert.equal(await launch.getAttribute('referrerpolicy'),'no-referrer')
      await launch.click()
      await page.locator('[data-earth=motion]').waitFor()
      assert.equal(await page.locator('[data-earth-place]').inputValue(),'1')
      assert.ok(Math.abs(Number(await page.locator('[data-earth-daylight]').getAttribute('data-earth-daylight'))-14.26)<.04)
    }
    assert.deepEqual(unexpected,[])
    assert.deepEqual(broken,[])
    console.log(allow?'pinned HTTPS origin: Site to Web Cape Town December confirmed':
      'external request with local-only build: no Web or localhost link')
  } finally { await ctx.close() }
}

;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BAGYT_BROWSER || undefined})
  try {
    await check(browser,process.env.BAGYT_LOCAL_ONLY_SITE_DIST,false)
    await check(browser,process.env.BAGYT_PREVIEW_SITE_DIST,true)
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
