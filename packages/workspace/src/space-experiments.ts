import { analyze, isDesign, type Design } from './space-engineering.ts'
import { isMissionGoal, type MissionGoal } from './space-mission.ts'
import { ATMOSPHERE, DT, EARTH_GRAVITY, EARTH_RADIUS, launch, step, telemetry, type Controls, type Flight } from './space-physics.ts'

// The trace is authoritative. Telemetry, events and the final state are derived
// from this version's launch conditions; never trust coordinates in a save file.
// A v1 model change which affects replay needs a new recording version.
export const MAX_ATTEMPTS = 6
const MAX_TICKS = Math.round(20 * 86400 / DT)
const MAX_TRACE = 88 * 1024 // ASCII bytes; room for designs and annotations in 1 MiB
const switches = ['stabilize','stage','parachute','solar','science','separate','dock'] as const
type Command = [throughTick:number, throttle:number, pitch:number, yaw:number, roll:number, flags:number]
export type FlightPlan = {goal:MissionGoal; predictedFuel:number|null}
export type Attempt = {
  version:1; id:string; source:string|null; design:Design; forecast:number|null
  hypothesis:string; notes:string; ticks:number; commands:Command[]; plan?:FlightPlan
}
export type Sample = {flight:Flight; data:ReturnType<typeof telemetry>; controls:Controls}
type EventKind = 'launch'|'ignition'|'cutoff'|'empty'|'stage'|'orbit'|'exitOrbit'|'parachute'|
  'separate'|'dock'|'earth'|'moon'|'research'|'atmosphere'|'space'|'dark'|'lost'|'landed'|'impact'|'heat'|'load'|'crashed'
export type Replay = {
  attempt:Attempt; flight:Flight; samples:Sample[]; events:{index:number; kind:EventKind}[]
  firstPowered:{tick:number; startTime:number; throttle:number; thrust:number; weight:number; twr:number; status:Flight['status']}|null
  maxAltitude:number; maxEarthPeriapsis:number|null; maxSpeed:number; maxLoad:number; orbit:boolean; eventsClipped:boolean
}

function validText(x:unknown, n:number): x is string {
  return typeof x==='string' && x.length<=n && !/[\uD800-\uDFFF]/u.test(x)
}
function validForecast(n:unknown) {
  return n===null || typeof n==='number' && n>=0 && n<=1e10
}
function isPlan(value:unknown):value is FlightPlan {
  if (!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).length!==2 ||
      !Object.hasOwn(value,'goal') || !Object.hasOwn(value,'predictedFuel')) return false
  const {goal,predictedFuel} = value as FlightPlan
  return isMissionGoal(goal) && (predictedFuel===null ||
    typeof predictedFuel==='number' && predictedFuel>=0 && predictedFuel<=1e6)
}
function validId(id:unknown) {
  return typeof id==='string' && /^[0-9a-f]{32}$/.test(id)
}
function id() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('')
}
function validCommand(row:unknown, after:number): row is Command {
  if (!Array.isArray(row) || row.length!==6) return false
  const [end, throttle, pitch, yaw, roll, bits] = row
  return Number.isSafeInteger(end) && end>after && end<=MAX_TICKS &&
    typeof throttle==='number' && throttle>=0 && throttle<=1 &&
    [pitch,yaw,roll].every(v=>typeof v==='number' && Math.abs(v)<=1) &&
    Number.isInteger(bits) && bits>=0 && bits<128
}
function same(a:Command,b:Command) {
  return a[1]===b[1] && a[2]===b[2] && a[3]===b[3] && a[4]===b[4] && a[5]===b[5]
}
export function isAttempt(input:unknown): input is Attempt {
  if (!input || typeof input!=='object' || Array.isArray(input)) return false
  const a = input as Attempt
  const keys = ['version','id','source','design','forecast','hypothesis','notes','ticks','commands']
  if (Object.hasOwn(a,'plan')) {
    if (!isPlan(a.plan)) return false
    keys.push('plan')
  }
  if (Object.keys(a).length!==keys.length || !keys.every(k=>Object.hasOwn(a,k)) ||
      a.version!==1 || !validId(a.id) || !(a.source===null || validId(a.source) && a.source!==a.id) ||
      !validForecast(a.forecast) || !validText(a.hypothesis,500) || !validText(a.notes,1000) ||
      !isDesign(a.design) || !analyze(a.design).canLaunch || !Array.isArray(a.commands)) return false
  let previous:Command|undefined
  for (const row of a.commands) {
    if (!validCommand(row, previous?.[0]??0) || previous && same(previous,row)) return false
    previous = row
  }
  return (previous?.[0]??0)===a.ticks && JSON.stringify(a.commands).length<=MAX_TRACE
}

