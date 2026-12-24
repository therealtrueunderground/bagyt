/** A ticket application with one real mistake. It is a small machine: the same steps from a clean start always end the same way. */
export const BUG = { time: 20, clean: 2, replay: 2, fare: 2400, seats: 4 }
export const steps = ['late', 'early', 'more', 'less', 'school', 'window', 'lang', 'pay', 'back', 'buy'] as const
export type Step = typeof steps[number]
export type Fault = 'discount' | 'double' | 'hour'
const faults: readonly Fault[] = ['discount', 'double', 'hour']
export const faultOf = (round: number) => faults[round % faults.length]!
export type Phone = { late: boolean; seats: number; school: boolean; window: boolean; other: boolean; screen: 'form' | 'pay' | 'done'; /** What the code really keeps. */ off: number; orders: number; real: boolean }
export const fresh: Phone = { late: false, seats: 1, school: false, window: false, other: false, screen: 'form', off: 0, orders: 0, real: false }

/** Whether the button of this step is on the screen and does something. */
export function can(p: Phone, step: Step): boolean {
  if (step === 'back' || step === 'buy') return p.screen === 'pay'
  if (p.screen !== 'form') return false
  return step === 'late' ? !p.late : step === 'early' ? p.late : step === 'more' ? p.seats < BUG.seats : step === 'less' ? p.seats > 1 : true
}
export function press(fault: Fault, p: Phone, step: Step): Phone {
  if (!can(p, step)) return p
  const next = { ...p }
  if (step === 'late') next.late = next.real = true
  if (step === 'early') next.late = next.real = false
  if (step === 'more') next.seats++
  if (step === 'less') next.seats--
  if (step === 'school') next.school = !p.school
  if (step === 'window') next.window = !p.window
  // The language redraws the form, and the hour that was chosen quietly goes back to the first one.
  if (step === 'lang') { next.other = !p.other; if (fault === 'hour') next.real = false }
  // The discount in tenge is counted when the switch is touched and not when the number of seats changes.
  if (step === 'school' || (fault !== 'discount' && (step === 'more' || step === 'less'))) next.off = next.school ? next.seats * BUG.fare / 2 : 0
  // Every visit to the payment page makes an order, and going back does not cancel it.
  if (step === 'pay') { next.screen = 'pay'; next.orders = fault === 'double' ? p.orders + 1 : 1 }
  if (step === 'back') next.screen = 'form'
  if (step === 'buy') next.screen = 'done'
  return next
}
export const fair = (p: Phone) => p.seats * BUG.fare * (p.school ? .5 : 1)
export const charged = (p: Phone) => Math.max(0, p.seats * BUG.fare - p.off) * Math.max(1, p.orders)
export const broken = (p: Phone) => p.screen === 'done' && (charged(p) !== fair(p) || p.real !== p.late)
/** Replays a report on a clean phone, literally. `stuck` is the first step whose button is not there. */
export function replay(fault: Fault, list: readonly Step[]): { phones: Phone[]; stuck: number | null } {
  const phones = [fresh]
  for (const [i, step] of list.entries()) { const now = phones[phones.length - 1]!; if (!can(now, step)) return { phones, stuck: i }; phones.push(press(fault, now, step)) }
  return { phones, stuck: null }
}
export const repeats = (fault: Fault, list: readonly Step[]) => { const r = replay(fault, list); return r.stuck === null && broken(r.phones[r.phones.length - 1]!) }
/** Steps that can be crossed out one by one, with the mistake still there. */
export function spare(fault: Fault, list: readonly Step[]): number {
  let now = [...list], n = 0
  // One step at a time, then neighbours together: going to the payment page and straight back is one needless walk.
  for (const width of [1, 2, 1]) for (let i = 0; i < now.length;) { const shorter = now.filter((_, k) => k < i || k >= i + width); if (repeats(fault, shorter)) { now = shorter; n += width; i = 0 } else i++ }
  return n
}
export type Say = 'fact' | 'vague' | 'swapped'
export type BugLesson = 'closed' | 'vague' | 'noise' | 'late' | 'clean'
export function reviewBug(fault: Fault, list: readonly Step[], want: Say, got: Say, left: number): { kind: BugLesson; spare: number } {
  if (!repeats(fault, list)) return { kind: 'closed', spare: 0 }
  const extra = spare(fault, list)
  return { kind: want !== 'fact' || got !== 'fact' ? 'vague' : left < 0 ? 'late' : extra ? 'noise' : 'clean', spare: extra }
}
