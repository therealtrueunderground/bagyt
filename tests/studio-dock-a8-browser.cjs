const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const assert = require('node:assert/strict')
const { mkdir, mkdtemp, writeFile } = require('node:fs/promises')
const { join } = require('node:path')
const url = new URL(process.env.BAGYT_URL)
assert.equal(url.hostname, '127.0.0.1', 'Use a dedicated local QA origin')
const out = process.env.BAGYT_EVIDENCE || '.cache/qa-1612-a8/dock'
const key = 'bagyt.studio-layout.v1.spatial'
;(async () => {
  await mkdir(out, { recursive: true })
  const profile = await mkdtemp(join(out, 'chromium-'))
  const launch = viewport => chromium.launchPersistentContext(profile, {
    viewport, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  let context
  try {
    const enter = async viewport => {
      context = await launch(viewport)
      await context.route('**/*', route => new URL(route.request().url()).origin === url.origin
        ? route.continue() : route.abort())
      const page = context.pages()[0]
      await page.goto(url.href + '#studio')
      await page.locator('[data-hub-action=engineering]').click()
      await page.locator('[data-sp-studio]').waitFor()
      return page
    }
    const desktop = { width: 1440, height: 900 }
    let page = await enter(desktop)
    const split = edge => page.getByTestId('lab-resize-' + edge)
    const value = edge => split(edge).getAttribute('aria-valuenow').then(Number)
    const windowCmd = async command => {
      await page.locator('[data-studio-menu=window]').click()
      await page.locator('[data-studio-command=' + command + ']').click()
    }
    const checkStored = js => page.waitForFunction(js, key)
    const reset = async () => { await windowCmd('restore'); await checkStored(k => localStorage.getItem(k) === null) }
    const initial = await value('side')
    await split('side').press('End')
    const chosen = await value('side')
    assert.ok(chosen > initial)
    await page.locator('[data-sp-panel=library]').click()
    await split('bottom').press('End')
    const chosenBottom = await value('bottom')
    await checkStored(k => !!JSON.parse(localStorage.getItem(k) || '{}').sizes?.bottom)
    await page.screenshot({ path: join(out, '01-desktop-resized.png') })
    await context.close()

    page = await enter({ width: 390, height: 844 })
    assert.equal(await split('side').isVisible(), false, 'narrow launch does not insist on desktop inspector')
    await page.locator('[data-sp-studio] button[aria-controls$=inspector]').click()
    assert.ok(await value('side') < chosen)
    assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).sizes.side, key), chosen)
    await page.screenshot({ path: join(out, '02-compact-clamped.png') })
    await context.close()

    page = await enter(desktop)
    assert.equal(await value('side'), chosen)
    assert.equal(await split('bottom').isVisible(), false, 'transient tool is not auto-opened')
    await page.locator('[data-sp-panel=library]').click()
    assert.equal(await value('bottom'), chosenBottom)
    await windowCmd('panels')
    await checkStored(k => JSON.parse(localStorage.getItem(k)).right === false)
    await context.close()

    page = await enter(desktop)
    assert.equal(await split('side').isVisible(), false)
    await reset()
    assert.equal(await value('side'), initial)
    await page.screenshot({ path: join(out, '03-desktop-reset.png') })
    await context.close()

    page = await enter(desktop)
    assert.equal(await value('side'), initial)
    assert.equal(await page.evaluate(k => localStorage.getItem(k), key), null)
    await writeFile(join(out, 'result.json'), JSON.stringify({ initial, chosen, chosenBottom, reopened: true, compact: true, reset: true }, null, 2))
    console.log({ initial, chosen, chosenBottom, reopened: true, compact: true, reset: true })
  } finally { await context?.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
