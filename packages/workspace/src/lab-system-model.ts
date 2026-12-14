/** An idealized school lab. Simulation uses discrete steps, not device commands. */
export const kinds = [
  'source', 'conveyor', 'sensor', 'sorter', 'bin', 'battery', 'switch', 'motor',
  'lamp', 'compare', 'and', 'not', 'loop', 'classifier', 'chart',
] as const
export type Kind = (typeof kinds)[number]
type Signal = 'item' | 'power' | 'return' | 'number' | 'boolean' | 'cycles'
type Ports = Readonly<Record<string, Signal>>
export const ports: Record<Kind, { input: Ports; output: Ports }> = {
  source: { input: { cycles: 'cycles' }, output: { out: 'item' } },
  conveyor: { input: { in: 'item', drive: 'boolean' }, output: { out: 'item' } },
  sensor: { input: { in: 'item' }, output: { out: 'item', value: 'number' } },
  sorter: { input: { in: 'item', test: 'boolean' }, output: { yes: 'item', no: 'item' } },
  bin: { input: { in: 'item' }, output: {} },
  battery: { input: { neg: 'return' }, output: { pos: 'power' } },
  switch: { input: { v: 'power' }, output: { out: 'power' } },
  motor: { input: { v: 'power' }, output: { back: 'return', drive: 'boolean' } },
  lamp: { input: { v: 'power' }, output: { back: 'return', light: 'boolean' } },
  compare: { input: { x: 'number' }, output: { result: 'boolean' } },
  and: { input: { a: 'boolean', b: 'boolean' }, output: { result: 'boolean' } },
  not: { input: { a: 'boolean' }, output: { result: 'boolean' } },
  loop: { input: {}, output: { cycles: 'cycles' } },
  classifier: { input: { x: 'number' }, output: { result: 'boolean' } },
  chart: { input: { x: 'number' }, output: {} },
}
export type Setting = { key: string; min: number; max: number; initial: number | boolean }
export const settings: Partial<Record<Kind, Setting>> = {
  conveyor: { key: 'speed', min: 1, max: 4, initial: 4 },
  sensor: { key: 'offset', min: -10, max: 10, initial: 0 },
  sorter: { key: 'reverse', min: 0, max: 1, initial: false },
  source: { key: 'count', min: 1, max: 12, initial: 12 },
  bin: { key: 'capacity', min: 1, max: 60, initial: 60 },
  motor: { key: 'resistance', min: 1, max: 100, initial: 12 },
  lamp: { key: 'resistance', min: 1, max: 100, initial: 24 },
  battery: { key: 'voltage', min: 1, max: 12, initial: 6 },
  switch: { key: 'closed', min: 0, max: 1, initial: true },
  compare: { key: 'threshold', min: 0, max: 100, initial: 5 },
  loop: { key: 'times', min: 1, max: 5, initial: 2 },
  classifier: { key: 'reverse', min: 0, max: 1, initial: false },
  chart: { key: 'scale', min: 1, max: 4, initial: 1 },
}
type Localized = { ru: string; kk: string }
export type KitRef = { packageId: string; version: string; componentId: string }
export type Kit = KitRef & { primitive: Kind; title: Localized; defaults: Record<string, unknown> }
export type Part = {
  id: number; kind: Kind; col: number; row: number; name: string
  value: number; kit: KitRef | null
  /** Omitted on legacy v1 documents: auto-align the belt with its output. */
  turn?: number
  /** The drive switch on a virtual belt. No device I/O. */
  enabled?: boolean
  /** Display-only X/Z footprint within one grid cell; equipment ports and simulation stay fixed. */
  footprintPct?: number
}
export type Wire = { from: number; output: string; to: number; input: string }
export const operations = ['gte', 'gt', 'lte', 'lt', 'eq', 'neq'] as const
type Op = (typeof operations)[number]
export type Rule = {
  signal: 'x' | 'f' | 'ml'; op: Op; threshold: number; join: 'and' | 'or'; flip: boolean
}
export type Program = { times: number; rules: Rule[]; reverse: boolean; a: number; b: number; square: boolean }
export type Sample = { x: number; a: boolean }
export type Centroids = { a: number; b: number }
export type Project = {
  id: number; title: string; parts: Part[]; wires: Wire[]; data: number[]
  program: Program; samples: Sample[]; model: Centroids | null
  /** Legacy graph-only documents remain graph-only until a spatial edit. */
  spatial?: boolean
}
export type Library = { version: 1; active: number; projects: Project[]; positions?: Record<number, number> }
export const limits = { parts: 32, projects: 32, rules: 8, rows: 8, columns: 10 }
export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min))
}
export function part(kind: Kind, id: number, col: number, row: number, kit?: Kit): Part {
  const spec = settings[kind]
  const preset = spec && kit?.defaults[spec.key]
  return {
    id, kind, col, row, name: '',
    value: spec ? clamp(Math.round(Number(preset ?? spec.initial)), spec.min, spec.max) : 0,
    kit: kit ? { packageId: kit.packageId, version: kit.version, componentId: kit.componentId } : null,
  }
}
export function findKit(node: Part, catalog: readonly Kit[]) {
  const ref = node.kit
  return ref && catalog.find(k => k.packageId === ref.packageId && k.componentId === ref.componentId
    && k.version === ref.version && k.primitive === node.kind)
}
export function newRule(): Rule {
  return { signal: 'x', op: 'gte', threshold: 5, join: 'and', flip: false }
}
export function template(type: 'line' | 'circuit' | 'empty', id: number, title: string): Project {
  const design: Project = {
    id, title, parts: [], wires: [], data: [2, 5, 8, 5], model: null, spatial: true,
    samples: [1, 2, 3, 6, 7, 8].map(x => ({ x, a: x >= 5 })),
    program: { times: 1, rules: [newRule()], reverse: false, a: 2, b: 1, square: false },
  }
  const add = (kind: Kind, col: number, row: number, name = '') =>
    design.parts.push({ ...part(kind, design.parts.length + 1, col, row), name })
  const wire = (from: number, output: string, to: number, input: string) =>
    design.wires.push({ from, output, to, input })
  if (type === 'line') {
    add('source', 0, 1); add('conveyor', 1, 1); add('sensor', 2, 1); add('sorter', 3, 1)
    add('bin', 4, 0, 'A'); add('bin', 4, 2, 'B')
    wire(1, 'out', 2, 'in'); wire(2, 'out', 3, 'in'); wire(3, 'out', 4, 'in')
    wire(4, 'yes', 5, 'in'); wire(4, 'no', 6, 'in')
  } else if (type === 'circuit') {
    add('battery', 0, 0); add('switch', 1, 0); add('lamp', 2, 0); add('motor', 2, 1)
    wire(1, 'pos', 2, 'v'); wire(2, 'out', 3, 'v'); wire(3, 'back', 1, 'neg')
    wire(2, 'out', 4, 'v'); wire(4, 'back', 1, 'neg')
  }
  return design
}
export function joinError(p: Project, w: Wire): 'ports' | 'taken' | 'cycle' | null {
  const a = p.parts.find(n => n.id === w.from)
  const b = p.parts.find(n => n.id === w.to)
  if (!a || !b || a.id === b.id) return 'ports'
  const signal = ports[a.kind].output[w.output]
  if (!signal || !Object.prototype.hasOwnProperty.call(ports[a.kind].output, w.output)
    || signal !== ports[b.kind].input[w.input]) return 'ports'
  if (p.wires.some(l => (l.to === b.id && l.input === w.input && signal !== 'return')
    || (l.from === a.id && l.output === w.output && (signal === 'item' || signal === 'return')))) return 'taken'
  // Only the explicit return terminal is allowed to close a loop.
  if (signal !== 'return') {
    const seen = new Set<number>()
    const path = (id: number): boolean => {
      if (id === a.id) return true
      if (seen.has(id)) return false
      seen.add(id)
      return p.wires.some(l => l.from === id && l.output !== 'back' && path(l.to))
    }
    if (path(b.id)) return 'cycle'
  }
  return null
}
export function upstream(p: Project, node: Part, input: string) {
  const wire = p.wires.find(w => w.to === node.id && w.input === input)
  return wire && p.parts.find(n => n.id === wire.from)
}
export function circuit(p: Project, node: Part) {
  let supply = upstream(p, node, 'v')
  const visited = new Set<number>()
  while (supply?.kind === 'switch' && !visited.has(supply.id)) {
    visited.add(supply.id)
    supply = supply.value ? upstream(p, supply, 'v') : undefined
  }
  const connected = supply?.kind === 'battery' && p.wires.some(w =>
    w.from === node.id && w.output === 'back' && w.to === supply?.id)
  const voltage = connected && supply ? supply.value : 0
  return { voltage, current: voltage / Math.max(1, node.value) }
}
export function train(samples: readonly Sample[]): Centroids | null {
  const mean = (a: boolean) => {
    const points = samples.filter(s => s.a === a)
    return points.reduce((sum, s) => sum + s.x, 0) / points.length
  }
  const a = mean(true), b = mean(false)
  return Number.isFinite(a) && Number.isFinite(b) && a !== b ? { a, b } : null
}
export function predict(model: Centroids, x: number) {
  return Math.abs(model.a - x) <= Math.abs(model.b - x)
}
export function fx(program: Program, x: number) {
  return program.a * (program.square ? x * x : x) + program.b
}
export function compare(x: number, op: Op, y: number) {
  switch (op) {
    case 'gte': return x >= y
    case 'gt': return x > y
    case 'lte': return x <= y
    case 'lt': return x < y
    case 'eq': return x === y
    case 'neq': return x !== y
  }
}
export type Step = {
  node: number; pass: number; index: number; value: number; event: 'visit' | 'read' | 'rule' | 'route' | 'bin' | 'circuit'
  rule?: number; decision?: boolean; branch?: 'A' | 'B'; bin?: number
}
export type Problem = 'missing' | 'stopped' | 'unread' | 'untrained' | 'full' | 'empty' | 'orphan' | 'obstructed' | 'misaligned' | 'disabled'
export type Trace = { steps: Step[]; error: Problem | null; fault?: number; obstruction?: number; pin?: string }

