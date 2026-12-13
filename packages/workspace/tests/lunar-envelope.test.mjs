import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,decodeProject,encodeProject,newToolProject,setProjectExtension} from '../../project-domain/src/index.ts'
import {emptyLunarProject,isLunarProject,starterDesign,startRun} from '../src/lunar-model.ts'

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
