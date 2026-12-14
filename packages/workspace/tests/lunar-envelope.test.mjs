import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,decodeProject,encodeProject,newToolProject,setProjectExtension} from '../../project-domain/src/index.ts'
import {advanceFlight,emptyLunarProject,isLunarProject,starterDesign,startFlight,startRun} from '../src/lunar-model.ts'

test('persistent V2 keeps the toy project, private run, and unrelated future blocks',()=>{
  const lunar='lunar-studio-v1'
  const fresh=newToolProject('Ай зертханасы',{'bagyt-work-kind-v1':'lunar',[lunar]:emptyLunarProject(),other:{v:2099}},'test-lunar')
  const design=starterDesign()
  const run={...emptyLunarProject(),design,run:startRun(design),forecast:4}
  const bytes=encodeProject(apply(setProjectExtension(fresh,lunar,run),{type:'title',title:'Айға'}))
  const saved=decodeProject(bytes)
  assert.equal(saved.v,2)
  assert.equal(saved.title,'Айға')
  assert.deepEqual(saved.extensions.other,{v:2099})
  assert.deepEqual(saved.extensions[lunar],run)
  assert(isLunarProject(saved.extensions[lunar]))
  assert(!isLunarProject({...run,run:{...run.run,charge:999}}))
})

test('one opaque block keeps the earlier board and a new continuous-flight receipt together',()=>{
  const block='lunar-studio-v1'
  const design=starterDesign()
  const old={...emptyLunarProject(),design,run:startRun(design),forecast:4}
  const flight=advanceFlight(design,startFlight(design),{x:1,y:1,z:1},.1)
  assert(flight.x>0&&flight.y>0&&flight.z>0)
  const p=newToolProject('Жерден Айға',{'bagyt-work-kind-v1':'lunar',[block]:old},'two-lunar-formats')
  const result=decodeProject(encodeProject(setProjectExtension(p,block,{...old,flight,flightForecast:9})))
  const saved=result.extensions[block]
  assert(isLunarProject(saved))
  assert.deepEqual(saved.run,old.run)
  assert.deepEqual(saved.flight,flight)
  assert.equal(saved.flightForecast,9)
})
