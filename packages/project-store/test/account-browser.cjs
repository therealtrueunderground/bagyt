// Invoked only by TestBrowserSync via stdin. No public server or real profile.
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createInterface } = require('node:readline')

// Simulate a stalled older tab and a rolled-back server using only an
// isolated browser profile. No change to the Go fixture or its counters.
async function checkUpgrade(page) {
  const result = await page.evaluate(async () => {
    const target = await qa.readManagedSession()
    const name = ['bagyt:account', target.account, target.device, target.workspace, target.generation].join(':')
    const request = r => new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    const project = crypto.randomUUID()
    const text = qa.encodeProject(qa.newProject('Не отправлять', 'queued'))
    const batch = await qa.manifest(target, crypto.randomUUID(), [{ id: project, text }])
    const opening = indexedDB.open(name, 1)
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('heads')
      opening.result.createObjectStore('versions')
    }
    const old = await request(opening)
    const tx = old.transaction(['heads', 'versions'], 'readwrite')
    const row = { text, revision: 1, stamp: crypto.randomUUID(), remote: '0' }
    tx.objectStore('heads').add('0', '@cursor')
    tx.objectStore('heads').add(batch, '@batch')
    tx.objectStore('heads').add(row, project)
    await request(tx.objectStore('versions').add(text, [project, 1]))
    const tryOpen = () => qa.connectAccount(target).then(client => { client.close(); return 'opened' }, qa.syncFailureStatus)
    const blocked = await tryOpen()
    const retry = await Promise.race([tryOpen(), new Promise(resolve => setTimeout(() => resolve('stalled'), 2500))])
    old.close()
    // The abandoned upgrade must not silently run once the blocking tab exits.
    const untouched = await request(indexedDB.open(name, 1))
    untouched.close()
    const fetchOriginal = window.fetch
    window.sentBodies = 0
    window.states = []
    window.fetch = async (url, options) => {
      if (options?.body) { window.sentBodies++; throw Error('unexpected upload') }
      const reply = await fetchOriginal(url, options)
      if (url !== '/v1/session') return reply
      const headers = new Headers(reply.headers)
      headers.delete('X-Bagyt-Project-Version')
      return new Response(reply.body, { status: reply.status, headers })
    }
    await qa.connectAccount(target, state => states.push(state))
    window.readMigrated = async () => {
      const db = await request(indexedDB.open(name, 2))
      const tx = db.transaction(['heads', 'versions'])
      const [head, staged, cursor, snapshot] = await Promise.all([
        request(tx.objectStore('heads').get(project)), request(tx.objectStore('heads').get('@batch')),
        request(tx.objectStore('heads').get('@cursor')), request(tx.objectStore('versions').get([project, 1])),
      ])
      db.close()
      const downgrade = await request(indexedDB.open(name, 1)).then(db => { db.close(); return 'opened' }, e => e.name)
      return [window.sentBodies, head?.stamp === row.stamp && head.text === text,
        JSON.stringify(staged) === JSON.stringify(batch), cursor, snapshot === text, downgrade]
    }
    return [blocked, retry]
  })
  assert.deepEqual(result, ['tabs', 'tabs'])
  await page.waitForFunction(() => states.at(-1) === 'upgrade')
  assert.deepEqual(await page.evaluate(() => window.readMigrated()), [0, true, true, '0', true, 'VersionError'])
  console.log('Blocked upgrade cancelled; failed server handshake sent no bytes; retained v1 outbox, cursor and revisions')
}

