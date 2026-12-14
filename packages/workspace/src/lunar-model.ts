// Two fictional games share an editable toy and independent, versioned replays.
// The board and scoring belong to v1: changing either requires a new replay version.
export const GRID_SIZE = 9
export const PART_LIMIT = 20
export const LUNAR_KINDS = ['shell', 'dome', 'panel', 'lamp', 'lens', 'box'] as const
export const LUNAR_COLORS: readonly string[] = ['#dbeafe', '#55d6d1', '#ffbd62', '#fa8274', '#ac94ff', '#76a9ff']
export type LunarKind = typeof LUNAR_KINDS[number]
export const LUNAR_LABELS: Record<LunarKind, {ru: string; kk: string}> = {
  shell: {ru: 'Корпус', kk: 'Корпус'}, dome: {ru: 'Купол', kk: 'Күмбез'},
  panel: {ru: 'Панель', kk: 'Панель'}, lamp: {ru: 'Фонарь', kk: 'Шам'},
  lens: {ru: 'Линза', kk: 'Линза'}, box: {ru: 'Ящик', kk: 'Жәшік'},
}
export type LunarPart = {
  id: string; kind: LunarKind; x: number; y: number; rotation: 0 | 1 | 2 | 3; color: string
}
export type LunarDesign = { parts: LunarPart[] }
export type LunarMove = 'up' | 'down' | 'left' | 'right'
export type LunarRun = {
  x: number; y: number; ticks: number; charge: number; score: number; stars: number
  status: 'playing' | 'won' | 'empty'; moves: LunarMove[]; collected: number[]
}
export type LunarAttempt = { design: LunarDesign; run: LunarRun; forecast?: number | null }
export type LunarProject = {
  version: 1; design: LunarDesign; run: LunarRun | null
  forecast?: number | null; previous?: LunarAttempt | null
  flight?: FlightState | null; flightForecast?: number | null; previousFlight?: FlightAttempt | null
}

function fields(value: unknown, required: string[], optional: string[] = []): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
    required.every(k => Object.hasOwn(value, k)) &&
    Object.keys(value).every(k => required.includes(k) || optional.includes(k))
}

function list(value: unknown, limit: number): value is unknown[] {
  if (!Array.isArray(value) || value.length > limit) return false
  const keys = Object.keys(value)
  return keys.length === value.length && keys.every((key, i) => key === String(i))
}

function integer(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max
}

function isPart(value: unknown): value is LunarPart {
  if (!fields(value, ['id', 'kind', 'x', 'y', 'rotation', 'color'])) return false
  const {id, kind, x, y, rotation, color} = value
  return typeof id === 'string' && LUNAR_KINDS.some(k => k === kind) &&
    integer(x, GRID_SIZE - 1) && integer(y, GRID_SIZE - 1) && integer(rotation, 3) &&
    typeof color === 'string' && LUNAR_COLORS.includes(color) &&
    (kind === 'shell' ? id === 'shell' && x === 4 && y === 4 : /^p(?:[1-9]|1[0-9])$/.test(id))
}

// Reject detached islands after moves and deletions too, including a break at
// a single connecting tile. Neither the order of installation nor diagonals count.
export function isLunarDesign(value: unknown): value is LunarDesign {
  if (!fields(value, ['parts']) || !list(value.parts, PART_LIMIT)) return false
  const {parts} = value
  if (!parts.every(isPart)) return false
  const shell = parts.find(p => p.kind === 'shell')
  if (!shell || new Set(parts.map(p => p.id)).size !== parts.length ||
      new Set(parts.map(p => p.y * GRID_SIZE + p.x)).size !== parts.length) return false
  const connected = new Set([shell])
  for (const a of connected) {
    for (const b of parts) {
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) connected.add(b)
    }
  }
  return connected.size === parts.length
}

export function emptyDesign(): LunarDesign {
  return {parts: [{id: 'shell', kind: 'shell', x: 4, y: 4, rotation: 0, color: LUNAR_COLORS[0]!}]}
}

export function emptyLunarProject(): LunarProject {
  return {version: 1, design: emptyDesign(), run: null, forecast: null, previous: null}
}

