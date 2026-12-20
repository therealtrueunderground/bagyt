import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createStudioDocument} from '../packages/workspace/src/studio-document-core.ts'
import {emptyPhotometry,isPhotometry,lightFlux,photometryRead,recordLight} from '../packages/workspace/src/astronomy-photometry-domain.ts'
import {emptyAstronomy,isAstronomy} from '../packages/workspace/src/astronomy-domain.ts'

const valid=x=>x&&Number.isFinite(x.x)
test('a gesture, a no-op gesture, new edits after undo and save acknowledgement',()=>{
 const d=createStudioDocument({x:0},valid)
 d.write({x:2})
 d.write({x:4},'drag');d.write({x:5},'drag')
 assert.equal(d.snapshot().old.length,2)
 d.finishGroup();assert(d.undo());assert.equal(d.value().x,2)
 assert(d.undo(true));assert.equal(d.value().x,5)
 d.write({x:7},'drag');d.write({x:5},'drag');d.write({x:6},'drag');d.finishGroup()
 assert(d.undo());assert.equal(d.value().x,5)
 const t=d.stage()
 d.write({x:8},'drag')
 assert.equal(d.snapshot().next.length,0)
 assert(d.acknowledge(t));assert.equal(d.snapshot().committed.x,5);assert.equal(d.value().x,8);assert(d.snapshot().dirty)
 assert(!d.acknowledge(t))
 assert.throws(()=>d.write({x:NaN}),/invalid/)
 assert.equal(d.value().x,8)
})
test('relative photometry doubling, mock background, and intrinsic luminosity degeneracy',()=>{
 const p=emptyPhotometry()
 assert.equal(lightFlux({luminosity:1,distance:2},.05).clean,.25)
 assert.equal(photometryRead({...p.setup,subtract:true}).ratio,4)
 assert.ok(photometryRead(p.setup).ratio<4)
 const sameFlux={...p.setup,b:{distance:4,luminosity:4}}
 assert.equal(photometryRead(sameFlux).ratio,1)
 assert(!isPhotometry({...p,setup:{...p.setup,a:{distance:0,luminosity:1}}}))
 assert(!isPhotometry({...p,setup:{...p.setup,background:Infinity}}))
 assert(isAstronomy(emptyAstronomy()))
 assert(!isAstronomy({...emptyAstronomy(),photometry:{version:7}}))
})
test('journal validates independent conditions and makes a frozen-by-value repeatable snapshot',()=>{
 const base=emptyPhotometry(),at='2026-12-16T12:00:00.000Z'
 assert.throws(()=>recordLight(base,'test',at),/notes/)
 const named={...base,question:'Почему?',prediction:'Неравное показание',conclusion:'Фон меняет отношение'}
 assert.throws(()=>recordLight({...named,setup:{...named.setup,b:named.setup.a}},'test',at),/same/)
 const trial=recordLight(named,'test',at)
 assert(isAstronomy({...emptyAstronomy(),photometry:trial}))
 assert.notEqual(trial.trials[0].setup.a,named.setup.a)
 assert.equal(photometryRead(trial.trials[0].setup).rawRatio,photometryRead(named.setup).rawRatio)
 named.setup.a.distance=3
 assert.equal(trial.trials[0].setup.a.distance,2)
 assert.throws(()=>recordLight(trial,'test',at),/limit/)
 assert(!isPhotometry({...trial,trials:[trial.trials[0],trial.trials[0]]}))
})