// Optional archived, unmodified Web client at the same authenticated origin.
// Limit fulfillment to that checkout's existing local static assets.
async function openLegacy(context, origin) {
  const fs = require('node:fs')
  const folder = fs.realpathSync(process.env.BAGYT_LEGACY_MANAGED_DIST)
  const cache = fs.realpathSync(path.resolve(__dirname, '../../..', '.cache'))
  assert(folder.startsWith(cache + path.sep))
  const page = await context.newPage()
  let oldSession = false
  await page.route(origin + '/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/v1/')) {
      if (url.pathname === '/v1/session' && !route.request().headers()['x-bagyt-project-version']) oldSession = true
      return route.continue()
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (file !== 'index.html' && !/^assets\/[a-zA-Z0-9_.-]+$/.test(file)) return route.abort()
    const absolute = fs.realpathSync(path.join(folder, file))
    assert(absolute.startsWith(folder + path.sep))
    return route.fulfill({ path: absolute })
  })
  await page.goto(origin + '/')
  await page.getByRole('button', { name: /^(Настройки|Баптаулар)$/ }).click()
  await page.locator('[data-managed-start]').click()
  await page.locator('[data-managed-status="current"]').waitFor()
  assert(oldSession, 'baseline must really lack schema negotiation')
  return page
}

// Run the locked Rust store from a test binary, not an installed profile.
// The child has no network identity; it owns only an isolated temp SQLite DB.
async function openRustStore() {
  if (!process.env.BAGYT_NATIVE_GUEST_TEST) return null
  const fs = require('node:fs')
  const file = fs.realpathSync(process.env.BAGYT_NATIVE_GUEST_TEST)
  assert.equal(path.dirname(file), fs.realpathSync(path.resolve(__dirname, '../../../target/debug/deps')))
  assert.match(path.basename(file), /^bagyt_native-[0-9a-f]{16}$/)
  const child = require('node:child_process').spawn(file,
    ['--exact', 'store::tests::managed_guest_bridge', '--nocapture'], {
      stdio: ['pipe', 'pipe', 'inherit'], env: { BAGYT_NATIVE_TEST_PIPE: '1' },
    })
  const done = new Promise(resolve => {
    child.once('error', resolve)
    child.once('exit', resolve)
  })
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const read = async () => {
    for (;;) {
      const line = await lines.next()
      assert(!line.done, 'Rust guest bridge exited early')
      if (line.value.startsWith('#guest ')) return line.value.slice(7)
    }
  }
  try {
    assert.equal(await read(), 'ready')
    return {
      async invoke(command, args) {
        assert(['project_write', 'project_read', 'project_list'].includes(command))
        child.stdin.write(JSON.stringify({ command, args }) + '\n')
        const reply = JSON.parse(await read())
        if (reply.error) throw new Error(reply.error)
        return reply.value
      },
      async close() {
        child.stdin.end()
        assert.equal(await done, 0)
      },
    }
  } catch (error) {
    child.stdin.end()
    await done
    throw error
  }
}

