import test from 'node:test'
import assert from 'node:assert/strict'
import { newProject, encodeProject } from '@bagyt/project-domain'
import { nativeShelf, nativeStore } from './store.ts'

test('the bridge validates before write and snapshots before waiting', async () => {
  const writes = []
  const api = nativeStore(async (command, payload) => {
    if (command === 'project_read') return null
    assert.equal(command, 'project_write')
    writes.push(payload)
    return [writes.length, 'test-stamp']
  })
  const project = newProject('Көрме', 'guest')
  await assert.rejects(api.save(project))
  assert.equal(await api.load(), null)
  const first = api.save(project)
  project.title = 'Изменение'
  const second = api.save(project)
  await Promise.all([first, second])
  assert.equal(api.revision, 2)
  assert.equal(JSON.parse(writes[0].document).title, 'Көрме')
  assert.equal(writes[0].expected, null)
  assert.deepEqual(writes[1].expected, [1, 'test-stamp'])
  assert.equal(JSON.parse(writes[1].document).title, 'Изменение')
  await assert.rejects(api.save({ ...project, v: 2 }))
  assert.equal(writes.length, 2)
})

test('reading history cannot move the CAS head; conflicts surface as VersionError', async () => {
  const project = newProject('Көрме', 'guest')
  const text = encodeProject(project)
  const api = nativeStore(async (command, args) => {
    if (command === 'project_read') return [[args.revision ?? 8, 'stamp'], text]
    assert.deepEqual(args.expected, [8, 'stamp'])
    throw 'conflict'
  })
  await api.load()
  assert.deepEqual(await api.readRevision(4), project)
  assert.equal(api.revision, 8)
  await assert.rejects(api.save(project), { name: 'VersionError' })
  assert.equal(api.revision, 8)
})

test('decoding failure blocks subsequent writes, never falls back to browser storage', async () => {
  let requests = 0
  const api = nativeStore(async () => {
    requests++
    return [[1, 'stamp'], '{"v":99}']
  })
  await assert.rejects(api.load())
  await assert.rejects(api.save(newProject('Draft', 'guest')))
  assert.equal(requests, 1)
})

test('the shelf uses opaque project slots, not equal imported IDs or titles', async () => {
  const rows = new Map()
  const call = async (name, args) => {
    if (name === 'project_list') {
      assert.equal(args.includeTrash, true)
      return [...rows].map(([slot, [token, text]]) => [slot, JSON.parse(text).title, ...token, false])
    }
    if (name === 'project_read') return rows.get(args.slot) ?? null
    assert.equal(name, 'project_write')
    const prior = rows.get(args.slot)?.[0] ?? null
    assert.deepEqual(args.expected, prior)
    const token = [(prior?.[0] ?? 0) + 1, 'test-stamp']
    rows.set(args.slot, [token, args.document])
    return token
  }
  const { store, shelf } = await nativeShelf(call)
  const p = newProject('Үй', 'one-import')
  assert.equal(await store.load(), null)
  await store.save(p)
  const [a, b] = await Promise.all([shelf.create(p), shelf.create(p)])
  assert.notEqual(a, b)
  const work = shelf.open(a)
  await assert.rejects(work.save(p))
  assert.deepEqual(await work.load(), p)
  await work.save({...p, title: 'Зал'})
  assert.deepEqual(await shelf.open(b).load(), p)
  assert.deepEqual(await store.load(), p)
  assert.deepEqual(await shelf.list(), [
    {slot:'workspace', title:'Үй', revision:1, stamp:'test-stamp', trashed:false},
    {slot:a, title:'Зал', revision:2, stamp:'test-stamp', trashed:false},
    {slot:b, title:'Үй', revision:1, stamp:'test-stamp', trashed:false},
  ])
  for (const bad of ['test', 'project:', 'project:6c132267-d063-4604-0099-a42bb62f55a0']) {
    assert.throws(()=>shelf.open(bad), TypeError)
  }
  rows.delete(b)
  const missing = shelf.open(b)
  await assert.rejects(missing.load(), {name:'NotFoundError'})
  await assert.rejects(missing.save(p))
  assert.equal(rows.has(b), false)
})

test('a failed create cannot replace an existing guest project', async () => {
  const { shelf } = await nativeShelf(async (command,args) => {
    assert.equal(command,'project_write')
    assert.equal(args.expected,null)
    assert.match(args.slot,/^project:/)
    throw new Error('storage')
  })
  await assert.rejects(shelf.create(newProject('Новая')), /storage/)
})

test('only an observed native row can be moved, with its title and full CAS token', async () => {
  const row = { slot:'workspace', title:'Сценарий', revision:7, stamp:'observed', trashed:false }
  let calls = 0
  const { shelf, store } = await nativeShelf(async (name, args) => {
    if (name === 'project_read') throw 'trashed'
    assert.equal(name, 'project_trash')
    calls++
    assert.deepEqual(args, {slot:'workspace', title:'Сценарий', expected:[7, 'observed'], trashed:true})
    if (calls > 1) throw 'conflict'
  })
  for (const bad of [{stamp:undefined}, {title:null}, {revision:0}, {trashed:undefined}, {slot:'trashed:any'}]) {
    await assert.rejects(shelf.localTrash({...row,...bad},true), TypeError)
  }
  await assert.rejects(shelf.localTrash(row,false), TypeError)
  assert.equal(calls, 0)
  await shelf.localTrash(row,true)
  await assert.rejects(shelf.localTrash(row,true), {name:'VersionError'})
  await assert.rejects(store.load(), {name:'NotFoundError'})
  await assert.rejects(store.readRevision(4), {name:'NotFoundError'})
  await assert.rejects(store.save(newProject('Не заменять')), /Load/)
  assert.equal(calls, 2)
})

test('a stale remembered slot never substitutes the unrelated first workspace', async () => {
  const slot = 'project:6c132267-d063-4604-a099-a42bb62f55a0'
  const original = globalThis.window
  globalThis.window = {localStorage:{ getItem: () => slot }}
  try {
    for (const hidden of [true,false]) {
      const calls = []
      const { shelf, store } = await nativeShelf(async (command, args) => {
        assert.equal(command,'project_read')
        calls.push(args.slot)
        if (args.slot === 'workspace') return [[1,'old'],encodeProject(newProject('Чужой черновик'))]
        if (hidden) throw 'trashed'
        return null
      })
      assert.equal(shelf.initialSlot,slot)
      await assert.rejects(store.load(), {name:'NotFoundError'})
      assert.deepEqual(calls,[slot])
    }
  } finally {
    if (original === undefined) delete globalThis.window
    else globalThis.window = original
  }
})
