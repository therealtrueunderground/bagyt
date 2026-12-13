/** Standalone policy for this authored dossier only, not a historical truth engine. */
export type Language = 'ru' | 'kk'
export type ReadingMode = 'guided' | 'compare' | 'studio'
export type EvidenceArtifact = {
  v: 1
  text: string
  claim: 'announced' | 'opened' | 'uncertain'
  sources: string[]
  /** The author put the label in their exhibition. Not a historical verdict or a persistence receipt. */
  confirmed: boolean
}

export const sourceIds = ['poster', 'copy', 'diary'] as const
export const claimIds = ['announced', 'opened', 'uncertain'] as const
export type Source = typeof sourceIds[number]
export type Claim = EvidenceArtifact['claim']
export const maxText = 500
export type KnownArtifact = EvidenceArtifact & { sources: Source[] }

export function validText(text: string): boolean {
  // Permit newlines and ordinary punctuation; reject broken UTF-16 on an IME / paste boundary.
  return text.length <= maxText && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uD800-\uDFFF]/u.test(text)
}

export function isSource(entry: unknown): entry is Source {
  return sourceIds.some(id => id === entry)
}

/** An unsupported extension stays opaque to the editor. Never migrate it by accident. */
export function isKnownArtifact(value: unknown): value is KnownArtifact {
  if (typeof value !== 'object' || !value || Array.isArray(value)) return false
  const x = value as Record<string, unknown>
  return Object.keys(x).length === 5 &&
    ['v', 'text', 'claim', 'sources', 'confirmed'].every(k => Object.hasOwn(x, k)) &&
    x.v === 1 && typeof x.text === 'string' && validText(x.text) &&
    claimIds.some(id => id === x.claim) && typeof x.confirmed === 'boolean' &&
    Array.isArray(x.sources) && x.sources.length <= sourceIds.length &&
    new Set(x.sources).size === x.sources.length && x.sources.every(isSource)
}

export function toggle(list: readonly Source[], id: Source): Source[] {
  return sourceIds.filter(key => key === id ? !list.includes(key) : list.includes(key))
}

export function assess(selected: readonly Source[], claim: Claim) {
  const poster = selected.includes('poster')
  const copy = selected.includes('copy')
  const announcement = poster || copy
  const witness = selected.includes('diary')
  const origins = Number(announcement) + Number(witness)
  const reason = origins === 0 ? 'empty'
    : claim === 'announced' && !announcement ? 'needAnnouncement'
    : claim === 'opened' && !witness ? 'needWitness'
    : witness && announcement ? 'both'
    : witness ? 'witness' : 'announcement'
  return {
    origins, duplicate: poster && copy, reason,
    // This only checks whether the chosen evidence supports a kind of sentence.
    // No algorithm examines or scores the author's words.
    supported: reason === 'both' || reason === 'announcement' || reason === 'witness'
  } as const
}

export function ready(text: string, selected: readonly Source[], claim: Claim) {
  return validText(text) && !!text.trim() && assess(selected, claim).supported
}

export function matches(search: string, terms: string) {
  const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replaceAll('ё', 'е')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const words = normalize(search)
  const index = normalize(terms)
  // A prefix search, not an official curriculum match or a fuzzy recommendation.
  return !search.trim() || (words.length > 0 && words.every(w => index.some(t => t.startsWith(w))))
}
