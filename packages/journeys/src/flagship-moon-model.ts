export const lunarCycle = 29.53
// Ideal Earth-facing sphere and a single remote light source. Not an
// ephemeris: no eclipses, libration, orbit inclination or actual lunar date.
export function lunarLight(fraction:number) {
  const turn = Number.isFinite(fraction) ? ((fraction % 1) + 1) % 1 : 0
  const a = turn * 2 * Math.PI
  const x = Math.sin(a), z = -Math.cos(a)
  return {x,z,illuminated:(1+z)/2}
}

/** The probe uses integer positions from 0 to 100, including both cycle ends. */
export function compareMoonPositions(first:number,second:number) {
  if(first % 100 === second % 100) return 'same'
  return first + second === 100 ? 'mirrored' : 'different'
}

export function lunarSample(x:number, y:number) {
  const radius = x*x+y*y
  if(radius>1)return null
  const z = Math.sqrt(1-radius)
  return {x,z,u:.5+Math.atan2(x,z)/(2*Math.PI),v:.5-Math.asin(y)/Math.PI}
}
