import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isSpatialCue,inspectSpatialCue,supportsSpatialCue} from '../src/spatial-component-behavior.ts'
const cue={version:1,kind:'appearance',source:'output',signal:'READY',when:1,colour:'#38c993',question:'Сравни цвет при 0 и 1.'}
test('a missing name is not false; observed output is different from input',()=>{
 assert(isSpatialCue(cue));assert(supportsSpatialCue('box'));assert(!supportsSpatialCue('switch'))
 assert.deepEqual(inspectSpatialCue(cue,undefined,{},{READY:true}),{state:'editing'})
 assert.deepEqual(inspectSpatialCue(cue,0,{},{READY:true}),{state:'waiting'})
 assert.deepEqual(inspectSpatialCue(cue,9,{READY:true},{}),{state:'missing'})
 assert.deepEqual(inspectSpatialCue(cue,9,{READY:true},{READY:false}),{state:'inactive',bit:0})
 assert.deepEqual(inspectSpatialCue(cue,9,{READY:false},{READY:true}),{state:'active',colour:cue.colour,bit:1})
 assert.deepEqual(inspectSpatialCue({...cue,when:0,source:'input'},9,{READY:false},{READY:true}),{state:'active',colour:cue.colour,bit:0})
 assert.deepEqual(inspectSpatialCue(cue,9,{},Object.create({READY:true})),{state:'missing'})
})
test('closed versioned schema cannot carry an action, code, links or protected register',()=>{
 for(const patch of [{version:2},{kind:'run-function'},{code:'not a supported field'},{source:'network'},
  {signal:'READY!'},{signal:'M_CACHE'},{signal:'TRUE'},{colour:'red'},{colour:'var(--x)'},{when:2},{when:'0'},{question:''}]){
  assert.equal(isSpatialCue({...cue,...patch}),false,JSON.stringify(patch))
 }
})
