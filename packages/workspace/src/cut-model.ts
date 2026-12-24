/** Cutting bars of 11.7 m into parts. Millimetres. The program is greedy, the store has four bars, and the saw turns steel into dust. */
export const CUT = { time: 24, bar: 11700, kerf: 3, stock: 4, test: 2, run: 2, swap: 1 }
export type Order = 'list' | 'long' | 'short'
export type Place = 'last' | 'first' | 'tight'
export const orders: readonly Order[] = ['list', 'long', 'short'], placings: readonly Place[] = ['last', 'first', 'tight']
/** Every order can be cut from four bars, and none of the nine programs finds it. */
const lists: readonly (readonly number[])[] = [
  [3500, 3900, 4200, 3400, 3200, 2000, 4200, 3900, 3500, 4100, 2000, 4200, 4100],
  [2500, 2900, 3200, 5500, 5300, 3200, 2900, 2900, 6100, 3000, 3200, 2500, 3000],
  [3900, 3700, 3900, 4000, 4000, 2900, 3100, 3900, 1600, 4000, 4700, 3700, 2900],
]
export type Piece = { id: number; mm: number }
export const piecesOf = (round: number): Piece[] => lists[round % lists.length]!.map((mm, id) => ({ id, mm }))
export type Plan = readonly (readonly Piece[])[]
/** Millimetres a bar gives away: the parts and one cut between every two of them. */
export const used = (bar: readonly Piece[], kerf: number) => bar.reduce((sum, p) => sum + p.mm, 0) + kerf * Math.max(0, bar.length - 1)
export const free = (bar: readonly Piece[], kerf: number) => CUT.bar - used(bar, kerf)
const fits = (bar: readonly Piece[], piece: Piece, kerf: number) => free([...bar, piece], kerf) >= 0
/** The program takes the parts one after another and never changes its mind. */
export function pack(pieces: readonly Piece[], order: Order, place: Place, kerf: number): Plan {
  const queue = order === 'list' ? pieces : [...pieces].sort((a, b) => order === 'long' ? b.mm - a.mm || a.id - b.id : a.mm - b.mm || a.id - b.id), bars: Piece[][] = []
  for (const piece of queue) {
    const good = bars.map((_, i) => i).filter(i => fits(bars[i]!, piece, kerf))
    const at = place === 'last' ? good.find(i => i === bars.length - 1) : place === 'first' ? good[0] : good.sort((a, b) => free(bars[a]!, kerf) - free(bars[b]!, kerf))[0]
    if (at === undefined) bars.push([piece]); else bars[at]!.push(piece)
  }
  return bars
}
const where = (plan: Plan, id: number) => { for (const [bar, row] of plan.entries()) { const i = row.findIndex(p => p.id === id); if (i >= 0) return { bar, i } } return null }
/** Two parts change places, or one part moves to another bar. `lack` tells how many millimetres are missing when it does not fit. */
export function exchange(plan: Plan, id: number, to: { piece: number } | { bar: number }, kerf: number): { plan: Plan; lack: 0 } | { plan: null; lack: number } {
  const a = where(plan, id), next = plan.map(row => [...row]); if (!a) return { plan, lack: 0 }
  const piece = next[a.bar]![a.i]!
  if ('piece' in to) { const z = where(plan, to.piece); if (!z) return { plan, lack: 0 }; next[a.bar]![a.i] = next[z.bar]![z.i]!; next[z.bar]![z.i] = piece }
  else { if (to.bar === a.bar) return { plan, lack: 0 }; next[a.bar]!.splice(a.i, 1); (next[to.bar] ??= []).push(piece) }
  const lack = Math.max(0, ...next.map(row => -free(row, kerf)))
  return lack ? { plan: null, lack } : { plan: next.filter(row => row.length), lack: 0 }
}
export type Made = { piece: Piece; short: number }
/** What the real saw does with the plan: it does not know what the program believed about the width of the cut. */
export function saw(plan: Plan): { bars: { parts: Made[]; rest: number }[]; short: Made[]; missing: Piece[]; waste: number } {
  const bars = plan.slice(0, CUT.stock).map(row => { const over = Math.max(0, -free(row, CUT.kerf)); return { parts: row.map((piece, i) => ({ piece, short: i === row.length - 1 ? over : 0 })), rest: Math.max(0, free(row, CUT.kerf)) } })
  const missing = plan.slice(CUT.stock).flat(), good = plan.slice(0, CUT.stock).flat().reduce((sum, p) => sum + p.mm, 0)
  return { bars, short: bars.flatMap(b => b.parts.filter(p => p.short > 0)), missing, waste: 1 - good / (Math.max(1, bars.length) * CUT.bar) }
}
export type CutLesson = 'kerf' | 'stock' | 'late' | 'clean'
export const reviewCut = (plan: Plan, left: number): CutLesson => { const real = saw(plan); return real.short.length ? 'kerf' : real.missing.length ? 'stock' : left < 0 ? 'late' : 'clean' }
/** The same length has the same colour on the screen and on the painted end of the bar. */
const paints = ['#2f7dd1', '#e08a1e', '#2d9a6c', '#c4473a', '#8059b8', '#d1b021', '#3aa3ad', '#c2609a', '#7a8794', '#6b8f2c']
export const paintOf = (pieces: readonly Piece[], mm: number) => paints[[...new Set(pieces.map(p => p.mm))].sort((a, b) => b - a).indexOf(mm) % paints.length]!
