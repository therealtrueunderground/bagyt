import assert from 'node:assert/strict'
import {test} from 'node:test'
import {careers,careerFor,careerEdges,workshopArchive,originDecision,trim,preflight,validMillimetres,deskDays,times,deskDecision} from '../packages/workspace/src/knowledge-careers-data.ts'
import {courses} from '../packages/workspace/src/learning-catalog.mjs'
import {archives,newPractice,recordPractice,decodePracticeShelf} from '../packages/workspace/src/knowledge-activity.ts'

const rows=[
 ['archive-role','source-trace','history-draft','museum-role','25-4011.00'],
 ['prepress-role','poster-lab','cover-contrast','design-role','51-5111.00'],
 ['reception-role','poster-lab','two-language-poster','design-role','43-6013.00'],
]
test('CAREER-02.04: real roles, skill and responsibility, distinct paths to published lessons and local work',()=>{
 const lessons=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons))
 assert.deepEqual(careers.map(r=>r.id),rows.map(r=>r[0]))
 assert.equal(careerFor('not-a-role'),undefined)
 for(const [id,activity,lesson,next,code] of rows){
  const r=careerFor(id)
  assert.equal(r.kind,'profession');assert.equal(r.revision,1)
  for(const key of ['field','title','summary','tools','limit','mechanism','check','next']){
   assert(r[key].ru.trim()&&r[key].kk.trim(),key)
  }
  assert.notEqual(r.check.ru,r.check.kk)
  assert.equal(r.activity,activity)
  assert.equal(newPractice(activity).kind,activity)
  assert.deepEqual(r.action,{kind:'lesson',id:lesson})
  assert.equal(lessons.filter(l=>l.id===lesson).length,1)
  assert.equal(r.source.href,'https://www.onetonline.org/link/summary/'+code)
  const edges=careerEdges.filter(([a])=>a===id).map(([,b])=>b)
  assert(edges.includes(activity)&&edges.includes(next))
  assert(!edges.includes(id));assert.equal(edges.length,new Set(edges).size)
 }
 for(const lang of ['ru','kk']){
  assert.equal(careerFor('archive-role').method.href[lang],'https://career.enbek.kz/'+lang+'/professionalstandart/1712/11245')
  assert.equal(new URL(careerFor('prepress-role').method.href[lang]).hostname,'helpx.adobe.com')
 }
})

test('one archival report, one derivative: preserve the rejected hypothesis alongside the correction',()=>{
 assert.equal(workshopArchive,archives[1])
 assert.equal(originDecision('S2',''),'missing')
 assert.equal(originDecision('D2','copy'),'missing')
 assert.equal(originDecision('S1','copy'),'plan')
 assert.equal(originDecision('S3','copy'),'reprint')
 assert.equal(originDecision('S2','independent'),'dependent')
 assert.equal(originDecision('S2','copy'),'ready')
 const draft={...newPractice('source-trace'),archive:1,date:1993,source:'S3',line:'S3 · 1996'}
 const save=id=>recordPractice({id,title:id,date:'2026-12-17T06:00:00Z'},draft,true)
 const first=save('A')
 draft.source='S2';draft.line='S2 · 1993 → S3 · 1996'
 const pair=decodePracticeShelf(JSON.stringify([first,save('B')]),draft.kind)
 assert.deepEqual(pair.map(x=>x.measurement.state),['evidence','supported'])
 assert.equal(pair[0].draft.line,'S3 · 1996')
})

test('print dimensions: use both edges, distinguish orientation, never truncate or score malformed input',()=>{
 assert.deepEqual(trim,{width:148,height:210})
 assert.deepEqual(preflight('148','210',3),{width:154,height:216,dx:-6,dy:-6})
 assert.deepEqual(preflight('216','154',3),{width:154,height:216,dx:62,dy:-62})
 for(let b=0;b<=5;b++){
  const width=148+2*b,height=210+2*b
  assert.deepEqual(preflight(String(width),String(height),b),{width,height,dx:0,dy:0})
  assert.equal(preflight(String(width-1),String(height),b).dx,-1)
 }
 assert(validMillimetres('1'));assert(validMillimetres('500'))
 for(const bad of ['',' ','-1','0','501','1000','1.5','1e2','+2','−1',null,Infinity,123]){
  assert.equal(preflight(bad,'210',0),null);assert.equal(preflight('148',bad,0),null)
 }
 for(const bad of [NaN,3.5,-1,6,'2',null])assert.equal(preflight('148','210',bad),null)
})

test('only the two fictional public desk times are accepted; invalid time, stale exception and unknown day are rejected',()=>{
 assert.deepEqual(deskDays,[{day:'12',from:'10:30',to:'15:00'},{day:'13',from:'09:00',to:'17:00'}])
 assert.equal(deskDecision('12','17:00','17:00'),'order')
 assert.equal(deskDecision('12','15:00','10:30'),'order')
 assert.equal(deskDecision('12','09:00','17:00'),'mismatch')
 assert.equal(deskDecision('13','10:30','15:00'),'mismatch')
 assert.equal(deskDecision('13','09:01','17:00'),'missing')
 assert.equal(deskDecision('14','09:00','17:00'),'missing')
 assert.equal(deskDecision('12','','15:00'),'missing')
 for(const row of deskDays){
  const valid=times.flatMap(start=>times.flatMap(end=>deskDecision(row.day,start,end)==='ready'?[[start,end]]:[]))
  assert.deepEqual(valid,[[row.from,row.to]])
 }
})
