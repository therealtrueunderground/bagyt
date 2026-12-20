import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStudioDocument } from '../packages/workspace/src/studio-document-core.ts'
import { createServer } from 'vite'

const authored=(wait=2)=>({conditions:{wait},journal:[{case:{wait:0},score:[17]}]})
const valid=(v)=>v && Number.isInteger(v.conditions?.wait) && Array.isArray(v.journal) &&
  v.journal.every(r=>Number.isInteger(r?.case?.wait)&&Array.isArray(r?.score))
const fight=(object,key,val)=>{try{object[key]=val}catch(e){assert(e instanceof TypeError)}}

test('Studio owns initial and written values, nested trials and undo/redo',()=>{
 const input=authored(), step=authored(6), live=createStudioDocument(input,valid)
 input.conditions.wait=10;input.journal[0].case.wait=10
 assert.deepEqual(live.value(),authored())
 assert(live.write(step))
 step.conditions.wait=11;step.journal[0].score[0]=1
 const state=live.snapshot()
 fight(live.value().conditions,'wait',12)
 fight(state.value.journal[0].case,'wait',12)
 fight(state.committed.journal[0].score,0,33)
 fight(state.old[0].conditions,'wait',9)
 assert.deepEqual(live.value(),authored(6))
 assert.deepEqual(live.snapshot().committed,authored())
 assert(live.undo());assert.deepEqual(live.value(),authored())
 fight(live.snapshot().next[0].journal[0].score,0,29)
 assert(live.undo(true));assert.deepEqual(live.value(),authored(6))
 assert(live.snapshot().dirty)
})
test('only the original save ticket acknowledges its immutable value; later edits stay dirty',()=>{
 const tx=createStudioDocument(authored(),valid)
 assert(tx.write(authored(3)))
 const first=tx.stage()
 fight(first.value.conditions,'wait',99);fight(first,'fingerprint','wrong');fight(first,'serial',99)
 assert.equal(tx.acknowledge({...first,value:authored(5)}),false)
 assert(tx.write(authored(4)))
 const second=tx.stage()
 assert(tx.acknowledge(first))
 assert.equal(tx.snapshot().committed.conditions.wait,3)
 assert.equal(tx.snapshot().value.conditions.wait,4)
 assert(tx.snapshot().dirty)
 assert(tx.acknowledge(second));assert(!tx.snapshot().dirty)
 assert.equal(tx.acknowledge(first),false)
 assert.equal(tx.acknowledge(second),false)
 const third=tx.stage()
 assert(tx.write(authored(5)))
 const fourth=tx.stage()
 assert(tx.acknowledge(fourth));assert.equal(tx.acknowledge(third),false)
 assert.equal(tx.snapshot().committed.conditions.wait,5)
})
test('copying an existing knowledge journal does not adopt caller-owned records',async()=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},cacheDir:'.cache/qa-1612-a9/ownership-vite'})
 try{
 const {copyPreviousNotebook,emptyKnowledgeNotebook,isKnowledgeNotebook}=await server.ssrLoadModule('/packages/workspace/src/knowledge-notebook.ts')
 const old=emptyKnowledgeNotebook('fair-route').pages['fair-route']
 const source={draft:{...old.draft,delay:8,note:'A'},snapshots:[],damaged:false}
 source.snapshots.push({schema:1,id:'trial-1',date:'2026-12-16T12:00:00.000Z',title:'A',draft:source.draft})
 const migrated=copyPreviousNotebook('fair-route',old,source)
 assert(migrated)
 source.draft.delay=20;source.snapshots[0].title='external';source.snapshots.length=0
 assert.equal(migrated.draft.delay,8)
 assert.equal(migrated.snapshots[0].title,'A')
 const project=emptyKnowledgeNotebook('fair-route')
 project.pages['fair-route']=migrated
 const file=createStudioDocument(project,isKnowledgeNotebook)
 const ticket=file.stage()
 assert(file.acknowledge(ticket))
 const state=file.value()
 const attempt=state.pages['fair-route'].snapshots[0]
 fight(attempt.draft,'note','external')
 assert.equal(file.snapshot().committed.pages['fair-route'].snapshots[0].draft.note,'A')
 }finally{await server.close()}
})
test('draft receipt and recovery preview match the exact persisted data',async()=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},cacheDir:'.cache/qa-1612-a9/ownership-vite'})
 const map=new Map()
 const storage={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,
  setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 const restore=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
 try{
  const {readDrafts,stillCurrent,writeDraft}=await server.ssrLoadModule('/packages/workspace/src/local-draft-store.ts')
  const input=authored(6)
  const receipt=writeDraft('synthetic','motion-lab',valid,{base:authored(),value:input},null)
  assert(receipt)
  input.journal[0].score[0]=99
  assert.equal(receipt.value.journal[0].score[0],17)
  const preview=readDrafts('synthetic','motion-lab',valid).entries[0]
  fight(preview.value.conditions,'wait',99);fight(preview,'raw','modified')
  assert(stillCurrent(preview))
  assert.equal(preview.value.conditions.wait,6)
  assert.deepEqual(JSON.parse(preview.raw).value,preview.value)
 }finally{
  if(restore)Object.defineProperty(globalThis,'localStorage',restore)
  else delete globalThis.localStorage
  await server.close()
 }
})

test('a sparse scene edit retains immutable references for unchanged renderer geometry',()=>{
 const makeScene=()=>Array.from({length:120},(_,i)=>({id:i,position:[0,0,0],size:[1,1,1],material:{color:'gray'}}))
 const source={nodes:makeScene()},studio=createStudioDocument(source,x=>Array.isArray(x?.nodes))
 const initial=studio.value()
 assert.notEqual(initial.nodes[0],source.nodes[0])
 const position=[2,0,0],nodes=initial.nodes.map((n,i)=>i===44?{...n,position}:n)
 assert(studio.write({nodes}))
 const updated=studio.value()
 assert.equal(updated.nodes.filter((n,i)=>n===initial.nodes[i]).length,119)
 assert.equal(updated.nodes.filter((n,i)=>n.size===initial.nodes[i].size).length,120)
 position[0]=9;assert.equal(updated.nodes[44].position[0],2)
 source.nodes[0].position[0]=10
 assert.equal(updated.nodes[0].position[0],0)
})
