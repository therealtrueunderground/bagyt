import {test} from 'node:test'
import assert from 'node:assert/strict'
import {attitudeAngles} from '../src/space-attitude.ts'
import {emptyDesign,addPart,analyze} from '../src/space-engineering.ts'
import {launch,telemetry,moonPosition,MOON_RADIUS} from '../src/space-physics.ts'

const vehicle=analyze(['command','tank','engine'].reduce((d,k)=>addPart(d,k),emptyDesign())).vehicle
const pad=launch(vehicle)
const read=state=>attitudeAngles(state,telemetry(vehicle,state))
test('standing still does not invent a velocity marker or flight angle',()=>{
  assert.deepEqual(read(pad),{nose:90,track:null,error:null})
})
test('same elevation does not mean same direction: include out-of-plane motion',()=>{
  const craft={...pad,nose:{x:1,y:0,z:0},velocity:{x:0,y:0,z:20}}
  assert.deepEqual(read(craft),{nose:0,track:0,error:90})
  assert.deepEqual(read({...craft,velocity:{x:-20,y:0,z:0}}),{nose:0,track:0,error:180})
})
test('Moon horizon and velocity both follow the selected reference body',()=>{
  const position={...moonPosition(0),x:MOON_RADIUS}
  const craft={...pad,position,body:'moon',nose:{x:1,y:0,z:0}}
  // Subtract the geocentric velocity of the moving reference body.
  const drift=telemetry(vehicle,craft).velocity
  const velocity={x:-drift.x-30,y:40,z:0}
  const {nose,track,error}=read({...craft,velocity})
  assert.equal(nose,90)
  assert(Math.abs(track+36.86989765)<1e-6)
  assert(Math.abs(error-126.86989765)<1e-6)
})
