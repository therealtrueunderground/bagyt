import { decodeProject, encodeProject, type Project } from '@bagyt/project-domain'

export type Store = {
  load(): Promise<Project | null>
  save(project: Project): Promise<void>
}

export type IndexedStore = Store & {
  /** Last successfully loaded or committed revision. Zero denotes an empty slot. */
  readonly revision: number
  /** Read without moving the head; restoring requires an explicit new save. */
  readRevision(revision: number): Promise<Project | null>
}

const GUEST = 'bagyt:guest'
const personal = (login: string) => 'bagyt:person:' + login
// One browser can serve several people. Everybody signed in has a database of their own;
// the guest one keeps its historical name and never changes hands silently.
let DB = GUEST
const HEADS = 'heads'
const SNAPSHOTS = 'snapshots'
export const RETAINED_REVISIONS = 8

/** The original Web editor and the package default both predate the shelf.
 * Neither key is renamed, copied, or implicitly merged during discovery. */
export const LEGACY_SLOT = 'bagyt-spatial-v1'
const DEFAULT_SLOT = 'workspace'
const projectSlot = /^project:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

function isGuestSlot(slot: unknown): slot is string {
  return typeof slot === 'string' &&
    (slot === LEGACY_SLOT || slot === DEFAULT_SLOT || projectSlot.test(slot))
}

export type ShelfEntry = {
  slot: string
  /** Unreadable heads/snapshots stay visible but must not be offered as blank. */
  title: string | null
  revision: number | null
  /** Local compare-and-swap token. Never part of a portable project or a share. */
  stamp?: string
  trashed?: boolean
}

type Head = { revision: number; stamp: string; trashed?: boolean }

function openDatabase(name = DB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) throw new DOMException('IndexedDB unavailable', 'NotSupportedError')
    const request = indexedDB.open(name, 1)
    let blocked = false
    request.onblocked = () => {
      blocked = true
      reject(new DOMException('Close other BAĞYT tabs before upgrading', 'InvalidStateError'))
    }
    request.onupgradeneeded = () => {
      if (blocked) {
        request.transaction?.abort()
        return
      }
      request.result.createObjectStore(HEADS)
      request.result.createObjectStore(SNAPSHOTS)
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      if (blocked) db.close()
      else resolve(db)
    }
  })
}

function readHead(value: unknown): Head | null {
  if (value === undefined) return null
  if (value && typeof value === 'object' &&
      'revision' in value && typeof value.revision === 'number' &&
      Number.isSafeInteger(value.revision) && value.revision > 0 &&
      'stamp' in value) {
    const stamp = value.stamp
    if (typeof stamp === 'string' && stamp.length > 0 && (!('trashed' in value) || value.trashed === false)) {
      return { revision: value.revision, stamp }
    }
    if ('trashed' in value && value.trashed === true && stamp && typeof stamp === 'object' &&
        'trash' in stamp && typeof stamp.trash === 'string' && stamp.trash.length > 0) {
      return { revision: value.revision, stamp: stamp.trash, trashed: true }
    }
  }
  throw new DOMException('Invalid project head', 'DataError')
}

type Action =
  | { type: 'load' }
  | { type: 'read'; revision: number }
  | { type: 'save'; expected: Head | null; text: string; version: Project['v'] }
  | { type: 'trash'; expected: Head; title: string; trashed: boolean }
  | { type: 'mirror'; expected: string | null; text: string; trashed: boolean }
  | { type: 'forget'; expected: string }

type Result = { head: Head | null; project: Project | null }

