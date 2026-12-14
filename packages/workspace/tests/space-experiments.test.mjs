import assert from 'node:assert/strict'
import {test} from 'node:test'
import {addPart,analyze,emptyDesign} from '../src/space-engineering.ts'
import {launch,step,telemetry} from '../src/space-physics.ts'
import {
  branchAttempt,comparisonKind,evaluateGoal,isAttempt,isTerminal,liftDifference,lastControls,recordTick,
  replayAttempt,replayAttemptAsync,restoreAttempt,startAttempt,
} from '../src/space-experiments.ts'
import {MAX_PROJECT_BYTES,encodeProject,newToolProject} from '../../project-domain/src/index.ts'
import {emptySpaceProject,isSpaceProject,SPACE_LAB_KEY} from '../src/space-project.ts'

const craft=(...kinds)=>kinds.reduce((d,k)=>addPart(d,k),emptyDesign())
const basic=()=>craft('command','tank','engine')
const full={throttle:1,stabilize:true}
function live(design,blocks,plan) {
  const a=startAttempt(design,120000,'Хочу проверить влияние массы',plan)
  const vehicle=analyze(design).vehicle
  let f=launch(vehicle)
  for (const [count,input] of blocks) for (let j=0;j<count && !isTerminal(f);j++) {
    f=step(vehicle,f,input)
    recordTick(a,input,f)
  }
  return {a,f}
}

test('recorded controls, including arbitrary analog values and single-step actions, recover the live flight exactly',async()=>{
  const design=craft('command','tank','engine','separator','tank','engine')
  const steer={...full,yaw:.121224563856,roll:-.077,pitch:1/7}
  const {a,f}=live(design,[[33,full],[200,steer],[1,{...full,stage:true}],[90,full],[50,{throttle:0,solar:false}]])
  assert.equal(a.commands.length,5)
  assert.equal(f.stage,1)
  design.parts[1].fill=.16
  assert.equal(a.design.parts[1].fill,1)
  const reopened=JSON.parse(JSON.stringify(a))
  assert.ok(isAttempt(reopened))
  const r=replayAttempt(reopened)
  assert.deepEqual(r.flight,f)
  assert.deepEqual((await replayAttemptAsync(reopened)).flight,f)
  assert.deepEqual(r.samples.at(-1).data,telemetry(analyze(a.design).vehicle,f))
  assert.deepEqual(r.events.filter(e=>e.kind==='stage').map(e=>r.samples[e.index].flight.tick),[234])
  assert.equal(r.flight.burned,324*45*.05)
  assert.ok(r.samples[0].data.fuel-r.samples.at(-1).data.fuel>r.flight.burned,'discarded fuel is not burned fuel')
  assert.equal(lastControls(replayAttempt(a,undefined,234).attempt).stage,false)
  assert.equal(lastControls(a).solar,false)
  assert.equal(a.hypothesis,reopened.hypothesis)
})

test('a changed tank is compared on identical inputs; identical manual controls are NOT evidence of controlled replay',()=>{
  const {a,f}=live(basic(),[[1100,full]])
  const lighter=basic()
  lighter.parts[1].fill=.5
  const same=replayAttempt(a,basic())
  const repeat=replayAttempt(a,lighter)
  const manual=live(lighter,[[1100,full]])
  assert.equal(comparisonKind(same.attempt,a),'controlled')
  assert.deepEqual(same.flight,f)
  assert.deepEqual(repeat.flight,manual.f)
  assert.equal(comparisonKind(a,manual.a),'manual')
  assert.equal(comparisonKind(repeat.attempt,a),'controlled')
  assert.equal(repeat.flight.burned,f.burned,'same engine and burn history')
  assert.ok(repeat.maxAltitude>same.maxAltitude,'lower initial mass at same thrust')
  assert.equal(repeat.attempt.forecast,null,'the old forecast is not a new prediction')
  assert.deepEqual(replayAttempt(repeat.attempt).flight,repeat.flight)
  repeat.attempt.commands[0][1]=.9
  assert.equal(comparisonKind(repeat.attempt,a),'manual')
  assert.equal(a.commands[0][1],1,'no alias between recordings')
})

test('an earlier impact stops replay; no tail commands or invented matching interval',()=>{
  const {a}=live(basic(),[[1100,full]])
  const small=basic()
  small.parts[1].fill=.003
  const r=replayAttempt(a,small)
  assert.equal(r.flight.reason,'impact')
  assert.ok(r.flight.impactSpeed>0)
  assert.ok(r.flight.tick<a.ticks)
  assert.equal(r.attempt.ticks,r.flight.tick)
  assert.equal(comparisonKind(a,r.attempt),'prefix')
  assert.deepEqual(r.events.map(e=>e.kind),['launch','ignition','empty','cutoff','impact'])
  assert.deepEqual(replayAttempt(r.attempt).flight,r.flight)
  const tail=structuredClone(r.attempt)
  tail.commands.at(-1)[0]=++tail.ticks
  assert.throws(()=>replayAttempt(tail),RangeError)
})