export const directions = [[1,0],[0,1],[-1,0],[0,-1]] as const
export function facing(p: Project, n: Part): number {
  if (n.turn !== undefined) return n.turn
  const w = p.wires.find(l => l.from === n.id && l.output === 'out')
  const dst = w && p.parts.find(m => m.id === w.to)
  if (!dst || n.kind !== 'conveyor') return 0
  const x = dst.col - n.col, z = dst.row - n.row
  return Math.abs(x) >= Math.abs(z) ? (x > 0 ? 0 : 2) : (z > 0 ? 1 : 3)
}

// A carrier travels along a straight guide. Intersect its swept centreline
// against floor-cell colliders enlarged to include the carrier. One parcel is
// in flight at a time. Control wires use a different layer and never collide.
export function obstruction(p: Project, a: Part, b: Part): number | undefined {
  const dx = b.col - a.col, dz = b.row - a.row
  let near = Infinity, hit: number | undefined
  for (const n of p.parts) {
    if (n === a || n === b || n.id === a.id || n.id === b.id) continue
    const x = n.col - a.col, z = n.row - a.row
    const t = (dx*x + dz*z) / (dx*dx + dz*dz)
    if (t > 0 && t < 1 && t < near && (x-dx*t)**2 + (z-dz*t)**2 < .59**2) {
      near = t; hit = n.id
    }
  }
  return hit
}
export function moveTo(p: Project, id: number, col: number, row: number): Project | 'outside' | 'occupied' | 'missing' {
  if (![col,row].every(Number.isInteger) || col < 0 || col >= limits.columns || row < 0 || row >= limits.rows) return 'outside'
  if (!p.parts.some(n => n.id === id)) return 'missing'
  if (p.parts.some(n => n.id !== id && n.col === col && n.row === row)) return 'occupied'
  return { ...p, spatial: true, parts: p.parts.map(n => n.id === id ? { ...n, col, row } : n) }
}

