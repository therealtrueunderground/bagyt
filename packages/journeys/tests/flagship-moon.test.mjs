import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compareMoonPositions,lunarCycle,lunarLight,lunarSample} from '../src/flagship-moon-model.ts'

test('new, both quarters and full agree with the observer geometry',()=>{
  for(const [turn,expected] of [[0,0],[.25,.5],[.5,1],[.75,.5],[1,0],[-.25,.5]]){
    const {x,z,illuminated}=lunarLight(turn)
    assert.ok(Math.abs(illuminated-expected)<1e-12)
    assert.ok(Math.abs(Math.hypot(x,z)-1)<1e-12)
  }
  assert.ok(lunarLight(.25).x>0 && lunarLight(.75).x<0)
  assert.ok(lunarCycle>29.5 && lunarCycle<29.6)
})

test('independent discrete disc count matches calculated area',()=>{
  for(const fraction of [.1,.2,.3,.4,.5,.6,.7,.8,.9]){
    const {x,z,illuminated}=lunarLight(fraction)
    let count=0, lit=0
    for(let i=-100;i<=100;i++)for(let j=-100;j<=100;j++){
      const px=i/100, py=j/100, pz2=1-px*px-py*py
      if(pz2<0)continue
      count++
      if(px*x+Math.sqrt(pz2)*z>0)lit++
    }
    assert.ok(Math.abs(lit/count-illuminated)<.005)
  }
  assert.deepEqual(lunarSample(0,0),{x:0,z:1,u:.5,v:.5})
  assert.equal(lunarSample(1,1),null)
})

test('all slider pairs distinguish the same phase, mirrored equal light and unequal light',()=>{
  const totals = {same:0,mirrored:0,different:0}
  for(let first=0;first<=100;first++) for(let second=0;second<=100;second++){
    const outcome=compareMoonPositions(first,second)
    totals[outcome]++
    const a=lunarLight(first/100), b=lunarLight(second/100)
    assert.equal(outcome!=='different',Math.abs(a.illuminated-b.illuminated)<1e-10)
    if(outcome==='mirrored') assert.ok(a.x*b.x<0)
  }
  assert.deepEqual(totals,{same:103,mirrored:98,different:10_000})
  assert.equal(compareMoonPositions(0,100),'same')
  assert.equal(compareMoonPositions(20,80),'mirrored')
})
