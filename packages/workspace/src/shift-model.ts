/** Rules of the shifts. No DOM and no clock of its own: every consequence on the screen can be tested. */
import { blocks, type Block } from './engineering-model.mjs'
import { LAMPS, review, search, useful } from './garland.mjs'
import { waysFor } from './sorting-line-shape.ts'

export const shiftIds = ['line', 'moon', 'apples', 'news', 'robot', 'lamps', 'sumo', 'leak', 'bug', 'cut'] as const
export type ShiftId = typeof shiftIds[number]
export const isShift = (id: unknown): id is ShiftId => shiftIds.some(known => known === id)

/* ---------- What a person keeps from a shift. Everything stays in this browser. ---------- */
export type Feel = 'more' | 'fine' | 'no'
/** `before` is what a person expected on the first visit, `feel` is the latest answer to the same question after the work. */
export type ShiftRecord = { day: number; intime: boolean; left: number; times: number; before?: Feel; feel?: Feel; note?: string }
const feels: readonly unknown[] = ['more', 'fine', 'no'] satisfies Feel[]
const KEY = 'bagyt-shifts-v1'
type Shelf = Pick<Storage, 'getItem' | 'setItem'>
export function shiftStore(shelf: Shelf) {
  const read = (): Partial<Record<ShiftId, ShiftRecord>> => {
    try {
      const data: unknown = JSON.parse(shelf.getItem(KEY) ?? '{}'), good: Partial<Record<ShiftId, ShiftRecord>> = {}
      if (!data || typeof data !== 'object') return good
      for (const id of shiftIds) {
        const row = (data as Record<string, ShiftRecord>)[id]
        if (!row || !Number.isInteger(row.day) || typeof row.intime !== 'boolean' || !Number.isInteger(row.left)) continue
        good[id] = { day: row.day, intime: row.intime, left: row.left, times: Number.isInteger(row.times) && row.times > 0 ? row.times : 1,
          ...(feels.includes(row.before) && { before: row.before! }), ...(feels.includes(row.feel) && { feel: row.feel! }), ...(typeof row.note === 'string' && row.note && { note: row.note.slice(0, 600) }) }
      }
      return good
    } catch { return {} }
  }
  return {
    read,
    save(id: ShiftId, change: Partial<ShiftRecord>) {
      const all = read(), next = { day: 0, intime: false, left: 0, times: 1, ...all[id], ...change }
      try { shelf.setItem(KEY, JSON.stringify({ ...all, [id]: next })); return true } catch { return false }
    },
  }
}

/* ---------- 1. The sorting line: find one broken part before the truck leaves. ---------- */
export type Part = Block
export const parts = blocks
const order: readonly Part[] = ['sorter', 'switch', 'rule', 'motor', 'sensor', 'belt', 'battery']
export const LINE = { time: 30, measure: 3, repair: 6, volts: 24, speed: .5, size: 70, threshold: 50 }
/** Everybody starts with the same trouble; the next shift brings another one. */
export const lineTask = (round: number) => ({ fault: order[round % order.length]!, volts: LINE.volts, speed: LINE.speed, size: LINE.size, threshold: LINE.threshold })
export type LineTask = ReturnType<typeof lineTask>
export type Trouble = 'still' | 'floor' | 'mixed'
export const troubleOf = (fault: Part): Trouble => parts.indexOf(fault) <= 3 ? 'still' : fault === 'sorter' ? 'floor' : 'mixed'
/** What the hall sees: the recording to play, the limit on the display and what the sensor reports. */
export function lineShow(task: LineTask, repaired: boolean): { ways: string | null; limit: number; seen: (cm: number) => number } {
  const same = (cm: number) => cm
  if (repaired) return { ways: waysFor(task.threshold), limit: task.threshold, seen: same }
  if (troubleOf(task.fault) === 'still') return { ways: null, limit: task.threshold, seen: same }
  if (task.fault === 'sorter') return { ways: 'CCCCCC', limit: task.threshold, seen: same }
  if (task.fault === 'rule') return { ways: waysFor(80), limit: 85, seen: same }
  return { ways: waysFor(80), limit: task.threshold, seen: cm => Math.max(5, cm - 30) }
}
export type SearchReview = { kind: 'guessed' | 'needless' | 'walked' | 'sharp'; count: number }
/** Looks at the order of a person's own measurements, the way a mentor would. */
export function reviewSearch(fault: Part, measured: readonly Part[], replaced: readonly Part[]): SearchReview {
  if (!measured.length) return { kind: 'guessed', count: replaced.length }
  const still = troubleOf(fault) === 'still', power = (part: Part) => parts.indexOf(part) <= 3
  const needless = measured.filter(part => power(part) !== still).length
  if (needless) return { kind: 'needless', count: needless }
  if (still && measured[0] === 'battery' && measured.length > 2) return { kind: 'walked', count: measured.length }
  return { kind: 'sharp', count: measured.length }
}