export function startAttempt(design:Design, forecast:number|null=null, hypothesis='', plan?:FlightPlan):Attempt {
  if (!isDesign(design) || !analyze(design).canLaunch || !validForecast(forecast) || !validText(hypothesis,500) ||
      (plan!==undefined && !isPlan(plan)))
    throw new RangeError('Invalid launch')
  return {version:1,id:id(),source:null,design:structuredClone(design),forecast,hypothesis,notes:'',ticks:0,commands:[],
    ...(plan ? {plan:structuredClone(plan)} : {})}
}

function unpack([,throttle,pitch,yaw,roll,bits]:Command):Controls {
  const input:Controls = {throttle,pitch,yaw,roll}
  switches.forEach((key,i)=>{input[key]=!!(bits & (1<<i))})
  return input
}
export function lastControls(a:Attempt):Controls {
  const last = a.commands.at(-1)
  return last ? {...unpack(last),stage:false,parachute:false,separate:false,dock:false} : {throttle:0}
}

// One mutable recorder, owned only by the running simulation. Clone it before
// publishing a snapshot. The byte counter is transient, never a persisted claim.
const sizes = new WeakMap<Attempt,number>()
export function recordTick(a:Attempt, input:Controls, next:Flight):void {
  if (next.tick!==a.ticks+1) throw new RangeError('Non-sequential tick')
  if (switches.some(key=>input[key]!==undefined && typeof input[key]!=='boolean'))
    throw new RangeError('Invalid control switch')
  const bits = switches.reduce((mask,key,i)=>mask | ((input[key]??(key==='solar')) ? 1<<i : 0),0)
  const row:Command = [next.tick,input.throttle,input.pitch??0,input.yaw??0,input.roll??0,bits]
  if (!validCommand(row,a.ticks)) throw new RangeError('Recording limit or invalid input')
  const prev = a.commands.at(-1)
  const extend = prev && same(prev,row)
  const extra = extend ? String(next.tick).length-String(prev[0]).length : JSON.stringify(row).length+(prev?1:0)
  const bytes = (sizes.get(a)??JSON.stringify(a.commands).length)+extra
  if (bytes>MAX_TRACE) throw new RangeError('Recording full')
  if (extend) prev[0] = next.tick
  else a.commands.push(row)
  sizes.set(a,bytes)
  a.ticks = next.tick
}

export function isTerminal(f:Flight) {
  return f.status==='crashed' || (f.status==='landed' && f.body==='earth')
}
function prefix(a:Attempt, tick:number):Command[] {
  if (!Number.isInteger(tick) || tick<0 || tick>a.ticks) throw new RangeError('Invalid checkpoint')
  const rows:Command[] = []
  if (tick>0) for (const [end,...controls] of a.commands) {
    rows.push([Math.min(end,tick),...controls])
    if (end>=tick) break
  }
  return rows
}
// A manually resumed branch must never be presented as a controlled test.
export function branchAttempt(a:Attempt,tick:number):Attempt {
  return {...startAttempt(a.design,a.forecast,a.hypothesis,a.plan),commands:prefix(a,tick),ticks:tick}
}
export function comparisonKind(a:Attempt,b:Attempt):'controlled'|'prefix'|'manual' {
  // A replay can end early, never outlive its source or point back in a cycle.
  if ((b.source===a.id)===(a.source===b.id)) return 'manual'
  const [source,copy] = b.source===a.id ? [a,b] : [b,a]
  if (!copy.ticks || copy.ticks>source.ticks ||
      JSON.stringify(prefix(source,copy.ticks))!==JSON.stringify(copy.commands)) return 'manual'
  return source.ticks===copy.ticks?'controlled':'prefix'
}

// Compare the first actual burn, not nominal engine ratings or the slider
// alone. The same throttle can yield different thrust on a partial final burn.
export function liftDifference(a:Replay,b:Replay) {
  const x=a.firstPowered, y=b.firstPowered
  return !!x && !!y && x.tick===y.tick && x.throttle===y.throttle && x.thrust===y.thrust &&
    comparisonKind(a.attempt,b.attempt)==='controlled' &&
    ((x.status==='pad' && x.twr<1 && y.status==='flight' && y.twr>1) ||
     (y.status==='pad' && y.twr<1 && x.status==='flight' && x.twr>1))
}

