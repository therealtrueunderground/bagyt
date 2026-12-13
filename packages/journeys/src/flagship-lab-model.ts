// A small, versioned classroom sky. Only the inputs travel with a project.
// Numbers are invented relative light levels, not calibrated sky observations.
export const sensors = ['camera', 'spectrometer', 'clock'] as const
export const points = ['city', 'steppe', 'mountain'] as const
export const questions = ['count', 'color', 'variation'] as const
export const sockets = ['A', 'B', 'C', 'D'] as const

export type Sensor = typeof sensors[number]
export type Port = 0 | 1 | 2 | 3
type Instrument = { sensor: Sensor; connected: boolean }
export type Ports = [Instrument | null, Instrument | null, Instrument | null, Instrument | null]
export type Observation = {
  ports: Ports
  point: typeof points[number]
  question: typeof questions[number]
  exposure: number
  forecast: number | null
}
type Pair = { version: 1; current: Observation; reference: Observation | null }
export type LabView = Pair & { measured: boolean }
export type LabReplay = Pair & { conclusion: string }
export const forecastRange = { count: [0, 24], color: [-10, 10], variation: [0, 10] } as const
export const conclusionLimit = 240

export const initialLab: LabView = {
  version: 1, measured: false,
  current: {
    ports: [{ sensor: 'camera', connected: true }, { sensor: 'spectrometer', connected: false }, null, null],
    point: 'city', question: 'count', exposure: 2, forecast: null,
  },
  reference: null,
}

function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k))
}

function isObservation(value: unknown): value is Observation {
  if (!exact(value, ['ports', 'point', 'question', 'exposure', 'forecast'])) return false
  const { ports, point, question, exposure, forecast } = value
  if (!points.some(p => p === point) || !questions.some(q => q === question) ||
      typeof exposure !== 'number' || !Number.isInteger(exposure) || exposure < 1 || exposure > 8 ||
      !Array.isArray(ports) || ports.length !== sockets.length || Object.keys(ports).length !== ports.length) return false
  const [lo, hi] = forecastRange[question as Observation['question']]
  if (forecast !== null && (typeof forecast !== 'number' || !Number.isInteger(forecast) ||
      forecast < lo || forecast > hi)) return false
  const used = new Set<unknown>()
  for (const slot of ports) {
    if (slot === null) continue
    if (!exact(slot, ['sensor', 'connected']) || !sensors.some(s => s === slot.sensor) ||
        typeof slot.connected !== 'boolean' || used.has(slot.sensor)) return false
    used.add(slot.sensor)
  }
  return true
}

function isPair(value: Record<string, unknown>): value is Pair & Record<string, unknown> {
  return value.version === 1 && isObservation(value.current) &&
    (value.reference === null || (isObservation(value.reference) && !observe(value.reference).missing))
}

// Tab recovery is only for model parameters. Free writing stays out of this key.
export function isLabView(value: unknown): value is LabView {
  return exact(value, ['version', 'current', 'reference', 'measured']) && isPair(value) &&
    typeof value.measured === 'boolean' && (!value.measured || !observe(value.current).missing)
}

export function isLabReplay(value: unknown): value is LabReplay {
  return exact(value, ['version', 'current', 'reference', 'conclusion']) && isPair(value) &&
    !observe(value.current).missing && typeof value.conclusion === 'string' &&
    value.conclusion.length <= conclusionLimit && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uD800-\uDFFF]/u.test(value.conclusion)
}

export type Assembly =
  | { type: 'install'; sensor: Sensor }
  | { type: 'toggle' | 'remove' }
  | { type: 'move'; to: Port }

// A move between occupied sockets is a swap, never a replacement. Each command
// creates one immutable mount for undo, regardless of the number of pointer events.
export function assemble(ports: Ports, at: Port, command: Assembly): Ports {
  const device = ports[at]
  const next: Ports = [...ports]
  if (command.type === 'install') {
    if (device || ports.some(p => p?.sensor === command.sensor)) return ports
    next[at] = { sensor: command.sensor, connected: true }
  } else {
    if (!device) return ports
    if (command.type === 'move') {
      if (at === command.to) return ports
      next[at] = ports[command.to]
      next[command.to] = device
    } else next[at] = command.type === 'remove' ? null : { ...device, connected: !device.connected }
  }
  return next
}

// Position (%) and brightness for the same field in every trial. The brightest
// point is a steady star; observations of the variable star are a separate series.
export const field = [
  [8, 28, 6], [19, 16, 2], [27, 38, 11], [36, 26, 4], [43, 13, 7], [53, 23, 3],
  [66, 14, 1], [74, 28, 8], [88, 15, 5], [95, 35, 2], [13, 53, 4], [22, 66, 3],
  [36, 55, 9], [50, 47, 6], [62, 39, 2], [79, 56, 4], [91, 65, 7], [6, 81, 1],
  [29, 84, 5], [42, 72, 2], [56, 87, 8], [68, 68, 3], [77, 81, 6], [87, 89, 1],
] as const
export const skyFloor = { city: 8, steppe: 4, mountain: 2 }
const bands = [7, 4] // Blue and red light from the brightest star, in relative units.
const series = [10, 7, 4, 7, 10, 7, 4, 7, 10]
const requires: Record<Observation['question'], Sensor[]> = {
  count: ['camera'], color: ['spectrometer'], variation: ['camera', 'clock'],
}

export function observe({ ports, question, point, exposure }: Observation) {
  const missing = requires[question].find(sensor => !ports.some(p => p?.sensor === sensor && p.connected))
  const floor = skyFloor[point] / Math.sqrt(exposure)
  const stars = !missing && question === 'count' ? field.filter(star => star[2] >= floor) : []
  const samples = missing || question === 'count' ? [] :
    (question === 'variation' ? series : bands).map(light => light >= floor ? light : null)
  // A non-detection is not zero. Never infer a colour or a minimum from a gap.
  const complete = !missing && !samples.includes(null)
  const result = !complete ? null : question === 'count' ? stars.length :
    question === 'color' ? samples[0]! - samples[1]! :
      Math.max(...series) - Math.min(...series)
  return { missing, floor, stars, samples, complete, result }
}

export type Reading = ReturnType<typeof observe>
