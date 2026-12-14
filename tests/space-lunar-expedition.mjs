// Opt in from repository root (Node with native TS support):
//   node --max-old-space-size=256 tests/space-lunar-expedition.mjs
// Optionally append --export-dir .cache/lunar-prefixes to create a NEW directory
// of importable V2 projects. No coordinates or flight snapshots are exported.
// One process; at most 11M fixed steps plus a JSON replay; 300 s total budget.
// This is a regression of a fictional, simplified educational model via its
// public inputs, not UI evidence, a real flight plan or a crew safety claim.
import assert from 'node:assert/strict'
import {mkdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {encodeProject, newToolProject} from '../packages/project-domain/src/index.ts'
import {addPart, analyze, emptyDesign} from '../packages/workspace/src/space-engineering.ts'
import {launch, step, telemetry, DT, ATMOSPHERE} from '../packages/workspace/src/space-physics.ts'
import {isAttempt, recordTick, replayAttemptAsync, startAttempt} from '../packages/workspace/src/space-experiments.ts'
import {emptySpaceProject, isSpaceProject, SPACE_LAB_KEY} from '../packages/workspace/src/space-project.ts'

const [flag,dir] = process.argv.slice(2)
assert.ok(!flag || (flag==='--export-dir' && dir && process.argv.length===4))
if (dir) mkdirSync(dir,{recursive:false})
const start = performance.now()
const budget = 300000

// Same parts and socket rules as the editor. Fuel fractions are set before
// launch in the two partially filled tanks of the return and landing modules.
let design = ['command','parachute','shield','separator','dock','tank','engine',
  'separator','lander','tank','engine','separator','tank','engine',
  'separator','tank','engine','separator','tank','body','engine']
  .reduce((d,kind)=>addPart(d,kind),emptyDesign())
design.parts[5].fill = .07
design.parts[9].fill = .18
for (const sign of [-1,1]) {
  for (const [kind,row] of [['solar',5],['legs',8],['science',9],['tank',15],['engine',16],
      ['tank',18],['engine',19],['engine',20]]) design=addPart(design,kind,sign,row,0)
  design=addPart(design,'tank',0,18,sign)
  design=addPart(design,'engine',0,20,sign)
}
const {vehicle,canLaunch}=analyze(design)

assert.ok(canLaunch && design.parts.length===41 && vehicle.stages.length===6)
const record = startAttempt(design)
let flight = launch(vehicle)
const read = ()=>telemetry(vehicle,flight)
assert.equal(flight.status,'pad')
assert.equal(read().altitude,0)

// Apply one pilot input at each fixed tick. No shortcuts for long coasts.
// through() takes absolute elapsed seconds; hold() takes duration in seconds.
function through(seconds,throttle=0,pitch=0,switches={}) {
  const end = Math.round(seconds/DT)
  assert.ok(end>flight.tick && end<=11000000)
  const input = {throttle,pitch,stabilize:true,...switches}
  while (flight.tick<end) {
    flight = step(vehicle,flight,input)
    recordTick(record,input,flight)
    if (flight.status==='crashed') assert.fail(flight.reason+' at '+flight.time)
    if (flight.tick%16384===0 && performance.now()-start>budget) throw new Error('Recording budget exhausted')
  }
}
function hold(duration,...args) { through(flight.time+duration,...args) }
function stage(throttle=0) {
  const index = flight.stage
  hold(DT,throttle,0,{stage:true})
  assert.equal(flight.stage,index+1)
}
function orbit(body) {
  const data = read()
  assert.equal(flight.body,body)
  assert.ok(data.orbit && data.bound && data.periapsis>(body==='earth'?ATMOSPHERE:0))
  console.log({body,seconds:flight.time,periapsis_m:data.periapsis,apoapsis_m:data.apoapsis,fuel_kg:data.fuel})
}
function checkpoint(name,title) {
  // Serialize now: the recorder extends its last command in place on each tick.
  const lab = {...emptySpaceProject(),design,current:record}
  const project = newToolProject(title,{'bagyt-work-kind-v1':'lunar',[SPACE_LAB_KEY]:lab})
  assert.equal(project.extensions['bagyt-work-kind-v1'],'lunar')
  assert.ok(isSpaceProject(project.extensions[SPACE_LAB_KEY]))
  if (dir) writeFileSync(join(dir,name+'.json'),encodeProject(project),{flag:'wx'})
}

through(157,1)
hold(8.7,1,1)
through(203.2,1)
stage(1)
through(487.7,1)
stage(1)
through(568,1)
orbit('earth')

// Encounter is not capture. Assert both sides of the lunar energy change.
through(3630)
hold(13.1,0,-1)
through(3655)
hold(153.5,1)
hold(DT,.46)
through(244690)
assert.equal(flight.body,'moon')
assert.ok(!read().bound && !read().orbit)
hold(10.15,0,-1)
hold(DT,0,-.625)
through(244750)
hold(31.2,1)
hold(DT,.5)
stage()
orbit('moon')
assert.ok(read().canSeparate)
checkpoint('capture','Лунная орбита: перед разделением')

// The orbiter continues to propagate separately, including its own charge.
hold(DT,0,0,{separate:true})
assert.ok(flight.orbiter && !flight.orbiter.lost)
hold(.4,1)
hold(2268.25)
hold(12.15,0,1)
hold(19.6)
hold(24.9,.8)
hold(DT,.32)
hold(9,0,1)
hold(22.4)
hold(1.55,.79)
hold(5)
assert.equal(flight.body,'moon')
assert.equal(flight.status,'landed')
assert.ok(flight.impactSpeed>0 && flight.impactSpeed<=6 && read().canResearch)
assert.equal(flight.samples,0)
checkpoint('surface','Лунная поверхность: перед исследованием')
const charge = flight.energy
hold(60,0,0,{science:true})
assert.equal(flight.samples,60)
assert.ok(flight.energy<charge && flight.energy>0)
console.log({moonTouchdown_m_s:flight.impactSpeed,research_s:flight.samples,orbiterRange_m:read().range})

// Wait for the orbiter, launch, and match motion before requesting capture.
hold(6649.3)
assert.ok(!read().canDock && flight.orbiter && !flight.orbiter.lost)
hold(6.6,.8)
hold(DT,.48)
assert.equal(flight.status,'flight')
hold(9,0,1)
hold(343.35)
hold(1.5,.49)
hold(24.1,.5)
hold(DT,.3)
orbit('moon')
const {range,rangeRate,relativeSpeed,canDock} = read()
assert.ok(canDock && range>0 && range<=20 && rangeRate<0 && relativeSpeed>0 && relativeSpeed<=2)
console.log({range_m:range,rangeRate_m_s:rangeRate,relativeSpeed_m_s:relativeSpeed})
checkpoint('rendezvous','Лунная орбита: перед стыковкой')
hold(DT,0,0,{dock:true})
assert.ok(flight.docked && !flight.orbiter)
stage()

// Leave lunar orbit. Keep the service module until the return correction.
hold(7.4,0,1)
hold(1388.6)
hold(10.8,.8)
assert.ok(flight.body==='moon' && !read().bound)
through(538000)
assert.equal(flight.body,'earth')
hold(15,0,-1)
hold(5)
hold(.55,.5)
assert.ok(read().verticalSpeed<0 && read().periapsis<ATMOSPHERE)
stage()
assert.ok(vehicle.stages[flight.stage].shield && vehicle.stages[flight.stage].parachute)
through(539678.1)
assert.ok(read().canDeploy && read().speed<225)
checkpoint('entry','Возвращение: перед раскрытием парашюта')
hold(DT,0,0,{parachute:true})
assert.ok(flight.parachute)
while (flight.status==='flight') hold(DT)
assert.equal(flight.body,'earth')
assert.equal(flight.status,'landed')
assert.ok(flight.impactSpeed>0 && flight.impactSpeed<=11 && flight.inflation===1)
assert.equal(flight.samples,60)
assert.equal(flight.reason,null)
console.log({earthTouchdown_m_s:flight.impactSpeed,seconds:flight.time,research_s:flight.samples})
checkpoint('return','Земля: экспедиция завершена')

const encoded = JSON.stringify(record)
const decoded = JSON.parse(encoded)
assert.ok(isAttempt(decoded))
const recorded = performance.now()
const remaining = Math.floor(budget-(recorded-start))
assert.ok(remaining>0)
const replay = await replayAttemptAsync(decoded,undefined,decoded.ticks,AbortSignal.timeout(remaining))
assert.deepEqual(replay.flight,flight)
assert.equal(replay.eventsClipped,false)
const milestones = replay.events.filter(e=>['launch','moon','separate','landed','research','dock','earth','parachute'].includes(e.kind))
  .map(e=>[e.kind,replay.samples[e.index].flight.time])
assert.deepEqual(milestones.map(([kind])=>kind),
  ['launch','moon','separate','landed','research','launch','dock','earth','parachute','landed'])
console.log({milestones,ticks:record.ticks,commands:record.commands.length,bytes:Buffer.byteLength(encoded),
  recording_ms:Math.round(recorded-start),replay_ms:Math.round(performance.now()-recorded),max_rss_KiB:process.resourceUsage().maxRSS})