export function freeSlot(p: Project, kind: Kind, near?: Part) {
  const free = (col: number, row: number) => col >= 0 && col < limits.columns && row >= 0 && row < limits.rows
    && !p.parts.some(n => n.col === col && n.row === row)
  const start = near ?? (kind === 'bin' ? p.parts.find(n => n.kind === 'sorter') : undefined)
  if (start) {
    const offsets = kind === 'bin' ? [[1,-1],[1,1],[1,0],[0,-1],[0,1]] : [[1,0],[0,1],[0,-1],[-1,0]]
    for (const [x,z] of offsets) if (free(start.col+x!, start.row+z!)) return {col:start.col+x!, row:start.row+z!}
  }
  for (const row of [3,2,4,1,5,0,6,7]) for (let col = 1; col <= limits.columns; col++) {
    if (free(col % limits.columns,row)) return {col:col % limits.columns,row}
  }
  throw new RangeError('No empty floor slots')
}
export function trace(p: Project): Trace {
  const steps: Step[] = []
  const fail = (error: Problem, fault?: number): Trace => ({ steps, error, ...(fault ? { fault } : {}) })
  const byId = new Map(p.parts.map(n => [n.id, n]))
  const next = (node: Part, pin: string) => {
    const w = p.wires.find(l => l.from === node.id && l.output === pin)
    return w && byId.get(w.to)
  }
  const bins = new Map<number, number>()
  const sources = p.parts.filter(n => n.kind === 'source')
  if (!sources.length) {
    for (const node of p.parts.filter(n => n.kind === 'lamp' || n.kind === 'motor')) {
      const { current } = circuit(p, node)
      steps.push({ node: node.id, pass: 1, index: 0, value: current, event: 'circuit', decision: current > 0 })
    }
    if (!steps.length) return fail('empty')
    return { steps, error: null }
  }
  for (const feed of sources) {
    const times = upstream(p, feed, 'cycles')?.value ?? p.program.times
    for (let pass = 1; pass <= times; pass++) {
      for (const [index, width] of p.data.slice(0, feed.value).entries()) {
        const readings = new Map<number, number>()
        const state = new Map<number, boolean>()
        const evaluate = (gate: Part): boolean | Problem => {
          const cached = state.get(gate.id)
          if (cached !== undefined) return cached
          const input = (pin: string): boolean | Problem => {
            const from = upstream(p, gate, pin)
            return from ? evaluate(from) : 'missing'
          }
          let result: boolean
          if (gate.kind === 'motor' || gate.kind === 'lamp') {
            result = circuit(p, gate).current > 0
          } else if (gate.kind === 'compare' || gate.kind === 'classifier') {
            const sensor = upstream(p, gate, 'x')
            if (!sensor) return 'missing'
            const x = readings.get(sensor.id)
            if (x === undefined) return 'unread'
            if (gate.kind === 'compare') result = x >= gate.value
            else if (p.model) result = predict(p.model, x) !== Boolean(gate.value)
            else return 'untrained'
          } else {
            const a = input('a')
            if (typeof a !== 'boolean') return a
            if (gate.kind === 'not') result = !a
            else {
              const b = input('b')
              if (typeof b !== 'boolean') return b
              result = a && b
            }
          }
          state.set(gate.id, result)
          return result
        }
        let node: Part | undefined = feed
        let value = width
        let branch: Step['branch']
        const visited = new Set<number>()
        while (node) {
          const id: number = node.id
          if (visited.has(id)) return fail('orphan', id)
          visited.add(id)
          const at = () => ({ node: id, pass, index, value })
          let pin = 'out'
          if (node.kind === 'bin') {
            const count = (bins.get(id) ?? 0) + 1
            if (count > node.value) return fail('full', id)
            bins.set(id, count)
            steps.push({ ...at(), event: 'bin', bin: id, ...(branch ? { branch } : {}) })
            break
          } else if (node.kind === 'sensor') {
            value = width + node.value
            readings.set(id, value)
            steps.push({ ...at(), event: 'read' })
          } else if (node.kind === 'conveyor') {
            if (node.enabled === false) return fail('disabled', id)
            const drive = upstream(p, node, 'drive')
            const running = drive ? evaluate(drive) : true
            if (typeof running !== 'boolean') return fail(running, id)
            if (!running) return fail('stopped', id)
            for (let t = 0; t < 5 - node.value; t++) steps.push({ ...at(), event: 'visit' })
          } else if (node.kind === 'sorter') {
            const gate = upstream(p, node, 'test')
            let decision = false
            if (gate) {
              const signal = evaluate(gate)
              if (typeof signal !== 'boolean') return fail(signal, gate.id)
              decision = signal
            } else {
              if (!readings.size) return fail('unread', id)
              for (const [i, r] of p.program.rules.entries()) {
                if (r.signal === 'ml' && !p.model) return fail('untrained', id)
                const match = r.signal === 'ml' && p.model ? predict(p.model, value)
                  : compare(r.signal === 'x' ? value : fx(p.program, value), r.op, r.threshold)
                const bit = match !== r.flip
                decision = !i ? bit : r.join === 'and' ? decision && bit : decision || bit
                steps.push({ ...at(), event: 'rule', rule: i, decision })
              }
              decision = decision !== p.program.reverse
            }
            decision = decision !== Boolean(node.value)
            pin = decision ? 'yes' : 'no'
            branch = decision ? 'A' : 'B'
            steps.push({ ...at(), event: 'route', decision, branch })
          } else steps.push({ ...at(), event: 'visit' })
          const dest: Part | undefined = next(node, pin)
          if (!dest) return { ...fail('missing', id), pin }
          if (p.spatial) {
            if (node.kind === 'conveyor') {
              const [dx,dz] = directions[facing(p,node)]!
              if (dx * (dest.col - node.col) + dz * (dest.row - node.row) <= 0) return fail('misaligned',id)
            }
            const blocker = obstruction(p,node,dest)
            if (blocker) return { ...fail('obstructed',id), obstruction: blocker }
          }
          node = dest
        }
      }
    }
  }
  return { steps, error: null }
}

