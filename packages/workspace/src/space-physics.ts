// Pure, deterministic SI laboratory. Only fictional stages; no device input,
// timers or renderer. Reference model and limits: spec/v1/SPACE-PHYSICS.md.
export const DT = .05
export const EARTH_RADIUS = 6371000, MOON_RADIUS = 1737400
export const ATMOSPHERE = 120000
export const EARTH_MU = 3.98600435507e14
const MOON_MU = 4.902800118e12
const DISTANCE = 384400000
const MOON_RATE = Math.sqrt((EARTH_MU + MOON_MU) / DISTANCE ** 3)
const MOON_SOI = DISTANCE * (MOON_MU / EARTH_MU) ** .4
export const G0 = 9.80665
export const EARTH_GRAVITY = EARTH_MU/EARTH_RADIUS**2

export type Stage = {
  dryMass: number; fuel: number; thrust: number; flow: number
  area: number; inertia: number; rollInertia?: number; lateralOffset?: number; yawOffset?: number
  detached?: {area:number; inertia:number; rollInertia:number; lateralOffset:number; yawOffset:number}
  battery: number; solar: number; power: number; limit?: number; heatLimit?: number
  sciencePower?: number
  parachute?: number; legs?: boolean; shield?: boolean
  docking?: boolean; lander?: boolean; science?: boolean
}
export type Vehicle = {stages: readonly Stage[]}
export type Vec3 = {x: number; y: number; z: number}
export type Controls = {
  throttle: number; pitch?: number; yaw?: number; roll?: number
  stabilize?: boolean; stage?: boolean; parachute?: boolean; solar?: boolean
  science?: boolean; separate?: boolean; dock?: boolean
}
type Motion = {position: Vec3; velocity: Vec3}
export type Flight = Motion & {
  tick: number; time: number; body: 'earth' | 'moon'
  status: 'pad' | 'flight' | 'landed' | 'crashed'; reason: 'impact' | 'heat' | 'load' | null
  nose: Vec3; right: Vec3; angular: Vec3; stage: number
  fuel: number; burned: number; thrust: number; flow: number
  acceleration: Vec3; load: number; impactSpeed: number
  energy: number; temperature: number; generation: number; consumption: number
  parachute: boolean; inflation: number; orbiter: (Motion & {energy: number; lost: boolean}) | null
  docked: boolean; samples: number
}

const vec = (x = 0, y = 0, z = 0): Vec3 => ({x,y,z})
const add = (a: Vec3, b: Vec3, k = 1) => vec(a.x + k*b.x, a.y + k*b.y, a.z + k*b.z)
const mul = (a: Vec3, k: number) => vec(a.x*k, a.y*k, a.z*k)
const dot = (a: Vec3, b: Vec3) => a.x*b.x + a.y*b.y + a.z*b.z
const norm = (a: Vec3) => Math.sqrt(dot(a,a))
const unit = (a: Vec3) => mul(a, 1/norm(a))
const cross = (a: Vec3, b: Vec3) => vec(a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x)
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo,x))

// Non-rotating axes with origin at Earth's centre. The indirect term subtracts
// the acceleration of that origin; the lunar orbit is prescribed, not an ephemeris.
export function moonPosition(time: number) {
  return vec(DISTANCE*Math.sin(MOON_RATE*time), DISTANCE*Math.cos(MOON_RATE*time))
}
const moonVelocity = (moon: Vec3) => vec(MOON_RATE*moon.y, -MOON_RATE*moon.x)
function gravity(position: Vec3, moon: Vec3) {
  const toMoon = add(moon,position,-1)
  const earth = mul(position,-EARTH_MU/norm(position)**3)
  return add(add(earth,toMoon,MOON_MU/norm(toMoon)**3),moon,-MOON_MU/DISTANCE**3)
}
function density(altitude: number) {
  return altitude >= ATMOSPHERE ? 0 : 1.225 * Math.exp(-Math.max(0,altitude)/7400)
}
function shadow(r: Vec3, radius: number) {
  return r.y < 0 && r.x*r.x + r.z*r.z < radius*radius
}

