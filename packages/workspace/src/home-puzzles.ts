/** Pure rules behind the home page trials. Kept apart from the scenes so they can be tested. */

/** Box sizes on the line, in centimetres. Boxes of BIG and above belong in the green tray A. */
export const QUEUE = [70, 30, 60, 40, 75, 25] as const
export const BIG = 60
export const trayFor = (cm: number, threshold: number): 'A' | 'B' => cm > threshold ? 'A' : 'B'
export type Verdict = {right: number; total: number; hint: 'high' | 'low' | null}
export function verdict(threshold: number): Verdict {
  const right = QUEUE.filter(cm => (cm >= BIG) === (trayFor(cm, threshold) === 'A')).length
  return {right, total: QUEUE.length, hint: right === QUEUE.length ? null : threshold >= BIG ? 'high' : 'low'}
}

/** Ideal rocket equation for one stage with a hydrogen engine (exhaust speed 4.4 km/s). */
const EXHAUST = 4.4
/** About 9.4 km/s to low Earth orbit and 3.1 km/s more to reach the Moon. */
export const ORBIT_SPEED = 9.4
export const MOON_SPEED = 12.5
export const speedFor = (fuelPercent: number) => -EXHAUST * Math.log(1 - fuelPercent / 100)

/** Where the rocket gets with this speed: back to the ground, round the Earth or to the Moon. */
export const flightEnd = (speed: number): 'fall' | 'orbit' | 'moon' => speed >= MOON_SPEED ? 'moon' : speed >= ORBIT_SPEED ? 'orbit' : 'fall'

export type Vec2 = readonly [number, number]
/** Signed area of the cell spanned by the two arrows: the determinant of [a b]. */
export const determinant = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0]
