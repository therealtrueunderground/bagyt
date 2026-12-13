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

const DB = 'bagyt:guest'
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

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) throw new DOMException('IndexedDB unavailable', 'NotSupportedError')
    const request = indexedDB.open(DB, 1)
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

type Result = { head: Head | null; project: Project | null }

// IDB becomes inactive across unrelated awaits. Chain requests inside success
// handlers and resolve only on *transaction* completion, never on put success.
async function transact(slot: string, action: Action): Promise<Result> {
  const db = await openDatabase()
  try {
    return await new Promise<Result>((resolve, reject) => {
      const tx = db.transaction([HEADS, SNAPSHOTS], action.type === 'load' || action.type === 'read' ? 'readonly' : 'readwrite')
      let problem: unknown
      let result: Result
      tx.onabort = () => reject(problem ?? tx.error ?? new DOMException('Commit aborted', 'AbortError'))
      tx.oncomplete = () => resolve(result)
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
