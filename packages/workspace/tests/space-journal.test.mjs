import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decodeProject,encodeProject,MAX_PROJECT_BYTES,newToolProject,setProjectExtension} from '../../project-domain/src/index.ts'
import {addPart,analyze,emptyDesign} from '../src/space-engineering.ts'
import {MAX_ATTEMPTS,recordTick,replayAttempt,startAttempt} from '../src/space-experiments.ts'
import {launch,step} from '../src/space-physics.ts'
import {addJournalEntry,emptySpaceProject,isSpaceJournal,isSpaceProject,JOURNAL_LIMIT,JOURNAL_TEXT_LIMIT,MAX_DESIGNS,prepareSpaceProject,readSpaceJournal,SPACE_JOURNAL_KEY,SPACE_LAB_KEY} from '../src/space-project.ts'

const design=['command','tank','engine'].reduce((d,k)=>addPart(d,k),emptyDesign())
const roundtrip=(project,journal)=>decodeProject(encodeProject(newToolProject('Журнал',{[SPACE_LAB_KEY]:project,[SPACE_JOURNAL_KEY]:journal}))).extensions
function experiment(){
  const a=startAttempt(design,100,'Жеңіл аппарат биігірек көтеріледі')
  const vehicle=analyze(design).vehicle, u={throttle:1,stabilize:true}
  let f=launch(vehicle)
  for(let i=0;i<40;i++){f=step(vehicle,f,u);recordTick(a,u,f)}
  return a
}

test('legacy extension stays untouched until an entry is made; private notebook travels with the project and edits round-trip',()=>{
  const legacy=emptySpaceProject()
  const original='{"v":2,"id":"notebook","title":"Журнал","extensions":{"bagyt-work-kind-v1":"lunar","space-lab-v1":'+JSON.stringify(legacy)+',"future":{"n":9007199254740993}}}'
  const old=decodeProject(original)
  assert.equal(encodeProject(old),original)
  const [entry]=addJournalEntry([],old.extensions[SPACE_LAB_KEY])
  assert.equal(entry.attemptId,null)
  assert(!Object.hasOwn(old.extensions,SPACE_JOURNAL_KEY))
  const first={...entry,prediction:'Если добавить массу?',observation:'Көрсеткіш: 0 м\nБақылау 🌒',question:'<a href="x">Как проверить?</a>'}
  assert(isSpaceJournal([first]))
  assert(!isSpaceProject({...legacy,journal:[first]}),'R9 must not see any new properties in the main block')
  const bytes=encodeProject(setProjectExtension(old,SPACE_JOURNAL_KEY,[first]))
  assert(bytes.includes('"future":{"n":9007199254740993}'))
  const other=decodeProject(bytes)
  assert.deepEqual(other.extensions[SPACE_JOURNAL_KEY],[first])
  assert.deepEqual(other.extensions[SPACE_LAB_KEY],legacy)
  assert(isSpaceProject(other.extensions[SPACE_LAB_KEY]))
  // A legacy client edits only the supported main block. The sidecar must
  // survive that edit, before the new client writes a second notebook draft.
  const oldClientEdit=setProjectExtension(other,SPACE_LAB_KEY,{...legacy,design})
  assert.deepEqual(oldClientEdit.extensions[SPACE_JOURNAL_KEY],[first])
  const second={...first,question:'Неге?'}
  const exported=encodeProject(setProjectExtension(oldClientEdit,SPACE_JOURNAL_KEY,[second]))
  assert(exported.includes('"future":{"n":9007199254740993}'))
  assert.deepEqual(decodeProject(exported).extensions[SPACE_JOURNAL_KEY],[second])
  assert.deepEqual(decodeProject(exported).extensions[SPACE_LAB_KEY].design,design)
  assert.equal(encodeProject(old),original)
  assert.deepEqual(other.extensions[SPACE_JOURNAL_KEY],[first])
  assert.deepEqual(setProjectExtension(oldClientEdit,SPACE_JOURNAL_KEY,[]).extensions[SPACE_JOURNAL_KEY],[])
})