// A rejected command is referentially identical to its input, so a drag
// across an occupied tile cannot consume an undo or invalidate a saved try.
function edit(design: LunarDesign, parts: LunarPart[]): LunarDesign {
  const next = {parts}
  return isLunarDesign(next) ? next : design
}

export function addPart(design: LunarDesign, kind: LunarKind, x: number, y: number,
                        color = LUNAR_COLORS[LUNAR_KINDS.indexOf(kind)]!): LunarDesign {
  if (kind === 'shell' || design.parts.length >= PART_LIMIT) return design
  let i = 1
  while (design.parts.some(p => p.id === 'p' + i)) i++
  return edit(design, [...design.parts, {id: 'p' + i, kind, x, y, rotation: 0, color}])
}

export function starterDesign(): LunarDesign {
  let design = addPart(emptyDesign(), 'dome', 4, 3)
  design = addPart(design, 'panel', 3, 4)
  design = addPart(design, 'panel', 5, 4)
  design = addPart(design, 'box', 4, 5)
  return addPart(design, 'lens', 4, 2)
}

export function movePart(design: LunarDesign, id: string, x: number, y: number): LunarDesign {
  const part = design.parts.find(p => p.id === id)
  if (!part || part.kind === 'shell' || (part.x === x && part.y === y)) return design
  return edit(design, design.parts.map(p => p === part ? {...p, x, y} : p))
}

export function removePart(design: LunarDesign, id: string): LunarDesign {
  if (!design.parts.some(p => p.id === id && p.kind !== 'shell')) return design
  return edit(design, design.parts.filter(p => p.id !== id))
}

export function rotatePart(design: LunarDesign, id: string): LunarDesign {
  const part = design.parts.find(p => p.id === id)
  if (!part) return design
  const rotation = ((part.rotation + 1) % 4) as LunarPart['rotation']
  return edit(design, design.parts.map(p => p === part ? {...p, rotation} : p))
}

export function paintPart(design: LunarDesign, id: string, color: string): LunarDesign {
  const part = design.parts.find(p => p.id === id)
  if (!part || part.color === color) return design
  return edit(design, design.parts.map(p => p === part ? {...p, color} : p))
}

export function inspectDesign({parts}: LunarDesign) {
  const count = (kind: LunarKind) => parts.filter(p => p.kind === kind).length
  const required: LunarKind[] = ['dome', 'panel']
  const missing = required.filter(kind => !count(kind))
  const charge = 16 + 2 * count('panel') + 3 * count('box')
  const bonus = 2 * (count('lamp') + count('lens'))
  return {ready: !missing.length, missing, charge, bonus}
}

export function resetRun(project: LunarProject): LunarProject {
  const {design, run, forecast} = project
  const previous = run && run.status !== 'playing' ? {design, run, forecast: forecast ?? null} : project.previous ?? null
  return {...project, run: null, forecast: null, previous}
}

export function replaceDesign(project: LunarProject, design: LunarDesign): LunarProject {
  if (design === project.design || !isLunarDesign(design)) return project
  return {...resetFlight(resetRun(project)), design}
}

export const LUNAR_BOARD: readonly string[] = Object.freeze([
  '..*..#..*..#.',
  '.##..#.#.#...',
  '..#.*..#.+.#.',
  'E.*.#.###.*.M',
  '.##.#...#.##.',
  '.+..#.#.*....',
  '...*..#...#*.',
])
const width = LUNAR_BOARD[0]!.length
const tiles = LUNAR_BOARD.join('')
const entrance = tiles.indexOf('E')
const pickupLimit = tiles.match(/[+*]/g)!.length
// At most one required panel, one dome, seventeen boxes in the highest-charge
// design. Each '+' is spent once. An imported move list cannot exceed 79 ticks.
const moveLimit = 18 + (PART_LIMIT - 3) * 3 + tiles.match(/[+]/g)!.length * 5
const offsets: Record<LunarMove, [number, number]> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
}

export function startRun(design: LunarDesign): LunarRun {
  if (!isLunarDesign(design)) throw new RangeError('Invalid lunar design')
  const {ready, charge} = inspectDesign(design)
  if (!ready) throw new RangeError('Incomplete lunar design')
  return {x: entrance % width, y: Math.floor(entrance / width), ticks: 0, charge, score: 0,
    stars: 0, moves: [], collected: [], status: 'playing'}
}