// IDB becomes inactive across unrelated awaits. Chain requests inside success
// handlers and resolve only on *transaction* completion, never on put success.
async function transact(slot: string, action: Action, name = DB): Promise<Result> {
  const db = await openDatabase(name)
  try {
    return await new Promise<Result>((resolve, reject) => {
      const tx = db.transaction([HEADS, SNAPSHOTS], action.type === 'load' || action.type === 'read' ? 'readonly' : 'readwrite')
      let problem: unknown
      let result: Result
      tx.onabort = () => reject(problem ?? tx.error ?? new DOMException('Commit aborted', 'AbortError'))
      tx.oncomplete = () => {
        resolve(result)
        if ((action.type === 'save' || action.type === 'trash') && name === DB) edited?.()
      }
      const heads = tx.objectStore(HEADS)
      const snapshots = tx.objectStore(SNAPSHOTS)

      function checked(run: () => void) {
        try {
          run()
        } catch (error) {
          problem = error
          tx.abort()
        }
      }

      const current = heads.get(slot)
      current.onsuccess = () => checked(() => {
        const head = readHead(current.result)
        if (action.type === 'mirror' || action.type === 'forget') {
          if ((head?.stamp ?? null) !== action.expected) throw new DOMException('Project changed in another session', 'VersionError')
          if (action.type === 'forget') {
            heads.delete(slot)
            snapshots.delete(IDBKeyRange.bound([slot, 0], [slot, Number.MAX_SAFE_INTEGER]))
            result = { head: null, project: null }
            return
          }
          const { text, trashed } = action
          const put = (revision: number) => {
            const next: Head = trashed ? { revision, stamp: crypto.randomUUID(), trashed } : { revision, stamp: crypto.randomUUID() }
            heads.put(trashed ? { ...next, stamp: { trash: next.stamp } } : next, slot)
            result = { head: next, project: null }
          }
          const append = () => {
            const revision = (head?.revision ?? 0) + 1
            if (!Number.isSafeInteger(revision)) throw new RangeError('Revision limit reached')
            snapshots.add(text, [slot, revision])
            if (revision > RETAINED_REVISIONS) snapshots.delete([slot, revision - RETAINED_REVISIONS])
            put(revision)
          }
          if (!head) return append()
          const previous = snapshots.get([slot, head.revision])
          previous.onsuccess = () => checked(() => previous.result === text ? put(head.revision) : append())
          return
        }
        if (action.type === 'trash') {
          if (!head || head.revision !== action.expected.revision || head.stamp !== action.expected.stamp ||
              !!head.trashed === action.trashed) {
            throw new DOMException('Project changed in another session', 'VersionError')
          }
          const snapshot = snapshots.get([slot, head.revision])
          snapshot.onsuccess = () => checked(() => {
            if (typeof snapshot.result !== 'string' || decodeProject(snapshot.result).title !== action.title) {
              throw new DOMException('Unreadable or stale project', 'DataError')
            }
            // Rotate even on restore: a writer opened *before* removal stays stale.
            // Snapshot bytes and all retained revision numbers are untouched.
            const next: Head = { revision: head.revision, stamp: crypto.randomUUID(), trashed: action.trashed }
            // A pre-Trash client ignores extra flags. A tagged stamp makes that
            // reader fail closed for this row only, even when opened after trash.
            // Restore writes an ordinary token again, without a schema upgrade.
            const stamp = action.trashed ? { trash: next.stamp } : next.stamp
            heads.put({ ...current.result, ...next, stamp }, slot)
            result = { head: next, project: null }
          })
          return
        }
        if (action.type === 'save') {
          if (head?.trashed || head?.stamp !== action.expected?.stamp || head?.revision !== action.expected?.revision) {
            throw new DOMException('Project changed in another session', 'VersionError')
          }
          const revision = (head?.revision ?? 0) + 1
          if (!Number.isSafeInteger(revision)) throw new RangeError('Revision limit reached')
          const next = { revision, stamp: crypto.randomUUID() }
          const commit = () => {
            snapshots.add(action.text, [slot, revision])
            heads.put(next, slot)
            if (revision > RETAINED_REVISIONS) snapshots.delete([slot, revision - RETAINED_REVISIONS])
            result = { head: next, project: null }
          }
          if (!head) return commit()
          // A format conversion requires a separate copy, never an in-place
          // overwrite. Check the committed snapshot under the same CAS lock.
          const previous = snapshots.get([slot, head.revision])
          previous.onsuccess = () => checked(() => {
            if (typeof previous.result !== 'string') throw new DOMException('Missing snapshot', 'DataError')
            if (decodeProject(previous.result).v !== action.version) {
              throw new DOMException('Create a separate project for this format', 'VersionError')
            }
            commit()
          })
          return
        }
        if (head?.trashed) throw new DOMException('Project is in Trash', 'NotFoundError')
        const revision = action.type === 'read' ? action.revision : head?.revision
        result = { head, project: null }
        if (revision === undefined) return
        const snapshot = snapshots.get([slot, revision])
        snapshot.onsuccess = () => checked(() => {
          if (snapshot.result === undefined && action.type === 'read' && revision !== head?.revision) return
          if (typeof snapshot.result !== 'string') throw new DOMException('Missing snapshot', 'DataError')
          result.project = decodeProject(snapshot.result)
        })
      })
    })
  } finally {
    db.close()
  }
}

