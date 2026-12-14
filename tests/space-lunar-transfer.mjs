// Opt in from the repository root:
//   node --max-old-space-size=256 tests/space-lunar-transfer.mjs
// One process, 5,184,000 fixed steps plus one replay, 180 s wall-time budget.
// Uses no browser, native build, storage or external services. This validates
// a fictional craft's orbit-to-orbit flight in the kernel, NOT the UI, a
// landing, a crewed mission, a return trip, or a real-world flight plan.
import assert from 'node:assert/strict'
import {addPart, analyze, emptyDesign} from '../packages/workspace/src/space-engineering.ts'
import {launch, step, telemetry, DT} from '../packages/workspace/src/space-physics.ts'
import {isAttempt, recordTick, replayAttemptAsync, startAttempt} from '../packages/workspace/src/space-experiments.ts'

const start = performance.now()
const budget = 180000
let design = ['command','tank','engine','separator','tank','engine']
  .reduce((current,kind)=>addPart(current,kind),emptyDesign())
for (const x of [-1,1]) {
  design = addPart(design,'solar',x,1,0)
  design = addPart(design,'tank',x,4,0)
  design = addPart(design,'engine',x,5,0)
}
const {vehicle,canLaunch} = analyze(design)
assert.ok(canLaunch && design.parts.length===12)
const record = startAttempt(design)
let flight = launch(vehicle)
assert.equal(flight.status,'pad')
assert.equal(telemetry(vehicle,flight).altitude,0)

// These are control intervals, never state assignments, coordinates,
// expected flight samples, app commands or a hidden autopilot.
function through(seconds,throttle=0,pitch=0,stage=false) {
  const end = Math.round(seconds/DT)
  assert.ok(end>flight.tick && end<=5184000)
  if (stage) assert.equal(flight.tick+1,end)
  const control = {throttle,pitch,stabilize:true,stage}
  while (flight.tick<end) {
    const next = step(vehicle,flight,control)
    recordTick(record,control,next)
    flight = next
    if (flight.tick%16384===0 && performance.now()-start>budget) throw new Error('Recording budget exhausted')
  }
}
function orbit(body) {
  const data = telemetry(vehicle,flight)
  assert.equal(flight.body,body)
  assert.ok(data.orbit && data.bound && data.periapsis>0)
  console.log({body,seconds:flight.time,periapsis_m:data.periapsis,apoapsis_m:data.apoapsis,fuel_kg:data.fuel})
}

through(180,1)
through(189.3,1,1)
through(284.45,1)
through(284.5,1,0,true)
through(455,1)
assert.equal(flight.stage,1)
orbit('earth')
through(3670)
through(3683.65,0,-1)
through(3700)
through(3763,1)
through(180443)
assert.equal(flight.body,'moon')
assert.equal(telemetry(vehicle,flight).bound,false) // Encounter alone is not capture.
through(228500)
through(228516.45,0,-1)
through(228527)
through(228539.3,1)
through(228541)
orbit('moon')
const fuel = flight.fuel
through(259200)
orbit('moon')
assert.equal(flight.fuel,fuel)
assert.equal(flight.tick,5184000)

const encoded = JSON.stringify(record)
const decoded = JSON.parse(encoded)
assert.ok(isAttempt(decoded))
const recorded = performance.now()
const remaining = Math.floor(budget-(recorded-start))
assert.ok(remaining>0)
const replay = await replayAttemptAsync(decoded,undefined,decoded.ticks,AbortSignal.timeout(remaining))
assert.deepEqual(replay.flight,flight)
const milestones = replay.events.filter(e=>['stage','moon','orbit'].includes(e.kind))
  .map(e=>[e.kind,replay.samples[e.index].flight.time])
console.log({milestones,ticks:record.ticks,commands:record.commands.length,bytes:Buffer.byteLength(encoded),
  recording_ms:Math.round(recorded-start),replay_ms:Math.round(performance.now()-recorded),max_rss_KiB:process.resourceUsage().maxRSS})