function stack(v: Vehicle, stage: number, fuel: number, detached: boolean) {
  let dry = 0, battery = 0, solar = 0, power = 0, sciencePower = 0, parachute = 0
  let limit = Infinity, heatLimit = Infinity, shield = false, legs = false, science = false
  for (let i=stage; i<(detached ? stage+1 : v.stages.length); i++) {
    const s = v.stages[i]!
    if (i > stage) fuel += s.fuel
    dry += s.dryMass
    battery += s.battery
    solar += s.solar
    power += s.power
    sciencePower += s.sciencePower ?? 0
    parachute += s.parachute ?? 0
    limit = Math.min(limit,s.limit ?? Infinity)
    heatLimit = Math.min(heatLimit,s.heatLimit ?? Infinity)
    shield ||= !!s.shield
    legs ||= !!s.legs
    science ||= !!s.science
  }
  return {dry, fuel, mass: dry+fuel, battery, solar, power, sciencePower, parachute, limit, heatLimit, shield, legs, science}
}

export function launch(v: Vehicle): Flight {
  const first = v.stages[0]
  if (!first || !v.stages.every(s =>
    [s.dryMass,s.fuel,s.thrust,s.flow,s.area,s.inertia,s.battery,s.solar,s.power].every(n => Number.isFinite(n) && n>=0) &&
    s.dryMass>0 && s.inertia>0 && (!s.thrust || s.flow>0))) throw new RangeError('Invalid laboratory vehicle')
  return {
    tick:0, time:0, position:vec(0,EARTH_RADIUS), velocity:vec(), status:'pad', reason:null, body:'earth',
    nose:vec(0,1), right:vec(1), angular:vec(), stage:0, fuel:first.fuel, burned:0, flow:0, thrust:0,
    acceleration:vec(), load:EARTH_MU/EARTH_RADIUS**2/G0, impactSpeed:0,
    energy: stack(v,0,first.fuel,false).battery, temperature:288, generation:0, consumption:0,
    parachute:false, inflation:0, orbiter:null, docked:false, samples:0,
  }
}

// Rodrigues rotation of a body-fixed orthonormal frame. +pitch tips the nose
// toward +X at launch, yaw toward +Z. Damping targets rate only, not a path.
function rotate(a: Vec3, axis: Vec3, angle: number) {
  const c = Math.cos(angle)
  return add(add(mul(a,c),cross(axis,a),Math.sin(angle)),axis,dot(axis,a)*(1-c))
}
function attitude(s: Flight, stage: Stage, u: Controls, powered: boolean, thrust: number) {
  const rate = (w: number, control: number | undefined, inertia: number, torque = 0) => {
    const axis = clamp(control ?? 0,-1,1)
    const response = 26000 / Math.max(1,inertia)
    if (!powered) return w + DT*torque/inertia
    if (!u.stabilize) return w + DT*(response*axis + torque/inertia)
    const gain = Math.min(10, 32*response)
    return w + (axis*Math.PI/18 - w + torque/(gain*inertia)) * -Math.expm1(-gain*DT)
  }
  const angular = vec(
    rate(s.angular.x,u.yaw,stage.inertia,thrust*(stage.yawOffset ?? 0)),
    rate(s.angular.y,u.roll,Math.max(1,stage.rollInertia ?? stage.inertia)),
    rate(s.angular.z,-(u.pitch ?? 0),stage.inertia,-thrust*(stage.lateralOffset ?? 0)))
  const mean = mul(add(s.angular,angular),.5)
  const speed = norm(mean)
  if (!speed) return {angular, nose:s.nose, right:s.right}
  const axis = mul(add(add(mul(s.right,mean.x),s.nose,mean.y),cross(s.right,s.nose),mean.z),1/speed)
  const nose = unit(rotate(s.nose,axis,speed*DT))
  const right = rotate(s.right,axis,speed*DT)
  return {angular, nose, right:unit(add(right,nose,-dot(nose,right)))}
}

