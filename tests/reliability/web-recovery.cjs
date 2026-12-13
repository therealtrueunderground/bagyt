// Production Web only. No debug server hooks, real IndexedDB, synthetic isolated profile.
// See README.md for permissions, exact timings and limits.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const pw = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const engine = process.argv[2] || 'chromium'
assert.ok(['chromium', 'firefox', 'webkit'].includes(engine))
const base = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179/')
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) && base.protocol === 'http:')
assert.ok(!base.username && !base.password && !base.search && !base.hash)
const runs = Number(process.env.BAGYT_OPENS || 6)
assert.ok(Number.isInteger(runs) && runs >= 1 && runs <= 200)
const crash = process.argv.includes('--renderer-crash')
assert.ok(!crash || engine === 'chromium', 'Page.crash is Chromium-only')
const workshop = new URL('#plan', base).href
const hash = text => createHash('sha256').update(text).digest('hex')
const foreign = '"foreign" : { "n":9007199254740993, "x":[1.000000000000000000001, -1e-404, "} , ["] }'
const out = {
  test: 'web-diagnostic-v1', engine, os: process.platform, node: process.version, runs,
  viewport: { width: 1366, height: 960 }, network: 'loopback; no WAN shaping',
  errors: [], external: [], startupMs: [], scenes: [], reopens: [], memory: [], completed: false,
}
function fixture(count) {
  const items = Array.from({ length: count - 1 }, (_, i) => ({
    id: 'k' + i, kind: ['plant', 'display', 'bench', 'table'][i % 4],
    x: 20 + (i % 16) * 30, y: 10 + Math.floor(i / 16) * 20,
    width: 22, depth: 15, label: 'Қала №' + i,
  }))
  items.push({ id: 'cursor', kind: 'table', x: 30, y: 350, width: 50, depth: 30, label: 'Үстел' })
  const doc = { v: 1, id: 'f' + count, title: 'Көрме ' + count, room: { width: 640, depth: 420 }, items }
  return JSON.stringify(doc).slice(0, -1) + ',"extensions":{' + foreign + '}}'
}
function stats(samples) {
  assert.ok(samples.length)
  const s = [...samples].sort((a,b) => a-b)
  const q = f => s[Math.ceil(s.length * f) - 1]
  return { n:s.length, median:q(.5), p75:q(.75), p95:q(.95), max:s.at(-1), raw:samples }
}
async function download(p) {
  const [file] = await Promise.all([p.waitForEvent('download'), p.locator('.project-actions .solid').click()])
  const data = fs.readFileSync(await file.path(), 'utf8')
  await file.delete()
  return data
}
const upload = (p, bytes) => p.locator('input[type=file]').setInputFiles({
  name:'qa.json', mimeType:'application/json', buffer:Buffer.from(bytes)
})
const frame = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())))))
const saved = p => p.locator('[data-save=saved]').waitFor()
const ready = async (p, count) => {
  await p.waitForFunction(n => document.querySelector('canvas[data-plan]')?.width > 0 &&
    document.querySelectorAll('button.object').length === n &&
    document.querySelector('[data-passage]')?.dataset.passage === '148', count)
  await saved(p)
  return frame(p)
}

// A separate observer of the persisted history. Do not call the product's own load().
async function state(p) {
  const result = await p.evaluate(async () => {
    const slot = localStorage.getItem('bagyt-active-guest-project')
    if (!slot) throw Error('No committed active workspace slot')
    function wait(req) {
      return new Promise((ok, fail) => {
        req.onsuccess = () => ok(req.result)
        req.onerror = () => fail(req.error)
        if ('onupgradeneeded' in req) req.onupgradeneeded = () => req.transaction.abort()
      })
    }
    const db = await wait(indexedDB.open('bagyt:guest'))
    try {
      const tx = db.transaction(['heads','snapshots'], 'readonly')
      const range = IDBKeyRange.bound([slot,0], [slot,Number.MAX_SAFE_INTEGER])
      const snapshots = tx.objectStore('snapshots')
      const [head, keys, strings] = await Promise.all([
        wait(tx.objectStore('heads').get(slot)), wait(snapshots.getAllKeys(range)), wait(snapshots.getAll(range))
      ])
      return { schema: db.version, head, revisions: keys.map(k => k[1]), strings }
    } finally { db.close() }
  })
  assert.equal(result.schema, 1)
  const end = result.head.revision
  const len = Math.min(8, end)
  assert.deepEqual(result.revisions, Array.from({ length:len }, (_,i)=>end-len+1+i))
  for (const [i, raw] of result.strings.entries()) {
    assert.equal(JSON.parse(raw).v, 1)
    // Revision 1 is the committed empty workspace, before either test import.
    if (result.revisions[i] > 1) assert.ok(raw.includes(foreign), 'unknown extension bytes changed in persisted history')
  }
  const published = await download(p)
  assert.equal(result.strings.at(-1), published, 'UI export must equal persisted snapshot exactly')
  return { schema:result.schema, head:end, revisions:result.revisions, hashes:result.strings.map(hash) }
}

