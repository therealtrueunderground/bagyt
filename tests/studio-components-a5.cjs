// Real production Engineering UI, two clean Chromium profiles and no network accounts.
const studioMenu=require('./studio-menu.cjs')
const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const fs = require('node:fs/promises')
const path = require('node:path')
const base = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:46375/app/')
assert.equal(base.hostname, '127.0.0.1')
const dir = process.env.BAGYT_EVIDENCE || '.cache/qa-1612-a5/final/components'
const title = 'Контрольная стойка'
const description = 'Локальная учебная сборка с двумя объектами'
;(async () => {
 await fs.mkdir(dir, { recursive: true })
 const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
 const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
 const errors = [], remote = []
 let page = await ctx.newPage()
 const watch = p => {
  p.on('pageerror', e => errors.push(String(e)))
  p.on('request', r => { const u = new URL(r.url()); if (u.protocol.match(/^https?:$/) && u.origin !== base.origin) remote.push(u.href) })
  p.setDefaultTimeout(10000)
 }
 watch(page)
 const q = s => page.locator(s)
 const panel = async () => {
  const control = q('[data-sp-panel=library]')
  if (await control.getAttribute('aria-expanded') !== 'true') await control.click()
 }
 const row = ref => q('[data-sp-component="' + ref + '"]')
 const saveDefinition = async () => {
  await q('.sp-dialog input').fill(title)
  await q('.sp-dialog textarea').fill(description)
  await q('.sp-dialog button[type=submit]').click()
  await q('.sp-dialog').waitFor({state:'detached'})
 }
 const download = async (ref, filename) => {
  const r = row(ref)
  if (await r.locator('[data-sp-component-details]').getAttribute('aria-expanded') !== 'true')
   await r.locator('[data-sp-component-details]').click()
  const dl = page.waitForEvent('download')
  await r.locator('[data-sp-component-export]').click()
  const destination = path.join(dir, filename)
  await (await dl).saveAs(destination)
  return JSON.parse(await fs.readFile(destination, 'utf8'))
 }
 const upload = (data, filename = 'definition.json') =>
  q('[data-sp-component-file]').setInputFiles({name: filename,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 const count = async (selector, expected) =>
  page.waitForFunction(([sel,n])=>document.querySelectorAll(sel).length===n,[selector,expected])
 const item = (kind, index = 0) => q('[data-sp-object="'+kind+'"]').nth(index)
 const click = s => q(s).click()
 const shot = figure => page.screenshot({path:path.join(dir,figure+'.png')})
 const visibleValue = async (index) => {
  await item('support',index).click()
  const f = q('[data-sp-field=sizeX]')
  return Number((await f.inputValue()).replace(',','.'))
 }
 const save = async () => {
  await click('[data-sp-save]')
  await q('[data-sp-save-status]').filter({hasText:'Сохранено'}).waitFor()
 }
 const ready = async () => {
  await page.goto(base.href+'#studio')
  await click('[data-hub-action=engineering]')
  await q('[data-sp-studio]').waitFor()
  await panel()
 }
 try {
  await ready()
  await click('[data-sp-insert=plane]'); await click('[data-sp-insert=support]')
  await item('plane').click({ modifiers:['Shift'] });await click('[data-sp-group]')
  await click('[data-sp-prefab]');await saveDefinition()
  const ref1 = await q('[data-sp-component]').getAttribute('data-sp-component')
  const one = await download(ref1, 'revision-1.json')
  assert.equal(one.revision, 1); assert.equal(one.title,title);assert.equal(one.description,description)
  assert.equal(one.payload.length,3)
  const original = await visibleValue(0)
  assert.equal(one.payload.find(n=>n.kind==='support').size[0],original)
  const size = q('[data-sp-field=sizeX]')
  await size.fill('2.175');await size.press('Enter')
  assert.equal(await visibleValue(0),2.175)
  await item('group').click()
  await row(ref1).locator('[data-sp-component-revision]').click();await saveDefinition()
  const ref2 = one.id+'@2'
  const two = await download(ref2,'revision-2.json')
  assert.equal(two.payload.find(n=>n.kind==='support').size[0],2.175)
  assert.deepEqual(await download(ref1,'revision-1-after-v2.json'),one,'archived version must not be altered')
  // A distinct definition, not another revision of the support.
  await click('[data-sp-insert=box]')
  await click('[data-sp-prefab]')
  await q('.sp-dialog input').fill('Учебный груз')
  await q('.sp-dialog button[type=submit]').click()
  await q('.sp-dialog').waitFor({state:'detached'})
  const boxRef = await q('[data-sp-insert-component]').filter({hasText:'Учебный груз'}).getAttribute('data-sp-insert-component')
  assert.notEqual(boxRef,ref1);assert.notEqual(boxRef,ref2)
  await save()
  await studioMenu(page,'new')
  await count('[data-sp-object]',0);await panel()
  await row(ref1).locator('[data-sp-insert-component]').click();await count('[data-sp-object=support]',1)
  await item('group',0).click();assert.match(await q('[data-sp-component-origin]').innerText(),/v1/)
  assert.equal(await visibleValue(0),original)
  await row(ref2).locator('[data-sp-insert-component]').click();await count('[data-sp-object=support]',2)
  await item('group',1).click();assert.match(await q('[data-sp-component-origin]').innerText(),/v2/)
  assert.equal(await visibleValue(1),2.175)
  await row(ref2).locator('[data-sp-component-details]').click()
  await row(ref2).locator('[data-sp-component-enable-revision]').click()
  await page.waitForFunction(ref=>document.querySelector('[data-sp-insert-component="'+ref+'"]')?.disabled,ref2)
  assert.equal(await row(ref1).locator('[data-sp-insert-component]').isEnabled(),true)
  assert.equal(await row(boxRef).locator('[data-sp-insert-component]').isEnabled(),true)
  assert.equal(await visibleValue(0),original);assert.equal(await visibleValue(1),2.175)
  await shot('01a-exact-revision-disabled-v1-remains')
  await row(ref2).locator('[data-sp-component-enable-revision]').click()
  await page.waitForFunction(ref=>document.querySelector('[data-sp-insert-component="'+ref+'"]')?.disabled===false,ref2)
  await row(ref2).locator('[data-sp-component-enable]').click()
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-sp-insert-component]')].filter(el=>el.textContent==='Контрольная стойка').every(el=>el.disabled))
  assert.equal(await visibleValue(0),original);assert.equal(await visibleValue(1),2.175)
  await row(boxRef).locator('[data-sp-insert-component]').click()
  await count('[data-sp-object=box]',1)
  await shot('01-disabled-library-instances-preserved')
  await row(ref2).locator('[data-sp-component-enable]').click()
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-sp-insert-component]')].every(el=>!el.disabled))
  await save();await page.reload()
  await count('[data-sp-object=support]',2)
  assert.equal(await visibleValue(0),original);assert.equal(await visibleValue(1),2.175)
  await shot('02-cold-reopen-pinned-versions')
  const independent = await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true})
  page = await independent.newPage(); watch(page)
  await ready()
  await count('[data-sp-component]',0)
  await upload({...two,kind:'unsupported-type'},'invalid.json')
  await q('.sp-status [role=alert]').filter({hasText:'Пакет отклонён'}).waitFor()
  await count('[data-sp-component]',0)
  await upload(two)
  await row(ref2).waitFor()
  await upload(two,'same-revision.json')
  await count('[data-sp-component]',1)
  await row(ref2).locator('[data-sp-insert-component]').click()
  await item('group',0).click();assert.match(await q('[data-sp-component-origin]').innerText(),/v2/)
  assert.equal(await visibleValue(0),2.175)
  await shot('03-independent-profile-portable-component')
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[])
  const result={browser:browser.version(),revision1:original,revision2:2.175,
   exactArchive:true,pinnedInstances:2,distinctDefinitionInsertedWhileVersionsDisabled:true,coldReload:true,disablePreventsNewWhileExistingIntact:true,
   exactRevisionDisableLeavesSiblingReady:true,explicitAllVersionsDisableAndEnable:true,
   foreignKindRejectedWithoutMutation:true,validRepeatedImportIdempotent:true,independentProfile:true,errors,remote}
  await fs.writeFile(path.join(dir,'result.json'),JSON.stringify(result,null,2))
  console.log(result)
 } catch(err) { await shot('failed').catch(()=>{}); throw err }
 finally { await browser.close() }
})().catch(e=>{ console.error(e);process.exitCode=1 })

