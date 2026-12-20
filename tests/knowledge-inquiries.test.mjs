import assert from 'node:assert/strict'
import {test} from 'node:test'
import {inquiries,inquiryEdges,inquiryFor,sketchTime,roomArchive} from '../packages/workspace/src/knowledge-inquiries-data.ts'
import {archives,sourceOutcome,newPractice,civicOutcome,recordPractice,decodePracticeShelf} from '../packages/workspace/src/knowledge-activity.ts'
import {courses} from '../packages/workspace/src/learning-catalog.mjs'

const cases=[
 ['reader-date','notice-facts','poster-lab','museum-role'],
 ['time-return','opportunity-cost','fair-route','transport-role'],
 ['poster-focus','cover-contrast','poster-lab','design-role'],
 ['public-evidence','history-label','source-trace','museum-role'],
]
test('ATLAS-01.04: each distinct question has both locales, a published lesson, a local task and a role',()=>{
 const lessons=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons))
 assert.deepEqual(inquiries.map(q=>q.id),cases.map(([id])=>id))
 assert.equal(inquiryFor('unknown-question'),undefined)
 for(const [id,lesson,work,role] of cases){
  const row=inquiryFor(id)
  assert.equal(row.kind,'question')
  assert.equal(row.revision,1)
  assert.deepEqual(row.action,{kind:'lesson',id:lesson})
  assert.equal(lessons.filter(l=>l.id===lesson).length,1)
  for(const label of [row.title,row.summary,row.mechanism,row.check,row.topic,row.source.label]){
   assert(label.ru.trim()&&label.kk.trim()&&label.ru!==label.kk)
  }
  assert.equal(new URL(row.source.href).protocol,'https:')
  assert.equal(newPractice(row.activity).kind,work)
  const links=inquiryEdges.filter(([a])=>a===id).map(([,b])=>b)
  assert.equal(links.length,new Set(links).size)
  assert(links.includes(role)&&links.includes(work)&&!links.includes(id))
 }
})

test('delay, tie and opportunity lost use the notebook rules without a route with stairs',()=>{
 for(let delay=0;delay<=8;delay++){
  const rows=sketchTime(delay)
  assert.deepEqual(rows.map(r=>[r.id,r.total,r.remaining]),[['b',16+delay,8-delay],['c',18,6]])
  const max=Math.max(...rows.map(r=>r.remaining))
  const expected=rows.filter(r=>r.remaining===max).map(r=>r.id)
  const work={...newPractice('fair-route'),delay}
  assert.deepEqual(civicOutcome(work).answers,expected)
  assert.equal(civicOutcome({...work,choice:'a'}).state,'revise')
 }
 for(const bad of [-1,9,1.5,NaN,Infinity,'2',null])assert.throws(()=>sketchTime(bad),RangeError)
})

test('public opening cannot be established from a plan or the later anniversary alone',()=>{
 assert.equal(roomArchive,archives[0])
 assert.deepEqual(roomArchive.documents.map(doc=>[doc.id,doc.date]),[['D1',1974],['D2',1976],['D3',1981]])
 const draft={...newPractice('source-trace'),date:1976}
 for(const doc of roomArchive.documents)
  assert.equal(sourceOutcome({...draft,source:doc.id}),doc.id==='D2'?'supported':'evidence')
 assert.equal(sourceOutcome({...draft,date:1974,source:'D1'}),'date')
})

test('the same contrast cannot grade meaning or composition; old work stays independent',()=>{
 const draft={...newPractice('poster-lab'),foreground:'#000000',headline:'Встреча',body:'Завтра в 11:00'}
 const save=id=>recordPractice({id,date:'2026-12-17T05:00:00Z',title:id},draft,true)
 const a=save('relative')
 draft.body='9 мая в 11:00'
 const b=save('fixed')
 draft.headline='17:00';draft.body='Выставка «Сәуле»'
 const c=save('time')
 ;[draft.headline,draft.body]=[draft.body,draft.headline]
 const d=save('title')
 const restored=decodePracticeShelf(JSON.stringify([a,b,c,d]),'poster-lab')
 assert.deepEqual(restored.map(s=>s.draft.body),['Завтра в 11:00','9 мая в 11:00','Выставка «Сәуле»','17:00'])
 for(const s of restored)assert.deepEqual(s.measurement,{model:'contrast-srgb-v1',ratio:21,passes:true,reviewed:true})
})
