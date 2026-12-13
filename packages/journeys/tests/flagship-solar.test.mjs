import test from 'node:test'
import assert from 'node:assert/strict'
import {auKm, planets, periodDays, solarOrbit, solarProjection, solarSizes} from '../src/flagship-solar-model.ts'

const [mercury,,earth,mars,jupiter] = planets
const day = (y,m,d) => (Date.UTC(y,m-1,d)-Date.UTC(2000,0,1))/86400000
const near = (x,y,epsilon=1e-9) => assert.ok(Math.abs(x-y) < epsilon, x+' vs '+y)
const separation = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

test('Earth and Mars: compare dates to independent observations, not artwork', () => {
  // NASA/JPL Night Sky Network: https://nightsky.jpl.nasa.gov/events/13032/
  const gap = t => separation(solarOrbit(earth,t).position,solarOrbit(mars,t).position)*auKm
  const closest = day(2020,10,6)
  assert.ok(gap(closest)<gap(closest-1) && gap(closest)<gap(closest+1))
  assert.ok(gap(closest)>60e6 && gap(closest)<63e6)

  // USNO 2026: https://aa.usno.navy.mil/calculated/seasons?year=2026&tz=0.00&tz_sign=-1&tz_label=false&dst=false
  // Barycentre at whole days rather than Earth's centre: allow two days.
  const distances = Array.from({length:365},(_,i)=>solarOrbit(earth,day(2026,1,1)+i).distance)
  near(distances.indexOf(Math.min(...distances)),2,2.1)
  near(distances.indexOf(Math.max(...distances)),186,2.1)
  assert.equal(Math.round(periodDays(earth)),365)
  assert.equal(Math.round(periodDays(mars)),687)
})

test('all eight paths are inclined ellipses with the Sun at one focus', () => {
  assert.equal(new Set(planets.map(p=>p.id)).size,8)
  assert.ok(Math.abs(solarOrbit(mercury,0).position.z)>.01)
  for (const planet of planets) {
    const [a,e] = planet.epoch
    const orbit = solarOrbit(planet,0)
    near(separation(orbit.point(0),{x:0,y:0,z:0}),a*(1-e))
    near(separation(orbit.point(Math.PI),{x:0,y:0,z:0}),a*(1+e))
    near(separation(orbit.point(0),orbit.point(2*Math.PI)),0)
    for (const d of [0,day(2027,9,1),day(2037,9,1),day(2049,12,31)]) {
      const {position,distance} = solarOrbit(planet,d)
      near(separation(position,{x:0,y:0,z:0}),distance)
    }
  }
  for (const invalid of [-1,NaN,Infinity,day(2050,1,1)]) assert.throws(()=>solarOrbit(earth,invalid),RangeError)
})

test('orthographic camera changes depth, not the horizontal ruler; compact mode is not linear', () => {
  const pose={yaw:0,pitch:0,zoom:1}
  for (const w of [288,680,1020]) {
    const {project,pxPerAu} = solarProjection(pose,'linear',w,360)
    const result = project({x:3,y:4,z:-2})
    near(result.x-w/2,3*pxPerAu)
    near(result.y-180,2*pxPerAu)
    near(result.depth,-4*pxPerAu)
    const above=solarProjection({...pose,pitch:90},'linear',w,360)
    const p=above.project({x:0,y:1,z:0})
    near(180-p.y,above.pxPerAu)
    near(p.depth,0)
    const compact=solarProjection(pose,'compact',w,360)
    assert.ok(compact.project({x:1,y:0,z:0}).x>w/2+pxPerAu*5)
    const [small,big]=solarSizes(mercury,jupiter,w,360)
    near(big/small,jupiter.radius/mercury.radius)
    assert.ok(big<w/4 && small>0)
  }
})