/** Read one consistent, local portfolio. No separate mutable index to repair
 * after cancellation. A cursor keeps at most one full project in flight. */
export async function listGuestProjects(includeTrash = false): Promise<ShelfEntry[]> {
  const db = await openDatabase()
  try {
    return await new Promise<ShelfEntry[]>((resolve, reject) => {
      const tx = db.transaction([HEADS, SNAPSHOTS], 'readonly')
      const rows: ShelfEntry[] = []
      tx.onabort = () => reject(tx.error ?? new DOMException('Listing aborted', 'AbortError'))
      tx.oncomplete = () => resolve(rows)
      const heads = tx.objectStore(HEADS).openCursor()
      const snapshots = tx.objectStore(SNAPSHOTS)
      heads.onsuccess = () => {
        const cursor = heads.result
        if (!cursor) return
        const slot = cursor.key
        if (!isGuestSlot(slot)) return cursor.continue()
        const row: ShelfEntry = { slot, title: null, revision: null }
        let head: Head | null
        try { head = readHead(cursor.value) } catch { head = null }
        if (head?.trashed && !includeTrash) return cursor.continue()
        rows.push(row)
        if (!head) return cursor.continue()
        row.revision = head.revision
        if (includeTrash) {
          row.stamp = head.stamp
          row.trashed = !!head.trashed
        }
        const snapshot = snapshots.get([slot, head.revision])
        snapshot.onsuccess = () => {
          if (typeof snapshot.result === 'string') {
            try { row.title = decodeProject(snapshot.result).title } catch { /* preserve unreadable slot */ }
          }
          cursor.continue()
        }
      }
    })
  } finally {
    db.close()
  }
}

/** Only a confirmed, versioned, readable local row may change shelf state. */
export async function setGuestTrash({slot, title, revision, stamp, trashed}: ShelfEntry, next: boolean) {
  if (!isGuestSlot(slot) || !title || !revision || !stamp || typeof trashed !== 'boolean' ||
      typeof next !== 'boolean' || next === trashed) throw new TypeError('Invalid project transition')
  await transact(slot, { type: 'trash', expected: {revision, stamp}, title, trashed: next })
}

/** The local slot is not a file's embedded project ID. Re-importing a file
 * must never overwrite an existing project, even for equal IDs or titles. */
export async function createGuestProject(project: Project): Promise<string> {
  const slot = 'project:' + crypto.randomUUID()
  await indexedStore(slot).save(project)
  return slot
}

/** A stale reference is not permission to recreate a missing project. Only
 * the two historical entry points may bootstrap a first, unsaved blank. */
export function openGuestProject(slot: string): IndexedStore {
  if (!isGuestSlot(slot)) throw new TypeError('Invalid guest project slot')
  return slotStore(slot, projectSlot.test(slot))
}

/** One guest slot per editor. No cloud, no fallback silently pretending to save. */
export function indexedStore(storageKey = DEFAULT_SLOT): IndexedStore {
  if (!storageKey.trim() || storageKey.length > 200) throw new TypeError('Invalid storage key')
  return slotStore(storageKey, false)
}

function slotStore(storageKey: string, requireExisting: boolean): IndexedStore {
  let expected: Head | null = null
  let tail = Promise.resolve()
  function queue<T>(operation: () => Promise<T>): Promise<T> {
    const result = tail.then(operation)
    tail = result.then(() => undefined, () => undefined)
    return result
  }

  return {
    get revision() { return expected?.revision ?? 0 },
    load() {
      return queue(async () => {
        const result = await transact(storageKey, { type: 'load' })
        if (requireExisting && !result.head) throw new DOMException('Project missing', 'NotFoundError')
        expected = result.head
        return result.project
      })
    },
    async save(project) {
      // Capture the caller's exact snapshot before an earlier transaction yields.
      const text = encodeProject(project)
      const version = project.v
      return queue(async () => {
        if (requireExisting && !expected) throw new DOMException('Load project before editing', 'InvalidStateError')
        const result = await transact(storageKey, { type: 'save', expected, text, version })
        expected = result.head
      })
    },
    async readRevision(revision) {
      if (!Number.isSafeInteger(revision) || revision < 1) throw new RangeError('Invalid revision')
      return queue(async () => (await transact(storageKey, { type: 'read', revision })).project)
    },
  }
}

