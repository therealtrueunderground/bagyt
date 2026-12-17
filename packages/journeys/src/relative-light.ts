/** Relative F=L/(4πr²). Inputs are in reference units. Callers validate
 * positive distance and finite luminosity in their own admission ranges. */
export function relativePointFlux(distance:number,luminosity:number):number {
 return luminosity/(distance*distance)
}