test('branching inside a held command preserves its prefix, then takes independent controls',()=>{
  const {a}=live(basic(),[[50,full],[120,{...full,roll:.25}]])
  const partial=branchAttempt(a,88)
  assert.notEqual(partial.id,a.id)
  assert.equal(partial.source,null)
  assert.equal(partial.commands[1][0],88)
  assert.equal(a.commands[1][0],170)
  const v=analyze(a.design).vehicle
  const checkpoint=replayAttempt(partial).flight
  assert.deepEqual(checkpoint,replayAttempt(a,undefined,88).flight)
  const f=step(v,checkpoint,{throttle:0})
  recordTick(partial,{throttle:0},f)
  assert.deepEqual(replayAttempt(partial).flight,f)
  assert.equal(comparisonKind(a,partial),'manual')
  assert.equal(branchAttempt(a,0).commands.length,0)
  assert.throws(()=>branchAttempt(a,a.ticks+1),RangeError)
})

test('unknown or noncanonical observations cannot silently become editable',async()=>{
  const {a}=live(basic(),[[350,full]])
  for(const invalid of [
    {...a,version:2},{...a,state:{}},{...a,forecast:Infinity},{...a,hypothesis:'\ud800'},
    {...a,source:a.id},{...a,ticks:0},{...a,commands:[[350,1,1,0,0,128]]},
    {...a,commands:[[350,1,1,0,NaN,1]]},{...a,commands:[[350,1,-1.1,0,0,1]]},
    {...a,commands:[[300,1,0,0,0,1],[350,1,0,0,0,1]]},
    {...a,commands:[[350,1,0,0,0,1],[250,0,0,0,0,1]]}
  ]) assert.equal(isAttempt(invalid),false)
  const controller=new AbortController()
  controller.abort()
  await assert.rejects(replayAttemptAsync(a,undefined,a.ticks,controller.signal),{name:'AbortError'})
})

test('long coasts are bounded; reaching the trace byte cap is atomic and six maximal traces fit a V2 project',()=>{
  const {a,f}=live(basic(),[[25000,{throttle:0}]])
  const replay=replayAttempt(a)
  assert.equal(a.commands.length,1)
  assert.deepEqual(replay.flight,f)
  assert.ok(replay.samples.length<=1202)
  const v=analyze(a.design).vehicle
  let previous=f, refused=false
  for (let i=0;i<10000;i++) {
    const u={throttle:0,pitch:(i%255)/255}
    const next=step(v,previous,u)
    try {recordTick(a,u,next)}
    catch(error) {
      assert.match(error.message,/full/)
      assert.equal(a.ticks,previous.tick)
      assert.equal(a.commands.at(-1)[0],previous.tick)
      assert.deepEqual(replayAttempt(a).flight,previous)
      refused=true
      break
    }
    previous=next
  }
  assert.ok(refused && isAttempt(a))
  const attempts=Array.from({length:6},()=>({...a,id:startAttempt(a.design).id}))
  const project={...emptySpaceProject(),attempts}
  assert.ok(isSpaceProject(project))
  const text=encodeProject(newToolProject('Анализ',{[SPACE_LAB_KEY]:project},'large-space-logs'))
  assert.ok(new TextEncoder().encode(text).length<MAX_PROJECT_BYTES)
})

test('real surface-to-orbit replay: all transitions point to their exact integration ticks',async t=>{
  const {a,f}=live(basic(),[[2400,full],[190,{...full,pitch:1}],[2870,full],[6540,{throttle:0,stabilize:true}]])
  const r=await replayAttemptAsync(a)
  assert.deepEqual(r.flight,f)
  assert.equal(f.time,600)
  assert.ok(r.orbit && r.samples.at(-1).data.orbit)
  assert.ok(r.samples.length<1300)
  const events=Object.fromEntries(r.events.map(({kind,index})=>[kind,r.samples[index]]))
  assert.ok(events.space.data.altitude>=120000)
  assert.ok(events.orbit.data.periapsis>120000)
  assert.equal(events.cutoff.flight.tick,5461)
  assert.equal(events.cutoff.data.flow,0)
  assert.equal(r.samples.at(-1).flight.burned,events.cutoff.flight.burned)
  // Optional timing report, no hardware-dependent test assertions.
  if (process.env.BAGYT_REPLAY_BENCH==='1') {
    for(let i=0;i<3;i++) replayAttempt(a)
    const ms=[]
    for(let i=0;i<20;i++){
      const start=performance.now()
      await replayAttemptAsync(a)
      ms.push(performance.now()-start)
    }
    ms.sort((a,b)=>a-b)
    t.diagnostic(JSON.stringify({msP50:ms[9],msP95:ms[18],ticks:a.ticks,points:r.samples.length,
      bytes:new TextEncoder().encode(JSON.stringify(a)).length}))
  }
})