export function stepRun(design: LunarDesign, run: LunarRun, move: LunarMove): LunarRun {
  if (run.status !== 'playing' || !Object.hasOwn(offsets, move)) return run
  const [dx, dy] = offsets[move]
  const x = run.x + dx, y = run.y + dy
  const tile = LUNAR_BOARD[y]?.[x]
  if (!tile || tile === '#') return run
  const index = y * width + x
  const fresh = (tile === '*' || tile === '+') && !run.collected.includes(index)
  const star = fresh && tile === '*'
  const charge = run.charge - 1 + (fresh && tile === '+' ? 5 : 0)
  return {
    x, y, charge, ticks: run.ticks + 1,
    stars: run.stars + (star ? 1 : 0),
    score: run.score + (star ? 10 + inspectDesign(design).bonus : 0),
    moves: [...run.moves, move],
    collected: fresh ? [...run.collected, index] : run.collected,
    status: tile === 'M' ? 'won' : charge === 0 ? 'empty' : 'playing',
  }
}

// Only accepted moves are recorded. A blocked move, including a move after
// the game ends, is evidence of a bad replay rather than an extra pause.
export function replayRun(design: LunarDesign, moves: readonly LunarMove[]): LunarRun {
  if (!list(moves, moveLimit)) throw new RangeError('Invalid lunar move list')
  let run = startRun(design)
  for (const move of moves) {
    if (typeof move !== 'string' || !Object.hasOwn(offsets, move)) throw new RangeError('Invalid lunar move')
    const next = stepRun(design, run, move)
    if (run === next) throw new RangeError('Blocked lunar move')
    run = next
  }
  return run
}

function validRun(value: unknown, design: LunarDesign): value is LunarRun {
  if (!fields(value, ['x', 'y', 'ticks', 'charge', 'score', 'stars', 'status', 'moves', 'collected']) ||
      !list(value.collected, pickupLimit) || !list(value.moves, moveLimit)) return false
  try {
    const actual = replayRun(design, value.moves as LunarMove[])
    return actual.x === value.x && actual.y === value.y && actual.ticks === value.ticks &&
      actual.charge === value.charge && actual.score === value.score && actual.stars === value.stars &&
      actual.status === value.status && actual.collected.length === value.collected.length &&
      value.collected.every((tile, i) => tile === actual.collected[i])
  } catch {
    return false
  }
}

// A second v1 game within the same private project. A held control moves the
// token directly through a bounded display case. Facing is decoration only.
type Point = {x: number; y: number; z: number}
type Bubble = Point & {radius: number}
export type FlightInput = Point & {boost?: boolean}
export type FlightState = Point & {
  version: 1; yaw: number; pitch: number; elapsed: number; frame: number
  charge: number; score: number; goals: number[]; hits: number[]
  status: 'playing' | 'won' | 'empty'; trace: string
}
export type FlightAttempt = {design: LunarDesign; flight: FlightState; forecast?: number | null}
export const FLIGHT_BOUNDS = {x: 6, y: 4, z: 48} as const
export const FLIGHT_FINISH = {x: 0, y: 0, z: 48, radius: 2.2} as const
export const FLIGHT_REQUIRED = 3
export const FLIGHT_GOALS: readonly Bubble[] = [
  {x: 3, y: 0, z: 8, radius: 1.6}, {x: 3, y: 2, z: 16, radius: 1.6},
  {x: 0, y: 2, z: 24, radius: 1.6}, {x: -3, y: 2, z: 32, radius: 1.6},
  {x: -3, y: -2, z: 40, radius: 1.6},
]
export const FLIGHT_OBSTACLES: readonly Bubble[] = [
  {x: 0, y: 0, z: 12, radius: 1.35}, {x: -3, y: -2, z: 20, radius: 1.35},
  {x: 2, y: 0, z: 29, radius: 1.35}, {x: 2, y: 2, z: 38, radius: 1.35},
]

export function startFlight(design: LunarDesign): FlightState {
  if (!isLunarDesign(design) || !inspectDesign(design).ready) throw new RangeError('Incomplete lunar design')
  return {version: 1, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, elapsed: 0, frame: 0,
    charge: inspectDesign(design).charge, score: 0, goals: [], hits: [], status: 'playing', trace: ''}
}

