import test from 'node:test'
import assert from 'node:assert/strict'
import {admittedFrame,frameAfter} from '../src/media-timeline-model.ts'
import {relativePointFlux} from '../src/relative-light.ts'

test('exact endpoints and independent move backwards are stable',()=>{
 assert.deepEqual([0,20,1,0].map(x=>admittedFrame(x,20)),[0,20,1,0])
 for(const invalid of [NaN,Infinity,21,-1,1.1,'3',null,undefined])assert.equal(admittedFrame(invalid,20),null)
})
test('elapsed time reaches the true last frame without looping or committing a new starting point',()=>{
 assert.deepEqual([0,139,140,280,2000,2800,6800].map(x=>frameAfter(0,x,20,2800)),[0,0,1,2,14,20,20])
 assert.equal(frameAfter(10,140,20,2800),11)
 assert.equal(frameAfter(10,1400,20,2800),20)
})
test('distance, not visual glow, controls the common measured result',()=>{
 assert.equal(relativePointFlux(2,1),.25);assert.equal(relativePointFlux(4,1),.0625)
 assert.equal(relativePointFlux(2,1)/relativePointFlux(4,1),4)
 assert.equal(relativePointFlux(4,2),.125)
})
