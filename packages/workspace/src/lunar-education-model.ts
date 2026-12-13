// Standalone tabletop examples. These values never enter a project or game state.
// NIST SI Units: https://www.nist.gov/pml/owm/si-units-volume
export const edges = [1, 2, 3, 4] as const
export type Edge = typeof edges[number]

export function cube(edge:Edge) {
  const layer = edge * edge
  return {layer, volume:layer * edge}
}

// Library floor plan, metres. Start at the desk (0, 0), walk three metres
// to the shelf, then either stop, turn toward the window, or walk back.
// https://openstax.org/books/college-physics-2e/pages/2-1-displacement
export const walks = ['shelf', 'corner', 'return'] as const
export type Walk = typeof walks[number]

// https://openstax.org/books/college-physics-2e/pages/2-3-time-velocity-and-speed
export function libraryWalk(walk:Walk, seconds:6|12) {
  const dx = walk==='return' ? 0 : 3
  const dy = walk==='corner' ? 4 : 0
  const distance = 3 + (3-dx) + dy
  return {dx, dy, distance, magnitude:Math.hypot(dx,dy), speed:distance/seconds}
}

// Surface gravity, m/s²: https://science.nasa.gov/moon/by-the-numbers/
// https://openstax.org/books/university-physics-volume-1/pages/5-3-newtons-second-law
const surfaceGravity = {earth:9.80665, moon:1.624}
export type Body = keyof typeof surfaceGravity

// One or two 1 kg books on a level, frictionless table. The support balances
// gravity. A separate 2 N horizontal push is the only unbalanced force.
export function books(body:Body, mass:1|2) {
  const g = surfaceGravity[body]
  return {g, gravity:mass*g, acceleration:2/mass}
}
