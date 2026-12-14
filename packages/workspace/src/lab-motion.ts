import type { Project, Step } from './lab-system-model'

export type Parcel = { x: number; z: number; y: number; width: number; id: number; branch?: 'A'|'B'|undefined }
export type Frame = {
  current?: Step|undefined
  parcel?: Parcel
  bins: Map<number, number>
  gates: Map<number, boolean>
  readings: Map<number, number>
  beltPhase: number
}
const clamp01 = (t: number) => Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0))

/** Normalized motion under limited traction with a capped cruising speed.
 * The acceleration, floor, distances and ticks are classroom units only.
 * No simulation state is accumulated by the renderer or by elapsed wall time. */
export function transported(t: number, ramp = .24) {
  const u = clamp01(t), r = Math.max(.01, Math.min(.5,ramp))
  if (u < r) return .5*u*u/r/(1-r)
  if (u > 1-r) return 1 - .5*(1-u)*(1-u)/r/(1-r)
  return (u - .5*r) / (1-r)
}
/** A parcel falls from a supported deck in local scene units and rests on the bin floor. */
export function drop(t: number, height: number, floor: number) {
  return Math.max(floor, height - 0.5 * 8 * clamp01(t)**2)
}

export function simulationFrame(p: Project, steps: readonly Step[], cursor: number, fraction=0): Frame {
  const index = Math.max(0, Math.min(steps.length, Math.floor(cursor)))
  const current = steps[index-1]
  const result: Frame = { current, bins:new Map(), gates:new Map(), readings:new Map(), beltPhase:0 }
  for (let i=0;i<index;i++) {
    const s = steps[i]!
    if (s.event === 'bin') result.bins.set(s.node,(result.bins.get(s.node) ?? 0)+1)
    else if (s.event === 'route') result.gates.set(s.node, Boolean(s.decision))
    else if (s.event === 'read') result.readings.set(s.node, s.value)
  }
  if (!current || current.event === 'circuit' || current.event === 'bin') return result
  const a = p.parts.find(n => n.id === current.node)
  if (!a) return result
  let start=index-1, end=index
  // A slow conveyor consumes additional logical ticks. All belong to
  // one continuous transfer; the box must never jump back to the centre.
  if (a.kind === 'conveyor') {
    while (start > 0 && steps[start-1]!.node === a.id) start--
    while (end < steps.length && steps[end]!.node === a.id) end++
  }
  const next=steps[end]
  const b = next && next.pass === current.pass && next.index === current.index
    ? p.parts.find(n => n.id === next.node) : undefined
  const f = clamp01((index-1-start+clamp01(fraction))/(end-start))
  const u = b ? transported(f, a.kind==='conveyor' ? .28 : .16) : 0
  const y = b?.kind === 'bin' ? drop((f-.72)*1.25,.55,.185) : .55
  const width = p.data[current.index] ?? 0
  result.beltPhase = a.kind === 'conveyor' ? u : 0
  result.parcel = { x:a.col+((b?.col ?? a.col)-a.col)*u, z:a.row+((b?.row ?? a.row)-a.row)*u,
    y, width, id:current.node, branch:current.branch }
  return result
}