const integer = (x: number, min: number, max: number) => Number.isInteger(x) && min <= x && x <= max
export function validData(xs: number[]) {
  return Array.isArray(xs) && integer(xs.length, 1, 12) && xs.every(x => integer(x, 0, 99))
}
// Recheck all persisted wires and data before running a graph. A newer or
// damaged record must not be overwritten by an empty workspace on load.
export function decodeLibrary(raw: string): Library | null {
  try {
    if (raw.length > 2000000) return null
    const library = JSON.parse(raw) as Library
    if (library.version !== 1 || !Array.isArray(library.projects)
      || !integer(library.projects.length, 1, limits.projects)) return null
    const ids = new Set<number>()
    for (const p of library.projects) {
      if (!integer(p.id, 1, 1e6) || ids.has(p.id) || typeof p.title !== 'string'
        || p.title.length > 80 || !validData(p.data) || !Array.isArray(p.parts)
        || p.parts.length > limits.parts || !Array.isArray(p.wires) || p.wires.length > 128
        || (p.spatial !== undefined && typeof p.spatial !== 'boolean')) return null
      ids.add(p.id)
      const partIds = new Set<number>(), cells = new Set<string>()
      for (const n of p.parts) {
        const cell = n.col + ':' + n.row
        if (!integer(n.id, 1, 1e6) || partIds.has(n.id) || !kinds.includes(n.kind)
          || !integer(n.col, 0, limits.columns - 1) || !integer(n.row, 0, limits.rows - 1)
          || cells.has(cell) || typeof n.name !== 'string' || n.name.length > 48
          || (n.footprintPct !== undefined && !integer(n.footprintPct, 80, 100))
          || (n.turn !== undefined && !integer(n.turn, 0, 3))
          || (n.enabled !== undefined && (n.kind !== 'conveyor' || typeof n.enabled !== 'boolean'))) return null
        const spec = settings[n.kind]
        if (!integer(n.value, spec?.min ?? 0, spec?.max ?? 0)) return null
        if (n.kit !== null && ![n.kit.packageId, n.kit.version, n.kit.componentId]
          .every(v => typeof v === 'string' && v.length > 0 && v.length <= 192)) return null
        partIds.add(n.id); cells.add(cell)
      }
      for (const [i, w] of p.wires.entries()) {
        if (typeof w.output !== 'string' || typeof w.input !== 'string'
          || joinError({ ...p, wires: p.wires.slice(0, i) }, w)) return null
      }
      const g = p.program
      if (!integer(g.a, -10, 10) || !integer(g.b, -50, 50) || typeof g.square !== 'boolean'
        || !integer(g.times, 1, 5) || typeof g.reverse !== 'boolean' || !Array.isArray(g.rules)
        || !integer(g.rules.length, 1, limits.rules)
        || !g.rules.every(r => ['x', 'f', 'ml'].includes(r.signal) && operations.includes(r.op)
          && ['and', 'or'].includes(r.join) && typeof r.flip === 'boolean' && integer(r.threshold, -120000, 120000))) return null
      if (!Array.isArray(p.samples) || !integer(p.samples.length, 2, 24)
        || !p.samples.every(s => integer(s.x, 0, 99) && typeof s.a === 'boolean')) return null
      if (p.model !== null) {
        const model = train(p.samples)
        if (!model || model.a !== p.model.a || model.b !== p.model.b) return null
      }
    }
    const positions = library.positions
    if (positions !== undefined && (!positions || typeof positions !== 'object' || Array.isArray(positions)
      || !Object.entries(positions).every(([id, pos]) => String(Number(id)) === id
        && ids.has(Number(id)) && integer(pos, 0, 100000)))) return null
    return ids.has(library.active) ? library : null
  } catch {
    return null
  }
}

type SaveOutcome = 'saved' | 'conflict'
type Exclusive = (write: () => Promise<SaveOutcome>) => Promise<SaveOutcome>
export async function guardedSave(
  storage: { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void> },
  key: string, expected: string | null, raw: string, exclusive?: Exclusive,
): Promise<SaveOutcome> {
  if (!decodeLibrary(raw)) throw new Error('Invalid project data')
  const write = async (): Promise<SaveOutcome> => {
    const before = await storage.get(key)
    if (before !== expected || (before !== null && !decodeLibrary(before))) return 'conflict'
    // Without Web Locks the adapter only supports optimistic conflict detection.
    if (!exclusive && await storage.get(key) !== before) return 'conflict'
    await storage.set(key, raw)
    return await storage.get(key) === raw ? 'saved' : 'conflict'
  }
  return exclusive ? exclusive(write) : write()
}