// Goal limits belong to the recorded run, not the currently edited design.
// Burn is a prediction error, not a success criterion. Reserve counts attached
// propellant at the end, never the jettisoned contents of earlier stages.
export function evaluateGoal(r:Replay) {
  const plan = r.attempt.plan
  if (!plan) return null
  const {goal,predictedFuel} = plan
  const reached = goal.kind==='altitude'?r.maxAltitude:r.maxEarthPeriapsis
  const targetMet = reached!==null && reached>=goal.altitude
  const reserve = r.samples.at(-1)!.data.fuel
  const reserveMet = reserve>=goal.reserve
  const loadMet = goal.maxLoad===null ? null : r.maxLoad<=goal.maxLoad
  const fuelDelta = predictedFuel===null ? null : r.flight.burned-predictedFuel
  const met = targetMet && reserveMet && loadMet!==false && r.flight.status!=='crashed'
  return {goal,predictedFuel,reached,targetMet,reserve,reserveMet,loadMet,fuelDelta,met}
}

function* simulate(a:Attempt,design:Design|undefined,until:number):Generator<void,Replay> {
  if (!isAttempt(a) || !Number.isInteger(until) || until<0 || until>a.ticks)
    throw new RangeError('Invalid flight record')
  // The task stays fixed in a controlled trial, not the pupil's old prediction.
  const attempt = design ? {...startAttempt(design,null,'',a.plan && {goal:a.plan.goal,predictedFuel:null}),source:a.id} : {...a}
  const vehicle = analyze(attempt.design).vehicle
  let flight = launch(vehicle)
  let data = telemetry(vehicle,flight)
  const samples:Sample[] = [{flight,data,controls:{throttle:0}}]
  const result:Replay = {attempt,flight,samples,events:[],firstPowered:null,maxAltitude:data.altitude,maxEarthPeriapsis:null,
    maxSpeed:data.speed,maxLoad:data.load,orbit:data.orbit,eventsClipped:false}
  // Keep a bounded graph and extra exact samples at events; extrema are
  // computed over EVERY physics tick, not just the points drawn on screen.
  const stride = Math.max(1,Math.ceil(until/1200))
  outer: for (const command of a.commands) {
    const controls = unpack(command)
    while (flight.tick<command[0] && flight.tick<until) {
      if (isTerminal(flight)) break outer
      const prev = flight, before = data
      flight = step(vehicle,prev,controls)
      if (flight.tick!==prev.tick+1) throw new RangeError('Inconsistent physics clock')
      data = telemetry(vehicle,flight)
      if (!result.firstPowered && data.thrust>0) {
        // The first positive thrust always starts on the Earth pad. Undo only
        // this tick's burn, not a simultaneous stage separation, to weigh the
        // attached vehicle at ignition. Thrust is averaged over this same tick.
        const weight = (data.mass+data.flow*DT)*EARTH_GRAVITY
        result.firstPowered = {tick:flight.tick,startTime:prev.time,throttle:controls.throttle,
          thrust:data.thrust,weight,twr:data.thrust/weight,status:flight.status}
      }
      const {x,y,z}=flight.position
      const earthAltitude=flight.body==='earth'?data.altitude:Math.hypot(x,y,z)-EARTH_RADIUS
      result.maxAltitude = Math.max(result.maxAltitude,earthAltitude)
      if (flight.body==='earth' && data.orbit)
        result.maxEarthPeriapsis = Math.max(result.maxEarthPeriapsis??0,data.periapsis)
      result.maxSpeed = Math.max(result.maxSpeed,data.speed)
      result.maxLoad = Math.max(result.maxLoad,data.load)
      result.orbit ||= data.orbit
      const index = samples.length
      function event(kind:EventKind) {
        if (result.events.length<256) result.events.push({kind,index})
        else result.eventsClipped = true
      }
      if (flight.stage!==prev.stage) event('stage')
      if (flight.status==='flight' && prev.status!=='flight') event('launch')
      if (data.flow>0 && before.flow===0) event('ignition')
      if (data.flow===0 && before.flow>0) event('cutoff')
      if (flight.fuel<=0 && prev.fuel>0 && flight.stage===prev.stage) event('empty')
      if (data.orbit!==before.orbit) event(data.orbit?'orbit':'exitOrbit')
      if (flight.body!==prev.body) event(flight.body)
      if (flight.body==='earth' && prev.body==='earth') {
        if (data.altitude>=ATMOSPHERE && before.altitude<ATMOSPHERE) event('space')
        if (data.altitude<ATMOSPHERE && before.altitude>=ATMOSPHERE) event('atmosphere')
      }
      if (!flight.energy && prev.energy>0) event('dark')
      if (flight.orbiter?.lost && !prev.orbiter?.lost) event('lost')
      if (flight.parachute && !prev.parachute) event('parachute')
      if (flight.orbiter && !prev.orbiter) event('separate')
      if (flight.docked && !prev.docked) event('dock')
      if (flight.samples>0 && !prev.samples) event('research')
      if (flight.status==='landed' && prev.status!=='landed') event('landed')
      if (flight.status==='crashed') event(flight.reason??'crashed')
      if (flight.tick%stride===0 || flight.tick===until || isTerminal(flight) || result.events.at(-1)?.index===index)
        samples.push({flight,data,controls})
      if (flight.tick%256===0) yield
    }
    if (flight.tick>=until) break
  }
  if (!design && flight.tick!==until) throw new RangeError('Commands beyond terminal state')
  attempt.ticks = flight.tick
  attempt.commands = prefix(a,flight.tick)
  result.flight = flight
  return result
}

