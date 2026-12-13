// Earth equatorial radius (km) and GM (km³/s²), NASA/JPL DE440.
// https://ssd.jpl.nasa.gov/planets/phys_par.html · https://ssd.jpl.nasa.gov/astro_par.html
export const earthRadius = 6378.1366
export const earthGM = 398600.435507
export const heights = [705, 20200, 35786] as const
export const maxMinutes = 90 // shorter than even the lowest orbit's period: one unambiguous arc

/** Independent circular orbits, not a transfer manoeuvre or a prediction of a real pass. */
export function circularOrbit(height: number, minutes: number) {
  if (!Number.isFinite(height) || height < heights[0] || height > heights[2] ||
      !Number.isFinite(minutes) || minutes < 0 || minutes > maxMinutes) {
    throw new RangeError('Outside the Earth orbit model')
  }
  const radius = earthRadius + height
  const speed = Math.sqrt(earthGM / radius)
  const period = 2 * Math.PI * radius / speed / 60
  return { radius, speed, period, fraction: minutes / period, earthRatio: earthRadius / radius }
}
