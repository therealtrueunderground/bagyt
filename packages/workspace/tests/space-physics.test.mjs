import assert from 'node:assert/strict'
import test from 'node:test'
import {addPart, analyze, emptyDesign} from '../src/space-engineering.ts'
import {movePart} from '../src/space-edit.ts'
import {comparisonKind, recordTick, replayAttempt, startAttempt} from '../src/space-experiments.ts'
import {DT, launch, step, telemetry, forecast} from '../src/space-physics.ts'

const build = (...kinds) => kinds.reduce((d,kind) => addPart(d,kind),emptyDesign())
const vehicle = (...kinds) => analyze(build(...kinds)).vehicle
const basic = vehicle('command','tank','engine')
const near = (value,expected,tolerance) => assert.ok(Math.abs(value-expected)<tolerance, value+' ≉ '+expected)
const norm = ({x,y,z}) => Math.hypot(x,y,z)
const noThrust = {throttle:0,stabilize:true}
const full = {throttle:1,stabilize:true}
function run(v, s, seconds, controls) {
  for (let i=0; i<Math.round(seconds/DT); i++) s=step(v,s,controls)
  return s
}

test('support vs lift, weak ignition consumes mass but cannot burrow through the pad', () => {
  const heavy = vehicle('command','tank','tank','engine')
  const s = run(heavy,launch(heavy),1,full)
  assert.equal(s.status,'pad')
  assert.equal(telemetry(heavy,s).altitude,0)
  assert.equal(telemetry(heavy,s).acceleration,0)
  assert.equal(s.burned,45)
  const lighter = run(basic,launch(basic),1,full)
  assert.equal(lighter.status,'flight')
  near(telemetry(basic,lighter).altitude,4.15,.1)
  assert.equal(telemetry(basic,lighter).mass,14305)
  assert.equal(lighter.energy,3599900)
  assert.throws(()=>step(basic,lighter,{throttle:NaN}),RangeError)
})

test('same surface commands reproduce orbit and cutoff without snapping to a trajectory', () => {
  // Public controls on a craft built with the editor operations, no assigned trajectory.
  const launchTrial = v => {
    let s = run(v,launch(v),120,full)
    s = run(v,s,9.5,{...full,pitch:1})
    return run(v,s,143.5,full)
  }
  const s = launchTrial(basic)
  assert.deepEqual(launchTrial(basic),s)
  assert.equal(s.tick,5460)
  assert.equal(s.fuel,515)
  assert.ok(telemetry(basic,s).orbit)
  const after = run(basic,s,9000,noThrust)
  assert.equal(after.fuel,s.fuel)
  assert.equal(after.load,0)
  assert.ok(telemetry(basic,after).orbit)
  assert.ok(after.position.x!==s.position.x && norm(after.velocity)>6000)
  const path = forecast(basic,s,9000,300)
  assert.equal(path.length,301)
  assert.equal(path[0],s.position)
  const heavy = vehicle('command','tank','tank','engine')
  assert.equal(telemetry(heavy,launchTrial(heavy)).orbit,false)
  const straight = run(basic,launch(basic),273,full)
  assert.ok(telemetry(basic,straight).altitude>120000)
  assert.equal(telemetry(basic,straight).orbit,false)
})

test('exhaustion accounts for a fraction of a tick and does not stop flight', () => {
  const d = build('command','tank','engine')
  d.parts[1].fill = 3/12800
  const v = analyze(d).vehicle
  const end = run(v,launch(v),.1,full)
  assert.equal(end.fuel,0)
  assert.equal(end.flow,15)
  assert.equal(end.burned,3)
  const next = step(v,end,full)
  assert.equal(next.flow,0)
  assert.equal(next.thrust,0)
  assert.ok(next.position.y>end.position.y)
  const fallen = run(v,next,10,noThrust)
  assert.equal(fallen.reason,'impact')
  assert.ok(fallen.impactSpeed>2)
  assert.equal(step(v,fallen,full),fallen)
})

test('staging discards unused fuel separately from burn; no refilling or charge reset', () => {
  const v = vehicle('command','tank','engine','separator','tank','engine')
  const s = run(v,launch(v),5,full)
  const upper = step(v,s,{throttle:0,stage:true})
  assert.equal(upper.stage,1)
  assert.equal(upper.burned,s.burned)
  assert.equal(upper.fuel,12800)
  assert.equal(telemetry(v,upper).mass,14350)
  assert.equal(telemetry(v,s).mass-telemetry(v,upper).mass,v.stages[0].dryMass+s.fuel)
  assert.ok(upper.energy<s.energy)
  assert.equal(step(v,upper,{throttle:0,stage:true}).stage,1)
})