export function replayAttempt(a:Attempt, design?:Design, until=a.ticks):Replay {
  const sequence = simulate(a,design,until)
  for (;;) {
    const result = sequence.next()
    if (result.done) return result.value
  }
}

// Restore only what the flight screen needs. Analysis still uses simulate()
// for per-tick extrema, event classification, and telemetry. No saved state,
// interpolation or variable integration step can replace a recorded tick.
export type RestoredFlight = {
  flight:Flight; moonSeen:boolean; track:{time:number;position:Flight['position']}[]
}
function* restoreTicks(a:Attempt):Generator<number,RestoredFlight> {
  const {design,ticks,commands}=a
  const vehicle=analyze(design).vehicle
  let flight=launch(vehicle), moonSeen=false
  const track=[{time:flight.time,position:flight.position}]
  const stride=Math.max(1,Math.ceil(ticks/1200))
  let extra=0
  for(const command of commands){
    const controls=unpack(command)
    while(flight.tick<command[0]){
      if(isTerminal(flight)) throw new RangeError('Commands beyond terminal state')
      const prev=flight
      flight=step(vehicle,prev,controls)
      if(flight.tick!==prev.tick+1) throw new RangeError('Inconsistent physics clock')
      moonSeen ||= flight.body==='moon'
      const change=flight.body!==prev.body || flight.status!==prev.status ||
        flight.stage!==prev.stage || !!flight.orbiter!==!!prev.orbiter
      if(flight.tick%stride===0 || flight.tick===ticks || (change && extra++<256))
        track.push({time:flight.time,position:flight.position})
      if(flight.tick%128===0 && flight.tick!==ticks) yield flight.tick
    }
  }
  if(flight.tick!==ticks) throw new RangeError('Inconsistent physics clock')
  return {flight,moonSeen,track:track.slice(-720)}
}

export function restoreAttempt(input:Attempt,onProgress?:(tick:number,total:number)=>void) {
  let paused=false, cancelled=false, wake:(()=>void)|undefined
  function resume(){
    paused=false
    wake?.()
    wake=undefined
  }
  function check(){
    if(cancelled) throw new DOMException('Restore cancelled','AbortError')
  }
  async function run():Promise<RestoredFlight> {
    if(!isAttempt(input)) throw new RangeError('Invalid flight record')
    // Never read a caller's evolving command array after validation.
    const ticks=input.ticks
    const steps=restoreTicks(structuredClone(input))
    // Keep the hot loop synchronous. Between slices, browser message tasks
    // avoid the nested timer clamp. Off the browser, ports may starve timers.
    const channel=typeof window!=='undefined' && typeof MessageChannel==='function' ? new MessageChannel() : null
    const yieldTask=()=>new Promise<void>(resolve=>{
      if(!channel){setTimeout(resolve,0);return}
      channel.port1.onmessage=()=>resolve()
      channel.port2.postMessage(0)
    })
    try {
      let reportAt=0
      await Promise.resolve() // let the caller retain the cancellation handle
      for(;;){
        while(paused && !cancelled) await new Promise<void>(resolve=>{wake=resolve})
        check()
        const deadline=performance.now()+8
        for(;;){
          const next=steps.next()
          if(next.done){
            onProgress?.(ticks,ticks)
            check()
            return next.value
          }
          const now=performance.now()
          if(now<deadline) continue
          if(now>=reportAt){
            onProgress?.(next.value,ticks)
            reportAt=now+250
          }
          if(!paused && !cancelled) await yieldTask()
          break
        }
      }
    }finally{
      channel?.port1.close()
      channel?.port2.close()
    }
  }
  return {result:run(),pause(){paused=true},resume,cancel(){cancelled=true;resume()}}
}

// UI replays yield regularly; cancellation also prevents a stale result from
// replacing notes or another selected attempt while the computation runs.
export async function replayAttemptAsync(a:Attempt,design?:Design,until=a.ticks,signal?:AbortSignal):Promise<Replay> {
  const sequence = simulate(a,design,until)
  let slice = performance.now()
  for (;;) {
    if (signal?.aborted) throw new DOMException('Replay cancelled','AbortError')
    const result = sequence.next()
    if (result.done) return result.value
    if (performance.now()-slice>=10) {
      await new Promise<void>(resolve=>setTimeout(resolve,0))
      slice = performance.now()
    }
  }
}
