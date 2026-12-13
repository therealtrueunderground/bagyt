import { decodeProject, encodeProject, type Project } from '@bagyt/project-domain'
import { openGuestProject, RETAINED_REVISIONS, type IndexedStore } from './index'
import { counter, id, manifest, mutation, parsePage, payload, verify, type Outgoing, type Selection, type Target } from './sync-wire'

export type { Target }
type Batch = Awaited<ReturnType<typeof manifest>>
type Head = {
  text: string; stamp: string; revision: number; remote: string
  pending?: Outgoing
  conflict?: string
}
export type SyncStatus = 'checking' | 'current' | 'queued' | 'offline' | 'conflict' | 'blocked' | 'upgrade' | 'tabs' | 'closed'
const edits = 'heads'
const versions = 'versions'
const cursor = '@cursor'
const upload = '@batch'

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function projectKeys(store: IDBObjectStore) {
  return result(store.getAllKeys()).then(keys => keys.filter(key => key !== upload && key !== cursor).map(id))
}

function current(store: IDBObjectStore, key: string): Promise<Head | undefined> {
  return result(store.get(id(key)))
}

function append(store: IDBObjectStore, key: string, record: Head) {
  const history = store.transaction.objectStore(versions)
  const revision = record.revision + 1
  verify(Number.isSafeInteger(revision))
  history.add(record.text, [key, revision])
  if (revision > RETAINED_REVISIONS) history.delete([key, revision - RETAINED_REVISIONS])
  const next = { ...record, revision, stamp: crypto.randomUUID() }
  store.put(next, key)
  return next
}

function edit(text: string, base: string): Outgoing {
  return { operation: crypto.randomUUID(), base, text }
}

class Rejected extends Error {}
class Conflict extends Error {}
class Offline extends Error {}
class Incompatible extends Error {}
class OtherTabs extends Error {}

export function syncFailureStatus(error: unknown): 'upgrade' | 'tabs' | 'blocked' | 'offline' {
  if (error instanceof Offline) return 'offline'
  if (error instanceof Incompatible) return 'upgrade'
  if (error instanceof OtherTabs) return 'tabs'
  return 'blocked'
}

const projectVersion = 'X-Bagyt-Project-Version'
const supported = '2'

// A capability, never a configurable URL, cookie or bearer. Only the host can
// authenticate, select a server or issue HTTPS. The shared client still owns
// the target fence, immutable batches, outbox, conflict decisions and cursor.
type NativeCommand =
  | { action: 'session' }
  | { action: 'changes'; target: Target; after: string; limit: number }
  | { action: 'imports'; target: Target; body: Batch }
  | { action: 'commit'; target: Target; project: string; base: string; body: ReturnType<typeof mutation> }

export type NativeChannel = {
  openGuest(slot: string): IndexedStore
  exchange(request: NativeCommand & { version: '2' }): Promise<{ status: number; version: string; body: string }>
}

async function nativeRequest(native: NativeChannel, command: NativeCommand, signal: AbortSignal) {
  signal.throwIfAborted()
  // No silently retryable denial: only explicit transport unavailability
  // and timeouts are offline. Ignore a late IPC reply after the profile closes.
  let abort!: () => void
  const cancelled = new Promise<never>((_, reject) => {
    abort = () => reject(new Offline())
    signal.addEventListener('abort', abort, { once: true })
  })
  try {
    const reply = await Promise.race([native.exchange({ ...command, version: supported }), cancelled])
    signal.throwIfAborted()
    if (reply.status === 0) throw new Offline()
    verify(Number.isInteger(reply.status) && reply.status >= 200 && reply.status <= 599 &&
      typeof reply.body === 'string' && reply.body.length <= 12 * 1024 * 1024 && typeof reply.version === 'string')
    return new Response(reply.body, { status: reply.status, headers: { [projectVersion]: reply.version } })
  } finally {
    signal.removeEventListener('abort', abort)
  }
}

// Require a positive, authenticated negotiation, not merely a parseable first
// page: an older host may accept the request header but ignore it. On failure
// do not apply changes, advance a cursor, or discard an upload receipt.
async function readReply(reply: Response) {
  if (reply.status >= 500 || reply.status === 429) throw new Offline()
  if (reply.status === 409) {
    const error = await reply.json().catch(() => null)
    if (error?.error === 'upgrade_required') throw new Incompatible()
  }
  if (reply.status !== 200) throw new Rejected('Sync needs reauthorization or review')
  if (reply.headers.get(projectVersion) !== supported) throw new Incompatible()
  return reply.json()
}

// A retry must not wait behind its own abandoned request. Other tabs may
// already have an opener ahead in the same browser queue, with no blocked
// event for us until it finishes. Bound that wait too.
const blockedProfiles = new Set<string>()