// A separate context exercises the native frontend, not a second cookie.
// Only the Tauri IPC boundary is simulated. Go owns the credential and TLS;
// cross-client mutations and conflict responses come from real PostgreSQL.
async function crossClient(browser, origin, source, control, web, key, webSession, guest) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  ctx.setDefaultTimeout(10000)
  let offline = false
  let direct = 0
  let requests = Promise.resolve()
  function serial(fn) {
    const current = requests.then(fn)
    requests = current.catch(() => {})
    return current
  }
  async function exchange(line) {
    console.log('#native ' + line)
    const answer = await control.next()
    assert(!answer.done, 'native test host closed the control pipe')
    return answer.value
  }
  await ctx.exposeFunction('host', (command, args) => serial(async () => {
    if (command !== 'managed_sync') return guest.invoke(command, args)
    if (offline) return { status: 0, version: '', body: '' }
    assert(args.request && typeof args.request === 'object')
    return JSON.parse(await exchange(JSON.stringify(args.request)))
  }))
  await ctx.addInitScript({ content: source +
    '\nwindow.qa=app; window.__TAURI_INTERNALS__={invoke:(command,args)=>window.host(command,args)};' })
  const page = await ctx.newPage()
  page.on('request', req => { if (new URL(req.url()).pathname.startsWith('/v1/')) direct++ })
  const state = value => page.waitForFunction(s => states.at(-1) === s, value)
  async function connect(expected) {
    const target = await page.evaluate(async () => {
      window.states = []
      window.client = qa.nativeManagedClient()
      const target = await client.destination()
      window.account = await client.connect(target, state => states.push(state))
      return target
    })
    assert.notEqual(target.device, webSession.device)
    for (const k of ['account', 'workspace', 'generation']) assert.equal(target[k], webSession[k])
    await state(expected)
  }
  const save = (tab, title) => tab.evaluate(async ({ key, title }) => {
    const editor = account.open(key)
    await editor.save({ ...await editor.load(), title })
  }, { key, title })
  const snapshot = tab => tab.evaluate(async key => qa.encodeProject(await account.open(key).load()), key)
  await page.goto(origin + '/_store')
  await connect('current')
  assert.deepEqual(await ctx.cookies(), [])
  assert.equal(await snapshot(page), await snapshot(web))
  if (guest) {
    const status = await page.evaluate(async () => {
      const { shelf } = await qa.nativeShelf()
      const slot = await shelf.create(qa.newProject('SQLite', 'sqlite'))
      await shelf.create(qa.newProject('Только здесь', 'private'))
      const stale = await account.importGuest([{ slot, revision: 2 }]).then(() => 'accepted', e => e.name)
      const selected = await account.importGuest([{ slot, revision: 1 }])
      return [stale, selected.length, (await shelf.open(slot).load()).title]
    })
    assert.deepEqual(status, ['VersionError', 1, 'SQLite'])
    await state('current')
    await web.evaluate(() => account.sync())
    const titles = await web.evaluate(async () => (await account.list()).map(r => r.title))
    assert.equal(titles.filter(s => s === 'SQLite').length, 1)
    assert(!titles.includes('Только здесь'))
    console.log('Real Rust SQLite: stale selection rejected, one selected copy reached Web, private original excluded')
  } else console.log('No Rust test executable selected: SQLite import NOT exercised')

  offline = true
  await save(page, 'Native offline')
  await state('offline')
  await save(web, 'Web race')
  await web.waitForFunction(() => states.at(-1) === 'current')
  await page.reload()
  offline = false
  await connect('conflict')
  const resolution = await page.evaluate(async key => {
    const editor = account.open(key)
    const { local, remote } = await editor.compare()
    await editor.choose('local')
    return [local.title, remote.title, (await editor.readRevision(editor.revision - 1)).title]
  }, key)
  assert.deepEqual(resolution, ['Native offline', 'Web race', 'Web race'])
  await state('current')
  await web.evaluate(() => account.sync())
  const winner = await snapshot(web)
  assert.equal(JSON.parse(winner).title, 'Native offline')
  assert.equal(winner, await snapshot(page))
  assert(winner.includes('"opaque":{ "wide":9007199254740993, "x":0.123456789012345678901 }'))

  // Rotate the host session with an offline edit queued. No stale command
  // including a body is permitted even to leave the simulated renderer.
  offline = true
  await save(page, 'После восстановления')
  await state('offline')
  assert.equal(await serial(() => exchange('rotate')), 'rotated')
  offline = false
  await page.evaluate(() => account.sync().catch(() => {}))
  await state('blocked')
  assert.equal(await serial(() => exchange('restore')), 'restored')
  await page.reload()
  await connect('current')
  await web.evaluate(() => account.sync())
  assert.equal(JSON.parse(await snapshot(web)).title, 'После восстановления')
  console.log('Web ↔ native frontend via simulated IPC + real pinned Go TLS: conflict after reload, prior version, identity recovery OK')

  offline = true
  await save(page, 'Не загружать')
  await state('offline')
  return async function afterWithdrawal() {
    offline = false
    await page.evaluate(() => account.sync().catch(() => {}))
    await state('blocked')
    await page.reload()
    assert.equal(await page.evaluate(() => qa.nativeManagedClient().destination().then(() => true, () => false)), false)
    if (guest) assert.deepEqual(await page.evaluate(async () =>
      (await (await qa.nativeShelf()).shelf.list()).map(row => row.title).sort()), ['SQLite', 'Только здесь'])
    assert.deepEqual(await ctx.cookies(), [])
    assert.equal(direct, 0)
    await ctx.close()
    console.log('Native consent withdrawal rejected before sending bytes; no direct renderer sync, cookie or release host capability')
  }
}

