import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decodeProject,encodeProject,newToolProject,setProjectExtension} from '../../project-domain/src/index.ts'
import {addPart,analyze,emptyDesign} from '../src/space-engineering.ts'
import {emptySpaceProject,isSpaceProject,SPACE_LAB_KEY} from '../src/space-project.ts'
import {recordTick,replayAttempt,startAttempt} from '../src/space-experiments.ts'
import {launch,step} from '../src/space-physics.ts'

test('the laboratory uses its own private extension and never rewrites old unknown JSON',()=>{
  const src='{"v":2,"id":"space-project","title":"Ай","extensions":{"bagyt-work-kind-v1":"lunar","lunar-studio-v1":{"version":1},"unknown":{"exact":9007199254740993}}}'
  const fresh=emptySpaceProject()
  assert(isSpaceProject(fresh))
  const txt=encodeProject(setProjectExtension(decodeProject(src),SPACE_LAB_KEY,fresh))
  assert(txt.includes('"lunar-studio-v1":{"version":1}'))
  assert(txt.includes('"exact":9007199254740993'))
  assert.deepEqual(decodeProject(txt).extensions[SPACE_LAB_KEY],fresh)
  assert(!isSpaceProject({version:1,design:{parts:[]},run:null}))
  assert(!isSpaceProject({...fresh,version:17}))
})

test('save and reopen a private paused flight against its launch design, not subsequent edits',()=>{
  const design=['command','tank','engine'].reduce((d,k)=>addPart(d,k),emptyDesign())
  const old=startAttempt(design,190000,'Вторая проверка')
  const vehicle=analyze(design).vehicle
  let flight=launch(vehicle)
  const u={throttle:1,pitch:0.2,stabilize:true}
  for(let i=0;i<63;i++){flight=step(vehicle,flight,u);recordTick(old,u,flight)}
  const edited=emptyDesign()
  const draft={...emptySpaceProject(),design:edited,designs:[{name:'Первый аппарат',design}],current:old}
  const bytes=encodeProject(newToolProject('Журнал опыта',{[SPACE_LAB_KEY]:draft},'space-project'))
  const stored=decodeProject(bytes).extensions[SPACE_LAB_KEY]
  assert(isSpaceProject(stored))
  assert.deepEqual(stored.design,edited)
  assert.deepEqual(replayAttempt(stored.current).flight,flight)
  assert(!isSpaceProject({...stored,attempts:[old]}))
})

test('opening a working draft preserves learner goal, forecast and launch assumptions independently',()=>{
  const goal={name:'Проверка высоты',kind:'altitude',altitude:35,reserve:100,maxLoad:4}
  const design=['command','tank','engine'].reduce((d,k)=>addPart(d,k),emptyDesign())
  const current=startAttempt(design,51,'Снизим массу',{goal,predictedFuel:260})
  const draft={...emptySpaceProject(),design,current,goal:{...goal,altitude:55},predictedFuel:310}
  const reopen=decodeProject(encodeProject(newToolProject('Журнал с целью',{[SPACE_LAB_KEY]:draft},'space-target')))
  const stored=reopen.extensions[SPACE_LAB_KEY]
  assert(isSpaceProject(stored))
  assert.equal(stored.goal.altitude,55)
  assert.equal(stored.predictedFuel,310)
  assert.equal(stored.current.plan.goal.altitude,35)
  assert.equal(stored.current.plan.predictedFuel,260)
  assert(!isSpaceProject({...stored,predictedFuel:-1}))
})