// Fence legacy account tabs before they can read/replay a staged v2 batch.
// No guest DB upgrade. Existing account stores, versions and queue stay intact.
function openAccountDB(name: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (blockedProfiles.has(name)) return reject(new OtherTabs())
    const request = indexedDB.open(name, 2)
    let abandoned = false
    const abandon = () => {
      if (abandoned) return
      abandoned = true
      blockedProfiles.add(name)
      reject(new OtherTabs())
    }
    const deadline = window.setTimeout(abandon, 5000)
    function done() {
      clearTimeout(deadline)
      if (abandoned) blockedProfiles.delete(name)
    }
    request.onblocked = abandon
    request.onupgradeneeded = event => {
      // IDBOpenDBRequest has no cancel(). Never finish an abandoned upgrade
      // later when a stale tab finally closes.
      if (abandoned) return request.transaction!.abort()
      clearTimeout(deadline) // no longer waiting behind other open connections
      if (event.oldVersion === 0) {
        request.result.createObjectStore(edits)
        request.result.createObjectStore(versions)
      } else if (![edits, versions].every(key => request.result.objectStoreNames.contains(key))) {
        request.transaction!.abort()
      }
    }
    request.onerror = () => {
      done()
      reject(request.error?.name === 'VersionError' ? new Incompatible() : request.error)
    }
    request.onsuccess = () => {
      done()
      if (abandoned) request.result.close()
      else resolve(request.result)
    }
  })
}

// Read-only discovery for the isolated synthetic HTTPS transport. No automatic
// sign-in, fallback host, URL identity or access to guest data in this step.
export async function readManagedSession(signal?: AbortSignal, native?: NativeChannel): Promise<Target> {
  if (native) verify(window.isSecureContext)
  else verify(location.protocol === 'https:' && location.hostname === '127.0.0.1' && location.port !== '')
  const timeout = AbortSignal.timeout(15000)
  const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout
  const reply = native ? await nativeRequest(native, { action: 'session' }, deadline) : await fetch('/v1/session', {
    mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    signal: deadline,
    headers: { 'X-Bagyt-Sync': 'managed-session:1', [projectVersion]: supported },
  }).catch(() => { throw new Offline() })
  const value = await readReply(reply)
  verify(value && typeof value === 'object' && Object.keys(value).length === 4 && counter(value.generation) > 0n)
  return { account: id(value.account), device: id(value.device), workspace: id(value.workspace), generation: value.generation }
}