test('free attitude and velocity are independent; a displaced load creates a moment', () => {
  const s = run(basic,launch(basic),200,full)
  const spin = run(basic,s,1,{throttle:0,pitch:.5,yaw:-.5,roll:.1})
  const coast = run(basic,spin,2,{throttle:0})
  const damped = run(basic,spin,2,noThrust)
  assert.deepEqual(coast.velocity,damped.velocity)
  assert.deepEqual(coast.angular,spin.angular)
  assert.ok(norm(damped.angular)<norm(spin.angular)/100)
  assert.notDeepEqual(coast.nose,damped.nose)
  near(norm(coast.nose),1,1e-12)
  near(norm(coast.right),1,1e-12)
  near(coast.nose.x*coast.right.x+coast.nose.y*coast.right.y+coast.nose.z*coast.right.z,0,1e-12)
  const off = vehicle('command','tank','engine','payload')
  const tilted = run(off,launch(off),1,{throttle:1})
  assert.ok(Math.abs(tilted.nose.x)>.05)
})

// Analytical initial-value problems for the pure integrator, NOT an application
// shortcut. Reference: JPL DE440 constants + MIT 16.07 L16 Kepler solutions.
// The full solver still includes the lunar tide; compare within stated bounds.
test('400 km circle: return after one 5544.85514 s period, with small energy and momentum drift', () => {
  const s = {...launch(basic),status:'flight',position:{x:0,y:6771000,z:0},velocity:{x:7672.598588,y:0,z:0}}
  const before = telemetry(basic,s)
  const trial = run(basic,s,5544.85514,noThrust)
  const after = telemetry(basic,trial)
  near(trial.position.x,0,100)
  near(trial.position.y,6771000,10)
  near(after.orbitalEnergy/before.orbitalEnergy,1,1e-8)
  near(after.horizontalSpeed*norm(trial.position)/(before.horizontalSpeed*norm(s.position)),1,1e-8)
  near(after.periapsis,400000,10)
  assert.equal(after.orbit,true)
  const escape = telemetry(basic,{...s,velocity:{x:12000,y:0,z:0}})
  assert.equal(escape.bound,false)
  assert.equal(escape.orbit,false)
  assert.equal(escape.apoapsis,-1)
})

test('eccentric case: from 7000 km to 14000 km radius in half a Kepler period', () => {
  const s = {...launch(basic),status:'flight',position:{x:7000000,y:0,z:0},velocity:{x:0,y:8713.431727943003,z:0}}
  const a = run(basic,s,5353.834437132344,noThrust)
  near(a.position.x,-14000000,50)
  near(a.position.y,0,150)
  near(a.velocity.y,-4356.715863971502,.05)
  near(a.velocity.x,0,.1)
})

test('dynamic pressure, drag and heat respond to air, canopy and shield; no propellant restored', () => {
  const descent = (v,speed,chute=false) => {
    const s = {...launch(v),status:'flight',position:{x:0,y:6372000,z:0},velocity:{x:0,y:-speed,z:0}}
    return step(v,s,{throttle:0,parachute:chute})
  }
  const shield = vehicle('command','shield','tank','engine')
  const chute = vehicle('command','parachute','tank','engine')
  const a = descent(basic,1000), b = descent(shield,1000)
  assert.ok(a.temperature>b.temperature)
  assert.ok(telemetry(basic,a).pressure>0)
  assert.equal(descent(chute,400,true).reason,'load')
  assert.ok(descent(chute,20,true).velocity.y>descent(chute,20).velocity.y)
  assert.equal(descent(chute,20,true).fuel,12800)
})

test('a short user-built flight touches down using only controls, never a landing state override', () => {
  const d = build('command','parachute','shield','tank','engine')
  d.parts[3].fill = .005
  const v = analyze(d).vehicle
  let s = launch(v)
  while (s.tick<5000 && s.status!=='landed' && s.status!=='crashed') {
    const open = !s.parachute && telemetry(v,s).verticalSpeed<0
    s = step(v,s,{...full,parachute:open})
  }
  assert.equal(s.status,'landed')
  assert.ok(s.impactSpeed>0 && s.impactSpeed<11)
  assert.equal(s.burned,64)
  assert.equal(s.inflation,1)
  assert.equal(step(v,s,full),s)
})

