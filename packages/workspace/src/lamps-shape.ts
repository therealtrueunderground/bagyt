/** Where everything stands on the stage in the park, in metres. No 3D here: the tests check that nothing passes through anything else. */
import { LAMPS } from './garland.mjs'

export type Box = { name: string; min: readonly [number, number, number]; max: readonly [number, number, number] }
export const DECK = .8, POST = 5, HOOK = 4.72, BULB = .17, ROWS = [6.1, 5.15, 4.2, 3.25] as const
const SAG = .32, SPOTS = [-3, -1, 1, 3] as const
const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number): Box => ({ name, min: [x - w / 2, y - h / 2, z - d / 2], max: [x + w / 2, y + h / 2, z + d / 2] })

/** Height of the wire over a point of the stage. */
export const wireAt = (row: number, x: number) => ROWS[row]! - SAG * (1 - (x / HOOK) ** 2)
/** The wire runs like a snake: left to right, then back. `way` is where it goes after the lamp. */
export function lampAt(n: number) {
  const row = Math.floor((n - 1) / 4), way: 1 | -1 = row % 2 ? -1 : 1, x = SPOTS[way > 0 ? (n - 1) % 4 : 3 - (n - 1) % 4]!
  return { row, way, x, y: wireAt(row, x) - .36 }
}
/** The bare place of the wire behind a lamp, where the tester touches it. */
export function behind(n: number) { const { row, way, x } = lampAt(n); return { x: x + way * .5, y: wireAt(row, x + way * .5) } }

/** The lift stands in front of the wire and a little aside, so that the lamp stays in sight. */
export const LIFT = { z: 1.05, wide: 1.5, deep: .84, low: DECK + .5, rail: .92 }
export function liftAt(n: number) { const { x, row } = lampAt(n); return { x: x > 0 ? x - .85 : x + .85, y: wireAt(row, x) - 1.5 } }
export const SHOULDER = { up: 1.3, z: LIFT.z - .1 }

/** Things that never move. */
export const fixed: readonly Box[] = [
  box('deck', 0, DECK / 2, 0, 11.4, DECK, 4.6),
  ...[-1, 1].map(side => box('tower', side * POST, DECK + 2.95, 0, .36, 5.9, .36)),
  box('beam', 0, 6.87, 0, 10.4, .3, .3),
  ...[-2, 0, 2].map(x => box('spotlight', x, 6.55, 0, .26, .32, .26)),
  box('curtain', 0, DECK + 2.75, -1.6, 9.4, 5.5, .3),
  ...[-1, 1].map(side => box('speaker', side * 4.35, DECK + .75, 1.35, .72, 1.5, .7)),
  box('microphone', 0, DECK + .8, 2, .34, 1.6, .34),
  box('switchboard', 5.42, DECK + 1.35, .1, .42, .62, .3),
]
export const lampBox = (n: number): Box => { const { x, y } = lampAt(n); return box('lamp ' + n, x, y + .06, 0, BULB * 2, .5, BULB * 2) }
/** The lift with the person on it, for any place of its way. The arm is not here: it is stretched only when the lift stands still. */
export function liftBoxes(x: number, y: number): Box[] {
  return [box('lift', x, (DECK + y) / 2, LIFT.z, LIFT.wide, y - DECK, LIFT.deep), box('rail', x, y + LIFT.rail / 2, LIFT.z, LIFT.wide, LIFT.rail, LIFT.deep), box('electrician', x, y + .87, LIFT.z, .56, 1.74, .42)]
}
export const lampNumbers: readonly number[] = Array.from({ length: LAMPS }, (_, i) => i + 1)