test('flight restoration verifies an isolated command snapshot and preserves the live state, not just its position',async()=>{
  const d=craft('command','tank','engine','separator','tank','engine')
  const {a,f}=live(d,[[440,full],[1,{...full,stage:true}],[1280,{...full,pitch:.02,yaw:-.01}],[60,{throttle:0}]])
  const reopened=JSON.parse(JSON.stringify(a))
  const reports=[]
  const job=restoreAttempt(reopened,(tick,total)=>reports.push([tick,total]))
  // A live recorder can still change its own array. Never read those writes
  // after validating the private copy, including while paused.
  job.pause()
  reopened.commands[0][1]=0
  reopened.design.parts[1].fill=0
  await new Promise(resolve=>setTimeout(resolve,10))
  assert.deepEqual(reports,[])
  job.resume()
  const restored=await job.result
  assert.deepEqual(restored.flight,f)
  assert.deepEqual(restored.flight,replayAttempt(a).flight)
  assert.equal(restored.moonSeen,false)
  assert.deepEqual(restored.track.at(-1),{time:f.time,position:f.position})
  assert.ok(restored.track.length<=720)
  assert.deepEqual(reports.at(-1),[a.ticks,a.ticks])
  const empty=startAttempt(basic())
  const pad=await restoreAttempt(empty).result
  assert.deepEqual(pad.flight,replayAttempt(empty).flight)
  assert.equal(pad.track.length,1)
})

test('restoration rejects untrusted states, invalid commands and hidden ticks after terminal impact',async()=>{
  const {a}=live(basic(),[[1100,full]])
  const small=basic()
  small.parts[1].fill=.003
  const stopped=replayAttempt(a,small)
  assert.equal(stopped.flight.status,'crashed')
  assert.deepEqual((await restoreAttempt(stopped.attempt).result).flight,stopped.flight)
  const tail=structuredClone(stopped.attempt)
  tail.commands.at(-1)[0]=++tail.ticks
  assert.ok(isAttempt(tail),'shape is valid, dynamics are not')
  for(const invalid of [tail,{...a,state:{}},{...a,ticks:a.ticks+1},{...a,commands:[[a.ticks,1,0,0,0,128]]}]){
    await assert.rejects(restoreAttempt(invalid).result,RangeError)
  }
})

test('a paused or active restore cancels promptly, without a result or any later progress', {timeout:3000},async()=>{
  const a=startAttempt(basic())
  a.ticks=20*86400*20
  a.commands=[[a.ticks,0,0,0,0,0]]
  assert.ok(isAttempt(a))
  for(const pause of [false,true]){
    const reports=[]
    const job=restoreAttempt(a,(done,total)=>{
      reports.push(done)
      assert.ok(done>0 && done<total)
      if(pause)job.pause()
      setTimeout(()=>job.cancel(),5)
    })
    await assert.rejects(job.result,{name:'AbortError'})
    job.resume();job.cancel()
    await new Promise(resolve=>setTimeout(resolve,10))
    assert.equal(reports.length,1)
  }
  const now=restoreAttempt(a)
  now.pause();now.cancel()
  await assert.rejects(now.result,{name:'AbortError'})
})