// Gravity kick–drift–kick. A centred impulse represents the short burn and
// the quadratic drag substep; coasting has no added damping in vacuum.
function advance(s: Motion, now: Vec3, next: Vec3, dt: number, impulse: Vec3) {
  const half = add(add(s.velocity,impulse,.5),gravity(s.position,now),dt/2)
  const position = add(s.position,half,dt)
  const velocity = add(add(half,impulse,.5),gravity(position,next),dt/2)
  return {position,velocity}
}

function exposed(position: Vec3, moon: Vec3) {
  return !shadow(position,EARTH_RADIUS) && !shadow(add(position,moon,-1),MOON_RADIUS)
}

// The top stack stays in passive flight. No reset of its position, charge or
// orbital phase while the pilot is flying the detached lower (lander) stage.
function coastOrbiter(v: Vehicle, s: Flight, now: Vec3, next: Vec3) {
  const o = s.orbiter
  if (!o || o.lost) return o
  const first = s.stage+1
  const parts = stack(v,first,v.stages[first]!.fuel,false)
  const motion = advance(o,now,next,DT,vec())
  const lost = norm(add(motion.position,next,-1))<=MOON_RADIUS ||
    norm(motion.position)<=EARTH_RADIUS+ATMOSPHERE
  const generation = exposed(o.position,now) ? parts.solar : 0
  const energy = clamp(o.energy+(generation-parts.power+parts.sciencePower)*DT,0,parts.battery)
  return {...motion,energy,lost}
}

function modules(v: Vehicle, s: Flight, u: Controls): Flight {
  const {canSeparate,canDock} = telemetry(v,s)
  if (!(canSeparate && u.separate || canDock && u.dock)) return s
  const lower = stack(v,s.stage,s.fuel,true)
  const both = stack(v,s.stage,s.fuel,false)
  const fraction = lower.mass/both.mass
  if (canDock && s.orbiter) {
    const o = s.orbiter
    // Inelastic capture: weighted centre and velocity, not a teleport to
    // the orbiter or replacement by a prepared return craft.
    const merge = (a: Vec3,b: Vec3) => add(a,add(b,a,-1),1-fraction)
    return {...s,position:merge(s.position,o.position),velocity:merge(s.velocity,o.velocity),
      energy:s.energy+o.energy,docked:true,orbiter:null}
  }
  // An ideal spring produces 0.25 m/s of relative drift. The point masses
  // start coincident; impulses cancel and battery energy is partitioned once.
  const energy = s.energy*lower.battery/both.battery
  const orbiter = {position:s.position,velocity:add(s.velocity,s.nose,.25*fraction),
    energy:s.energy-energy,lost:false}
  return {...s,orbiter,velocity:add(s.velocity,s.nose,-.25*(1-fraction)),energy,docked:false}
}

