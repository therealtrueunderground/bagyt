// Near-view optics only. No feedback into step(), power, or replay.
// SI metres and kg/m³, angles in radians. The fixed Sun direction (+Y)
// matches the simulation. This daylight illustration omits mutual eclipses,
// refraction, weather and multiple scattering. It is NOT a solar-panel gauge.
// Qualitative color/limb references, not RGB measurements:
// https://spaceplace.nasa.gov/blue-sky/en/
// https://science.nasa.gov/earth/earth-observatory/viewing-earths-limb-3338/
// https://science.nasa.gov/moon/weather-on-the-moon/
import {ATMOSPHERE,EARTH_RADIUS,MOON_RADIUS,moonPosition,type Flight} from './space-physics.ts'

type Observer = Pick<Flight,'body'|'position'|'time'>
type Color = [number,number,number]
const clamp = (x:number)=>Math.max(0,Math.min(1,x))
const mix = (a:Color,b:Color,k:number):Color=>[
  a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1]),a[2]+k*(b[2]-a[2]),
]
const css = (c:Color)=>'#'+c.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('')
const black = '#000000'

// Same truncated density profile as drag. Tests compare against dynamic
// pressure so this display-only copy cannot silently drift from the kernel.
const scaleHeight = 7400
const seaDensity = 1.225
const outerDensity = Math.exp(-ATMOSPHERE/scaleHeight)
const column = scaleHeight*(1-outerDensity)

// Integral along a ray, in sea-level vertical columns. y is the observer's
// signed distance from closest approach along that ray, impact its minimum
// distance from the centre along the full line. Unlike
// 1/sin(elevation), this stays finite at the horizon and works when a high
// observer sees the Sun through the curved limb *below* their horizontal.
function airColumn(y:number,impact:number) {
  const outer = EARTH_RADIUS+ATMOSPHERE
  if (impact>=outer) return 0
  const end = Math.sqrt((outer-impact)*(outer+impact))
  const start = Math.max(y,-end)
  if (start>=end) return 0
  const n = 48, dy = (end-start)/n
  let sum = 0
  for (let i=0;i<=n;i++) {
    const t = start+i*dy
    const h = Math.max(0,Math.sqrt(impact*impact+t*t)-EARTH_RADIUS)
    const weight = i===0 || i===n ? 1 : i%2 ? 4 : 2
    sum += weight*Math.exp(-h/scaleHeight)
  }
  return sum*dy/(3*column)
}

// Approximate spectral reddening of direct light. Gray exposure is removed
// by normalizing to red. The green optical depth and display gamma are visual
// choices; the wavelength dependence is Rayleigh's inverse fourth power.
const depth = (nm:number)=>.1*(550/nm)**4
const blueDepth = depth(450)
function sunlightColor(mass:number) {
  const channel = (nm:number)=>255*Math.exp(-mass*(depth(nm)-depth(650))/2.2)
  return css([255,channel(550),channel(450)])
}

// A visual falloff scale, not a hard shell at a particular height. Find the
// angular separation from the tangent where the blue optical depth drops to
// 0.5. A single slant-column criterion works from inside and outside the air.
function airAngle(altitude:number,dip:number) {
  const r = EARTH_RADIUS+altitude
  let lo = -dip
  let hi = altitude<ATMOSPHERE ? Math.PI/2 : -Math.acos((EARTH_RADIUS+ATMOSPHERE)/r)
  for (let i=0;i<20;i++) {
    const angle = (lo+hi)/2
    if (blueDepth*airColumn(r*Math.sin(angle),r*Math.cos(angle))>.5) lo = angle
    else hi = angle
  }
  return dip+(lo+hi)/2
}

// A broad mid-sky stop between the overhead and hazy palettes. Use the
// relative scattered fractions at representative elevations (25° and 12°),
// leaving the actual grazing rays to the much narrower curved rim.
function hazeWeight(altitude:number,vertical:number) {
  const r = EARTH_RADIUS+altitude
  const extra = (angle:number)=>{
    const mass = airColumn(r*Math.sin(angle),r*Math.cos(angle))
    return -Math.expm1(-blueDepth*Math.max(0,mass-vertical))
  }
  const low = extra(12*Math.PI/180)
  return low ? clamp(extra(25*Math.PI/180)/low) : 0
}

