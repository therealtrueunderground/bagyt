const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdir, writeFile } = require('node:fs/promises')
const { join } = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const base = new URL(process.env.BAGYT_KNOWLEDGE_URL)
assert.equal(base.hostname, '127.0.0.1')
const out = process.env.BAGYT_KNOWLEDGE_EVIDENCE || '.cache/qa-1612-a8/knowledge-routes'
const chapters = [
  ['source-trace', 'source-concept', 'museum-role'],
  ['fair-route', 'path-formula', 'transport-role'],
  ['poster-lab', 'contrast-concept', 'design-role'],
]
test('Knowledge links, three activities, immutable comparisons, one local project', { timeout: 180000 }, async () => {
  await mkdir(out, { recursive: true })
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] })
  const results = []
  try {
    for (const [width, lang, first] of [[320,'ru',0],[390,'kk',1],[1440,'ru',2]]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } })
      const page = await context.newPage()
      page.setDefaultTimeout(8000)
      const external = [], errors = []
      page.on('pageerror', e => errors.push(e.message))
      await context.route('**/*', r => {
        const u = new URL(r.request().url())
        if (/^https?:$/.test(u.protocol) && u.origin !== base.origin) { external.push(u.href); return r.abort() }
        return r.continue()
      })
      const q = s => page.locator(s), click = s => q(s).first().click()
      const field = s => q('[data-field="'+s+'"]')
      const article = id => q('[data-study-page="'+id+'"]').waitFor()
      const link = id => click('[data-knowledge-link="'+id+'"]')
      const work = id => q('[data-practice="'+id+'"]').waitFor()
      const check = async expected => { await click('[data-practice-check]'); await q('[data-practice-result][data-result="'+expected+'"]').waitFor() }
      const snapshot = async (name,note) => {
        await field('note').fill(note)
        await field('snapshot-title').fill(name)
        await click('[data-practice-save]')
        await q('[data-practice-snapshot]').filter({ hasText:name }).waitFor()
      }
      const actions = async () => { if (await q('[data-knowledge-actions]').getAttribute('open') === null) await click('[data-knowledge-actions] summary') }
      const save = async () => { await click('[data-knowledge-save]'); await q('[data-knowledge-save-status]').filter({hasText:/Проект сохранён|Жоба сақталды/}).waitFor() }
      const identity = async () => {
        await actions()
        await click('[data-knowledge-export]')
        const data = JSON.parse(await q('[data-transfer-json]').inputValue())
        await q('dialog.project-transfer').press('Escape')
        assert.ok(typeof data.id === 'string' && data.id.length, 'export provides document ID')
        return data.id
      }
      const shot = async (name) => {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name+' reflow')
        await page.screenshot({path:join(out,lang+'-'+width+'-'+name+'.png'),fullPage:true})
      }
      const notes = lang==='kk'
        ? ['Бұл нұсқаның шарты бөлек.', 'Жаңа шарт қорытындыны өзгертті.']
        : ['Вывод относится только к исходному условию.', 'Изменённое условие требует отдельного вывода.']
      let idBefore
      try {
        const home = new URL(base); home.searchParams.set('lang',lang)
        await page.goto(home.href)
        await click('[data-knowledge-index]')
        for (const i of [first,(first+1)%3,(first+2)%3]) {
          const [id,theory,career] = chapters[i]
          await article('index')
          await click('[data-study-path="'+id+'"]'); await article(id)
          await link(theory); await article(theory)
          await link(id); await article(id)
          await click('[data-knowledge-jump]'); await work(id)
          const current = await identity()
          if (idBefore) assert.equal(current,idBefore,'different question must reuse current document')
          else idBefore=current
          if (i===0) {
            await q('[data-date="1974"]').check(); await q('[data-source-choice=D1]').check(); await check('revise')
            await q('[data-date="1976"]').check(); await q('[data-source-choice=D2]').check(); await check('ok')
            await field('line').fill('12.05.1976 · D2'); await snapshot('A-D2',notes[0])
            await field('archive').selectOption('1'); await check('revise')
            await q('[data-date="1993"]').check(); await q('[data-source-choice=S2]').check(); await check('ok')
            await field('line').fill('18.09.1993 · S2'); await snapshot('B-S2',notes[1])
          } else if (i===1) {
            await q('[data-route-choice=a]').check(); await check('revise')
            await q('[data-route-choice=b]').check(); await check('ok')
            assert.equal(await q('[data-route-total=b]').textContent(),'16'); await snapshot('A-16',notes[0])
            await field('delay').fill('8'); await field('budget').fill('17')
            assert.equal(await q('[data-route-total=b]').textContent(),'24'); await check('revise')
            await q('[data-route-choice=none]').check(); await check('ok'); await snapshot('B-24',notes[1])
          } else {
            await field('headline').fill('Мастерская / Шеберхана'); await field('body').fill('Бумага для эскиза / Нобайға қағаз')
            await check('revise'); await field('foreground').fill('#000000'); await check('ok')
            assert.equal(Number(await q('[data-contrast]').getAttribute('data-contrast')),21)
            await snapshot('A-21',notes[0])
            await field('background').fill('#000000'); await check('revise')
            await field('foreground').fill('#ffff00'); await check('ok'); await snapshot('B-new',notes[1])
          }
          await field('note').fill('live draft after snapshots')
          const snapshots = q('[data-practice-snapshot]')
          assert.equal(await snapshots.count(),2)
          await snapshots.nth(0).locator('input').check()
          await snapshots.nth(1).locator('input').check()
          const compare = await q('[data-practice-compare]').textContent()
          for (const note of notes) assert.ok(compare.includes(note))
          assert.ok(!compare.includes('live draft after snapshots'))
          await save()
          await shot(id)
          await click('[data-knowledge-career='+JSON.stringify(career)+']'); await article(career)
          // Use an actual return path, then use the notebook’s Project shelf.
          await page.goBack(); await work(id)
          await actions(); await click('[data-knowledge-projects]')
          const activeRow = q('li[data-current=true] [data-project-slot]')
          await activeRow.waitFor()
          const slot = await activeRow.getAttribute('data-project-slot')
          await click('[data-project-slot='+JSON.stringify(slot)+']'); await work(id)
          assert.equal(await identity(),idBefore)
          assert.equal(await field('note').inputValue(),'live draft after snapshots')
          assert.equal(await snapshots.count(),2)
          await click('[data-knowledge-return]')
          if (!(await q('[data-study-page=index]').count())) await click('[data-study-page] header a[href="#knowledge"]')
        }
        assert.deepEqual(errors,[])
        assert.deepEqual(external,[])
        results.push({width,lang,chapters:3,documentReused:true,immutableRecords:6,errors,external})
      } catch(e) {
        await page.screenshot({path:join(out,'failure-'+width+'.png'),fullPage:true}).catch(()=>{})
        throw e
      } finally { await context.close() }
    }
  } finally {
    await browser.close()
    await writeFile(join(out,'result.json'),JSON.stringify(results,null,2)+'\n')
  }
})
