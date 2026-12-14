import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addPart,analyze,emptyDesign} from '../src/space-engineering.ts'
import {launch,step,telemetry} from '../src/space-physics.ts'
import {orbitLessonBuild,orbitLessonStep,lessonCheckpoint,ORBIT_LESSON_TARGET} from '../src/space-training.ts'

test('lesson accepts the assembled classroom design without replacing a user build',()=>{
  let d=emptyDesign()
  for(const kind of ['command','tank','engine']){
    assert.equal(orbitLessonBuild(d),kind)
    d=addPart(d,kind)
  }
  assert.equal(orbitLessonBuild(d),'ready')
  const modified={parts:d.parts.map(p=>p.kind==='tank'?{...p,fill:.5}:p)}
  assert.equal(orbitLessonBuild(modified),'other')
  assert.equal(orbitLessonBuild(d),'ready')
})

test('what the lesson asks for is sufficient with manual controls and no event timings',()=>{
  const design=['command','tank','engine'].reduce((d,k)=>addPart(d,k),emptyDesign())
  const {vehicle}=analyze(design)
  let f=launch(vehicle),phase='ready',armed=true
  const checkpoints=[]
  while(f.tick<6500&&phase!=='coast'){
    const next=step(vehicle,f,{throttle:armed?1:0,pitch:phase==='turn'?1:0,stabilize:true})
    const nextPhase=orbitLessonStep(next,telemetry(vehicle,next),armed)
    if(lessonCheckpoint(phase,nextPhase))checkpoints.push(nextPhase)
    if(nextPhase==='cut')armed=false
    phase=nextPhase;f=next
  }
  assert.deepEqual(checkpoints,['turn','accelerate','cut'])
  assert.equal(phase,'coast')
  assert.equal(f.thrust,0)
  const after=telemetry(vehicle,f)
  assert(after.orbit&&after.periapsis>=ORBIT_LESSON_TARGET)
  assert(f.fuel>=300)
  assert.notDeepEqual(step(vehicle,f,{throttle:0,stabilize:true}).position,f.position)
})