test('entry initial-value problem: dissipated energy heats the hull; protected craft descends under canopy', () => {
  function descent(shield) {
    const d = build('command','parachute',...(shield?['shield']:[]),'tank','engine')
    d.parts.find(p=>p.kind==='tank').fill=.005
    const v = analyze(d).vehicle
    let s = {...launch(v),status:'flight',position:{x:0,y:6491000,z:0},velocity:{x:7700,y:-150,z:0}}
    while (s.status==='flight' && s.tick<24000) {
      const t = telemetry(v,s)
      s = step(v,s,{throttle:0,parachute:t.canDeploy&&t.speed<260})
    }
    return s
  }
  assert.equal(descent(false).reason,'heat')
  assert.equal(descent(true).status,'landed')
})

// Local lunar reference experiments are isolated initial-value problems,
// not a flight record, automatic insertion, or an end-to-end mission claim.
const lander = build('command','dock','tank','engine','separator','lander','tank','engine')
const lunar = analyze(addPart(addPart(lander,'science',1,5,0),'legs',-1,5,0)).vehicle
const moonSpeed = 1024.546847401724 // Circular Earth–Moon relative speed for this epoch.
const lunarCircle = () => ({...launch(lunar),status:'flight',body:'moon',
  position:{x:0,y:386237400,z:0}, velocity:{x:moonSpeed+1633.504134,y:0,z:0}})

test('lunar orbital elements use moving-body velocity, not a geocentric speed', () => {
  const s = lunarCircle()
  const t = telemetry(lunar,s)
  near(t.speed,1633.504134,1e-6)
  near(t.periapsis,100000,.1)
  assert.ok(t.orbit && t.canSeparate)
  const next = run(lunar,s,7067.45973,noThrust)
  const after = telemetry(lunar,next)
  near(after.altitude,100000,10)
  near(after.speed,t.speed,.1)
  near(after.verticalSpeed,0,.05)
  near(after.pitch,0,.02)
  assert.ok(after.orbit)
})

test('separation, free companion coast, failed and successful rendezvous conserve the resource ledger', () => {
  const s = lunarCircle()
  assert.equal(step(lunar,launch(lunar),{throttle:0,separate:true}).orbiter,null)
  const lower = step(lunar,s,{throttle:0,separate:true})
  const apart = run(lunar,lower,20,noThrust)
  assert.ok(apart.orbiter && apart.orbiter.energy<lower.orbiter.energy)
  near(telemetry(lunar,apart).range,5,.05)
  assert.equal(telemetry(lunar,apart).canDock,false) // receding
  assert.equal(step(lunar,apart,{throttle:0,dock:true}).docked,false)
  const tooFar = run(lunar,apart,100,noThrust)
  assert.ok(telemetry(lunar,tooFar).range>20)
  assert.equal(step(lunar,tooFar,{throttle:0,dock:true}).docked,false)
  const closing = step(lunar,apart,{throttle:.5})
  assert.ok(telemetry(lunar,closing).canDock)
  const joined = step(lunar,closing,{throttle:0,dock:true})
  assert.ok(joined.docked && !joined.orbiter)
  const actual = telemetry(lunar,joined)
  near(actual.fuel+joined.burned,telemetry(lunar,s).fuel,1e-8)
  near(actual.mass+joined.burned,telemetry(lunar,s).mass,1e-8)
  assert.ok(joined.energy<s.energy)
})

test('Moon contact: relative speed matters, sampling requires a powered instrument, and lift-off consumes fuel', () => {
  const approach = {...lunarCircle(),position:{x:0,y:386137401,z:0},velocity:{x:moonSpeed,y:-1,z:0}}
  const bad = run(lunar,{...approach,velocity:{x:moonSpeed+20,y:-1,z:0}},1,noThrust)
  assert.equal(bad.reason,'impact')
  const surface = run(lunar,approach,2,noThrust)
  assert.equal(surface.status,'landed')
  assert.equal(surface.samples,0)
  assert.ok(surface.impactSpeed>0 && telemetry(lunar,surface).canResearch)
  const observed = run(lunar,surface,10,{throttle:0,science:true})
  assert.equal(observed.samples,10)
  assert.ok(observed.consumption>surface.consumption)
  assert.equal(telemetry(lunar,observed).speed,0)
  const lift = run(lunar,observed,1,full)
  assert.equal(lift.status,'flight')
  assert.ok(telemetry(lunar,lift).altitude>0 && lift.fuel<observed.fuel)
})