async function run() {
  const { build } = await import('vite')
  const control = createInterface({ input: process.stdin })[Symbol.asyncIterator]()
  const { origin, pin, sessions, portal } = JSON.parse((await control.next()).value)
  assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/)
  const [bundle] = await build({
    configFile: false, logLevel: 'error', root: path.join(__dirname, '..'),
    build: { write: false, lib: { entry: path.join(__dirname, 'browser.ts'), name: 'app', formats: ['iife'] } },
  })
  const source = bundle.output.find(o => o.type === 'chunk' && o.isEntry).code
  const browser = await chromium.launch({ executablePath: process.env.BAGYT_BROWSER,
    args: ['--ignore-certificate-errors-spki-list=' + pin] })
  const setCookie = (ctx, s) => ctx.addCookies([{ name: s.name, value: s.value, url: origin + '/',
    secure: true, httpOnly: true, sameSite: 'Strict' }])
  const device = async (s, options) => {
    const ctx = await browser.newContext(options)
    ctx.setDefaultTimeout(10000)
    await setCookie(ctx, s)
    await ctx.addInitScript({ content: source + '\nwindow.qa=app;' })
    return ctx
  }
  const connect = async (ctx, session) => {
    const page = await ctx.newPage()
    await page.goto(origin + '/_store')
    const { name, value, ...target } = session
    assert.equal(await page.evaluate(() => document.cookie), '')
    assert.equal(await page.evaluate(async () => (await fetch('/v1/session')).status), 401)
    const observed = await page.evaluate(async () => {
      window.states = []
      const target = await qa.readManagedSession()
      window.account = await qa.connectAccount(target, s => states.push(s))
      return target
    })
    assert.deepEqual(observed, target)
    return page
  }
  let guest
  try {
    // Only archive routing in the old tab needs SW interception disabled.
    // Keep normal service workers on the real managed settings page.
    const laptop = await device(sessions[0], process.env.BAGYT_LEGACY_MANAGED_DIST ? { serviceWorkers: 'block' } : {})
    const tablet = await device(sessions[1])
    const migration = await device(sessions[0])
    const probe = await migration.newPage()
    await probe.goto(origin + '/_store')
    await checkUpgrade(probe)
    await migration.close()
    const legacy = process.env.BAGYT_LEGACY_MANAGED_DIST && await openLegacy(laptop, origin)
    let a = await connect(laptop, sessions[0])
    await a.evaluate(() => qa.runGuestEnvelopeContract())
    if (legacy) {
      await legacy.locator('[data-managed-status="closed"]').waitFor()
      await legacy.locator('[data-managed-start]').click()
      await legacy.locator('[data-managed-status="blocked"]').waitFor()
      assert.equal(await legacy.locator('[data-managed-remote]').count(), 0)
      await legacy.close()
      console.log('Actual legacy managed Web tab closed on upgrade; reopening refused before any v2 upload')
    }
    const slots = await a.evaluate(async () => {
      const guest = qa.newProject('Бірдей', 'shared-id')
      const guide = qa.decodeProject('{"v":2,"id":"shared-id","title":"Бірдей","extensions":{' +
        '"bagyt-work-kind-v1":"guide","audio-guide-v1":{"v":1,"audience":{"ru":"family","kk":"visitors"},' +
        '"stops":[{"title":"","ru":"Голос","kk":"Дауыс","strategy":"keep","note":""}]},' +
        '"opaque":{ "wide":9007199254740993, "x":0.123456789012345678901 }}}')
      const first = await qa.createGuestProject(guide)
      const second = await qa.createGuestProject(guest)
      await qa.createGuestProject({ ...guest, title: 'Остаётся локально' })
      const selected = [first, second].map(slot => ({ slot, revision: 1 }))
      const keys = await account.importGuest(selected)
      return { first, keys }
    })
    assert.notEqual(slots.keys[0], slots.keys[1])
    const key = slots.keys[0]
    await a.waitForFunction(() => states.includes('offline'))
    await laptop.setOffline(true)
    await a.evaluate(async key => {
      const writer = account.open(key)
      const project = await writer.load()
      await writer.save({ ...project, title: 'Жергілікті' })
    }, key)
    await a.close() // import committed remotely, no local receipt
    await laptop.setOffline(false)
    a = await connect(laptop, sessions[0])
    await a.waitForFunction(() => states.includes('offline')) // first PUT lost as well
    await a.waitForFunction(() => states.at(-1) === 'current') // automatic retry
    assert.deepEqual(await a.evaluate(async ({ first, keys }) => [
      (await qa.listGuestProjects()).length,
      (await qa.openGuestProject(first).load()).title,
      (await account.open(keys[0]).load()).title,
      (await account.open(keys[0]).readRevision(1)).title,
    ], slots), [3, 'Бірдей', 'Жергілікті', 'Бірдей'])
    console.log('Frozen selection, two lost responses, reload, automatic retry, retained guest and version OK')

    const b = await connect(tablet, sessions[1])
    await b.waitForFunction(() => states.at(-1) === 'current')
    assert.equal(await b.evaluate(async () => (await qa.listGuestProjects()).length), 0)
    assert.equal(await b.evaluate(async () => (await account.list()).length), 2)
    const verifyMixed = async () => {
      const [guide,plan] = await b.evaluate(async keys=>Promise.all(keys.map(async id =>
        qa.encodeProject(await account.open(id).load()))), slots.keys)
      assert.equal(JSON.parse(guide).v,2)
      assert(!Object.hasOwn(JSON.parse(guide),'room') && !Object.hasOwn(JSON.parse(guide),'items'))
      assert(guide.includes('"opaque":{ "wide":9007199254740993, "x":0.123456789012345678901 }'))
      assert.equal(JSON.parse(guide).extensions['audio-guide-v1'].stops[0].kk,'Дауыс')
      assert.equal(JSON.parse(plan).v,1)
      assert.equal(JSON.parse(plan).items.length,2)
    }
    await verifyMixed()
    const stale = await b.evaluate(async () => {
      const t = await qa.readManagedSession()
      const params = new URLSearchParams({ workspace: t.workspace, generation: t.generation, after: '0', limit: '1' })
      return Promise.all([['session', 'managed-session:1'], ['changes?' + params, t.account + ':' + t.device]]
        .map(async ([path, scope]) => {
          const reply = await fetch('/v1/' + path, { headers: { 'X-Bagyt-Sync': scope } })
          return [reply.status, await reply.json()]
        }))
    })
    assert.deepEqual(stale, [[409, { error: 'upgrade_required' }], [409, { error: 'upgrade_required' }]])
    assert.deepEqual(await b.evaluate(async keys => {
      const handles = keys.map(id => account.open(id))
      const docs = await Promise.all(handles.map(handle => handle.load()))
      return Promise.all(handles.map((handle, i) => handle.save(docs[1 - i]).then(() => 'wrongly queued', e => e.name)))
    }, slots.keys), ['DataError', 'DataError'])
    await verifyMixed()
    console.log('Stale session and changes rejected without data; no in-place schema conversions')
    const before = await b.evaluate(async key => {
      const editor = account.open(key)
      const project = await editor.load()
      const put = IDBObjectStore.prototype.put
      try {
        IDBObjectStore.prototype.put = function (...args) {
          if (this.name === 'heads' && args[1] === key) throw new DOMException('Test', 'QuotaExceededError')
          return put.apply(this, args)
        }
        await editor.save({ ...project, title: 'Discarded' })
        throw Error('False local save')
      } catch (error) {
        if (error.name !== 'QuotaExceededError') throw error
      } finally { IDBObjectStore.prototype.put = put }
      const row = (await account.list()).find(r => r.slot === key)
      return [row.title, row.queued, await editor.readRevision(row.revision + 1)]
    }, key)
    assert.deepEqual(before, ['Жергілікті', false, null])
    await laptop.setOffline(true)
    await a.evaluate(async key => {
      const left = account.open(key), stale = account.open(key)
      const original = await left.load()
      await stale.load()
      await left.save({ ...original, title: 'Ноутбук' })
      await stale.save(original).then(() => { throw Error('Stale write allowed') }, e => {
        if (e.name !== 'VersionError') throw e
      })
    }, key)
    await b.evaluate(async key => {
      const right = account.open(key)
      await right.save({ ...await right.load(), title: 'Планшет' })
    }, key)
    await b.waitForFunction(() => states.at(-1) === 'current')
    await laptop.setOffline(false)
    await a.waitForFunction(() => states.at(-1) === 'conflict')
    assert.deepEqual(await a.evaluate(async key => {
      const left = account.open(key)
      await left.load()
      await left.choose('local').then(() => { throw Error('Chose without comparing') }, e => {
        if (e.name !== 'VersionError') throw e
      })
      const both = await left.compare()
      await left.choose('local')
      return [both.local.title, both.remote.title, (await left.readRevision(left.revision - 1)).title]
    }, key), ['Ноутбук', 'Планшет', 'Планшет'])
    await a.waitForFunction(() => states.at(-1) === 'current')
    await b.evaluate(() => account.sync())
    assert.equal(await b.evaluate(async key => (await account.open(key).load()).title, key), 'Ноутбук')
    await verifyMixed()
    console.log('Mixed v1 plan + v2 guide with equal IDs: unknown bytes preserved through import, retries and conflict resolution')
    console.log('Real Chromium IndexedDB quota rollback, CAS, competing offline edits, comparison and resolution OK')
    // Rotating a device cookie must not re-authorize a stale tab.
    await setCookie(laptop, sessions[1])
    await a.evaluate(() => account.sync().catch(() => {}))
    assert.equal(await a.evaluate(() => states.at(-1)), 'blocked')
    console.log('Changed session blocked; no browser-readable credentials')
    await laptop.close()

    let panel
    if (portal) {
      const user = await device(sessions[0])
      panel = await user.newPage()
      await panel.goto(origin + '/_store')
      await panel.evaluate(async () => {
        await qa.createGuestProject(qa.newProject('Жұлдыздар', 'night'))
        await qa.createGuestProject(qa.newProject('Останется дома', 'home'))
      })
      let calls = 0
      panel.on('request', req => { if (req.url().startsWith(origin + '/v1/')) calls++ })
      await panel.goto(origin + '/')
      await panel.getByRole('button', { name: /^(Настройки|Баптаулар)$/ }).click()
      await panel.locator('[data-managed-account]').waitFor()
      assert.equal(calls, 0, 'guest path made an account request')
      // One stale request must give a useful, retryable compatibility message,
      // not a permission failure or a silent reconnect loop.
      await panel.evaluate(() => {
        const real = window.fetch
        window.fetch = (url, init) => {
          if (url !== '/v1/session') return real(url, init)
          window.fetch = real
          const headers = new Headers(init.headers)
          headers.delete('X-Bagyt-Project-Version')
          return real(url, { ...init, headers })
        }
      })
      await panel.locator('[data-managed-start]').click()
      await panel.locator('[data-managed-status="upgrade"]').waitFor()
      assert.equal(await panel.locator('[data-managed-pick],[data-managed-destination]').count(), 0)
      assert.match(await panel.locator('[data-managed-start]').textContent(), /Проверить снова|Қайта тексеру/)
      await panel.locator('[data-managed-start]').click()
      await panel.locator('[data-managed-status="current"]').waitFor()
      const destination = panel.locator('[data-managed-destination] bdi')
      assert.equal(await destination.isVisible(), true)
      assert.equal(await destination.textContent(), sessions[0].workspace.slice(-4).toUpperCase())
      assert.equal(await panel.locator('[data-managed-pick]').count(), 2)
      assert.equal(await panel.locator('[data-managed-transfer]').isDisabled(), true)
      await panel.getByRole('checkbox', { name: /Жұлдыздар/ }).check()
      await panel.locator('[data-managed-transfer]').click()
      const remote = panel.locator('[data-managed-remote] li')
      await remote.filter({ hasText: 'Жұлдыздар' }).waitFor()
      assert.equal(await remote.filter({ hasText: 'Останется дома' }).count(), 0)
      assert.equal(await remote.count(), 3)
      for (const width of [1280, 360]) {
        await panel.setViewportSize({ width, height: 800 })
        await panel.mouse.move(width / 2, 400)
        await panel.mouse.wheel(0, 4000)
        // Real viewport hit-testing catches a bottom rail obscuring the last
        // result. A full-element screenshot alone can include covered rows.
        await panel.waitForFunction(() => {
          const last = document.querySelector('[data-managed-remote] li:last-child')
          if (!last) return false
          const r = last.getBoundingClientRect()
          return last.contains(document.elementFromPoint(r.left + 8, r.bottom - 2))
        })
        assert.equal(await panel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        if (process.env.BAGYT_MANAGED_CAPTURE === '1') {
          const output = path.dirname(process.env.BAGYT_MANAGED_WEB_DIST)
          const shot = { path: path.join(output, 'managed-panel-' + width + '.png'), animations: 'disabled' }
          if (width === 360) await panel.screenshot(shot)
          else await panel.locator('[data-managed-account]').screenshot(shot)
        }
      }
      assert.deepEqual(await panel.evaluate(async () => (await qa.listGuestProjects()).map(e => e.title).sort()),
        ['Жұлдыздар', 'Останется дома'].sort())
      await b.evaluate(() => account.sync())
      assert.equal(await b.evaluate(async () => (await account.list()).filter(p => p.title === 'Жұлдыздар').length), 1)
      await panel.locator('[data-managed-stop]').click()
      assert.equal(await remote.count(), 0)
      assert.equal(await destination.count(), 0)
      console.log('Compiled Web settings: no guest requests, selective transfer, two local originals, second device and disconnect OK')
    }

    guest = await openRustStore()
    const afterWithdrawal = await crossClient(browser, origin, source, control, b, key, sessions[1], guest)
    await verifyMixed()

    // Queue BOTH document work and selected guest copies in an offline tab.
    // The trusted Go parent changes permission, never the page itself.
    await tablet.setOffline(true)
    const retained = await b.evaluate(async key => {
      const writer = account.open(key)
      await writer.save({ ...await writer.load(), title: 'Сохранено локально' })
      const slot = await qa.createGuestProject(qa.newProject('Не отправлять', 'private'))
      await account.importGuest([{ slot, revision: 1 }])
      return { slot, queued: (await account.list()).filter(row => row.queued).length }
    }, key)
    assert.equal(retained.queued, 2)
    await b.waitForFunction(() => states.at(-1) === 'offline')
    // Confirm the private test server is ready before going online. No
    // test hook, authorization control or identity endpoint in the app.
    console.log('#withdraw')
    assert.equal((await control.next()).value, 'withdrawn')
    await afterWithdrawal()
    if (panel) {
      await panel.locator('[data-managed-start]').click()
      await panel.locator('[data-managed-status="blocked"]').waitFor()
      assert.equal(await panel.locator('[data-managed-remote]').count(), 0)
      assert.equal(await panel.locator('[data-managed-destination]').count(), 0)
    }
    await tablet.setOffline(false)
    await b.waitForFunction(() => states.at(-1) === 'blocked')
    assert.equal(await b.evaluate(async slot => (await qa.openGuestProject(slot).load()).title, retained.slot), 'Не отправлять')
    assert.equal(await b.evaluate(async () => qa.readManagedSession().then(() => true, () => false)), false)
    await b.reload()
    assert.equal(await b.evaluate(async () => qa.readManagedSession().then(() => true, () => false)), false)
    console.log('Managed bootstrap, two offline operations, withdrawal blocked before upload, guest intact after denial')
  } finally {
    try { await browser.close() } finally { await guest?.close() }
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => process.stdin.destroy())