export function step(v: Vehicle, s: Flight, u: Controls): Flight {
  if (s.status==='crashed' || (s.status==='landed' && s.body==='earth')) return s
  if (![u.throttle,u.pitch??0,u.yaw??0,u.roll??0].every(Number.isFinite)) throw new RangeError('Invalid flight input')
  const tick = s.tick + 1, time = tick*DT, now = moonPosition(s.time), next = moonPosition(time)
  if (!u.stage && (u.separate || u.dock)) s = modules(v,s,u)
  const staging = !!u.stage && !s.orbiter && s.stage+1<v.stages.length
  const index = s.stage + Number(staging), attached = v.stages[index]!
  const stage = s.orbiter && attached.detached ? {...attached,...attached.detached} : attached
  const initial = staging ? stage.fuel : s.fuel
  const parts = stack(v,index,initial,!!s.orbiter)
  const capacity = parts.battery + (staging ? v.stages[s.stage]!.battery : 0)
  const charge = staging && capacity ? s.energy*(parts.battery/capacity) : s.energy
  const generation = u.solar!==false && exposed(s.position,now) ? parts.solar : 0
  const demand = parts.power - (u.science ? 0 : parts.sciencePower)
  const consumption = Math.min(demand,generation+charge/DT)
  const powered = consumption >= demand
  const energy = clamp(charge+(generation-consumption)*DT,0,parts.battery)

  const burn = powered && stage.thrust>0 ? Math.min(initial,stage.flow*clamp(u.throttle,0,1)*DT) : 0
  const flow = burn/DT, thrust = flow ? stage.thrust*flow/stage.flow : 0
  const turn = s.status==='flight' ? attitude(s,stage,u,powered,thrust) : {nose:s.nose,right:s.right,angular:vec()}
  const dv = burn ? -stage.thrust/stage.flow * Math.log1p(-burn/parts.mass) : 0
  const altitude = norm(s.position)-EARTH_RADIUS
  const rho = density(altitude), speed = norm(s.velocity)
  const parachute = !!parts.parachute && (s.parachute || (!!u.parachute && rho>0 && s.status==='flight'))
  // Opening diameter increases over eight seconds. The area follows its square.
  const inflation = parachute ? Math.min(1,s.inflation+DT/8) : 0
  const dragArea = .32*stage.area + 1.5*parts.parachute*inflation**2
  // Exact speed decay for quadratic drag at constant density during this tick.
  const drag = .5*rho*dragArea*speed*DT/(parts.mass-burn/2)
  const lost = drag/(1+drag)
  const impulse = add(mul(unit(add(s.nose,turn.nose)),dv),s.velocity,-lost)
  const dissipated = .5*speed**2*lost*(2-lost)
  const ambient = 235 + 53*Math.min(1,rho/1.225)
  const temperature = s.temperature + dissipated*(parts.shield ? .003 : .06)/900 + (ambient-s.temperature)*DT/950
  let {position,velocity} = advance(s,now,next,DT,impulse)
  // Pre-contact acceleration. The point contact has no resolvable duration;
  // report its relative impact speed rather than inventing a collision g-load.
  const acceleration = mul(add(velocity,s.velocity,-1),1/DT)
  const local = add(position,next,-1)
  const body = norm(local) < MOON_SOI ? 'moon' : 'earth'
  const r = body==='moon' ? local : position
  const radius = body==='moon' ? MOON_RADIUS : EARTH_RADIUS
  const surfaceV = body==='moon' ? moonVelocity(next) : vec()
  let status: Flight['status'] = 'flight', reason: Flight['reason'] = null
  let load = norm(impulse)/DT/G0, impactSpeed = s.status==='landed' ? s.impactSpeed : 0
  if (norm(r)<=radius) {
    const normal = unit(r)
    if (s.status!=='flight') {
      status = s.status
      // A supported vehicle cannot drift across the pad or sink into the body.
      position = body==='moon' ? add(s.position,add(next,now,-1)) : s.position
      load = (body==='moon' ? MOON_MU : EARTH_MU)/radius**2/G0
    } else {
      position = add(body==='moon'? next : vec(),normal,radius)
      impactSpeed = norm(add(velocity,surfaceV,-1))
      const soft = parachute && body==='earth' ? impactSpeed<=11 : impactSpeed<=(parts.legs?6:2) && dot(turn.nose,normal)>.9
      status = soft ? 'landed' : 'crashed'
      if (!soft) reason = 'impact'
      turn.angular = vec()
    }
    velocity = surfaceV
  }
  if (load*G0>parts.limit || (parachute && .5*rho*speed*speed>60000)) reason = 'load'
  if (temperature>parts.heatLimit) reason = 'heat'
  if (reason) status = 'crashed'
  const collecting = s.status==='landed' && status==='landed' && body==='moon' && parts.science && u.science && powered
  return {
    tick, time, position, velocity, body, status, reason, ...turn,
    stage:index, fuel:initial-burn, burned:s.burned+burn, flow, thrust,
    acceleration: status==='pad' || status==='landed' ? vec() : acceleration,
    load, impactSpeed,
    temperature, energy, generation, consumption, parachute, inflation,
    orbiter:coastOrbiter(v,s,now,next), docked:s.docked && !staging,
    samples:collecting ? (Math.round(s.samples/DT)+1)*DT : s.samples,
  }
}

