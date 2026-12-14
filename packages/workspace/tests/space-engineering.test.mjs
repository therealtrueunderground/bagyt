import test from 'node:test'
import assert from 'node:assert/strict'
import {calculate,convert,decimal,units} from '../src/lab-math.ts'
import {DT, EARTH_GRAVITY, G0, launch, step, telemetry} from '../src/space-physics.ts'
import {
  PART_LIMIT, KINDS, PARTS, activeDesignAtStage, addPart, analyze, emptyDesign, fuelBudget, isDesign,
  positions, removeParts, socketPosition, sockets,
} from '../src/space-engineering.ts'

const build=(...kinds)=>kinds.reduce((d,k)=>addPart(d,k),emptyDesign())
const base=()=>build('command','tank','engine')
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t, a+' ≠ '+b)
const change=(d,id,patch)=>({parts:d.parts.map(p=>p.id===id ? {...p,...patch}:p)})

test('a saveable draft need not be flyable; unknown and detached structures are rejected',()=>{
  assert.ok(isDesign(emptyDesign()))
  assert.equal(analyze(emptyDesign()).canLaunch,false)
  const d=base()
  for (const invalid of [
    null, {...d,futureRevision:2}, {parts:[,d.parts[1]]}, {parts:[...d.parts,d.parts[0]]},
    change(d,'p1',{unknown:0}), change(d,'p1',{fill:.1}), change(d,'p1',{kind:'constructor'}),
    change(d,'p1',{x:1}), change(d,'p1',{id:'p2'}), change(d,'p2',{y:3}),
    change(d,'p2',{fill:NaN}), change(d,'p2',{fill:1.01}), change(d,'p2',{fill:-.01}),
    change(d,'p2',{rotation:360}), change(d,'p2',{rotation:-1}), change(d,'p2',{rotation:Infinity}),
    change(d,'p3',{payload:100}), change(d,'p3',{x:-1,z:1}),
  ]) assert.equal(isDesign(invalid),false)
  assert.ok(isDesign(structuredClone(d)))
  const full=build(...Array(PART_LIMIT).fill('body'))
  assert.equal(addPart(full,'battery'),full)
  assert.deepEqual(sockets(full,'command'),[])
  for (const k of KINDS) assert.ok(PARTS[k].ru && PARTS[k].kk && PARTS[k].dryMass>0)
})

test('insertion preserves side mounts, movement follows a surface, no floating children after removal',()=>{
  const d=base()
  assert.equal(addPart(d,'tank',1,0,0),d) // height exceeds available mounting surface
  assert.equal(addPart(d,'solar',0,1,0),d)
  const a=addPart(d,'solar',1,1,0)
  const panel=positions(a).find(p=>p.kind==='solar')
  const slot=socketPosition(d,'solar',{x:1,y:1,z:0})
  near(slot.x,panel.x); near(slot.y,panel.y); near(slot.z,panel.z)
  near(slot.y,3.6); near(slot.x,1.62)
  near(socketPosition(d,'adapter',{x:0,y:2,z:0}).y,1.2)
  assert.equal(addPart(a,'battery',1,1,0),a)
  const b=addPart(a,'body',0,1,0)
  assert.equal(b.parts.find(p=>p.kind==='solar').y,2)
  assert.ok(isDesign(b))
  assert.deepEqual(removeParts(b,['p5']),a)
  assert.deepEqual(removeParts(a,['p2']).parts.map(p=>p.kind),['command','engine'])
  assert.equal(removeParts(a,['missing']),a)
  assert.equal(d.parts.length,3)
})

test('fixed classroom mass ledger, vertical pad margin and fuel tradeoff',()=>{
  const d=base(), a=analyze(d)
  assert.ok(a.canLaunch)
  assert.equal(a.mass,14_350); assert.equal(a.dryMass,1550); assert.equal(a.fuel,12_800)
  assert.equal(a.thrust,260_000); assert.equal(a.flow,45); assert.equal(a.battery,3_600_000)
  near(a.burnTime,284.4444444444)
  near(a.twr,1.845,.002); near(a.acceleration,8.30,.01)
  near(a.height,8); near(a.width,2); near(a.volume,8*Math.PI); near(a.area,Math.PI)
  near(a.center.y,(800*7+13200*3.6+350*.6)/14350)
  near(a.rollInertia,7175)
  const twin=addPart(d,'tank',0,2,0)
  const m=analyze(twin), less=analyze(change(twin,'p4',{fill:.5}))
  assert.equal(m.mass,27_550)
  assert.ok(m.deltaV>a.deltaV && m.twr<1 && m.acceleration<0 && m.canLaunch)
  assert.ok(less.twr>1 && less.deltaV<m.deltaV)
  const empty=analyze(change(d,'p2',{fill:0}))
  assert.equal(empty.deltaV,0); assert.equal(empty.thrust,0); assert.equal(empty.burnTime,0)
  assert.equal(empty.flow,0); assert.equal(empty.twr,0)
})

