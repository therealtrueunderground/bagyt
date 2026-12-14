import test from 'node:test'
import assert from 'node:assert/strict'
import {addPart,analyze,emptyDesign} from '../src/space-engineering.ts'
import {DT, G0, launch, step} from '../src/space-physics.ts'
import {defaultMissionGoal,isMissionGoal,missionRequirements} from '../src/space-mission.ts'

const near=(actual,expected,tolerance=1e-6)=>assert.ok(Math.abs(actual-expected)<tolerance,actual+' ≠ '+expected)
const build=(...kinds)=>kinds.reduce((d,k)=>addPart(d,k),emptyDesign())
const basic=build('command','tank','engine')
const changeFill=(d,fraction)=>({parts:d.parts.map(p=>p.kind==='tank'?{...p,fill:fraction}:p)})
const requirements=(design,options={})=>missionRequirements(design,{...defaultMissionGoal,...options})

test('a goal is a bounded, versioned input, independent of any vehicle or pilot forecast',()=>{
  assert.ok(isMissionGoal(defaultMissionGoal))
  assert.ok(isMissionGoal({...defaultMissionGoal,kind:'orbit',altitude:150000,reserve:300,maxLoad:16}))
  for(const bad of [{name:'x'.repeat(81)},{name:'a\n'},{name:'\udaff'},{altitude:0},{altitude:Infinity},
    {altitude:2_000_001},{reserve:NaN},{reserve:-1},{maxLoad:0},{maxLoad:101},{maxLoad:undefined},
    {kind:'orbit',altitude:120000},{kind:'moon'},{forecast:100}]) {
    const goal={...defaultMissionGoal,...bad}
    assert.equal(isMissionGoal(goal),false)
    assert.throws(()=>missionRequirements(basic,goal),RangeError)
  }
  const before=requirements(emptyDesign())
  assert.equal(before.canLaunch,false)
  assert.equal(before.minimumFuel,null)
  assert.equal(before.idealBurn,null)
  assert.ok(before.deltaV>0)
})

test('energy floors at 200 and 400 km: neither altitude nor circular speed equals orbital Δv',()=>{
  const h=requirements(basic,{altitude:200000})
  const orbit=requirements(basic,{kind:'orbit',altitude:200000})
  const higher=requirements(basic,{kind:'orbit',altitude:400000})
  near(h.deltaV,1951.548478,.00001)
  near(orbit.deltaV,8029.264325,.00001)
  near(orbit.circularSpeed,7788.487923,.00001)
  near(higher.deltaV,8140.077435,.00001)
  near(higher.circularSpeed,7672.598588,.00001)
  assert.ok(h.minimumFuel<orbit.minimumFuel && orbit.minimumFuel<higher.minimumFuel)
  assert.ok(orbit.circularSpeed>higher.circularSpeed)
  near(requirements(basic,{altitude:1}).deltaV,Math.sqrt(2*9.82),.001)
})

test('stage energy target reached by halving initial mass; carrying a reserve changes minimum, not current burn',()=>{
  // Reference altitude at which ideal speed is c ln(2). Current 14,350 kg
  // vehicle must end at 7,175 kg. A refilled craft can instead start with
  // 1,550 kg fuel if fully spent, or 1,750 kg if retaining 100 kg.
  const v=260000/45*Math.LN2
  const altitude=1/(1/6371000-v*v/(2*3.98600435507e14))-6371000
  const zero=requirements(basic,{altitude}), keep=requirements(basic,{altitude,reserve:100})
  near(keep.idealBurn,7175); near(keep.remaining,5625)
  near(zero.minimumFuel,1550); near(keep.minimumFuel,1750)
  near(zero.idealBurn,keep.idealBurn)
  const under=requirements(changeFill(basic,.05),{altitude,reserve:100})
  assert.ok(under.shortfall>0 && under.idealBurn===null && under.remaining===null)
  near(under.minimumFuel,1750)
  assert.equal(requirements(basic,{altitude,reserve:12800}).minimumFuel,null)
})

test('reserve-aware equal-fill inverse predicts the load crossing for two stages without changing their order',()=>{
  const craft=build('command','tank','engine','separator','tank','engine')
  const saved=structuredClone(craft)
  const goal={kind:'orbit',altitude:200000,reserve:1800}
  const estimate=requirements(craft,goal)
  assert.ok(estimate.minimumFuel>0 && estimate.minimumFuel<estimate.capacity)
  const required=estimate.minimumFuel/estimate.capacity
  const below=requirements(changeFill(craft,required-.0001),goal)
  const at=requirements(changeFill(craft,required),goal)
  assert.ok(below.shortfall>0)
  near(at.shortfall,0); near(at.remaining,1800,.0001)
  near(at.idealBurn+at.remaining,estimate.minimumFuel)
  const actual=analyze(craft)
  near(requirements(craft).available,actual.deltaV)
  assert.deepEqual(craft,saved)
})

