import test from 'node:test'
import assert from 'node:assert/strict'
import {addPart, analyze, emptyDesign} from '../src/space-engineering.ts'
import {DT, launch, step} from '../src/space-physics.ts'

// Independent SI reference for a planar coast, not an ascent or ephemeris test.
// JPL DE440 GM (https://ssd.jpl.nasa.gov/astro_par.html); the circular
// 384,400 km Earth–Moon separation is a shared *model assumption*.
// Unlike the Earth-centred production integrator, evolve both primaries and
// a massless craft in inertial barycentric axes, without an indirect term.
const earthGM = 398600.435507e9, moonGM = 4902.800118e9, distance = 384400000
function initial(s) {
  const rate = Math.sqrt((earthGM+moonGM)/distance**3)
  const sn = Math.sin(rate*s.time), cs = Math.cos(rate*s.time)
  const body = r => [r*sn, r*cs, rate*r*cs, -rate*r*sn]
  const offset = -distance*moonGM/(earthGM+moonGM)
  const earth = body(offset)
  const craft = [s.position.x,s.position.y,s.velocity.x,s.velocity.y]
  return [...earth,...body(distance+offset),...craft.map((v,i)=>v+earth[i])]
}

// Consecutive [x, y, vx, vy] blocks: Earth, Moon, craft.
function derivative(q) {
  const result = []
  for (const i of [0,4,8]) {
    let ax = 0, ay = 0
    for (const j of [0,4]) {
      if (i===j) continue
      const dx = q[j]-q[i], dy = q[j+1]-q[i+1]
      const scale = (j===0?earthGM:moonGM)/(dx*dx+dy*dy)**1.5
      ax += scale*dx
      ay += scale*dy
    }
    result.push(q[i+2],q[i+3],ax,ay)
  }
  return result
}

function rk4(q,h) {
  const shift = (k,t) => q.map((v,i)=>v+k[i]*t)
  const a = derivative(q), b = derivative(shift(a,h/2))
  const c = derivative(shift(b,h/2)), d = derivative(shift(c,h))
  return q.map((v,i)=>v+h*(a[i]+2*b[i]+2*c[i]+d[i])/6)
}

test('9000 s coast from surface flight agrees with inertial three-body RK4', () => {
  const design = ['command','tank','engine'].reduce((d,k)=>addPart(d,k), emptyDesign())
  const vehicle = analyze(design).vehicle
  let s = launch(vehicle)
  for (let i=0; i<Math.round(273/DT); i++) {
    s = step(vehicle,s,{throttle:1,stabilize:true,pitch:s.time>=120 && s.time<129.5 ? 1 : 0})
  }
  let ref = initial(s), maxError = 0
  const coast = {throttle:0,stabilize:true}
  for (let second=1; second<=9000; second++) {
    ref = rk4(rk4(ref,.5),.5)
    for (let i=0; i<Math.round(1/DT); i++) s = step(vehicle,s,coast)
    const {x,y,z} = s.position
    maxError = Math.max(maxError, Math.hypot(x-(ref[8]-ref[0]),y-(ref[9]-ref[1]),z))
  }
  // Halving the reference step from 1 s to 0.5 s changed its endpoint by
  // under 0.00001 m. The 0.2 m bound allows numerical drift, not an orbit reset.
  assert.ok(maxError<.2, `maximum position disagreement: ${maxError} m`)
})