export function resetFlight(project: LunarProject): LunarProject {
  const {design, flight, flightForecast} = project
  if (!flight && flightForecast == null) return project
  const previousFlight = flight && flight.status !== 'playing'
    ? {design, flight, forecast: flightForecast ?? null} : project.previousFlight ?? null
  return {...project, flight: null, flightForecast: null, previousFlight}
}

// Two ASCII characters per active tick. The saved input has eleven levels
// per axis and one sprint flag; no clock, device, or pointer data. Even a
// full 69-point design cannot write more than 8,280 characters.
const fps = 60
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const stride = 11 ** 3
const maxTrace = (18 + (PART_LIMIT - 3) * 3) * fps * 2
const quantize = (n: number) => Math.round(Math.max(-1, Math.min(1, n)) * 5)
const snap = (n: number) => Math.round(n * 60000) / 60000

function flightTick(s: FlightState, code: number, bonus: number): FlightState {
  const dx = Math.floor(code / 121) % 11 - 5, dy = Math.floor(code / 11) % 11 - 5, dz = code % 11 - 5
  if (code >= 2 * stride || (!dx && !dy && !dz) || s.status !== 'playing') {
    throw new RangeError('Invalid arcade input')
  }
  const boost = code >= stride
  const divisor = Math.max(5, Math.sqrt(dx * dx + dy * dy + dz * dz))
  const step = (boost ? 6 : 4) / (fps * divisor)
  const x = snap(Math.max(-FLIGHT_BOUNDS.x, Math.min(FLIGHT_BOUNDS.x, s.x + dx * step)))
  const y = snap(Math.max(-FLIGHT_BOUNDS.y, Math.min(FLIGHT_BOUNDS.y, s.y + dy * step)))
  const z = snap(Math.max(0, Math.min(FLIGHT_BOUNDS.z, s.z + dz * step)))
  const inside = (b: Bubble) => (x-b.x)**2 + (y-b.y)**2 + (z-b.z)**2 <= b.radius**2
  const goal = FLIGHT_GOALS.findIndex(inside)
  const hit = FLIGHT_OBSTACLES.findIndex(inside)
  const goals = goal >= 0 && !s.goals.includes(goal) ? [...s.goals, goal] : s.goals
  const hits = hit >= 0 && !s.hits.includes(hit) ? [...s.hits, hit] : s.hits
  const cost = (boost ? 2 : 1) + (hits.length - s.hits.length) * 3 * fps
  const charge = Math.max(0, Math.round(s.charge * fps) - cost) / fps
  const won = goals.length >= FLIGHT_REQUIRED && inside(FLIGHT_FINISH)
  const trace = s.trace + alphabet.charAt(code >> 6) + alphabet.charAt(code & 63)
  return {version: 1, x, y, z, yaw: snap(dx / divisor * .28), pitch: snap(dy / divisor * .24),
    charge, elapsed: trace.length / (2 * fps), frame: 0, trace, goals, hits,
    score: goals.length * (10 + bonus), status: won ? 'won' : charge ? 'playing' : 'empty'}
}

// Input time only. Ignore a suspended tab's stale frame; short frames keep
// their fractional tick so 30, 60 and 120 Hz controls have the same effect.
export function advanceFlight(design: LunarDesign, s: FlightState, input: FlightInput, dt: number): FlightState {
  if (s.status !== 'playing' || !(dt > 0 && dt <= .25) || !Number.isFinite(dt) ||
      ![input.x, input.y, input.z].every(Number.isFinite)) return s
  const x = quantize(input.x), y = quantize(input.y), z = quantize(input.z)
  if (!x && !y && !z) return s
  const code = (x + 5) * 121 + (y + 5) * 11 + z + 5 + (input.boost ? stride : 0)
  const count = s.frame + Math.min(dt, .1) * fps
  const ticks = Math.floor(count + 1e-9)
  const frame = Math.max(0, count - ticks)
  const {bonus} = inspectDesign(design)
  let next = s
  for (let i = 0; i < ticks && next.status === 'playing'; i++) next = flightTick(next, code, bonus)
  return next.status === 'playing' && next.frame !== frame ? {...next, frame} : next
}