/* ---------- 2. The Moon: choose the height at which the engine starts. ---------- */
export const MOON = { gravity: 1.62, height: 1500, speed: 60, thrust: 4.8, fuel: 40, error: 25, soft: 3, creep: 2, time: 8, rehearse: 1 }
export type Moment = { t: number; h: number; v: number; burn: number }
export type Descent = { track: Moment[]; end: 'soft' | 'hard' | 'dry'; speed: number; fuel: number; stopped: number | null }
/** `lie` is how many metres too much the altimeter shows. Speed is positive downwards. */
export function descent(ignite: number, lie = 0): Descent {
  const { gravity, thrust, creep, soft } = MOON, dt = .02, track: Moment[] = []
  let h: number = MOON.height, v: number = MOON.speed, fuel: number = MOON.fuel, t = 0, stopped: number | null = null, lit = false
  for (let i = 0; h > 0 && t < 600; i++, t += dt) {
    if (!lit && h + lie <= ignite) lit = true
    // Full thrust until the ship almost stops, then just enough to come down at walking speed.
    const wanted = !lit || fuel <= 0 ? 0 : v > creep ? 1 : gravity / thrust
    if (lit && stopped === null && v <= creep) stopped = h
    if (i % 5 === 0) track.push({ t, h, v, burn: wanted })
    fuel = Math.max(0, fuel - wanted * dt); v += (gravity - wanted * thrust) * dt; h -= v * dt
  }
  track.push({ t, h: 0, v, burn: 0 })
  return { track, end: v <= soft ? 'soft' : fuel <= 0 ? 'dry' : 'hard', speed: v, fuel, stopped }
}

/* ---------- 3. Apples: a model learns from photographs, so the photographs must be right. ---------- */
export type Kind = 'ripe' | 'green'
export type Apple = { id: string; red: number; yellow: number; truth: Kind }
export type Photo = Apple & { label: Kind }
export type Crate = 'red' | 'yellow' | 'green'
const apple = (id: string, red: number, yellow: number, truth: Kind): Apple => ({ id, red, yellow, truth })
export const APPLES = { time: 30, check: 2, collect: 6, train: 4, goal: 11 }
export const photos: readonly Photo[] = ([
  [apple('p1', 86, 26, 'ripe'), 'ripe'], [apple('p2', 17, 34, 'green'), 'green'], [apple('p3', 74, 40, 'ripe'), 'green'], [apple('p4', 24, 46, 'green'), 'green'],
  [apple('p5', 66, 34, 'ripe'), 'ripe'], [apple('p6', 11, 42, 'green'), 'ripe'], [apple('p7', 79, 46, 'ripe'), 'green'], [apple('p8', 28, 30, 'green'), 'green'],
  [apple('p9', 91, 38, 'ripe'), 'ripe'], [apple('p10', 20, 54, 'green'), 'green'], [apple('p11', 70, 22, 'ripe'), 'ripe'], [apple('p12', 8, 28, 'green'), 'green'],
] as const).map(([row, label]) => ({ ...row, label }))
export const crates: Record<Crate, readonly Photo[]> = {
  red: [apple('r1', 82, 34, 'ripe'), apple('r2', 77, 29, 'ripe'), apple('r3', 88, 42, 'ripe')].map(a => ({ ...a, label: a.truth })),
  yellow: [apple('y1', 26, 88, 'ripe'), apple('y2', 34, 82, 'ripe'), apple('y3', 18, 80, 'ripe')].map(a => ({ ...a, label: a.truth })),
  green: [apple('g1', 14, 48, 'green'), apple('g2', 22, 36, 'green'), apple('g3', 26, 40, 'green')].map(a => ({ ...a, label: a.truth })),
}
/** Apples on the belt: the model has never seen them. */
export const belt: readonly Apple[] = [
  apple('t1', 84, 30, 'ripe'), apple('t2', 19, 40, 'green'), apple('t3', 28, 84, 'ripe'), apple('t4', 76, 43, 'ripe'), apple('t5', 13, 38, 'green'), apple('t6', 25, 50, 'green'),
  apple('t7', 22, 86, 'ripe'), apple('t8', 72, 36, 'ripe'), apple('t9', 9, 44, 'green'), apple('t10', 32, 79, 'ripe'), apple('t11', 27, 33, 'green'), apple('t12', 89, 33, 'ripe'),
]
/** The three most similar photographs vote. */
export function neighbours(all: readonly Photo[], a: Apple) { return [...all].sort((p, q) => Math.hypot(p.red - a.red, p.yellow - a.yellow) - Math.hypot(q.red - a.red, q.yellow - a.yellow)).slice(0, 3) }
export const judge = (all: readonly Photo[], a: Apple): Kind => neighbours(all, a).filter(p => p.label === 'ripe').length >= 2 ? 'ripe' : 'green'
export const right = (all: readonly Photo[]) => belt.filter(a => judge(all, a) === a.truth).length

