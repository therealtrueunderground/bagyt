// A tabletop puzzle. Tiles, turns and collectible points are the complete rules.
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
  return {...resetRun(project), design}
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

function validForecast(record: Record<string, unknown>) {
  return !Object.hasOwn(record, 'forecast') || record.forecast === null || integer(record.forecast, 99)
}

// Never coerce an unknown extension to a known one. The current game may be
// unfinished, but the comparison slot must reproduce a completed game.
export function isLunarProject(value: unknown): value is LunarProject {
  if (!fields(value, ['version', 'design', 'run'], ['forecast', 'previous']) ||
      value.version !== 1 || !isLunarDesign(value.design) || !validForecast(value) ||
      (value.run !== null && !validRun(value.run, value.design))) return false
  const prior = value.previous
  if (!Object.hasOwn(value, 'previous') || prior === null) return true
  return fields(prior, ['design', 'run'], ['forecast']) && isLunarDesign(prior.design) &&
    validForecast(prior) && validRun(prior.run, prior.design) && prior.run.status !== 'playing'
}