export function telemetry(v: Vehicle, s: Flight) {
  const moon = moonPosition(s.time)
  const isMoon = s.body==='moon'
  const r = isMoon ? add(s.position,moon,-1) : s.position
  const velocity = isMoon ? add(s.velocity,moonVelocity(moon),-1) : s.velocity
  const mu = isMoon ? MOON_MU : EARTH_MU
  const radius = isMoon ? MOON_RADIUS : EARTH_RADIUS
  const d = norm(r), speed = norm(velocity)
  const radial = mul(r,1/d)
  const verticalSpeed = dot(velocity,radial)
  const horizontalSpeed = norm(add(velocity,radial,-verticalSpeed))
  const h = cross(r,velocity)
  const e = norm(add(mul(cross(velocity,h),1/mu),radial,-1))
  const periapsis = dot(h,h)/(mu*(1+e))-radius
  const orbitalEnergy = speed*speed/2-mu/d
  const bound = orbitalEnergy<0
  const apoapsis = bound ? -mu*(1+e)/(2*orbitalEnergy)-radius : -1
  const orbit = s.status==='flight' && bound && periapsis>(isMoon ? 0 : ATMOSPHERE)
    && (!isMoon || apoapsis+radius<MOON_SOI)
  const parts = stack(v,s.stage,s.fuel,!!s.orbiter)
  const o = s.orbiter
  const offset = o && !o.lost ? add(o.position,s.position,-1) : null
  const drift = o && !o.lost ? add(o.velocity,s.velocity,-1) : null
  const range = offset ? norm(offset) : null
  const relativeSpeed = drift ? norm(drift) : null
  const rangeRate = offset && drift ? dot(offset,drift)/(range || 1) : null
  const canSeparate = isMoon && orbit && !o && s.energy>0 && !!v.stages[s.stage]!.lander &&
    v.stages.some((stage,i)=>i>s.stage && stage.docking)
  const canDock = isMoon && orbit && s.energy>0 && !!o && o.energy>0 &&
    range!==null && range<=20 && relativeSpeed!==null && relativeSpeed<=2 && rangeRate!==null && rangeRate<=0
  const canResearch = isMoon && s.status==='landed' && parts.science && s.energy>0
  return {
    range, relativeSpeed, rangeRate, canSeparate, canDock, canResearch, velocity,
    canDeploy: !s.parachute && parts.parachute>0 && s.status==='flight' && !isMoon && d-radius<ATMOSPHERE,
    altitude: Math.max(0,d-radius), speed, verticalSpeed, horizontalSpeed, orbit, periapsis, apoapsis,
    acceleration: norm(s.acceleration),
    mass:parts.mass, fuel:parts.fuel, flow:s.flow, temperature:s.temperature, load:s.load,
    energy:s.energy, thrust:s.thrust, remainingTime:s.flow>0 ? s.fuel/s.flow : null,
    pressure: .5*density(norm(s.position)-EARTH_RADIUS)*dot(s.velocity,s.velocity),
    pitch: Math.acos(clamp(dot(s.nose,radial),-1,1))*180/Math.PI,
    distanceToMoon: Math.max(0,norm(add(s.position,moon,-1))-MOON_RADIUS),
    eccentricity:e, bound, orbitalEnergy, circularSpeed:Math.sqrt(mu/d),
  }
}
export type Telemetry = ReturnType<typeof telemetry>

// Dashed map prediction: a gravity-only coast, not a second simulation clock.
// Stop at first ground contact. No future control, staging or drag is implied.
export function forecast(_vehicle: Vehicle, s: Flight, seconds: number, points = 128): Vec3[] {
  const path = [s.position]
  if (s.status!=='flight' || !Number.isFinite(seconds) || seconds<=0 || !Number.isFinite(points)) return path
  const count = clamp(Math.floor(points),1,512)
  const span = Math.min(seconds,864000)/count
  const pieces = Math.ceil(span/30), dt = span/pieces
  let state: Motion = s, moon = moonPosition(s.time), time = s.time
  for (let i=0; i<count; i++) {
    for (let j=0; j<pieces; j++) {
      time += dt
      const next = moonPosition(time)
      state = advance(state,moon,next,dt,vec())
      moon = next
      if (norm(state.position)<=EARTH_RADIUS || norm(add(state.position,moon,-1))<=MOON_RADIUS) return path
    }
    path.push(state.position)
  }
  return path
}
