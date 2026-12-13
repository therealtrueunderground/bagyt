// Run with runBrowserContract() from a fresh, isolated browser context via
// the workspace Vite server. Never run fault injection in a shared profile.
export { connectAccount, readManagedSession, syncFailureStatus } from '../src/account.ts'
export { manifest } from '../src/sync-wire.ts'
export { nativeManagedClient } from '../../../apps/native/managed.ts'
export { nativeShelf } from '../../../apps/native/store.ts'
export { createGuestProject, listGuestProjects, openGuestProject } from '../src/index.ts'
export { newProject, decodeProject, encodeProject } from '@bagyt/project-domain'
import { decodeProject, encodeProject, newProject } from '@bagyt/project-domain'
import { createGuestProject, indexedStore, LEGACY_SLOT, listGuestProjects, openGuestProject, RETAINED_REVISIONS, setGuestTrash } from '../src/index.ts'

function verify(ok: unknown, reason: string) {
  if (!ok) throw new Error(reason)
}

async function rejectWith(job: Promise<unknown>, name: string) {
  try {
    await job
  } catch (error) {
    if (error instanceof DOMException && error.name === name) return
    throw error
  }
  throw new Error('Expected ' + name)
}

// Use non-shelf keys even when run from the real browser synchronization test.
export async function runGuestEnvelopeContract() {
  const plan = encodeProject(newProject('План', 'same'))
  const tool = '{"v":2,"id":"same","title":"Әңгіме","extensions":{"opaque":{"n":9007199254740993}}}'
  for (const [source, replacement] of [[plan, tool], [tool, plan]] as const) {
    const key = 'contract:' + crypto.randomUUID()
    const store = indexedStore(key)
    await store.save(decodeProject(source))
    await rejectWith(store.save(decodeProject(replacement)), 'VersionError')
    const reopened = indexedStore(key)
    verify(encodeProject((await reopened.load())!) === source, 'format change damaged source')
    verify(reopened.revision === 1 && await store.readRevision(2) === null, 'format change advanced history')
    await reopened.save({ ...decodeProject(source), title: 'Правка' })
    verify(reopened.revision === 2 && encodeProject((await reopened.readRevision(1))!) === source,
      'same-format edit failed or rewrote original bytes')
  }
}

export async function runBrowserContract() {
  await runGuestEnvelopeContract()
  const key = 'contract:' + crypto.randomUUID()
  const a = indexedStore(key)
  const b = indexedStore(key)
  const p = newProject('A', 'museum')
  verify(await a.load() === null && await b.load() === null, 'fresh slot not empty')
  const first = a.save(p)
  p.title = 'B'
  await first
  verify((await a.readRevision(1))?.title === 'A', 'save captured mutable reference')
  await rejectWith(b.save(p), 'VersionError')
  verify((await b.load())?.title === 'A', 'stale writer changed head')
  await Promise.all([a.save(p), a.save({ ...p, title: 'C' })])
  verify(a.revision === 3 && (await a.readRevision(2))?.title === 'B', 'queue ordering')
  verify((await indexedStore(key).load())?.title === 'C', 'commit not visible to new session')
  verify(await indexedStore(key + ':other').load() === null, 'cross-slot data')
  await rejectWith(b.save(p), 'VersionError')

  // Abort after scheduling the snapshot write but before updating its head.
  const original = IDBObjectStore.prototype.put
  try {
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'heads' && args[1] === key) throw new DOMException('Simulated quota', 'QuotaExceededError')
      return original.apply(this, args)
    }
    await rejectWith(a.save(p), 'QuotaExceededError')
  } finally {
    IDBObjectStore.prototype.put = original
  }
  verify(a.revision === 3 && await a.readRevision(4) === null, 'aborted snapshot partially persisted')
  verify((await indexedStore(key).load())?.title === 'C', 'quota failure lost previous edit')
  for (let i = 0; i < RETAINED_REVISIONS; i++) await a.save({ ...p, title: 'Edit ' + i })
  verify(await a.readRevision(3) === null && (await a.readRevision(4))?.title === 'Edit 0', 'recovery window')
  verify((await a.load())?.title === 'Edit ' + (RETAINED_REVISIONS - 1), 'history read moved head')
  return { revision: a.revision, retained: RETAINED_REVISIONS, shelf: await runShelfContract() }
}