test('reported starting thrust and power match the integrator, including partial last ticks and optional science',()=>{
  const baseWithScience=addPart(base(),'science',1,1,0)
  for(const kg of [0,.01,1,45*DT,12_800]){
    const a=analyze(change(baseWithScience,'p2',{fill:kg/12_800}))
    const {vehicle,stages:[s]}=a
    const initial=launch(vehicle)
    const fired=step(vehicle,initial,{throttle:1})
    near(a.mass,telemetry(vehicle,initial).mass)
    near(a.weight,a.mass*EARTH_GRAVITY)
    near(a.weight/a.mass/G0,initial.load)
    near(s.thrust,260_000); near(s.flow,45)
    near(a.flow,Math.min(kg/DT,45)); near(a.flow,s.initialFlow)
    near(a.thrust,s.initialThrust); near(a.thrust/a.weight,a.twr)
    near(fired.flow,a.flow); near(fired.thrust,a.thrust)
    near(fired.burned+fired.fuel,kg); near(fired.burned,a.flow*DT)
    near(a.defaultPower,100); near(fired.consumption,a.defaultPower)
    near(a.power,175); near(step(vehicle,initial,{throttle:1,science:true}).consumption,a.power)
  }
})

test('staging with unused propellant: dry and unburnt mass are discarded, not consumed by the engines',()=>{
  const d=build('command','tank','engine','separator','tank','engine')
  const a=analyze(change(change(d,'p2',{fill:.5}),'p5',{fill:.125}))
  const [lower,upper]=a.stages
  const {vehicle}=a
  let s=launch(vehicle)
  s=step(vehicle,s,{throttle:.5})
  near(telemetry(vehicle,s).fuel,upper.fuel+s.fuel)
  const discarded=s.fuel+lower.dryMass
  s=step(vehicle,s,{stage:true,throttle:0})
  near(telemetry(vehicle,s).mass,upper.mass)
  near(telemetry(vehicle,s).mass+discarded+s.burned,a.mass)
  near(telemetry(vehicle,s).fuel,upper.fuel)
  near(telemetry(vehicle,s).fuel+(discarded-lower.dryMass)+s.burned,a.fuel)
  assert.equal(fuelBudget(upper,upper.deltaV).left,0)
})

test('opposite equal side loads recenter thrust, not inertia; added cargo is counted once',()=>{
  const d=base()
  const a=addPart(d,'payload',0,1,-1)
  const b=addPart(a,'payload',0,1,1)
  const original=analyze(d), side=analyze(a), pair=analyze(b)
  assert.equal(side.mass-original.mass,524)
  assert.equal(pair.payload,1000)
  assert.equal(pair.dryMass-original.dryMass,1048)
  assert.ok(side.stages[0].yawOffset<0)
  near(pair.stages[0].yawOffset,0)
  assert.ok(pair.rollInertia>side.rollInertia && pair.area>side.area && pair.deltaV<side.deltaV)
  assert.ok(isDesign(change(a,'p4',{payload:0})))
  assert.ok(!isDesign(change(a,'p4',{payload:5_001})))
})

test('parallel columns project once and staging drops only the lower module group',()=>{
  const d=build('command','tank','engine','separator','tank','engine')
  const a=analyze(d)
  assert.ok(a.canLaunch)
  assert.deepEqual(a.stages.map(s=>s.partIds),[['p4','p5','p6'],['p1','p2','p3']])
  assert.equal(a.stages[0].mass,a.mass)
  assert.equal(a.stages[1].mass,14_350)
  assert.equal(a.stages[0].dryMass,805)
  assert.equal(a.stages[0].battery,0)
  assert.equal(a.stages[1].battery,3_600_000)
  assert.equal(a.thrust,260_000)
  near(a.stages[1].deltaV,analyze(base()).deltaV)
  assert.deepEqual(activeDesignAtStage(d,1),base())
  assert.equal(activeDesignAtStage(d,0),d)
  const side=addPart(addPart(d,'tank',1,4,0),'engine',1,5,0)
  const paired=analyze(side)
  near(paired.stages[0].area,2*Math.PI)
  near(paired.stages[1].area,Math.PI)
  assert.equal(paired.thrust,520_000)
  assert.equal(paired.stages[0].fuel,25_600)
  assert.equal(paired.flow,90)
  assert.equal(analyze(build('command','separator','engine')).canLaunch,false)
})