export function flightEnvironment(frame:Observer|null) {
  const body = frame?.body??'earth', moon = body==='moon'
  const p = frame?.position??{x:0,y:EARTH_RADIUS,z:0}
  const centre = moon ? moonPosition(frame!.time) : {x:0,y:0,z:0}
  const x = p.x-centre.x, y = p.y-centre.y, z = p.z-centre.z
  const radius = moon ? MOON_RADIUS : EARTH_RADIUS
  const altitude = Math.max(0,Math.hypot(x,y,z)-radius)
  const earthAltitude = moon ? Math.max(0,Math.hypot(p.x,p.y,p.z)-EARTH_RADIUS) : altitude
  // Model coordinates: +Z north, +Y prime meridian, +X east at launch.
  // No rotation of either body's surface or imported geographic map.
  const latitude = Math.atan2(z,Math.hypot(x,y)), longitude = Math.atan2(x,y)
  const horizonDistance = Math.sqrt(altitude*(2*radius+altitude)) // straight line to tangency
  const horizonDip = Math.atan2(horizonDistance,radius)
  const impact = Math.hypot(x,z)
  const sunElevation = Math.atan2(y,impact)
  const sunVisible = sunElevation>=-horizonDip-1e-12
  const air = moon || altitude>=ATMOSPHERE ? 0 : Math.exp(-altitude/scaleHeight)
  const density = seaDensity*air
  const airMass = !moon && sunVisible ? airColumn(y,impact) : 0
  const sunColor = sunlightColor(airMass)

  // Diffuse exposure of the ground directly below, not the spacecraft.
  const daylight = Math.sqrt(Math.max(0,Math.sin(sunElevation)))
  const twilight = moon ? 0 : clamp((sunElevation+.18)/.23)
  const sunLight = Math.max(daylight,.14*twilight)

  // Tone-mapped visual palettes: as the vertical column shrinks, blue
  // outlasts red. From orbit the zenith is black, but grazing lines of sight
  // still cross illuminated air. On the Moon even the grazing band is absent.
  const warm = clamp((.25-sunElevation)/.29)
  const sky = mix([40,109,183],[37,62,111],warm)
  const haze = mix([201,232,249],[255,173,84],warm)
  const light = .035+.965*twilight
  // Integrated column approaches zero continuously at the drag cutoff.
  // Local density still uses the exact kernel value for the instruments.
  const vertical = Math.max(0,(air-outerDensity)/(1-outerDensity))
  const attenuate = ([r,g,b]:Color)=>css([r*light*vertical**.49,g*light*vertical**.42,b*light*vertical**.32])
  const skyTop = vertical ? attenuate(sky) : black
  const skyMiddle = vertical ? attenuate(mix(sky,haze,hazeWeight(altitude,vertical))) : black
  const skyHorizon = vertical ? attenuate(haze) : black
  const limbColor = moon ? black : css(mix([190,228,251],[255,160,67],warm))
  const limbOuterColor = moon ? black : css(mix([53,130,218],[100,75,122],warm))
  const limbOpacity = twilight*(.14+.77*-Math.expm1(-altitude/(5*scaleHeight)))
  const dark = 1-clamp(2.5*twilight*vertical**.35)
  const stars = dark*dark*(3-2*dark)*(1-.32*sunLight)
  return {body,radius,altitude,earthAltitude,latitude,longitude,horizonDistance,horizonDip,
    density,air,airMass,sunElevation,sunVisible,sunLight,sunColor,skyTop,skyMiddle,skyHorizon,
    stars,limbColor,limbOuterColor,limbOpacity}
}
export type FlightEnvironment = ReturnType<typeof flightEnvironment>

// Stereographic projection centered on a tangent ray. The apparent body's
// angular radius is π/2−dip, so its limb is a circle of radius f*cot(dip).
// f is pixels/radian at the tangent. The near camera tracks that tangent and
// zooms at great distances to keep terrain in frame; it isn't a fixed lens.
export function horizonProfile(env:FlightEnvironment,width:number,height:number) {
  const w = Math.max(1,width), h = Math.max(1,height), half = w/2
  const horizonY = h*(.61+.07*Math.tanh(2*env.horizonDip))
  const maxDrop = Math.min(.21*h,.4*w)
  const base = Math.max(.58*w,.68*h)
  const slope = env.horizonDistance/env.radius
  const focal = Math.max(base,slope*(half*half+maxDrop*maxDrop)/(2*maxDrop))
  // Reciprocal form has a flat, finite limit on the surface. The rationalized
  // sagitta avoids subtracting two large numbers very close to the ground.
  const inv = slope/focal
  const limbY = (x:number)=>{
    const dx = Math.min(w,Math.max(0,x))-half
    return horizonY + dx*dx*inv/(1+Math.sqrt(Math.max(0,1-(dx*inv)**2)))
  }
  const curvature = limbY(0)-horizonY
  const limbRadius = inv ? 1/inv : null
  const angle = env.body==='moon' ? 0 : airAngle(env.altitude,env.horizonDip)
  const airBand = Math.min(.5*h,2*focal*Math.tan(angle/2))
  return {horizonY,curvature,limbY,limbRadius,airBand}
}
