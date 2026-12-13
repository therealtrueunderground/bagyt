import test from 'node:test'
import assert from 'node:assert/strict'
import {books, cube, edges, libraryWalk, walks} from '../src/lunar-education-model.ts'

test('centimetre cubes count hidden cells too; doubling an edge gives eight times the volume',()=>{
  assert.deepEqual(edges.map(cube), [
    {layer:1,volume:1}, {layer:4,volume:8}, {layer:9,volume:27}, {layer:16,volume:64}
  ])
})

test('library walk: a 3-4-5 corner and an out-and-back walk give different path and displacement',()=>{
  assert.deepEqual(walks.map(walk=>libraryWalk(walk,6)), [
    {dx:3,dy:0,distance:3,magnitude:3,speed:0.5}, {dx:3,dy:4,distance:7,magnitude:5,speed:7/6},
    {dx:0,dy:0,distance:6,magnitude:0,speed:1}
  ])
  assert.deepEqual(libraryWalk('return',12),{dx:0,dy:0,distance:6,magnitude:0,speed:0.5})
})

test('one and two books: gravity changes between surfaces, inertia does not; round only the readout',()=>{
  const cases = [books('earth',1),books('moon',1),books('earth',2),books('moon',2)]
  assert.deepEqual(cases.map(x=>x.gravity.toFixed(2)), ['9.81','1.62','19.61','3.25'])
  assert.deepEqual(cases.map(x=>x.acceleration), [2,2,1,1])
})
