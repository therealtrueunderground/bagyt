import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createStudioLifetime} from '../packages/workspace/src/studio-lifetime.ts'
import {createStudioDocument} from '../packages/workspace/src/studio-document-core.ts'
import {emptyGeometry,isGeometry,measure,trialOf} from '../packages/workspace/src/geometry-domain.ts'
import {studyFor,studyFromHash,validateStudyPaths} from '../packages/workspace/src/knowledge-core.ts'
import {v1Node} from '../packages/journeys/src/v1-graph.ts'
import {courses} from '../packages/workspace/src/learning-catalog.mjs'
test('registered educational directions resolve to existing bilingual Atlas, lessons and tools without dynamic imports from data',()=>{
 const lessonIds=new Set(courses.flatMap(c=>c.modules.flatMap(m=>m.lessons.map(l=>l.id))))
 assert(validateStudyPaths({atlas:id=>!!v1Node(id,'ru')&&!!v1Node(id,'kk'),lesson:id=>lessonIds.has(id),tool:id=>['spatial','astro-research','int-research','motion-lab'].includes(id)}))
 assert.equal(studyFromHash('#knowledge/lunar-light').theory,'moon-phases')
 assert.equal(studyFromHash('#knowledge/future'),undefined)
 assert.equal(studyFor({kind:'cover'}).id,'reading-cover')
})
test('lifecycle owns resources once, isolates failure, suspends and resumes, and cleans late claims',()=>{
 const trace=[]
 const lease=createStudioLifetime(code=>trace.push(code))
 const release=lease.own({suspend:()=>trace.push('a-pause'),resume:()=>trace.push('a-continue'),dispose:()=>trace.push('a-dispose')})
 lease.own({suspend:()=>{throw Error('non-user fixture')},dispose:()=>trace.push('b-dispose')})
 assert.equal(lease.phase(),'initializing')
 assert(lease.visibility(false));assert(!lease.visibility(false));assert(lease.visibility(true))
 const late=lease.own({suspend:()=>trace.push('late-pause'),resume:()=>trace.push('late-continue'),dispose:()=>trace.push('late-dispose')})
 assert.equal(lease.phase(),'suspended')
 assert(lease.visibility(false));release();release();lease.dispose();lease.dispose();late()
 lease.own({dispose:()=>trace.push('disposed-after-close')})
 assert.equal(lease.signal.aborted,true);assert(!lease.visibility(false))
 assert.deepEqual(trace,['a-pause','resource-suspend','late-pause','a-continue','late-continue','a-dispose','late-dispose','b-dispose','disposed-after-close'])
})
test('journal amendment survives both directions of history and acknowledgements without changing older observation',()=>{
 const base=emptyGeometry()
 const work=createStudioDocument(base,isGeometry,undefined,(old,live)=>({...old,...(live.journal?{journal:live.journal}:{})}))
 const first=trialOf(base,'first','2026-12-16T12:00:00.000Z','six','seven')
 const withVector={...base,b:{x:0,y:3}}
 assert(work.write(withVector))
 assert(work.write({...withVector,journal:[first]},false))
 assert.equal(measure(work.value()).d,5)
 assert(work.undo())
 assert.equal(measure(work.value()).projection,7)
 assert.deepEqual(work.value().journal,[first])
 assert(work.undo(true));assert.equal(measure(work.value()).projection,3)
 assert.deepEqual(measure(work.value().journal[0].setup),measure(base))
 assert.equal(isGeometry({...base,journal:[first,first]}),false)
})

