import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readLightLaunch} from '../src/light-launch.ts'
test('published Light tour choices work on both real Web mount paths and only there',()=>{
 const base='http://127.0.0.1:46523'
 for(const mount of ['/','/app/'])for(const lang of ['ru','kk'])for(const depth of [40,60]){
  const valid=new URL(base+mount+'?lang='+lang+'&topic=phenomenon%3Alight&depth='+depth+'#atlas')
  assert.equal(readLightLaunch(valid),depth)
  for(const change of [
   u=>u.pathname='/other/',u=>u.hash='#workshop',u=>u.searchParams.set('depth','42'),
   u=>u.searchParams.append('depth','60'),u=>u.searchParams.append('topic','phenomenon:light'),
   u=>u.searchParams.append('slot','anything'),u=>u.searchParams.set('lang','other'),
   u=>u.searchParams.set('topic','phenomenon:space-earth')
  ]){
   const invalid=new URL(valid);change(invalid);assert.equal(readLightLaunch(invalid),undefined)
  }
 }
})
