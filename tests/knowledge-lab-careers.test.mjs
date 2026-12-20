import {test} from 'node:test'
import assert from 'node:assert/strict'
import {labCareers,labCareerFor,labCareerEdges,labPlaces} from '../packages/workspace/src/knowledge-lab-careers-data.ts'
import {careers} from '../packages/workspace/src/knowledge-careers-data.ts'
import {courses,careerLesson} from '../packages/workspace/src/learning-catalog.mjs'
import {labTracks} from '../packages/workspace/src/learning-lab-tracks.mjs'

const expected=[
 ['work-astronomy','stellar-distance','twice-distance','space','choice'],
 ['work-engineering','conveyor-motion','belt-distance','engineering','numeric'],
 ['work-mechatronics','sorter-observation','trace','engineering','choice'],
 ['work-electronics','virtual-circuit','current','engineering','numeric'],
 ['work-programming','logic-condition','threshold-code','intelligence','rule'],
 ['work-analysis','sample-variation','sample-result','intelligence','choice'],
 ['work-architecture','plan-scale','ground','workshop','numeric'],
 ['work-design','cover-contrast','transfer','workshop','choice'],
]
const lessons=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons))
test('CAREER-02.03: exactly the eight required roles, each with its original admitted task',()=>{
 assert.deepEqual(labCareers.map(r=>r.id),expected.map(([id])=>id))
 assert.equal(labCareerFor('constructor'),undefined)
 assert.equal(labCareerFor('work-unknown'),undefined)
 for(const [id,lesson,task,place,kind] of expected){
  const r=labCareerFor(id)
  assert.equal(r.kind,'work-action')
  assert.deepEqual(r.action,{kind:'lesson',id:lesson})
  assert.equal(r.task,task)
  assert.equal(r.place,place)
  const matches=lessons.filter(l=>l.id===lesson)
  assert.equal(matches.length,1,lesson)
  const [entry]=matches,criteria=entry.tasks.filter(x=>x.id===task)
  assert.equal(criteria.length,1,task)
  assert.equal(criteria[0].kind,kind,task)
  for(const lang of ['ru','kk']) assert.equal(careerLesson(lesson,lang)?.title,entry.title[lang])
  for(const text of [r.role,r.title,r.summary,r.mechanism,r.check,criteria[0].prompt]){
   assert(text.ru.trim()&&text.kk.trim(),id)
  }
  assert.notEqual(r.mechanism.ru,r.mechanism.kk,id)
  assert(labPlaces[place].ru&&labPlaces[place].kk)
 }
})
test('unchanged course/runtime entry points; existing competence and question records are not duplicates',()=>{
 for(const r of labCareers){
  assert(!careers.some(c=>c.id===r.id))
  const edges=labCareerEdges.filter(([a])=>a===r.id).map(([,b])=>b)
  assert(edges.length>=2);assert.equal(new Set(edges).size,edges.length)
  assert(!edges.includes(r.id))
 }
 const lesson=id=>lessons.find(l=>l.id===labCareerFor('work-'+id).action.id)
 for(const [id,key] of [['astronomy','space'],['engineering','engineering'],['analysis','intelligence']]){
  const r=labCareerFor('work-'+id)
  assert.equal(r.action.id,labTracks[key].final)
  assert(labTracks[key].steps.some(p=>p.lesson===r.action.id&&p.id===r.task))
 }
 for(const id of ['engineering','mechatronics','electronics']) assert.equal(lesson(id).studio.lab,'engineering')
 assert.equal(lesson('astronomy').studio.tool,'photometry')
 assert.equal(lesson('programming').studio.lab,'intelligence')
 assert.equal(lesson('design').practice.route,'cover:design')
 assert.equal(labCareerFor('work-design').workshop,'cover')
 assert.equal(labCareerFor('work-architecture').workshop,'plan')
 assert.equal(labCareerFor('work-architecture').profile,'profession:plan')
})
