/**
 * Where everything on the sorting line stands, in metres.
 * The scene draws these parts, scripts/bake-line.mjs drops boxes on them,
 * and the test checks that no box ever passes through a part or another box.
 */
import { QUEUE, trayFor } from './home-puzzles.ts'

export type Triple = [number, number, number]
/** A solid slab: its size, its centre and its tilt around the x axis. */
export type Slab = { size: Triple; at: Triple; tilt: number }
/** Green tray, orange tray, or straight on over the end of the line. */
export type Way = 'A' | 'B' | 'C'

export const START = -4.4, SENSOR = -.7, SORT = 2.4, TOP = 1.32, SPEED = 2.3, GAP = .95
export const sideOf = (cm: number) => cm / 100 * .95
export const along = { A: -1, B: 1, C: 0 } as const

export const PLATE = { width: 1.16, depth: 1.16 }
const RIM = .62, WALL = .07, FLOOR = .07
export const TRAY = { width: 2.5, depth: 2.3, height: RIM, wall: WALL, x: SORT, z: 2.72 }

export const belt: Slab = { size: [SORT - PLATE.width / 2 - START, .2, 1.16], at: [(START + SORT - PLATE.width / 2) / 2, TOP - .1, 0], tilt: 0 }
export const plate: Slab = { size: [PLATE.width, .2, PLATE.depth], at: [SORT, TOP - .1, 0], tilt: 0 }

/** A roller slide from the plate down over the near rim of a tray, with a guard on each side. */
export const GUARD = { height: .2, thick: .045 }
export function chute(side: -1 | 1): Slab[] {
  const from = [TOP - .03, PLATE.depth / 2 + .015] as const, to = [RIM + .07, TRAY.z - TRAY.depth / 2 + .1] as const
  const drop = from[0] - to[0], run = to[1] - from[1], length = Math.hypot(drop, run), tilt = Math.atan2(drop, run)
  // A slab lies `lift` above the line between the two points, measured at right angles to the slide.
  const slab = (width: number, height: number, x: number, lift: number): Slab => ({
    size: [width, height, length], at: [x, (from[0] + to[0]) / 2 + Math.cos(tilt) * lift, side * ((from[1] + to[1]) / 2 + Math.sin(tilt) * lift)], tilt: side * tilt,
  })
  const wall = (PLATE.width + GUARD.thick) / 2, lift = GUARD.height / 2 - .06
  return [slab(PLATE.width, .06, SORT, -.03), slab(GUARD.thick, GUARD.height, SORT - wall, lift), slab(GUARD.thick, GUARD.height, SORT + wall, lift)]
}
export function tray(side: -1 | 1): Slab[] {
  const { width, depth, height, wall, x } = TRAY, z = side * TRAY.z, y = height / 2
  return [
    { size: [width - .012, FLOOR, depth - .012], at: [x, FLOOR / 2 + .004, z], tilt: 0 },
    { size: [wall, height, depth], at: [x - (width - wall) / 2, y, z], tilt: 0 },
    { size: [wall, height, depth], at: [x + (width - wall) / 2, y, z], tilt: 0 },
    { size: [width - 2 * wall, height, wall], at: [x, y, z - (depth - wall) / 2], tilt: 0 },
    { size: [width - 2 * wall, height, wall], at: [x, y, z + (depth - wall) / 2], tilt: 0 },
  ]
}
export const solids = (): Slab[] => [belt, plate, ...chute(-1), ...chute(1), ...tray(-1), ...tray(1)]

/** Every different picture a threshold can give: which way each box of the queue goes. */
export const waysFor = (threshold: number) => QUEUE.map(cm => trayFor(cm, threshold)).join('')
export const thresholds = Array.from({ length: 13 }, (_, i) => 20 + i * 5)
/** The last one is a dead sorter: boxes run straight over the end and land on the floor. */
export const pictures = [...new Set(thresholds.map(waysFor)), 'C'.repeat(QUEUE.length)]