// Opt in after exporting the complete expedition using the existing fixture
// generator. Timing is diagnostic, not a hardware-dependent assertion.
if (process.env.BAGYT_RESTORE_BENCH==='1') test('full expedition: restore only vs full analysis on identical command bytes', {timeout:210000}, async t=>{
  const {readFileSync}=await import('node:fs')
  const project=JSON.parse(readFileSync('.cache/space-qa-lunar-expedition/return.json','utf8'))
  const input=project.extensions[SPACE_LAB_KEY].current
  assert.equal(input.ticks,10_807_591)
  assert.ok(isAttempt(input))
  const before=JSON.stringify(input)
  const start=performance.now()
  const perMillion=[]
  let last=0, reports=0, paused=false
  const job=restoreAttempt(input,(done,total)=>{
    assert.equal(total,input.ticks)
    assert.ok(done>last && done<=total)
    if(Math.trunc(done/1e6)>Math.trunc(last/1e6))
      perMillion.push([done,Math.round(performance.now()-start)])
    last=done; reports++
    if(!paused && done>total/3){
      job.pause()
      paused=true
      setTimeout(()=>job.resume(),25)
    }
  })
  const result=await job.result
  const halfway=performance.now()
  const reference=await replayAttemptAsync(input)
  const end=performance.now()
  assert.deepEqual(result.flight,reference.flight)
  assert.equal(result.flight.status,'landed')
  assert.equal(result.flight.body,'earth')
  assert.equal(result.moonSeen,true)
  assert.equal(last,input.ticks)
  assert.ok(paused && reports>2 && result.track.length<=720)
  assert.equal(JSON.stringify(input),before)
  t.diagnostic(JSON.stringify({ticks:last,reports,perMillion,analysisSeconds:(end-halfway)/1000,
    restoreSecondsIncludingPause:(halfway-start)/1000,peakRSSKiB:process.resourceUsage().maxRSS}))
})

const goal={name:'Опыт с запасом',kind:'altitude',altitude:40,reserve:100,maxLoad:4}

test('an exact optional plan survives a checkpoint, and is never silently added to v1 attempts',()=>{
  const legacy=startAttempt(basic())
  assert.equal(Object.hasOwn(legacy,'plan'),false)
  assert.ok(isAttempt(legacy))
  assert.equal(evaluateGoal(replayAttempt(legacy)),null)
  const plan={goal:{...goal},predictedFuel:260}
  const {a}=live(basic(),[[120,full]],plan)
  plan.goal.reserve=9999
  assert.equal(a.plan.goal.reserve,100)
  assert.ok(isAttempt(JSON.parse(JSON.stringify(a))))
  const branch=branchAttempt(a,63)
  assert.deepEqual(branch.plan,a.plan)
  assert.notEqual(branch.plan.goal,a.plan.goal)
  for(const invalid of [
    null,undefined,{goal},{...a.plan,extra:2},{...a.plan,goal:{...goal,newer:true}},
    {goal:{...goal,reserve:-1},predictedFuel:100},
    {goal,predictedFuel:-1},{goal,predictedFuel:1000001},{goal,predictedFuel:NaN},{goal,predictedFuel:'90'},
  ]) assert.equal(isAttempt({...a,plan:invalid}),false)
  assert.throws(()=>startAttempt(basic(),null,'',{goal,predictedFuel:Infinity}),RangeError)
})

test('same commands, lighter tank: fuel prediction is distinct from reserve, load and lift criteria',()=>{
  const heavy=craft('command','tank','tank','engine')
  const {a}=live(heavy,[[120,full]],{goal,predictedFuel:260})
  const baseline=evaluateGoal(replayAttempt(a))
  assert.equal(baseline.targetMet,false)
  assert.equal(baseline.met,false)
  assert.equal(baseline.fuelDelta,10)
  const lighter=structuredClone(heavy)
  lighter.parts[2].fill=.5
  const r=replayAttempt(a,lighter)
  assert.deepEqual(r.attempt.plan,{goal,predictedFuel:null})
  const outcome=evaluateGoal(r)
  assert.equal(outcome.fuelDelta,null,'no new burn prediction was made')
  assert.ok(outcome.met && outcome.reached>40)
  assert.equal(outcome.reserve,19200-270)
  assert.ok(outcome.loadMet)
  function assess(fields) {
    const fixed={...r.attempt,plan:{goal:{...goal,...fields},predictedFuel:0}}
    return evaluateGoal(replayAttempt(fixed))
  }
  assert.equal(assess({reserve:18931}).met,false)
  assert.equal(assess({maxLoad:1.1}).met,false)
  assert.equal(assess({maxLoad:null}).loadMet,null)
  assert.equal(assess({maxLoad:null}).fuelDelta,270)
  assert.equal(assess({maxLoad:null}).met,true,'a wrong prediction does not negate a physical goal')
})

test('the orbital target is measured at pericentre, not from one high point; an impact cannot satisfy the whole plan',()=>{
  const orbit={...goal,kind:'orbit',altitude:150000,reserve:300,maxLoad:16}
  const plan={goal:orbit,predictedFuel:12250}
  const r=replayAttempt(live(basic(),[[2400,full],[190,{...full,pitch:1}],[2870,full],[500,{throttle:0}]],plan).a)
  const ok=evaluateGoal(r)
  assert.ok(ok.met && ok.reached>=150000 && ok.reached<=r.maxAltitude)
  const straight=replayAttempt(live(basic(),[[4900,full]],plan).a)
  assert.ok(straight.maxAltitude>150000)
  assert.equal(evaluateGoal(straight).targetMet,false)
  assert.equal(straight.maxEarthPeriapsis,null)
  const small=basic()
  small.parts[1].fill=.003
  const impact=replayAttempt(live(small,[[1100,full]],{goal:{...goal,reserve:0,maxLoad:null},predictedFuel:null}).a)
  assert.equal(impact.flight.reason,'impact')
  assert.equal(evaluateGoal(impact).targetMet,true)
  assert.equal(evaluateGoal(impact).met,false)
})