// Only an authenticated shell with a confirmed destination may opt in.
// Browser sessions are HttpOnly cookies; no URL, token or identity from a file.
// Guest and signed-in stores never share a namespace or an implicit upload.
export async function connectAccount(target: Target, status: (state: SyncStatus) => void = () => {}, native?: NativeChannel) {
  const { account, device, workspace, generation } = target
  const scope = id(account) + ':' + id(device)
  const name = (native ? 'bagyt:native-account:' : 'bagyt:account:') + scope + ':' + id(workspace) + ':' + counter(generation)
  verify((native ? window.isSecureContext : location.protocol === 'https:') && generation !== '0' && navigator.locks)
  const address = Object.freeze({ account, device, workspace, generation })
  const lifetime = new AbortController()
  let timer: number | undefined
  let delay = 1000
  let connected = false

  async function exchange(command: Exclude<NativeCommand, { action: 'session' }>) {
    const method = command.action === 'changes' ? 'GET' : command.action === 'imports' ? 'POST' : 'PUT'
    const body = command.action === 'changes' ? undefined : command.body
    const base = command.action === 'commit' ? command.base : undefined
    const path = command.action === 'changes'
      ? 'changes?' + new URLSearchParams({ workspace, generation, after: command.after, limit: String(command.limit) })
      : command.action === 'imports' ? 'imports' : 'workspaces/' + workspace + '/projects/' + id(command.project) + '/artifacts/document'
    // A withdrawn device reconnecting with an outbox must not even send its
    // draft body on a known stale session. The server still checks at commit.
    if (body) {
      const live = await readManagedSession(lifetime.signal, native)
      verify(live.account === account && live.device === device && live.workspace === workspace && live.generation === generation)
    }
    const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(15000)])
    const reply = native ? await nativeRequest(native, command, signal) : await fetch('/v1/' + path, {
      method, credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', redirect: 'error',
      signal,
      headers: { 'X-Bagyt-Sync': scope, [projectVersion]: supported, ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(base ? { 'If-Match': '"' + base + '"' } : {}) },
      body: body && JSON.stringify(body),
    }).catch(() => { throw new Offline() })
    if (reply.status === 412 && method === 'PUT') throw new Conflict()
    const value = await readReply(reply)
    verify(value && typeof value === 'object')
    return value as Record<string, unknown>
  }

  async function page(after: string, limit = 4) {
    return parsePage(await exchange({ action: 'changes', target: address, after, limit }), address, after, limit)
  }

  // Verify the session and permission before opening a persisted local profile.
  await page('0', 1)
  const db = await openAccountDB(name)
  connected = true
  db.onversionchange = close
  function close() {
    if (!connected) return
    connected = false
    clearTimeout(timer)
    lifetime.abort()
    db.close()
    status('closed')
  }
  // No network or crypto await inside these transactions. Completion, not put
  // success, is the durability boundary including any outstanding IDB writes.
  async function local<T>(action: (s: IDBObjectStore) => Promise<T>, mode: IDBTransactionMode = 'readonly') {
    const tx = db.transaction([edits, versions], mode)
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new DOMException('Aborted', 'AbortError'))
    })
    try {
      const value = await action(tx.objectStore(edits))
      await done
      return value
    } catch (err) {
      try { tx.abort() } catch { /* already aborted */ }
      await done.catch(() => {})
      throw err
    }
  }

  // Confirmation pins the exact guest revision visible in the selection.
  // The staged account copy can be edited offline. Guest originals stay intact.
  async function importGuest(selected: ReadonlyArray<{ slot: string; revision: number }>) {
    verify(selected.length > 0 && selected.length <= 16 && new Set(selected.map(p => p.slot)).size === selected.length)
    const copies: Selection[] = []
    for (const { slot, revision } of selected.map(p => ({ ...p }))) {
      const source = native ? native.openGuest(slot) : openGuestProject(slot)
      const doc = await source.load()
      if (!doc || source.revision !== revision) throw new DOMException('Guest changed', 'VersionError')
      copies.push({ id: crypto.randomUUID(), text: encodeProject(doc) })
    }
    const batch = await manifest(address, crypto.randomUUID(), copies)
    await local(async s => {
      s.add(batch, upload) // one immutable manifest until confirmed
      for (const p of copies) {
        append(s, p.id, { text: p.text, revision: 0, stamp: '', remote: '0' })
      }
    }, 'readwrite')
    wake()
    return copies.map(p => p.id)
  }

  async function confirm(batch: Batch) {
    const ack = await exchange({ action: 'imports', target: address, body: batch })
    const first = counter(ack.firstChange)
    verify(ack.digest === batch.digest && first > 0n &&
      counter(ack.lastChange) - first + 1n === BigInt(batch.projects.length))
    // Verify ordered receipts and byte-exact rows, not just a success status.
    for (let i = 0; i < batch.projects.length; i += 4) {
      const n = Math.min(4, batch.projects.length - i)
      const verified = await page(String(first - 1n + BigInt(i)), n)
      verify(verified.changes.length === n)
      verified.changes.forEach((change, j) => {
        const p = batch.projects[i + j]!
        verify(change.revision === '1' && change.id === p.project &&
          p.artifacts[0]!.payload === payload(change.text))
      })
    }
    await local(async s => {
      verify((await result(s.get(upload)))?.digest === batch.digest)
      for (const p of batch.projects) {
        const row = await current(s, p.project)
        verify(row?.remote === '0')
        s.put({ ...row, remote: '1' }, p.project)
      }
      s.delete(upload)
    }, 'readwrite')
  }

  async function send(key: string) {
    const row = await local(s => current(s, key))
    if (!row?.pending || row.conflict || row.remote === '0') return
    const pending = row.pending
    let ack
    try {
      ack = await exchange({ action: 'commit', target: address, project: key, base: pending.base,
        body: mutation(generation, pending) })
    } catch (error) {
      if (error instanceof Conflict) return // pull preserves both versions
      throw error
    }
    verify(counter(ack.revision) === counter(pending.base) + 1n && counter(ack.change) > 0n)
    const revision = String(ack.revision)
    await local(async s => {
      const latest = await current(s, key)
      verify(latest?.pending?.operation === pending.operation)
      // Never mutate an in-flight op. A newer save becomes the next op only
      // after the previous one is acknowledged, even across a lost response.
      s.put({ ...latest, remote: revision,
        pending: latest.text !== pending.text ? edit(latest.text, revision) : undefined }, key)
    }, 'readwrite')
  }

  async function pull() {
    let after: string = (await local(s => result(s.get(cursor)))) ?? '0'
    for (;;) {
      const incoming = await page(after)
      if (after === incoming.next) return
      await local(async s => {
        verify(((await result(s.get(cursor))) ?? '0') === after)
        for (const change of incoming.changes) {
          const row = await current(s, change.id)
          const remote = counter(row?.remote ?? '0')
          const revision = counter(change.revision)
          if (remote >= revision) continue // own acknowledged commit
          verify(revision === remote + 1n)
          if (row) verify(decodeProject(change.text).v === decodeProject(row.text).v)
          if (row?.pending) {
            s.put({ ...row, remote: change.revision, conflict: change.text, stamp: crypto.randomUUID() }, change.id)
          } else {
            append(s, change.id, { text: change.text, revision: row?.revision ?? 0, stamp: '', remote: change.revision })
          }
        }
        s.put(incoming.next, cursor)
      }, 'readwrite')
      after = incoming.next
      if (!incoming.more) return
    }
  }

  function list() {
    return local(async s => {
      const rows = []
      for (const slot of await projectKeys(s)) {
        const row = await current(s, slot)
        verify(row)
        rows.push({ slot, title: decodeProject(row.text).title, revision: row.revision,
          remote: row.remote, queued: !!row.pending || row.remote === '0', conflict: !!row.conflict })
      }
      return rows
    })
  }

  function open(key: string): IndexedStore & {
    compare(): Promise<{ local: Project; remote: Project } | null>
    choose(side: 'local' | 'remote'): Promise<void>
  } {
    id(key)
    let expected: Head | undefined
    let comparedStamp: string | undefined
    async function change(text?: string, side?: 'local' | 'remote') {
      const updated = await local(async s => {
        const row = await current(s, key)
        if (!row || expected?.stamp !== row.stamp || !!row.conflict !== !!side ||
          (side && row.stamp !== comparedStamp)) {
          throw new DOMException('Reload and compare versions', 'VersionError')
        }
        const next = side === 'remote' ? row.conflict! : (text ?? row.text)
        // Changing format requires a new project; never wedge the outbox
        // with an operation that cannot be committed against this slot.
        if (next !== row.text) verify(decodeProject(next).v === decodeProject(row.text).v)
        const pending = side === 'remote' ? undefined :
          side === 'local' ? edit(next, row.remote) : row.pending ?? edit(next, row.remote === '0' ? '1' : row.remote)
        // Local versions already hold the draft. If the remote loses, make
        // its bytes inspectable too before capturing the explicit decision.
        const previous = side === 'local' ? append(s, key, { ...row, text: row.conflict! }) : row
        return append(s, key, { ...previous, text: next, pending, conflict: undefined })
      }, 'readwrite')
      expected = updated
      comparedStamp = undefined
      wake()
    }
    return {
      get revision() { return expected?.revision ?? 0 },
      async load() {
        expected = undefined
        comparedStamp = undefined
        const row = await local(s => current(s, key))
        if (!row) throw new DOMException('Project unavailable', 'NotFoundError')
        const project = decodeProject(row.text)
        expected = row
        return project
      },
      async save(project: Project) { await change(encodeProject(project)) },
      async readRevision(revision: number) {
        verify(Number.isSafeInteger(revision) && revision >= 1)
        const raw = await local(s => result(s.transaction.objectStore(versions).get([key, revision])))
        return raw === undefined ? null : decodeProject(raw)
      },
      async compare() {
        comparedStamp = undefined
        const row = await local(s => current(s, key))
        if (!row?.conflict) return null
        const pair = { local: decodeProject(row.text), remote: decodeProject(row.conflict) }
        expected = row
        comparedStamp = row.stamp
        return pair
      },
      async choose(side) {
        verify(side === 'remote' || side === 'local')
        await change(undefined, side)
      },
    }
  }

  // Web Locks serialize sync across tabs; local CAS remains authoritative for
  // edits. The browser is never relied on to run after all tabs have closed.
  function schedule(ms: number) {
    clearTimeout(timer)
    if (connected) timer = window.setTimeout(() => { void sync().catch(() => {}) }, ms)
  }
  function wake() {
    if (!connected) return
    status('queued')
    schedule(0)
  }
  async function sync() {
    return navigator.locks.request(name, { signal: lifetime.signal }, async () => {
      clearTimeout(timer)
      status('checking')
      try {
        const batch: Batch | undefined = await local(s => result(s.get(upload)))
        if (batch) await confirm(batch)
        const keys = await local(projectKeys)
        for (const key of keys) await send(key)
        await pull()
        const rows = await list()
        const more = rows.some(r => r.queued && !r.conflict)
        const state = rows.some(r => r.conflict) ? 'conflict' : more ? 'queued' : 'current'
        delay = 1000
        if (connected) status(state)
        schedule(more ? 200 : 30000)
        return state
      } catch (err) {
        if (!connected) throw err
        if (err instanceof Offline) {
          status('offline')
          schedule(delay + Math.random() * 500)
          delay = Math.min(60000, delay * 2)
        } else {
          close()
          status(syncFailureStatus(err))
        }
        throw err
      }
    })
  }
  window.addEventListener('online', wake, { signal: lifetime.signal })
  window.addEventListener('pageshow', wake, { signal: lifetime.signal })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) wake()
  }, { signal: lifetime.signal })
  schedule(0)
  return { list, open, importGuest, sync, close }
}
