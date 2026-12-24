/** A robot sumo bout under the rules of "Mini sumo 10×10" (KazRoboSport-2023). Metres, seconds, grams. No DOM: the whole bout can be tested. */
export const RING = { radius: .385, line: .025, strip: { long: .1, wide: .01, apart: .05 }, height: .025 }
/** The rules themselves: 10×10 cm, 500 g, five still seconds after the signal, two minutes for a round, two wins for a tour. */
export const RULES = { side: .1, grams: 500, still: 5, round: 120, wins: 2 }
export const SUMO = { time: 26, read: 1, trial: 3, ballast: 1, inspect: 3, bare: 430, loop: .01, brake: 6 }
export type Surface = 'black' | 'strip' | 'white'
export const surfaces: readonly Surface[] = ['black', 'strip', 'white']
export type Hall = Record<Surface, number>
export type Seat = 'nose' | 'wheels' | 'tail'
export const seats: readonly Seat[] = ['nose', 'wheels', 'tail']
export type Setup = { limit: number; speed: number; turn: number; ballast: number; seat: Seat }

/** The same matt black looks different under other lamps, so yesterday's numbers are of no use today. */
const halls: readonly Hall[] = [{ black: 860, strip: 620, white: 210 }, { black: 730, strip: 540, white: 160 }, { black: 910, strip: 700, white: 280 }]
const NOISE = 25
export const hallOf = (round: number) => halls[round % halls.length]!
/** What the robot was programmed for in another hall. */
export const stock = (round: number): Setup => ({ limit: [150, 110, 220][round % 3]!, speed: .7, turn: 60, ballast: 0, seat: 'nose' })
export type Rival = { name: 'berkut' | 'tulpar' | 'qulan'; grams: number; speed: number }
const rivals: readonly Rival[] = [{ name: 'berkut', grams: 485, speed: .38 }, { name: 'tulpar', grams: 480, speed: .4 }, { name: 'qulan', grams: 490, speed: .36 }]
export const rivalOf = (round: number) => rivals[round % rivals.length]!

export const weightOf = (s: Setup) => SUMO.bare + s.ballast
/** Which part of the weight presses on the driven wheels. Only that part pushes. With the load behind the wheels the nose rises and the rival's blade gets under it. */
export const gripOf = (seat: Seat, ballast: number) => { const base = .72, own = SUMO.bare / (SUMO.bare + ballast), load = 1 - own; return seat === 'nose' ? base * own + .2 * load : seat === 'wheels' ? base * own + 1 * load : (base * own + 1 * load) * (ballast >= 30 ? .72 : 1) }
/** Newtons on the wheels before they slip. */
export const pushOf = (grams: number, grip: number) => .9 * 9.81 * grams / 1000 * grip
export const ourPush = (s: Setup) => pushOf(weightOf(s), gripOf(s.seat, s.ballast))
export const rivalPush = (r: Rival) => pushOf(r.grams, .75)
/** How far the nose goes after the sensor has met the line: one turn of the program, then braking. */
export const stopping = (speed: number) => speed * SUMO.loop + speed * speed / (2 * SUMO.brake)

export type Pose = { x: number; y: number; a: number }
export type Frame = { t: number; us: Pose; them: Pose; read: number; seen: boolean; touch: boolean; see: boolean; /** The line rule is at work: braking, backing up or turning. */ back: boolean }
export type Finish = 'pushed' | 'blind' | 'slid' | 'they-fell' | 'we-pushed' | 'time'
export type Event = { t: number; what: 'line' | 'strip' | 'touch' | 'out' }
export type Bout = { frames: Frame[]; events: Event[]; end: Finish; won: boolean; /** Whose side was open when the robots pushed. */ side: 'us' | 'them' | null; lines: number; strips: number; time: number }

/** Where the referee's cross fell: the robots stand in opposite quarters and look in opposite directions. */
export const starts: readonly { a: number; x: number; y: number }[] = [{ a: .35, x: -.15, y: .13 }, { a: 1.5, x: -.12, y: .16 }, { a: 2.6, x: -.17, y: .12 }, { a: 4.1, x: -.14, y: .14 }]
const HALF = RULES.side / 2, NOSE = HALF, SIGHT = .42, CONE = .5, turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

type Body = { x: number; y: number; a: number; v: number; todo: 'go' | 'brake' | 'back' | 'turn'; left: number; want: number; at: Surface }
/** Under the nose: the strips lie on both sides of the centre, the white line runs along the edge. */
function under(b: Body): Surface {
  const x = b.x + Math.cos(b.a) * NOSE, y = b.y + Math.sin(b.a) * NOSE
  if (Math.hypot(x, y) > RING.radius - RING.line) return 'white'
  return Math.abs(Math.abs(x) - RING.strip.apart) < RING.strip.wide / 2 && Math.abs(y) < RING.strip.long / 2 ? 'strip' : 'black'
}