test('independent 50% trial: actual thrust, not the catalogue rating, brackets the two pad weights',()=>{
  const plan={goal:{kind:'altitude',name:'Проверяем старт',altitude:250,reserve:6000,maxLoad:2},predictedFuel:330}
  const half={throttle:.5,stabilize:true}
  const heavy=basic(), light=basic()
  light.parts[1].fill=.6
  // Pause at 7.65 s, round-trip the recording, and resume the 14.25 s trial.
  const a=JSON.parse(JSON.stringify(live(heavy,[[153,half]],plan).a))
  const vehicle=analyze(heavy).vehicle
  let state=replayAttempt(a).flight
  while (a.ticks<285) {
    state=step(vehicle,state,half)
    recordTick(a,half,state)
  }
  assert.equal(a.commands.length,1)
  const first=replayAttempt(a)
  const repeat=replayAttempt(a,light)
  assert.equal(first.maxAltitude,0)
  assert.ok(Math.abs(repeat.maxAltitude-445.48)<.01)
  assert.equal(first.flight.burned,320.625)
  assert.equal(repeat.flight.burned,first.flight.burned)
  assert.equal(evaluateGoal(first).met,false)
  assert.equal(evaluateGoal(repeat).met,true)
  assert.ok(liftDifference(first,repeat) && liftDifference(repeat,first))
  for (const result of [first,repeat]) {
    assert.equal(result.firstPowered.tick,1)
    assert.equal(result.firstPowered.throttle,.5)
    assert.equal(result.firstPowered.thrust,130000)
  }
  // Independent hand check: 14350 kg and 9230 kg at about 9.82025 m/s².
  assert.ok(Math.abs(first.firstPowered.weight-140920.59)<.02)
  assert.ok(Math.abs(repeat.firstPowered.weight-90640.91)<.02)
  assert.ok(Math.abs(first.firstPowered.twr-.922505)<1e-6)
  assert.ok(Math.abs(repeat.firstPowered.twr-1.434231)<1e-6)
  const manual=replayAttempt(live(light,[[285,half]],plan).a)
  assert.equal(liftDifference(first,manual),false,'manual trials cannot claim this controlled comparison')
})

test('first positive burn ignores idle time, removed stages, unpowered commands and catalogue estimates',()=>{
  const half={throttle:.5}
  const staged=craft('command','tank','engine','separator','tank','engine')
  const r=replayAttempt(live(staged,[[30,{throttle:0}],[1,{...half,stage:true}],[10,full]]).a)
  assert.equal(r.firstPowered.tick,31)
  assert.equal(r.firstPowered.startTime,1.5)
  assert.ok(Math.abs(r.firstPowered.weight-140920.59)<.02,'mass after separation but before this burn')
  assert.equal(r.firstPowered.thrust,130000)
  const empty=basic()
  empty.parts[1].fill=0
  assert.equal(replayAttempt(live(empty,[[5,full]]).a).firstPowered,null)
  assert.equal(replayAttempt(live(basic(),[[10,{throttle:0}]]).a).firstPowered,null)
  const trace=live(basic(),[[5,half]]).a
  const little=basic()
  little.parts[1].fill=.00001
  const partial=replayAttempt(trace,little)
  assert.ok(partial.firstPowered.thrust>0 && partial.firstPowered.thrust<15000)
  assert.equal(partial.firstPowered.twr<1,true)
  assert.equal(liftDifference(replayAttempt(trace),partial),false)
})

test('reject malformed switch values atomically and never call cyclic or overlong derivatives controlled',()=>{
  const {a,f}=live(basic(),[[20,full]])
  const copy=structuredClone(a)
  const next=step(analyze(basic()).vehicle,f,full)
  assert.throws(()=>recordTick(a,{...full,solar:0},next),RangeError)
  assert.deepEqual(a,copy)
  const repeated=replayAttempt(a,basic()).attempt
  const cycle={...a,source:repeated.id}
  assert.equal(comparisonKind(cycle,repeated),'manual')
  recordTick(repeated,full,next)
  assert.equal(comparisonKind(a,repeated),'manual')
})