async function heap(p, name) {
  if (engine !== 'chromium') return
  const session = await p.context().newCDPSession(p)
  try {
    const js = await session.send('Runtime.getHeapUsage')
    const dom = await session.send('Memory.getDOMCounters')
    out.memory.push({ name, usedJSBytes: js.usedSize, ...dom })
  } catch (e) { out.memoryUnavailable = String(e) }
  finally { await session.detach() }
}

async function drag(p, info) {
  const canvas = p.locator('canvas[data-plan]')
  await canvas.scrollIntoViewIfNeeded()
  const [left, top, scale] = (await canvas.getAttribute('data-bounds')).split(',').map(Number)
  const rect = await canvas.boundingBox()
  const x = rect.x + left + 55 * scale, y = rect.y + top + 365 * scale
  await p.mouse.move(x, y)
  await p.mouse.down()
  assert.equal(await canvas.getAttribute('data-dragging'), 'true')
  // Observe the actual preview draw, not a timer that could still run if painting broke.
  // Canvas records CPU submission only: never infer monitor/compositor latency.
  await canvas.evaluate(c => {
    const g = c.getContext('2d')
    const original = g.fillText
    const result = { events:0, previewMs:[], drawIntervalsMs:[], longTasksMs:null, saveNoticeMs:null }
    let start, lastDraw, up, perf
    if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      result.longTasksMs = []
      perf = new PerformanceObserver(list => result.longTasksMs.push(...list.getEntries().map(x => x.duration)))
      perf.observe({ type:'longtask' })
    }
    const move = e => { result.events++; start ??= e.timeStamp }
    const release = e => { up = e.timeStamp }
    const notice = document.querySelector('[data-save]')
    const observer = new MutationObserver(() => {
      if (up !== undefined && notice.dataset.save === 'saved') result.saveNoticeMs ??= performance.now() - up
    })
    observer.observe(notice, { attributes:true, attributeFilter:['data-save'] })
    c.addEventListener('pointermove', move, true)
    c.addEventListener('pointerup', release, true)
    g.fillText = function (...args) {
      original.apply(this,args)
      if (start !== undefined && /^\d+, \d+ см(?:  ·  \d+ × \d+ см)?$/.test(args[0])) {
        const now = performance.now()
        result.previewMs.push(now - start)
        if (lastDraw !== undefined) result.drawIntervalsMs.push(now - lastDraw)
        lastDraw = now
        start = undefined
      }
    }
    window.finishMeasurement = () => {
      delete g.fillText
      c.removeEventListener('pointermove', move, true)
      c.removeEventListener('pointerup', release, true)
      observer.disconnect()
      perf?.disconnect()
      delete window.finishMeasurement
      return result
    }
  })
  for (const cm of [300,50,300,50,300,100]) await p.mouse.move(x+cm*scale, y, { steps:20 })
  await frame(p)
  await p.mouse.up()
  await saved(p)
  const values = await p.evaluate(() => window.finishMeasurement())
  info.events = values.events
  info.previewMs = stats(values.previewMs)
  info.drawIntervalsMs = stats(values.drawIntervalsMs)
  info.longTasksMs = values.longTasksMs
  info.pointerUpToSavedNoticeMs = values.saveNoticeMs
  const after = JSON.parse(await download(p))
  const expected = JSON.parse(fixture(info.items))
  expected.items.at(-1).x = 130
  assert.deepEqual(after, expected, 'drag changed wrong object, distance or unrelated data')
}

// One isolated injected abort after the real head put has succeeded, but before commit.
// Distinguishes request success from transaction completion; does not exhaust quota.
async function abortedSave(p) {
  const before = await state(p)
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    const slot = localStorage.getItem('bagyt-active-guest-project')
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      if (this.name === 'heads' && args[1] === slot) {
        IDBObjectStore.prototype.put = put
        request.addEventListener('success', () => { this.transaction.abort(); window.aborted = true })
      }
      return request
    }
  })
  const title = 'Не записывать'
  await p.locator('#project-title').fill(title)
  await p.locator('.project-bar form button').click()
  await p.locator('[data-save=error]').waitFor()
  assert.equal(await p.evaluate(() => window.aborted), true)
  const copy = await download(p)
  assert.equal(JSON.parse(copy).title,title)
  assert.ok(copy.includes(foreign))
  const other = await p.context().newPage()
  try {
    other.on('pageerror', e => out.errors.push(e.message))
    await other.goto(workshop)
    await ready(other,256)
    assert.deepEqual(await state(other),before)
  } finally { await other.close() }
  out.abortedAfterHeadPut = { uncommittedExported:true, preservedHead:before.head }
  return before
}

async function editMetadata(p) {
  const title = 'Алаңдағы жол'
  await p.locator('#project-title').fill(title)
  await p.locator('.project-bar form button').click()
  await saved(p)
  const edited = await download(p)
  assert.ok(edited.includes(foreign))
  assert.equal(JSON.parse(edited).title, title)
  out.artifactSha256 = hash(edited)
}