export function bout(setup: Setup, round: number, start: number): Bout {
  const hall = hallOf(round), rival = rivalOf(round), from = starts[start % starts.length]!, dt = SUMO.loop / 4, spin = (cos: number, sin: number, x: number, y: number) => ({ x: x * cos - y * sin, y: x * sin + y * cos })
  const at = spin(Math.cos(from.a), Math.sin(from.a), from.x, from.y)
  const us: Body = { ...at, a: from.a + Math.PI / 2, v: 0, todo: 'go', left: 0, want: 0, at: 'black' }, them: Body = { x: -at.x, y: -at.y, a: from.a - Math.PI / 2, v: 0, todo: 'go', left: 0, want: 0, at: 'black' }
  const mine = weightOf(setup) / 1000, his = rival.grams / 1000, force = ourPush(setup), against = rivalPush(rival)
  const frames: Frame[] = [], events: Event[] = []
  let t = 0, u = 0, touch = false, side: Bout['side'] = null, quiet = -1, lines = 0, strips = 0, end: Finish = 'time', won = weightOf(setup) < rival.grams, step = 0
  const sees = (b: Body, o: Body) => { const d = Math.hypot(o.x - b.x, o.y - b.y); return d < SIGHT && Math.abs(turned(Math.atan2(o.y - b.y, o.x - b.x) - b.a)) < CONE }

  function drive(b: Body, o: Body, speed: number, angle: number, alarm: boolean) {
    // A wheel that turns the robot runs as fast as a wheel that drives it.
    const swing = speed / .04 * dt
    if (alarm && b.todo === 'go') { b.todo = 'brake'; return }
    if (b.todo === 'brake') { b.v = Math.max(0, b.v - SUMO.brake * dt); if (!b.v) { b.todo = 'back'; b.left = .06 } }
    else if (b.todo === 'back') { b.v = -Math.min(speed, .3); b.left += b.v * dt; if (b.left <= 0) { b.todo = 'turn'; b.v = 0; b.want = angle } }
    else if (b.todo === 'turn') { const s = Math.min(swing, b.want); b.a -= s; b.want -= s; if (b.want <= 1e-6 || (b.want < angle * .25 && sees(b, o))) b.todo = 'go' }
    else {
      b.v = Math.min(speed, b.v + SUMO.brake * .5 * dt)
      if (sees(b, o)) { const e = turned(Math.atan2(o.y - b.y, o.x - b.x) - b.a); b.a += Math.sign(e) * Math.min(Math.abs(e), swing * .5) }
    }
  }
  const noseOut = (b: Body) => Math.hypot(b.x + Math.cos(b.a) * NOSE, b.y + Math.sin(b.a) * NOSE) > RING.radius, bodyOut = (b: Body) => Math.hypot(b.x, b.y) > RING.radius - .012

  /** How far a square robot reaches along the line between the centres: with this the two never pass through each other. */
  const reach = (b: Body, x: number, y: number) => HALF * (Math.abs(Math.cos(b.a) * x + Math.sin(b.a) * y) + Math.abs(Math.cos(b.a) * y - Math.sin(b.a) * x))
  let reading = hall.black, wasLine = false
  for (; t < RULES.round; t += dt, step++) {
    if (step % 4 === 0) {
      const surface = under(us), before = us.at; us.at = surface; them.at = under(them)
      reading = hall[surface] + Math.round(NOISE * Math.sin(step * .37) * Math.cos(step * .11))
      const alarm = reading < setup.limit
      if (alarm && us.todo === 'go') { if (surface === 'white') { lines++; events.push({ t, what: 'line' }) } else { strips++; if (before !== 'strip' || strips < 3) events.push({ t, what: 'strip' }) } }
      wasLine = alarm && surface === 'white'
      // While the blades are locked both programs keep pushing: the line sensor is asked again as soon as the way is free.
      drive(us, them, setup.speed, setup.turn * Math.PI / 180, alarm && !touch); drive(them, us, rival.speed, 2.6, them.at === 'white' && !touch)
      for (let k = 0; k < 3; k++) { drive(us, them, setup.speed, setup.turn * Math.PI / 180, false); drive(them, us, rival.speed, 2.6, false) }
    }
    const dx = them.x - us.x, dy = them.y - us.y, d = Math.hypot(dx, dy) || 1e-6, nx = dx / d, ny = dy / d, near = reach(us, nx, ny) + reach(them, nx, ny)
    if (d < near + .002) {
      const a = Math.max(0, Math.cos(us.a) * nx + Math.sin(us.a) * ny), b = Math.max(0, -Math.cos(them.a) * nx - Math.sin(them.a) * ny)
      side = a < .75 && b >= .75 ? 'us' : b < .75 && a >= .75 ? 'them' : null
      if (!touch) { touch = true; if (t > quiet) events.push({ t, what: 'touch' }); u = (mine * us.v * a - his * them.v * b) / (mine + his) }
      // A robot that is hit from the side only drags its wheels.
      const ours = us.todo === 'go' ? force * a : -.25 * force * Math.sign(-u || 1), theirs = them.todo === 'go' ? against * b : -.25 * against * Math.sign(u || 1)
      const net = (us.todo === 'go' ? ours : 0) - (them.todo === 'go' ? theirs : 0), drag = (us.todo === 'go' && a > .5 ? 0 : .3 * force) + (them.todo === 'go' && b > .5 ? 0 : .3 * against)
      const pull = Math.abs(net) <= drag && Math.abs(u) < 1e-3 ? 0 : net - Math.sign(u || net) * drag
      u = Math.max(-rival.speed, Math.min(setup.speed, u + pull / (mine + his) * dt)); us.x += nx * u * dt; us.y += ny * u * dt; them.x += nx * u * dt; them.y += ny * u * dt
      if (us.todo !== 'go') { us.x += Math.cos(us.a) * Math.min(0, us.v) * dt; us.y += Math.sin(us.a) * Math.min(0, us.v) * dt }
      if (them.todo !== 'go') { them.x += Math.cos(them.a) * Math.min(0, them.v) * dt; them.y += Math.sin(them.a) * Math.min(0, them.v) * dt }
      const gap = Math.hypot(them.x - us.x, them.y - us.y); if (gap < near) { const k = (near - gap) / 2; us.x -= nx * k; us.y -= ny * k; them.x += nx * k; them.y += ny * k }
    quiet = t + .4
    } else { touch = false; for (const b of [us, them]) { b.x += Math.cos(b.a) * b.v * dt; b.y += Math.sin(b.a) * b.v * dt } }
    if (step % 7 === 0) frames.push({ t, us: { x: us.x, y: us.y, a: us.a }, them: { x: them.x, y: them.y, a: them.a }, read: reading, seen: reading < setup.limit, touch, see: sees(us, them), back: us.todo !== 'go' })
    const lost = touch ? bodyOut(us) : noseOut(us) || bodyOut(us), gone = touch ? bodyOut(them) : noseOut(them) || bodyOut(them)
    if (gone) { end = touch ? 'we-pushed' : 'they-fell'; won = true; break }
    if (lost) { end = touch ? 'pushed' : wasLine || us.todo !== 'go' ? 'slid' : 'blind'; won = false; break }
    // Nobody waits for two minutes of the same dance: after half a minute without an end the referee compares the weights.
    if (t > 30) break
  }
  events.push({ t, what: 'out' }); frames.push({ t, us: { x: us.x, y: us.y, a: us.a }, them: { x: them.x, y: them.y, a: them.a }, read: reading, seen: reading < setup.limit, touch, see: false, back: us.todo !== 'go' })
  return { frames, events, end, won, side: end === 'pushed' || end === 'we-pushed' ? side : null, lines, strips, time: t }
}
/** Rounds of the tour, until one of the robots has two wins. */
export function tour(setup: Setup, round: number): Bout[] {
  const all: Bout[] = []
  for (let i = 0; all.filter(b => b.won).length < RULES.wins && all.filter(b => !b.won).length < RULES.wins; i++) all.push(bout(setup, round, i))
  return all
}
export type SumoLesson = 'line' | 'brake' | 'turn' | 'weight' | 'guess' | 'clean'
/** What cost the tour, or what was behind the victory. */
export function reviewSumo(setup: Setup, round: number, bouts: readonly Bout[], read: readonly Surface[]): SumoLesson {
  const won = bouts.filter(b => b.won).length >= RULES.wins, lost = bouts.filter(b => !b.won), hall = hallOf(round)
  if (won) return read.includes('white') && read.length > 1 ? 'clean' : 'guess'
  if (lost.some(b => b.end === 'blind') || lost.some(b => b.strips) || setup.limit > hall.strip - NOISE) return 'line'
  if (lost.some(b => b.end === 'slid')) return 'brake'
  return lost.some(b => b.side === 'us' || b.lines > 1) ? 'turn' : 'weight'
}