test('uninterrupted pad → orbit → retrograde burn → atmosphere → Earth landing, from controls only', () => {
  const v = vehicle('command','parachute','shield','tank','engine')
  let s = run(v,launch(v),130,full)
  s = run(v,s,9.7,{...full,pitch:1})
  s = run(v,s,135.3,full)
  const orbit = telemetry(v,s)
  assert.ok(orbit.orbit && orbit.periapsis>200000)
  s = run(v,s,18,{...noThrust,pitch:1})
  s = run(v,s,2,noThrust)
  s = run(v,s,2,full)
  assert.ok(telemetry(v,s).periapsis<0)
  const reserve = s.fuel
  while (s.status==='flight' && s.time<3000) {
    const t = telemetry(v,s)
    s = step(v,s,{...noThrust,parachute:t.canDeploy && t.speed<260})
  }
  assert.equal(s.status,'landed')
  assert.ok(s.parachute && s.impactSpeed>0 && s.impactSpeed<11)
  assert.equal(s.fuel,reserve)
  assert.equal(s.fuel+s.burned,12800)
})

test('a powerless craft coasts; eclipse and panel switch block recharge independently', () => {
  const v = vehicle('command','tank','engine','solar')
  const start = {...launch(v),status:'flight',position:{x:6771000,y:0,z:0},
    velocity:{x:0,y:-7672.598588,z:0},energy:0}
  const shadow = {...start,position:{x:0,y:-6771000,z:0}}
  // At epoch zero the Moon also eclipses the +Y axis in this model.
  const lunarShadow = {...start,position:{x:0,y:6771000,z:0}}
  const coast = step(v,start,{...full,solar:false})
  assert.equal(coast.burned,0)
  assert.equal(coast.energy,0)
  assert.ok(coast.position.y<0)
  assert.equal(step(v,shadow,full).generation,0)
  assert.equal(step(v,lunarShadow,full).generation,0)
  const sunlight = step(v,start,full)
  assert.ok(sunlight.energy>0 && sunlight.burned>0)
  near(sunlight.energy,(sunlight.generation-sunlight.consumption)*DT,1e-8)
})

test('moving one payload with unchanged mass and recorded commands moves the nose and the trajectory', () => {
  const right = addPart(build('command','tank','engine'),'payload',1,1,0)
  const cargo = right.parts.find(p=>p.kind==='payload')
  const left = movePart(right,cargo,{x:-1,y:1,z:0})
  const front = movePart(right,cargo,{x:0,y:1,z:1})
  const high = movePart(right,cargo,{x:1,y:0,z:0})
  const first = analyze(right)
  const trace = startAttempt(right)
  const input = {throttle:1,stabilize:false} // no steering in any trial
  let original = launch(first.vehicle)
  for (let tick=0;tick<40;tick++) {
    original = step(first.vehicle,original,input)
    recordTick(trace,input,original)
  }
  const runMoved = design => {
    const craft = analyze(design)
    assert.ok(craft.canLaunch)
    for (const key of ['mass','fuel','thrust','area','power','deltaV']) assert.equal(craft[key],first[key])
    const {attempt,flight} = replayAttempt(trace,design)
    assert.equal(comparisonKind(attempt,trace),'controlled')
    assert.deepEqual(attempt.commands,trace.commands)
    assert.equal(flight.status,'flight')
    assert.equal(flight.burned,original.burned)
    return flight
  }
  const mirrored = runMoved(left), yawed = runMoved(front), raised = runMoved(high)
  assert.ok(first.center.x>0 && original.nose.x>.1 && original.velocity.x>0)
  near(analyze(left).center.x,-first.center.x,1e-12)
  near(mirrored.angular.z,-original.angular.z,1e-12)
  near(mirrored.velocity.x,-original.velocity.x,1e-8)
  near(mirrored.position.x,-original.position.x,1e-8)
  near(yawed.nose.z,original.nose.x,1e-12)
  near(yawed.position.z,original.position.x,1e-8)
  // Same thrust arm and same total mass. Moving the payload along the stack
  // changes transverse inertia only; the same moment now turns it more slowly.
  const top = analyze(high)
  near(top.stages[0].lateralOffset,first.stages[0].lateralOffset,1e-12)
  assert.ok(top.inertia>first.inertia)
  assert.ok(Math.abs(raised.angular.z)<Math.abs(original.angular.z))
  assert.ok(raised.position.x<original.position.x)
})