// The forced renderer crash is strictly opt-in on a new synthetic localhost page.
// A tab close does not crash a browser process. Neither test models loss of power.
async function interrupt(p) {
  if (crash) {
    assert.equal(new URL(p.url()).origin, base.origin)
    const session = await p.context().newCDPSession(p)
    const observed = p.waitForEvent('crash')
    void session.send('Page.crash').catch(() => {}) // CDP may close before acknowledging.
    await observed
    out.rendererCrashObserved = true
  }
  await p.close({ runBeforeUnload:false })
  out.disruption = crash ? 'CDP renderer crash' : 'tab closed without beforeunload'
}

async function run() {
  const browser = await pw[engine].launch()
  out.browser = browser.version()
  try {
    const ctx = await browser.newContext({ viewport:out.viewport, deviceScaleFactor:1, acceptDownloads:true })
    ctx.setDefaultTimeout(9000)
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === base.origin) return route.continue()
      out.external.push(url.origin)
      return route.abort()
    })
    async function fresh() {
      const p = await ctx.newPage()
      p.on('pageerror', e => out.errors.push(e.message))
      return p
    }
    let p = await fresh()
    await p.goto(base.href)
    await p.locator('.v1-home [data-home-start=plan]').waitFor()
    out.startupMs.push(await frame(p))
    out.device = await p.evaluate(() => ({ dpr:window.devicePixelRatio, lang:document.documentElement.lang }))
    out.script = await p.locator('script[src]').first().getAttribute('src')
    assert.match(out.script, /\/assets\//, 'serve the built app without HMR')
    await heap(p, 'home')
    await p.locator('.v1-home [data-home-start=plan]').click()
    await p.locator('canvas[data-plan]').waitFor()
    for (const items of [60, 256]) {
      const raw = fixture(items)
      const info = { items, bytes:Buffer.byteLength(raw), sha256:hash(raw) }
      out.scenes.push(info)
      await upload(p, raw)
      const accept = p.locator('[data-action=accept-import]')
      await accept.waitFor()
      await accept.evaluate(b => b.addEventListener('click', e => { window.acceptedAt=e.timeStamp }, { once:true }))
      await accept.click()
      info.acceptToReadyMs = await ready(p, items) - await p.evaluate(() => window.acceptedAt)
      assert.equal(await download(p), raw)
      assert.equal(await p.locator('[data-add=plant]').isDisabled(), items === 256)
      await drag(p, info)
      await heap(p, 'drag-' + items)
      info.state = await state(p)
    }

    // Invalid UTF-8 inside a title must not turn into a valid but changed project.
    const damaged = Buffer.from(fixture(60))
    damaged[damaged.indexOf('Көрме')] = 0xff
    await upload(p, damaged)
    await p.locator('.foot p').filter({ hasText:/Файл не подходит/ }).waitFor()
    assert.equal(await p.locator('dialog[open]').count(), 0)
    assert.deepEqual(await state(p), out.scenes.at(-1).state)
    await editMetadata(p)
    await p.reload()
    await ready(p, 256)
    assert.equal(hash(await download(p)), out.artifactSha256)
    let previous = await abortedSave(p)
    for (let i=1; i<=runs; i++) {
      if (i===runs) {
        out.shellControl = await p.evaluate(() => Boolean(navigator.serviceWorker?.controller))
        await ctx.setOffline(true)
      }
      const title = 'Өңдеу-' + i
      await p.locator('#project-title').fill(title)
      await p.locator('.project-bar form button').click()
      await saved(p)
      const current = await state(p)
      assert.equal(current.head, previous.head + 1)
      assert.deepEqual(current.hashes.slice(0,-1), previous.hashes.slice(-7))
      assert.equal(JSON.parse(await download(p)).title, title)
      if (i===runs) {
        out.offlineTabWrite = true
        out.before = current
        await p.locator('#project-title').fill('Несохранённый ввод')
        await p.locator('[data-save=changed]').waitFor()
        await interrupt(p)
      } else {
        await p.close({ runBeforeUnload:false })
      }
      p = await fresh()
      let response
      try { response = await p.goto(workshop) }
      catch (e) {
        if (i!==runs || !/INTERNET_DISCONNECTED|NS_ERROR_OFFLINE|not connected|offline/i.test(String(e))) throw e
        out.offlineReopen = false
        await ctx.setOffline(false)
        response = await p.goto(workshop)
      }
      const loadMs = await ready(p, 256)
      assert.equal(await p.locator('#project-title').inputValue(), title)
      const reopened = await state(p)
      assert.deepEqual(reopened, current)
      out.reopens.push({ loadMs, revision:reopened.head, serviceWorker:response?.fromServiceWorker() ?? null })
      await heap(p, 'open-' + i)
      if (i===runs) {
        out.offlineReopen ??= true
        out.after = reopened
        await ctx.setOffline(false)
      }
      previous = current
    }
    out.reopenMs = stats(out.reopens.map(x => x.loadMs))
    assert.deepEqual(out.errors, [])
    assert.deepEqual(out.external, [])
    assert.ok(out.offlineReopen, 'offline open failed after warming the shell; online recovery verified separately')
    out.completed = true
  } finally {
    await browser.close()
  }
}
run().catch(error => {
  out.failure = error.message
  console.error(error)
  process.exitCode = 1
}).finally(() => console.log(JSON.stringify(out)))