test('link follows the actual run across pause, archive and reorder; deleting the run preserves the text without repointing it',()=>{
  const first=experiment(),second=experiment(),base={...emptySpaceProject(),design,attempts:[first],current:second}
  const link=addJournalEntry([],base)
  assert.equal(link[0].attemptId,second.id)
  link[0].observation='смотрю на время и высоту'
  const archived=roundtrip({...base,current:null,attempts:[second,first]},link)
  const lab=archived[SPACE_LAB_KEY]
  assert(isSpaceProject(lab))
  assert(isSpaceJournal(archived[SPACE_JOURNAL_KEY]))
  assert.equal(archived[SPACE_JOURNAL_KEY][0].attemptId,lab.attempts[0].id)
  assert.deepEqual(replayAttempt(lab.attempts[0]).flight,replayAttempt(second).flight)
  assert.deepEqual(lab.attempts,[second,first])
  const kept=roundtrip({...lab,attempts:[first]},link)
  assert(isSpaceJournal(kept[SPACE_JOURNAL_KEY]))
  assert.deepEqual(kept[SPACE_JOURNAL_KEY],link)
  assert.notEqual(kept[SPACE_JOURNAL_KEY][0].attemptId,first.id)
  const updated=addJournalEntry(kept[SPACE_JOURNAL_KEY],kept[SPACE_LAB_KEY])
  assert.equal(updated[1].attemptId,first.id)
  assert.equal(kept[SPACE_JOURNAL_KEY].length,1)
})

test('invalid journal material is rejected independently; future fields stay intact when the laboratory changes',()=>{
  const project=emptySpaceProject(),[entry]=addJournalEntry([],project)
  const bads=[null,undefined,{},new Array(1),[null],[entry,entry],[{...entry,id:'short'}],[{...entry,attemptId:7}],
    [{...entry,attemptId:'<html>'}],[{...entry,question:false}],[{...entry,question:{html:'<p>'}}],
    [{...entry,prediction:'x'.repeat(JOURNAL_TEXT_LIMIT+1)}],[{...entry,observation:'a\0b'}],
    [{...entry,question:'\ud800'}],[{...entry,observation:['x']}],[{...entry,toolCall:'future'}]]
  for(const journal of bads)assert(!isSpaceJournal(journal))
  const future=[{...entry,extra:{key:'unknown'}}]
  const doc=newToolProject('Журнал',{[SPACE_LAB_KEY]:project,[SPACE_JOURNAL_KEY]:future})
  assert(!isSpaceJournal(doc.extensions[SPACE_JOURNAL_KEY]))
  assert(isSpaceProject(doc.extensions[SPACE_LAB_KEY]))
  const changed=setProjectExtension(doc,SPACE_LAB_KEY,{...project,design})
  assert.deepEqual(changed.extensions[SPACE_JOURNAL_KEY],future)
  assert(!isSpaceProject({...project,remoteNotes:true}))
})

