/** Rules of the dark garland: sixteen lamps in a row, one is burnt out, so none of them shines. The phone, the server and the tests share them. */
export const LAMPS = 16
/** Halving always needs exactly this many measurements. */
export const ENOUGH = Math.log2(LAMPS)

/** The tester touches the wire behind a lamp: voltage gets there only if this lamp and all before it are whole. */
export const reaches = (burnt, lamp) => lamp < burnt

/** Where the burnt lamp can still be. Nothing measured: anywhere. No voltage behind the last lamp is known from the start. */
export function search(burnt, path) {
  let from = 1, to = LAMPS
  for (const lamp of path) if (reaches(burnt, lamp)) from = Math.max(from, lamp + 1); else to = Math.min(to, lamp)
  return { from, to }
}
/** A measurement teaches something only inside the part that is still open. */
export const useful = (span, lamp) => Number.isInteger(lamp) && lamp >= span.from && lamp < span.to

/** Whether a person can really have walked this path: every step taught something and the last one gave the answer. */
export function honest(burnt, path) {
  if (!Array.isArray(path) || !path.length || path.length >= LAMPS) return false
  for (let i = 0; i < path.length; i++) if (!useful(search(burnt, path.slice(0, i)), path[i])) return false
  const { from, to } = search(burnt, path)
  return from === to
}

/** What a mentor would say: fewer steps than halving needs is luck, not skill. */
// Halving 16 lamps goes through 8, then 4 or 12, then 2, 6, 10 or 14, then an odd one. Four measurements in a row are only luck.
export const review = path => path.length > ENOUGH ? 'steps' : path.length === ENOUGH && path.every((n, i) => n % (LAMPS >> i) === LAMPS >> (i + 1)) ? 'halves' : 'luck'
