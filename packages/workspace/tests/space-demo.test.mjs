import test from 'node:test'
import assert from 'node:assert/strict'
import {createSpaceDemo,spaceDemoTitle} from '../src/space-demo.ts'
import {comparisonKind,replayAttempt} from '../src/space-experiments.ts'
import {analyze} from '../src/space-engineering.ts'
import {DT} from '../src/space-physics.ts'
import {emptySpaceProject,isSpaceJournal,isSpaceProject,SPACE_JOURNAL_KEY,SPACE_LAB_KEY} from '../src/space-project.ts'
import {decodeProject,encodeProject,newToolProject} from '../../project-domain/src/index.ts'

for(const lang of ['ru','kk'])test('Demo · '+lang+' uses independent editable work and a controlled trace, not reported outcomes',()=>{
  const {project,journal}=createSpaceDemo(lang)
  const name=spaceDemoTitle(lang)
  const text=encodeProject(newToolProject(name,{[SPACE_LAB_KEY]:project,[SPACE_JOURNAL_KEY]:journal,'space-demo-v1':true}))
  const restored=decodeProject(text).extensions
  assert.ok(isSpaceProject(restored[SPACE_LAB_KEY]))
  assert.ok(isSpaceJournal(restored[SPACE_JOURNAL_KEY]))
  assert.equal(restored['space-demo-v1'],true)
  assert.ok(new TextEncoder().encode(text).byteLength<32*1024)
  const [a,b]=restored[SPACE_LAB_KEY].attempts
  assert.equal(a.ticks*DT,20)
  assert.equal(comparisonKind(a,b),'controlled')
  assert.deepEqual(a.commands,b.commands)
  assert.equal(a.commands.length,1)
  assert.deepEqual(a.design.parts.map(p=>p.kind==='tank'?{...p,fill:.5}:p),b.design.parts)
  const full=replayAttempt(a),half=replayAttempt(b)
  assert.deepEqual(half.flight,replayAttempt(a,b.design).flight)
  assert.equal(full.flight.burned,half.flight.burned)
  assert.equal(full.flight.time,half.flight.time)
  assert.equal(half.flight.time,20)
  assert.ok(half.samples.length>100)
  const heights=[full,half].map(r=>r.samples.at(-1).data.altitude)
  assert.ok(heights[1]>heights[0]&&heights[0]>0)
  assert.equal(journal[0].attemptId,b.id)
  const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:1})
  for(const h of heights)assert.ok(journal[0].observation.includes(fmt.format(h)))
  for(const item of [name,...project.designs.map(d=>d.name),a.notes,a.hypothesis,b.notes,b.hypothesis,
    journal[0].prediction,journal[0].observation,journal[0].question])assert.match(item,/^Демо · /)
  assert.equal(project.current,null)
  assert.ok(analyze(project.design).canLaunch)
  const own=replayAttempt(b,project.design).samples.at(-1).data.altitude
  assert.ok(own>heights[0]&&own<heights[1])
  project.design.parts.find(p=>p.kind==='tank').fill=.25
  assert.equal(project.attempts[0].design.parts.find(p=>p.kind==='tank').fill,1)
  assert.equal(project.attempts[1].design.parts.find(p=>p.kind==='tank').fill,.5)
  const copy=createSpaceDemo(lang)
  assert.notEqual(copy.project.attempts[0].id,a.id)
  assert.notEqual(copy.journal[0].id,journal[0].id)
  assert.equal(copy.project.design.parts.find(p=>p.kind==='tank').fill,.75)
  assert.deepEqual(emptySpaceProject().design.parts,[])
})
