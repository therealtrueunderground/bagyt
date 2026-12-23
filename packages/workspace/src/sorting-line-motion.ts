/** Where every box is at a given moment. Pure, so the scene and the test look at exactly the same picture. */
import { QUEUE } from './home-puzzles.ts'
import { RATE, falls } from './sorting-line-falls.ts'
import { GAP, PLATE, SENSOR, SORT, SPEED, START, TOP, sideOf } from './sorting-line-shape.ts'

export type Pose = { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number }
type Track = { first: number; frames: number[][] }
const read = new Map<string, Track[]>()
function tracks(ways: string): Track[] {
  const known = read.get(ways)
  if (known) return known
  const picture = falls[ways]
  if (!picture) throw new Error('unknown-line-picture')
  const made = picture.map(([first, text]) => {
    let now = [0, 0, 0, 0, 0, 0, 0]
    const frames = text.split(',').map(row => { if (row) { const step = row.split(' ').map(Number); now = now.map((n, i) => n + step[i]!) } return now })
    return { first, frames }
  })
  read.set(ways, made)
  return made
}

/** The box meets the light gate this long after the start of the run. */
export const sensedAt = (index: number) => index * GAP + (SENSOR - START) / SPEED
/** It leaves the belt for the sorting plate. */
export const turnedAt = (index: number) => index * GAP + (SORT - PLATE.width / 2 - START) / SPEED
/** The last box has landed, and the result can be announced. */
export const LANDED = turnedAt(QUEUE.length - 1) + 1.75
/** Nothing moves any more. */
export const STILL = turnedAt(QUEUE.length - 1) + 5

/** `null` while the box is still inside the feeder. */
export function poseAt(ways: string, index: number, time: number): Pose | null {
  const entered = time - index * GAP
  if (entered < 0) return null
  const side = sideOf(QUEUE[index]!), track = tracks(ways)[index]!, at = time * RATE - track.first
  if (at < 0) return { x: START + entered * SPEED, y: TOP + side / 2 + .004, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 }
  const low = Math.min(track.frames.length - 1, Math.floor(at)), high = Math.min(track.frames.length - 1, low + 1), k = high === low ? 0 : at - low
  const a = track.frames[low]!, b = track.frames[high]!, mix = (i: number) => (a[i]! + (b[i]! - a[i]!) * k) / 1000
  const q = [mix(3), mix(4), mix(5), mix(6)], length = Math.hypot(...q) || 1
  return { x: mix(0), y: mix(1), z: mix(2), qx: q[0]! / length, qy: q[1]! / length, qz: q[2]! / length, qw: q[3]! / length }
}

/** Moments when a box hits something hard, with the speed it lost in m/s. The sound of the line follows them. */
export function impacts(ways: string) {
  const found: { time: number; force: number; index: number }[] = []
  tracks(ways).forEach(({ first, frames }, index) => {
    for (let i = 2, quiet = 0; i < frames.length; i++) {
      const fall = (n: number) => (frames[n]![1]! - frames[n - 1]![1]!) * RATE / 1000, lost = fall(i) - fall(i - 1)
      if (lost > .9 && i > quiet) { found.push({ time: (first + i) / RATE, force: lost, index }); quiet = i + 4 }
    }
  })
  return found.sort((a, b) => a.time - b.time)
}