let edited: (() => void) | undefined
/** Everything opened from now on belongs to this person; null returns to the guest shelf. */
export function useProjectOwner(login: string | null, onEdit?: () => void) {
  DB = login ? personal(login) : GUEST
  edited = onEdit
}

export type MirrorHead = { slot: string; stamp: string; trashed: boolean }
export type Mirror = {
  heads(): Promise<MirrorHead[]>
  read(slot: string): Promise<{ stamp: string; trashed: boolean; text: string }>
  write(slot: string, expected: string | null, text: string, trashed: boolean): Promise<string>
  copy(text: string): Promise<string>
}

async function readShelf(name: string, only?: string): Promise<(MirrorHead & { text: string })[]> {
  const db = await openDatabase(name)
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction([HEADS, SNAPSHOTS], 'readonly'), rows: (MirrorHead & { text: string })[] = []
      tx.onabort = () => reject(tx.error ?? new DOMException('Listing aborted', 'AbortError'))
      tx.oncomplete = () => resolve(rows)
      const heads = tx.objectStore(HEADS).openCursor(only === undefined ? null : IDBKeyRange.only(only))
      heads.onsuccess = () => {
        const cursor = heads.result
        if (!cursor) return
        const slot = cursor.key
        let head: Head | null = null
        try { head = isGuestSlot(slot) ? readHead(cursor.value) : null } catch { /* a newer or damaged row stays where it is */ }
        if (!head || typeof slot !== 'string') return cursor.continue()
        const { stamp, trashed } = head, snapshot = tx.objectStore(SNAPSHOTS).get([slot, head.revision])
        snapshot.onsuccess = () => {
          if (typeof snapshot.result === 'string') rows.push({ slot, stamp, trashed: !!trashed, text: snapshot.result })
          cursor.continue()
        }
      }
    })
  } finally {
    db.close()
  }
}

/** The shelf of one person as the account sees it. `suffix` marks the second version after a conflict. */
export function projectMirror(login: string, suffix: () => string): Mirror {
  const name = personal(login)
  return {
    heads: async () => (await readShelf(name)).map(({ slot, stamp, trashed }) => ({ slot, stamp, trashed })),
    async read(slot) {
      const [row] = await readShelf(name, slot)
      if (!row) throw new DOMException('Project missing', 'NotFoundError')
      return row
    },
    async write(slot, expected, text, trashed) {
      if (!isGuestSlot(slot)) throw new TypeError('Invalid project slot')
      decodeProject(text)
      return (await transact(slot, { type: 'mirror', expected, text, trashed }, name)).head!.stamp
    },
    async copy(text) {
      const source = decodeProject(text), tail = suffix(), slot = 'project:' + crypto.randomUUID()
      const title = source.title.slice(0, 120 - tail.length).replace(/[\uD800-\uDBFF]$/u, '') + tail
      await transact(slot, { type: 'mirror', expected: null, text: encodeProject({ ...source, title, id: crypto.randomUUID() }), trashed: false }, name)
      return slot
    },
  }
}

/** Guest projects that a person may want to take along, the bin excluded. */
export async function countGuestWork(): Promise<number> {
  return (await readShelf(GUEST)).filter(row => !row.trashed).length
}
/** Moves guest projects to a person. Each one leaves the guest shelf only after it is stored on the other. */
export async function takeGuestWork(login: string) {
  const name = personal(login), own = new Set((await readShelf(name)).map(row => row.slot))
  for (const { slot, stamp, trashed, text } of await readShelf(GUEST)) {
    if (trashed) continue
    const target = own.has(slot) ? 'project:' + crypto.randomUUID() : slot
    await transact(target, { type: 'mirror', expected: null, text, trashed: false }, name)
    await transact(slot, { type: 'forget', expected: stamp }, GUEST)
  }
}
/** Removes this browser's copy of a person's projects. The account keeps its own. */
export function dropPersonalWork(login: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(personal(login))
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => resolve() // finishes when the other tab closes its connection
  })
}
/** Every readable project of the current person, for a file that can be imported back one by one. */
export async function exportShelf(): Promise<{ title: string; text: string }[]> {
  return (await readShelf(DB)).filter(row => !row.trashed).map(row => ({ title: decodeProject(row.text).title, text: row.text }))
}