async function runShelfContract() {
  verify((await listGuestProjects()).length === 0, 'requires an isolated empty profile')
  const raw = '{"future":{"decimal":1.23000000000000007, "big":9223372036854775807}}'
  const p = decodeProject(encodeProject(newProject('Қала', 'city')).slice(0, -1) + ',"extensions":' + raw + '}')
  // Use the original Web entry point, with no shelf metadata or schema upgrade.
  const legacy = indexedStore('bagyt-spatial-v1')
  const snapshots: string[] = []
  for (let revision = 1; revision <= 11; revision++) {
    const next = { ...p, title: 'Старая ' + revision }
    snapshots[revision] = encodeProject(next)
    await legacy.save(next)
  }
  await indexedStore().save({ ...p, title: 'Отдельная' })
  await indexedStore('project:invalid').save(p)
  const [first, second] = await Promise.all([createGuestProject(p), createGuestProject(p)])
  verify(first !== second, 'equal IDs or titles merged')
  const listed = await listGuestProjects()
  verify(listed.length === 4 && listed.filter(r => r.title === p.title).length === 2 &&
    listed.find(r => r.slot === LEGACY_SLOT)?.revision === 11 &&
    listed.find(r => r.slot === 'workspace')?.title === 'Отдельная', 'legacy discovery or namespace')

  const left = openGuestProject(first)
  const stale = openGuestProject(first)
  await Promise.all([left.load(), stale.load()])
  for (let i = 0; i < 10; i++) await left.save({ ...p, title: 'Left ' + i })
  await rejectWith(stale.save(p), 'VersionError')
  verify(left.revision === 11 && await left.readRevision(3) === null &&
    (await left.readRevision(4))?.title === 'Left 2', 'isolated rolling history')
  const other = openGuestProject(second)
  verify(encodeProject((await other.load())!) === encodeProject(p) && other.revision === 1, 'second slot changed')
  await other.save({ ...p, id: 'imported', title: 'Новый файл' })
  verify((await listGuestProjects()).find(r => r.slot === second)?.title === 'Новый файл', 'renamed project not listed')
  const old = openGuestProject(LEGACY_SLOT)
  verify((await old.load())?.title === 'Старая 11' && await old.readRevision(3) === null, 'legacy head rewritten')
  const observe = async (slot: string) => (await listGuestProjects(true)).find(row=>row.slot === slot)!
  const before = await observe(LEGACY_SLOT)
  await rejectWith(setGuestTrash({...before, revision:10}, true), 'VersionError')
  await setGuestTrash(before, true)
  const trashed = await observe(LEGACY_SLOT)
  verify(trashed.trashed && trashed.stamp !== before.stamp &&
    !(await listGuestProjects()).some(row => row.slot === LEGACY_SLOT), 'trash leaked to import list')
  await rejectWith(openGuestProject(LEGACY_SLOT).load(), 'NotFoundError')
  await rejectWith(old.readRevision(11), 'NotFoundError')
  await rejectWith(old.save(p), 'VersionError')
  await setGuestTrash(trashed, false)
  await rejectWith(old.save(p), 'VersionError')
  await rejectWith(setGuestTrash(before, true), 'VersionError')
  await rejectWith(setGuestTrash(trashed, false), 'VersionError')
  verify((await old.load())?.title === before.title && old.revision === 11, 'restore changed version')
  for (let n = 4; n <= 11; n++) {
    const snapshot = encodeProject((await old.readRevision(n))!)
    verify(snapshot.includes(raw) && snapshot === snapshots[n], 'changed legacy revision ' + n)
  }
  const missing = openGuestProject('project:' + crypto.randomUUID())
  await rejectWith(missing.load(), 'NotFoundError')
  await rejectWith(missing.save(p), 'InvalidStateError')
  const original = IDBObjectStore.prototype.put
  try {
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'heads') throw new DOMException('Simulated quota', 'QuotaExceededError')
      return original.apply(this, args)
    }
    await rejectWith(createGuestProject(p), 'QuotaExceededError')
    await rejectWith(setGuestTrash(await observe(first), true), 'QuotaExceededError')
  } finally { IDBObjectStore.prototype.put = original }
  verify((await listGuestProjects()).length === 4, 'failed create left a visible project')
  verify(!(await observe(first)).trashed, 'aborted trash became visible')

  // Corrupt only the synthetic second slot. A damaged entry must not hide peers.
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('bagyt:guest', 1)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('snapshots', 'readwrite')
      tx.objectStore('snapshots').delete([second, other.revision])
      tx.onabort = () => { db.close(); reject(tx.error) }
      tx.oncomplete = () => { db.close(); resolve() }
    }
  })
  const after = await listGuestProjects()
  verify(after.length === 4 && after.find(r => r.slot === second)?.title === null &&
    after.find(r => r.slot === first)?.title === 'Left 9', 'a corrupt snapshot hid good projects')
  await rejectWith(openGuestProject(second).load(), 'DataError')
  await rejectWith(other.save(p), 'DataError')
  return { slots: after.length, legacyRevision: old.revision, legacyBytesChecked: 8, damaged: 1 }
}
