import { decodeLibrary, guardedSave, limits, type Library, type Project } from './lab-system-model.ts'

export const labKey = 'bagyt.workbench.system.v1'
export type LabStorage = {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
}
export const localLabStorage: LabStorage = {
  get: async name => window.localStorage.getItem(name),
  set: async (name, value) => window.localStorage.setItem(name, value),
}

// Both the editor and the package gallery must finish writing in source order.
let writes: Promise<unknown> = Promise.resolve()
export const waitForLab = () => writes
export function queueLab<T>(write: () => Promise<T>): Promise<T> {
  const action = writes.then(write)
  writes = action.catch(() => undefined)
  return action
}
export const saveLab = (storage: LabStorage, expected: string | null, raw: string) => {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return guardedSave(storage, labKey, expected, raw, locks ? async write => await locks.request(labKey, write) : undefined)
}
type OpenResult = 'saved' | 'conflict' | 'limit' | 'invalid' | 'storage'
/** Save a copy, never replace an existing draft or import arbitrary storage data. */
export async function openLabExample(storage: LabStorage | undefined, example: Project): Promise<OpenResult> {
  const target = storage ?? localLabStorage
  let snapshot: Project
  try {
    const encoded = JSON.stringify({ version:1, active:1, projects:[{...example, id:1}] })
    const validated = decodeLibrary(encoded)
    if (!validated) return 'invalid'
    snapshot = validated.projects[0]!
  } catch { return 'invalid' }
  return queueLab<OpenResult>(async () => {
    try {
      const expected = await target.get(labKey)
      const inventory: Library | null = expected === null ? { version:1, active:1, projects:[] } : decodeLibrary(expected)
      if (!inventory) return 'invalid'
      if (inventory.projects.length >= limits.projects) return 'limit'
      let id = 1
      while (inventory.projects.some(p => p.id === id)) id++
      const next: Library = { ...inventory, active:id, projects:[...inventory.projects, {...snapshot,id}] }
      const raw = JSON.stringify(next)
      return decodeLibrary(raw) ? await saveLab(target, expected, raw) : 'invalid'
    } catch { return 'storage' }
  })
}
