import {freezeDocumentData} from './studio-document-core.ts'

// Private, disposable working copies. This namespace is never an export,
// sync payload, family snapshot or project revision. A guest profile is
// scoped to the current browser origin/WebView, not to an account.
export type DraftTool = 'guide' | 'light' | 'plan-room' | 'title' | 'path-note' | 'spatial' | 'astro-research' | 'int-research' | 'motion-lab' | 'knowledge-notebook'
// On a first direct visit the same empty guest slot can host different tools.
export const titleSlot = (slot: string, tool: string) => slot + '/' + tool
export const isTitleField = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 120 && !/[\r\n]/.test(value)

export type Check<T> = (value: unknown) => value is T
export type WorkingCopy<T> = {base: T; value: T}
export type DraftEntry<T> = WorkingCopy<T> & {
  key: string
  raw: string
  at: number
}
export type DraftRead<T> = {
  entries: DraftEntry<T>[]
  issue: 'unavailable' | 'unsupported' | null
}

// Two people can use one browser and both have the historical first slot.
const draftRoot = (login: string | null) => login ? 'bagyt:person:draft:v1:' + encodeURIComponent(login) + ':' : 'bagyt:guest:draft:v1:'
let owner: string | null = null
export function useDraftOwner(login: string | null) { owner = login }
export function dropDrafts(login: string) {
  const root = draftRoot(login)
  for (const key of Object.keys(localStorage)) if (key.startsWith(root)) localStorage.removeItem(key)
}

function prefix(slot: string, tool: DraftTool) {
  return draftRoot(owner) + encodeURIComponent(slot) + ':' + tool + ':'
}

// The largest two 24-stop scripts, including JSON escapes, fit this bound.
// A future or damaged record is left intact, never decoded into the editor.
const maxChars = (tool:DraftTool) => (tool==='spatial'?2:1) * 1024 * 1024

export function readDrafts<T>(slot: string, tool: DraftTool, valid: Check<T>): DraftRead<T> {
  const entries: DraftEntry<T>[] = []
  let issue: DraftRead<T>['issue'] = null
  try {
    const storage = localStorage
    const root = prefix(slot, tool)
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (!key?.startsWith(root)) continue
      const raw = storage.getItem(key)
      if (raw === null) continue
      try {
        const data = raw.length <= maxChars(tool) ? JSON.parse(raw) : null
        if (data?.v !== 1 || data.slot !== slot || data.tool !== tool ||
            Object.keys(data).length !== 6 || !Number.isSafeInteger(data.at) ||
            data.at < 0 || data.at > 8.64e15 || !valid(data.base) || !valid(data.value)) {
          issue = 'unsupported'
          continue
        }
        entries.push(freezeDocumentData({key, raw, at: data.at, base: data.base, value: data.value}))
      } catch { issue = 'unsupported' }
    }
  } catch { issue = 'unavailable' }
  entries.sort((a,b) => b.at - a.at || a.key.localeCompare(b.key))
  return {entries, issue}
}

export function stillCurrent(entry: DraftEntry<unknown>): boolean {
  try { return localStorage.getItem(entry.key) === entry.raw }
  catch { return false }
}

// Never clear another tab's later edit on delayed commit or discard.
export function removeExact(entry: DraftEntry<unknown>): boolean {
  try {
    const raw = localStorage.getItem(entry.key)
    if (raw === null) return true
    if (raw !== entry.raw) return false
    localStorage.removeItem(entry.key)
    return true
  } catch { return false }
}

// An input handler writes synchronously. No debounce, unload event or
// background timer is needed for closing the tab after the last character.
// Immutable keys prevent compare/remove races between concurrent tabs.
// An interrupted rotation can leave two copies, never zero.
export function writeDraft<T>(
  slot: string, tool: DraftTool, valid: Check<T>, work: WorkingCopy<T>,
  previous: DraftEntry<T> | null,
): DraftEntry<T> | null {
  if (!valid(work.base) || !valid(work.value)) return null
  try {
    const root = prefix(slot, tool)
    const at = Date.now()
    const raw = JSON.stringify({v: 1, slot, tool, at, base: work.base, value: work.value})
    if (raw.length > maxChars(tool)) return null
    const before = previous?.key.startsWith(root) ? previous : null
    const key = root + crypto.randomUUID()
    localStorage.setItem(key, raw)
    // Never remove a recovered copy until its edited successor exists.
    if (before) removeExact(before)
    // Most callers only need key/raw to rotate the receipt. Decode the
    // recorded bytes on demand, not on each pointer or keyboard event.
    let saved:WorkingCopy<T>|undefined
    const decode=()=>saved??=freezeDocumentData(JSON.parse(raw) as WorkingCopy<T>)
    return Object.freeze({key, raw, at, get base(){return decode().base}, get value(){return decode().value}})
  } catch { return null }
}