function playTrace(design: LunarDesign, trace: string, until: number, sample?: (s: FlightState) => void) {
  if (typeof trace !== 'string' || trace.length > maxTrace || trace.length % 2 || !Number.isFinite(until)) {
    throw new RangeError('Invalid arcade replay')
  }
  const end = Math.min(trace.length, 2 * Math.floor(Math.max(0, until) * fps + 1e-9))
  const {bonus} = inspectDesign(design)
  let s = startFlight(design)
  sample?.(s)
  for (let i = 0; i < end; i += 2) {
    const a = alphabet.indexOf(trace.charAt(i)), b = alphabet.indexOf(trace.charAt(i + 1))
    if (a < 0 || b < 0) throw new RangeError('Invalid arcade trace')
    s = flightTick(s, a * 64 + b, bonus)
    if ((i + 2) % fps === 0 || i + 2 === end) sample?.(s)
  }
  return s
}

export function replayFlight(design: LunarDesign, flight: FlightState, elapsed = flight.elapsed): FlightState {
  const s = playTrace(design, flight.trace, elapsed)
  return s.elapsed === flight.elapsed ? {...s, frame: flight.frame} : s
}

export function flightSamples(design: LunarDesign, flight: FlightState) {
  const samples: {elapsed: number; charge: number; score: number; goals: number; hits: number}[] = []
  playTrace(design, flight.trace, flight.elapsed, s => samples.push({
    elapsed: s.elapsed, charge: s.charge, score: s.score, goals: s.goals.length, hits: s.hits.length,
  }))
  return samples
}

function validFlight(value: unknown, design: LunarDesign): value is FlightState {
  if (!fields(value, ['version', 'x', 'y', 'z', 'yaw', 'pitch', 'elapsed', 'frame',
      'charge', 'score', 'goals', 'hits', 'status', 'trace']) ||
      value.version !== 1 || typeof value.trace !== 'string' || value.trace.length > maxTrace ||
      value.elapsed !== value.trace.length / (2 * fps) || typeof value.frame !== 'number' ||
      !(value.frame >= 0 && value.frame < 1) || (value.status !== 'playing' && value.frame !== 0) ||
      !list(value.goals, FLIGHT_GOALS.length) || !list(value.hits, FLIGHT_OBSTACLES.length)) return false
  try {
    const s = playTrace(design, value.trace, value.elapsed)
    return s.x === value.x && s.y === value.y && s.z === value.z &&
      s.yaw === value.yaw && s.pitch === value.pitch && s.status === value.status &&
      s.charge === value.charge && s.score === value.score &&
      value.goals.length === s.goals.length && value.goals.every((g, i) => s.goals[i] === g) &&
      value.hits.length === s.hits.length && value.hits.every((h, i) => s.hits[i] === h)
  } catch {
    return false
  }
}

function validForecast(record: Record<string, unknown>, key = 'forecast') {
  return !Object.hasOwn(record, key) || record[key] === null || integer(record[key], 99)
}

// Old board-only projects remain valid. Unknown extensions never become
// writable. Each comparison slot must reproduce a completed game.
export function isLunarProject(value: unknown): value is LunarProject {
  if (!fields(value, ['version', 'design', 'run'], ['forecast', 'previous', 'flight', 'flightForecast', 'previousFlight']) ||
      value.version !== 1 || !isLunarDesign(value.design) ||
      !validForecast(value) || !validForecast(value, 'flightForecast') ||
      (value.run !== null && !validRun(value.run, value.design)) ||
      (Object.hasOwn(value, 'flight') && value.flight !== null && !validFlight(value.flight, value.design))) return false
  const prior = value.previous
  if (Object.hasOwn(value, 'previous') && prior !== null &&
      !(fields(prior, ['design', 'run'], ['forecast']) && isLunarDesign(prior.design) &&
        validForecast(prior) && validRun(prior.run, prior.design) && prior.run.status !== 'playing')) return false
  const previous = value.previousFlight
  if (!Object.hasOwn(value, 'previousFlight') || previous === null) return true
  return fields(previous, ['design', 'flight'], ['forecast']) && isLunarDesign(previous.design) &&
    validForecast(previous) && validFlight(previous.flight, previous.design) && previous.flight.status !== 'playing'
}