test('recovery composes the latest draft without modifying the rejected write, unknown extensions, or the launch design',()=>{
  const legacy=emptySpaceProject()
  const base=decodeProject('{"v":2,"id":"space-draft","title":"Ай","extensions":{"bagyt-work-kind-v1":"lunar","space-lab-v1":'+JSON.stringify(legacy)+',"future":{"n":9007199254740993}}}')
  assert.equal(readSpaceJournal(base),undefined)
  const original={...legacy,design,attempts:[experiment()]}
  const journal=addJournalEntry([],original)
  const rejected=prepareSpaceProject(base,original,journal)
  const text=encodeProject(rejected)
  const current={...original,design:addPart(design,'battery'),current:experiment()}
  const changes=[{...journal[0],observation:'Новая правка'}]
  const copy=prepareSpaceProject(rejected,current,changes)
  assert.deepEqual(readSpaceJournal(copy),changes)
  assert.deepEqual(copy.extensions[SPACE_LAB_KEY],current)
  assert.equal(encodeProject(rejected),text)
  assert(encodeProject(copy).includes('"future":{"n":9007199254740993}'))
  assert.equal(copy.extensions[SPACE_LAB_KEY].current.design.parts.length,3)
  assert.equal(copy.extensions[SPACE_LAB_KEY].design.parts.length,4)
  assert.deepEqual(readSpaceJournal(prepareSpaceProject(rejected,current)),journal)
  assert.equal(prepareSpaceProject(rejected,current,[{}]),null)
  const future=setProjectExtension(base,SPACE_JOURNAL_KEY,{version:6})
  assert.equal(readSpaceJournal(future),null)
  assert.equal(prepareSpaceProject(future,current,[]),null)
  assert.deepEqual(prepareSpaceProject(future,current).extensions[SPACE_JOURNAL_KEY],{version:6})
  assert.equal(prepareSpaceProject(setProjectExtension(base,SPACE_LAB_KEY,{version:6}),current),null)
  assert.equal(prepareSpaceProject(setProjectExtension(base,'bagyt-work-kind-v1','other'),current),null)
})

test('near-limit recovery can shrink one block first; an oversized result fails without a partial mutation',()=>{
  const tiny=emptySpaceProject(),big={...tiny,hypothesis:'x'.repeat(500)}
  const journal=addJournalEntry([],tiny)
  journal[0].question='x'.repeat(400)
  function packed(value,entries){
    const project=newToolProject('Ай',{'bagyt-work-kind-v1':'lunar',[SPACE_LAB_KEY]:value,[SPACE_JOURNAL_KEY]:entries,opaque:''})
    const filler='z'.repeat(MAX_PROJECT_BYTES-Buffer.byteLength(encodeProject(project))-120)
    return setProjectExtension(project,'opaque',filler)
  }
  const a=packed(big,[]), b=packed(tiny,journal)
  const first=prepareSpaceProject(a,tiny,journal)
  const second=prepareSpaceProject(b,big,[])
  assert.deepEqual(readSpaceJournal(first),journal)
  assert.deepEqual(readSpaceJournal(second),[])
  assert.throws(()=>prepareSpaceProject(b,big,journal))
  assert.deepEqual(readSpaceJournal(a),[])
  assert.deepEqual(readSpaceJournal(b),journal)
  assert.deepEqual(b.extensions[SPACE_LAB_KEY],tiny)
})

test('bounded full journal coexists with six long recordings and eight designs in one portable document',()=>{
  const lab=emptySpaceProject()
  let entries=[]
  for(let i=0;i<JOURNAL_LIMIT;i++)entries=addJournalEntry(entries,lab)
  assert.equal(addJournalEntry(entries,lab),entries)
  assert(!isSpaceJournal([...entries,...addJournalEntry([],lab)]))
  const text='月'.repeat(JOURNAL_TEXT_LIMIT)
  const journal=entries.map(e=>({...e,prediction:text,observation:text,question:text}))
  assert(isSpaceJournal(journal))
  const commands=Array.from({length:4750},(_,i)=>[i+1,i%2,0,0,0,9])
  assert(JSON.stringify(commands).length>72*1024)
  const attempts=Array.from({length:MAX_ATTEMPTS},()=>({...startAttempt(design),ticks:commands.length,commands}))
  const designs=Array.from({length:MAX_DESIGNS},(_,i)=>({name:'Аппарат '+i,design}))
  const full={...lab,attempts,designs}
  assert(isSpaceProject(full))
  const encoded=encodeProject(newToolProject('Журнал',{[SPACE_LAB_KEY]:full,[SPACE_JOURNAL_KEY]:journal}))
  assert(Buffer.byteLength(encoded)<MAX_PROJECT_BYTES)
  assert.deepEqual(decodeProject(encoded).extensions[SPACE_LAB_KEY],full)
  assert.deepEqual(decodeProject(encoded).extensions[SPACE_JOURNAL_KEY],journal)
})