/* ---------- 4. The newsroom: what may be printed in ten minutes. ---------- */
export const NEWS = { time: 10, read: 2 }
export const papers = ['decree', 'unesco', 'photo', 'depth', 'blog'] as const
export type Paper = typeof papers[number]
export const claims = ['park', 'heritage', 'summer', 'deeper'] as const
export type Claim = typeof claims[number]
export type Mark = 'keep' | 'fix' | 'cut'
/** Which paper settles a claim, and what may happen to the claim. A blog that repeats the claim settles nothing. */
export const ruling: Record<Claim, { paper: Paper; good: readonly Mark[] }> = {
  park: { paper: 'decree', good: ['keep'] }, heritage: { paper: 'unesco', good: ['fix', 'cut'] }, summer: { paper: 'photo', good: ['fix', 'cut'] }, deeper: { paper: 'depth', good: ['fix', 'cut'] },
}
export function printed(marks: Record<Claim, Mark>, read: readonly Paper[]) {
  const wrong = claims.filter(c => !ruling[c].good.includes(marks[c]))
  // A right mark without the paper behind it is luck, and an editor asks for the paper.
  return { wrong, unproved: claims.filter(c => !wrong.includes(c) && !read.includes(ruling[c].paper)), lost: claims.filter(c => ruling[c].good[0] === 'keep' && marks[c] === 'cut') }
}

/* ---------- 5. The robot: its camera is turned, so the picture and the table disagree. ---------- */
export type Way = 0 | 1 | 2 | 3
/** Right, up, left, down on the table. */
export const compass: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]
export const ROBOT = { time: 15, run: 3 }
export type Turn = { x: Way; y: Way }
export const cameraTurn = (round: number): Turn => ([{ x: 1, y: 2 }, { x: 2, y: 1 }, { x: 3, y: 2 }] as const)[round % 3]!
/** Their distances from the centre differ, so a wrong setting can never pick up somebody else's nut. */
export const parked: readonly (readonly [number, number])[] = [[2, 1], [-1, 1], [0, -2]]
/** The columns of the matrix are the places where the two arrows of the picture end up on the table. */
export const matrixOf = ({ x, y }: Turn) => [[compass[x]![0], compass[y]![0]], [compass[x]![1], compass[y]![1]]] as const
export const onTable = (turn: Turn, [u, v]: readonly [number, number]) => { const m = matrixOf(turn); return [m[0][0] * u + m[0][1] * v, m[1][0] * u + m[1][1] * v] as const }
export const area = (turn: Turn) => { const m = matrixOf(turn); return m[0][0] * m[1][1] - m[0][1] * m[1][0] }
export const taken = (truth: Turn, guess: Turn) => parked.map(p => { const a = onTable(truth, p), b = onTable(guess, p); return a[0] === b[0] && a[1] === b[1] })

/* ---------- 6. The garland: sixteen lamps on one wire, one is burnt out, and the wire is live. ---------- */
export const WIRE = { time: 25, measure: 3, off: 2, swap: 3, on: 1, volts: 220 }
const burnt: readonly number[] = [11, 6, 13, 4, 15, 2, 9]
export const burntLamp = (round: number) => burnt[round % burnt.length]!
export type WireReview = { kind: 'guessed' | 'needless' | 'steps' | 'halves' | 'luck'; count: number }
/** `measured` is the whole path in its order, `swapped` every lamp that was changed. */
export function reviewWire(lamp: number, measured: readonly number[], swapped: readonly number[]): WireReview {
  const span = search(lamp, measured), taught = measured.filter((n, i) => useful(search(lamp, measured.slice(0, i)), n))
  if (swapped.length > 1 || span.from !== span.to) return { kind: 'guessed', count: swapped.length }
  if (taught.length < measured.length) return { kind: 'needless', count: measured.length - taught.length }
  return { kind: review(taught), count: taught.length }
}
export { LAMPS }
