import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'

test('A8 notebook migrates legacy independently and preserves source/conflicts',async()=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},cacheDir:'.cache/qa-1612-a8/knowledge/vite'})
 try{
  const {emptyKnowledgeNotebook,isKnowledgeNotebook,readPreviousNotebook,copyPreviousNotebook}=await server.ssrLoadModule('/packages/workspace/src/knowledge-notebook.ts')
  const n=emptyKnowledgeNotebook(),id='source-trace',page=n.pages[id]
  const draft={...page.draft,note:'Өз қорытындым'}
  const row={schema:1,id:'old-1',title:'Бастапқы өлшем',date:'2026-12-16T09:00:00.000Z',draft}
  const prefix='bagyt.knowledge.v1.'+id
  const bytes=new Map([[prefix+'.draft',JSON.stringify(draft)],[prefix+'.shelf',JSON.stringify([row])]])
  const existing=[...bytes]
  const storage={getItem:key=>bytes.get(key)??null}
  const old=readPreviousNotebook(id,storage),copy=copyPreviousNotebook(id,page,old)
  assert.equal(old.damaged,false);assert.deepEqual(copy,{draft,snapshots:[row],copiedLegacy:true});assert.deepEqual([...bytes],existing)
  assert.equal(copyPreviousNotebook(id,copy,old),null)
  assert.equal(copyPreviousNotebook(id,{...page,draft:{...page.draft,note:'Different current value'}},old),null)
  assert.equal(copyPreviousNotebook(id,{...page,snapshots:[{...row,title:'Conflict'}]},old),null)
  assert.equal(copyPreviousNotebook(id,{...page,snapshots:Array.from({length:8},(_,i)=>({...row,id:'n'+i}))},old),null)
  assert(isKnowledgeNotebook(JSON.parse(JSON.stringify({...n,pages:{...n.pages,[id]:copy}}))))
  assert(!isKnowledgeNotebook({...n,version:2}))
  assert(!isKnowledgeNotebook({...n,pages:{...n.pages,[id]:{...copy,draft:n.pages['poster-lab'].draft}}}))
  bytes.set(prefix+'.shelf','{corrupt')
  const partial=readPreviousNotebook(id,storage);assert(partial.damaged);assert.deepEqual(partial.draft,draft)
  assert.deepEqual(copyPreviousNotebook(id,page,partial)?.snapshots,[])
  assert.equal(bytes.get(prefix+'.shelf'),'{corrupt')
 }finally{await server.close()}
})