test('an integrated impulse sum agrees with ideal Δv; spending half the initial mass doubles the ratio',()=>{
  const {stages:[s]}=analyze(base())
  let sum=0
  for (let i=0;i<12800;i++) sum+=260000/45/(14350-i-.5)
  near(s.deltaV,sum,.001)
  const budget=fuelBudget(s,Math.LN2*260000/45)
  near(budget.minimum,1550); near(budget.used,7175); near(budget.left,5625)
  assert.equal(budget.shortfall,0)
  const impossible=fuelBudget(s,s.deltaV+500)
  near(impossible.left,0); near(impossible.shortfall,500)
  assert.equal(fuelBudget(s,NaN),null)
  assert.equal(fuelBudget(s,-1),null)
  assert.equal(fuelBudget(analyze(build('command')).stages[0],1000),null)
})

test('a detached lander has only its own mass and independently rebased mount geometry',()=>{
  const top=build('command','dock','tank','engine','separator','lander','tank','engine')
  const full=addPart(top,'science',1,5,0)
  const lander=activeDesignAtStage(full,0,true)
  assert.equal(isDesign(lander),true)
  assert.deepEqual(lander.parts.map(p=>p.kind),['separator','lander','tank','engine','science'])
  const {stages:[s,second]}=analyze(full)
  const separate=analyze(lander)
  assert.ok(s.lander && second.docking)
  assert.equal(s.sciencePower,75)
  assert.equal(s.power-s.sciencePower,35)
  assert.equal(second.sciencePower,0)
  near(s.detached.inertia,separate.inertia)
  near(s.detached.lateralOffset,separate.center.x)
  assert.ok(s.detached.inertia<s.inertia && s.detached.lateralOffset>s.lateralOffset)
  assert.deepEqual(activeDesignAtStage(full,1),build('command','dock','tank','engine'))
})

test('calculator: order, signs, fractional input, live scalar variables and invalid expressions',()=>{
  near(calculate('F/m−g',{F:100,m:10,g:9.82}),.18)
  near(calculate('exp(ln(3)) + log(100) + sin(π/2)'),6)
  near(calculate('2^3^2'),512); near(calculate('-2^2 + 2^-2'),-3.75)
  near(calculate('sqrt(9) × 50% ÷ 2 + .1 + 0,2'),1.05)
  near(calculate('1,2e3'),1200)
  near(decimal('−1,2e-3'),-.0012)
  for (const invalid of ['', '1e999','sin()', 'sqrt(-1)', '(1+2','3 5', '1/0', 'tan(pi/2)',
    'log(0)', 'm=4', '2m', 'sin.constructor(1)', '1+2)', '1/0*0', '0^0', 'toString', '(1)'.repeat(100)])
    assert.equal(calculate(invalid,{m:3}),null)
  for (const invalid of ['','0x30','9,22,1',' 1-2 ']) assert.ok(Number.isNaN(decimal(invalid)))
})

test('affine SI conversions reject cross-dimensional requests and nonphysical temperatures',()=>{
  near(convert(100,'км/ч','м/с'),27.77777778)
  near(convert(0,'°C','K'),273.15)
  near(convert(0,'K','°C'),-273.15)
  near(convert(1,'кВт·ч','МДж'),3.6)
  near(convert(1,'рад','°'),57.295779513)
  assert.equal(convert(-300,'°C','K'),null)
  assert.equal(convert(12,'м/с','кг'),null)
  assert.equal(convert(Infinity,'м','км'),null)
  for (const row of units) for (const a of row) for (const b of row)
    near(convert(convert(1,a.label,b.label),b.label,a.label),1)
})

test('bounded classroom stress case: 48 parts and 11 separations',t=>{
  const parts=['command','body','tank','engine']
  for (let i=0;i<11;i++) parts.push('separator','tank','tank','engine')
  const d=build(...parts)
  assert.equal(d.parts.length,PART_LIMIT)
  const times=[]
  for(let i=0;i<220;i++){
    const begin=performance.now()
    const a=analyze(d)
    const elapsed=performance.now()-begin
    assert.equal(a.stages.length,12)
    assert.ok(Number.isFinite(a.deltaV))
    if(i>=20) times.push(elapsed)
  }
  times.sort((a,b)=>a-b)
  t.diagnostic('analyze() only, n=200 after 20 warm-up: median '+times[99].toFixed(3)+' ms; p95 '+times[189].toFixed(3)+' ms')
})