test('a passive empty tank is carried but cannot feed another stage or inflate the usable reserve',()=>{
  const craft=build('command','tank','separator','tank','engine')
  const inService={parts:craft.parts.map(p=>p.id==='p2'?{...p,fill:0}:p)}
  assert.equal(analyze(craft).canLaunch,false)
  const a=analyze(inService)
  assert.equal(a.canLaunch,true)
  const goal={altitude:250,reserve:200}
  const p=requirements(inService,goal)
  assert.equal(p.capacity,25_600); assert.equal(p.usableCapacity,12_800)
  assert.equal(p.spendable,12_600)
  near(p.minimumFuel,(a.dryMass+200)*Math.exp(p.deltaV*45/260_000)-a.dryMass)
  const candidate={parts:inService.parts.map(t=>t.id==='p4'?{...t,fill:p.minimumFuel/12_800}:t)}
  assert.equal(analyze(candidate).canLaunch,true)
  near(requirements(candidate,goal).remaining,200)
  assert.equal(requirements(inService,{...goal,reserve:13_000}).minimumFuel,null)
})

test('ideal burn ledger follows stage mass, excludes dropped hardware, and retires its load limit',()=>{
  const craft=addPart(build('command','tank','engine','separator','tank','engine'),'science',1,4,0)
  const a=analyze(craft)
  const p=requirements(craft,{kind:'orbit',altitude:200_000,maxLoad:3})
  const [first,last]=p.burns
  near(first.used,12_800); near(first.endMass,a.mass-12_800)
  near(first.endMass-a.stages[0].dryMass,a.stages[1].mass)
  near(first.limit,90/G0); near(last.limit,200/G0)
  near(last.endMass,a.stages[1].mass-last.used)
  near(last.endLoad,260_000/last.endMass/G0)
  near(first.used+last.used,p.idealBurn)
  near(last.endMass-a.stages[1].dryMass,p.remaining)
  assert.equal(first.overLimit,false); assert.equal(last.overLimit,true)
  const empty={parts:craft.parts.map(t=>t.id==='p5'?{...t,fill:0}:t)}
  const noFirst=requirements(empty,{altitude:1})
  assert.equal(noFirst.padSeconds,null)
  assert.deepEqual(noFirst.burns.map(b=>b.stage),[2])
})

test('the ideal impulse can fit the reserve while full-power pad losses alone exhaust it',()=>{
  const d=build('command','tank','tank','engine')
  const p=requirements(d,{altitude:40,reserve:25_000,maxLoad:1.00135})
  const {vehicle}=analyze(d)
  let s=launch(vehicle)
  assert.equal(p.shortfall,0)
  assert.ok(p.remaining>25_000)
  near(p.padLoad,s.load)
  assert.ok(p.padLoad>p.effectiveLimit)
  near(p.padFuel,p.padSeconds*45)
  assert.ok(p.padFuel>p.spendable)
  for(let i=0;i<600 && s.status==='pad';i++) s=step(vehicle,s,{throttle:1})
  assert.equal(s.status,'flight')
  near(s.time,p.padSeconds,2*DT)
  near(s.burned,p.padFuel,2*DT*45)
  assert.ok(s.fuel<25_000)
  const tiny=changeFill(basic,.01/12_800)
  assert.equal(requirements(tiny).padSeconds,null)
  const v=analyze(tiny).vehicle
  assert.equal(step(v,launch(v),{throttle:1}).status,'pad')
})

test('a larger fuel supply can delay takeoff; an optional load goal never upgrades physical limits',()=>{
  const twin=build('command','tank','tank','engine')
  const loaded=requirements(twin,{altitude:40,reserve:100,maxLoad:4})
  assert.ok(loaded.twr<1 && loaded.padSeconds>23 && loaded.padSeconds<25)
  assert.ok(loaded.massMargin<0)
  assert.equal(loaded.effectiveLimit,4)
  near(loaded.loadLimit,200/9.80665)
  const light=requirements(changeFill(twin,.75),{altitude:40,reserve:100,maxLoad:80})
  assert.ok(light.twr>1 && light.massMargin>0 && light.padSeconds===0)
  assert.ok(light.idealBurn<loaded.idealBurn)
  near(light.effectiveLimit,loaded.loadLimit)
  const instrumented=requirements(addPart(basic,'science'))
  assert.equal(instrumented.weakest,'science')
  near(instrumented.loadLimit,90/9.80665)
  assert.equal(requirements(changeFill(twin,0)).padSeconds,null)
})
