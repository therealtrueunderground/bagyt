import { invoke } from '@tauri-apps/api/core'
import { decodeProject, encodeProject, type Project } from '@bagyt/project-domain'
import type { IndexedStore, ShelfEntry } from '@bagyt/project-store'

type Token = [revision: number, stamp: string]
type Row = [head: Token, document: string]

const legacy = 'workspace'
const preference = 'bagyt-native-active-slot'
const valid = (slot: string) => slot === legacy ||
  /^project:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(slot)

function bridgeFailure(error: unknown): never {
  if (error === 'conflict') throw new DOMException('Local project changed', 'VersionError')
  if (error === 'trashed') throw new DOMException('Project is in Trash', 'NotFoundError')
  throw error
}

/** No filesystem paths or SQL cross this boundary. */
export function nativeStore(call = invoke, slot = legacy): IndexedStore {
  if (!valid(slot)) throw new TypeError('Invalid local project slot')
  let expected: Token | null | undefined
  let queue: Promise<void> = Promise.resolve()

  function serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation)
    queue = result.then(() => undefined, () => undefined)
    return result
  }

  return {
    get revision() { return expected?.[0] ?? 0 },
    async readRevision(revision) {
      if (!Number.isInteger(revision) || revision < 1 || revision > 0xffff_ffff) {
        throw new RangeError('Invalid revision')
      }
      return serial(async () => {
        const row = await call<Row | null>('project_read', { slot, revision }).catch(bridgeFailure)
        return row === null ? null : decodeProject(row[1])
      })
    },
    load: () => serial(async () => {
      expected = undefined
      const row = await call<Row | null>('project_read', { slot, revision: null }).catch(bridgeFailure)
      if (row === null && slot !== legacy) throw new DOMException('Project missing', 'NotFoundError')
      const project = row === null ? null : decodeProject(row[1])
      // Never unlock saving if loading or validating an existing draft failed.
      expected = row?.[0] ?? null
      return project
    }),

    async save(project) {
      const document = encodeProject(project)
      return serial(async () => {
        if (expected === undefined) throw new Error('Load the local draft before saving')
        expected = await call<Token>('project_write', { slot, expected, document }).catch(bridgeFailure)
      })
    },
  }
}

/** Project bytes and revisions only live in SQLite; an optional opaque last
 * selection in WebView preferences may disappear without affecting projects. */
export async function nativeShelf(call = invoke) {
  let initialSlot = legacy
  try {
    const stored = typeof window === 'undefined' ? null : window.localStorage.getItem(preference)
    if (stored && valid(stored)) initialSlot = stored
  } catch { /* Preferences are optional. */ }
  const open = (slot: string) => nativeStore(call, slot)
  // Workspace handles NotFoundError by detaching the stale selection. A
  // trashed or missing UUID must not silently switch to an unrelated draft.
  const shelf = {
    initialSlot, open,
    async list(): Promise<ShelfEntry[]> {
      const rows = await call<[string, string | null, number, string, boolean][]>('project_list', { includeTrash: true })
      return rows.map(([slot, title, revision, stamp, trashed]) => ({ slot, title, revision, stamp, trashed }))
    },
    async localTrash({ slot, title, revision, stamp, trashed }: ShelfEntry, next: boolean) {
      if (!valid(slot) || !title || !revision || !stamp || typeof trashed !== 'boolean' ||
          typeof next !== 'boolean' || next === trashed) throw new TypeError('Invalid project transition')
      await call<void>('project_trash', { slot, title, expected: [revision, stamp], trashed: next }).catch(bridgeFailure)
    },
    async create(project: Project) {
      const slot = 'project:' + crypto.randomUUID()
      await call<Token>('project_write', { slot, expected: null, document: encodeProject(project) })
      return slot
    },
    remember(slot: string) {
      if (!valid(slot)) return
      try { window.localStorage.setItem(preference, slot) } catch { /* SQLite is authoritative. */ }
    },
  }
  return { shelf, store: open(initialSlot) }
}

export { nativeGuideAi } from './ai.ts'
