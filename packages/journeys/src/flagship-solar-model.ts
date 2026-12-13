// NASA/JPL Solar System Dynamics. The drawing is a teaching model, not live positions.
// Mean radii (km), sidereal orbital periods (Julian years):
// https://ssd.jpl.nasa.gov/planets/phys_par.html
// J2000 elements and change per Julian century, Table 1 (1800–2050):
// https://ssd.jpl.nasa.gov/planets/approx_pos.html
// a [au], e, inclination, mean longitude, longitude of perihelion and ascending node [°].
type Elements = readonly [number, number, number, number, number, number]
type Body = {
  id: string; ru: string; kk: string; color: string; radius: number; years: number
  epoch: Elements; rate: Elements
}

export const planets = [
  {id:'mercury', ru:'Меркурий', kk:'Меркурий', color:'#bdafa1', radius:2439.4, years:.2408467,
    epoch:[.38709927,.20563593,7.00497902,252.25032350,77.45779628,48.33076593],
    rate:[.00000037,.00001906,-.00594749,149472.67411175,.16047689,-.12534081]},
  {id:'venus', ru:'Венера', kk:'Шолпан', color:'#ebc684', radius:6051.8, years:.61519726,
    epoch:[.72333566,.00677672,3.39467605,181.97909950,131.60246718,76.67984255],
    rate:[.00000390,-.00004107,-.00078890,58517.81538729,.00268329,-.27769418]},
  // The path is the Earth–Moon barycentre. Size and period describe Earth.
  {id:'earth', ru:'Земля', kk:'Жер', color:'#6bbff2', radius:6371.0084, years:1.0000174,
    epoch:[1.00000261,.01671123,-.00001531,100.46457166,102.93768193,0],
    rate:[.00000562,-.00004392,-.01294668,35999.37244981,.32327364,0]},
  {id:'mars', ru:'Марс', kk:'Марс', color:'#f1936c', radius:3389.50, years:1.8808476,
    epoch:[1.52371034,.09339410,1.84969142,-4.55343205,-23.94362959,49.55953891],
    rate:[.00001847,.00007882,-.00813131,19140.30268499,.44441088,-.29257343]},
  {id:'jupiter', ru:'Юпитер', kk:'Юпитер', color:'#e3b48b', radius:69911, years:11.862615,
    epoch:[5.20288700,.04838624,1.30439695,34.39644051,14.72847983,100.47390909],
    rate:[-.00011607,-.00013253,-.00183714,3034.74612775,.21252668,.20469106]},
  {id:'saturn', ru:'Сатурн', kk:'Сатурн', color:'#ead4a2', radius:58232, years:29.447498,
    epoch:[9.53667594,.05386179,2.48599187,49.95424423,92.59887831,113.66242448],
    rate:[-.00125060,-.00050991,.00193609,1222.49362201,-.41897216,-.28867794]},
  {id:'uranus', ru:'Уран', kk:'Уран', color:'#8cd8df', radius:25362, years:84.016846,
    epoch:[19.18916464,.04725744,.77263783,313.23810451,170.95427630,74.01692503],
    rate:[-.00196176,-.00004397,-.00242939,428.48202785,.40805281,.04240589]},
  {id:'neptune', ru:'Нептун', kk:'Нептун', color:'#679df6', radius:24622, years:164.79132,
    epoch:[30.06992276,.00859048,1.77004347,-55.12002969,44.96476227,131.78422574],
    rate:[.00026291,.00005105,.00035372,218.45945325,-.32241464,-.00508664]}
] as const satisfies readonly Body[]

export type Planet = typeof planets[number]
export type SolarPoint = {x:number; y:number; z:number}
export type SolarScale = 'linear' | 'compact'
export type SolarView = 'system' | 'focus' | 'compare'
export type SolarPose = {yaw:number; pitch:number; zoom:number}

// https://ssd.jpl.nasa.gov/astro_par.html
export const auKm = 149597870.7
export const periodDays = (planet:Planet) => planet.years * 365.25
const rad = Math.PI / 180

/** Heliocentric J2000 ecliptic coordinates in au. Day 0 = 1 Jan 2000, noon.
 * The UI samples dates at noon, ignoring UTC/TDB differences at this precision. */
export function solarOrbit(planet:Planet, day:number) {
  if (!Number.isFinite(day) || day < 0 || day >= 18263) throw new RangeError('Outside the solar model')
  const at = (index:0|1|2|3|4|5) => planet.epoch[index] + planet.rate[index] * (day / 36525)
  const a = at(0), e = at(1), inc = at(2)*rad, node = at(5)*rad
  const peri = (at(4)-at(5))*rad, mean = ((at(3)-at(4))%360)*rad
  let anomaly = mean
  for (let step = 0; step < 6; step++) {
    anomaly -= (anomaly-e*Math.sin(anomaly)-mean)/(1-e*Math.cos(anomaly))
  }
  const minor = a*Math.sqrt(1-e*e)
  const cw = Math.cos(peri), sw = Math.sin(peri), ci = Math.cos(inc), si = Math.sin(inc)
  const cn = Math.cos(node), sn = Math.sin(node)
  function point(angle:number):SolarPoint {
    const x = a*(Math.cos(angle)-e), y = minor*Math.sin(angle)
    const u = x*cw-y*sw, v = x*sw+y*cw
    return {x:u*cn-v*ci*sn, y:u*sn+v*ci*cn, z:v*si}
  }
  return {planet, point, position:point(anomaly), distance:a*(1-e*Math.cos(anomaly))}
}
export type SolarOrbit = ReturnType<typeof solarOrbit>

/** Orthographic camera. Compress only the model's display radius, BEFORE
 * projection; every instant and the orbit curve use the same transform. */
export function solarProjection(pose:SolarPose, scale:SolarScale, width:number, height:number) {
  const ca = Math.cos(pose.yaw*rad), sa = Math.sin(pose.yaw*rad)
  const cp = Math.cos(pose.pitch*rad), sp = Math.sin(pose.pitch*rad)
  const extent = Math.max(1, Math.min(width*.47-12, (height*.45-10)/(Math.abs(sp)+.04))) * pose.zoom
  const pxPerAu = extent / 30.5
  function project({x,y,z}:SolarPoint) {
    const r = Math.hypot(x,y,z)
    const k = scale === 'linear' || !r ? pxPerAu : extent*Math.log1p(6*r)/(r*Math.log1p(6*30.5))
    const v = x*sa+y*ca
    return {x:width*.5+k*(x*ca-y*sa), y:height*.5-k*(v*sp+z*cp), depth:k*(z*sp-v*cp)}
  }
  return {project, pxPerAu}
}

export function solarSizes(first:Planet, second:Planet, width:number, height:number) {
  const factor = Math.min(width*.205, height*.31) / Math.max(first.radius, second.radius)
  return [first.radius*factor, second.radius*factor] as const
}
