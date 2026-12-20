import {test} from 'node:test'
import assert from 'node:assert/strict'
import {colorContrast,sourceOutcome,civicOutcome,newPractice,decodePracticeShelf,decodePractice} from '../packages/workspace/src/knowledge-activity.ts'
import {createServer} from 'vite'
test('KNO routes are typed, bilingual, connected and have reciprocal pointers',async()=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},cacheDir:'.cache/qa-1612-a7/knowledge/vite-cache'})
 try{
  const {knowledgeNodes,knowledgeNeighbors,knowledgeAddress,knowledgeLinksFor}=await server.ssrLoadModule('/packages/workspace/src/knowledge-network.ts')
  assert(knowledgeNodes.length>=37)
  assert(new Set(knowledgeNodes.map(n=>n.kind)).size>=14)
  const workAction=knowledgeNodes.find(n=>n.id==='compare-belt-trials')
  assert.equal(workAction?.kind,'work-action')
  assert.equal(workAction?.revision,1)
  assert(knowledgeNeighbors(workAction.id).some(n=>n.id==='test-one-condition'&&n.kind==='skill'&&n.revision===1))
  for(const n of knowledgeNodes){
   assert(n.title.ru&&n.title.kk&&n.mechanism.ru&&n.mechanism.kk&&n.check.ru&&n.check.kk,n.id)
   assert.equal(knowledgeAddress('#knowledge/'+n.id),n.id)
   for(const edge of knowledgeNeighbors(n.id))assert(knowledgeNeighbors(edge.id).some(p=>p.id===n.id),n.id+' ↔ '+edge.id)
  }
  assert(knowledgeLinksFor({kind:'lesson',id:'reading-evidence'}).some(n=>n.id==='source-lesson'))
  assert.deepEqual(knowledgeNeighbors('observe-course').filter(n=>n.kind==='lesson').map(n=>n.action.id),['moon-phases','sample-variation'])
 }finally{await server.close()}
})
test('two synthetic archives distinguish wrong date, relevant evidence and author claim',()=>{
 const a=newPractice('source-trace')
 assert.equal(sourceOutcome(a),'pick')
 assert.equal(sourceOutcome({...a,date:1974,source:'D1'}),'date')
 assert.equal(sourceOutcome({...a,date:1976,source:'D3'}),'evidence')
 assert.equal(sourceOutcome({...a,date:1976,source:'D2'}),'supported')
 assert.equal(sourceOutcome({...a,archive:1,date:1993,source:'S2'}),'supported')
 assert.throws(()=>decodePractice({...a,archive:1,date:1976,source:'D2'}),Error)
})
test('civic routing uses eligibility before time and supports a tie and no feasible result',()=>{
 const p=newPractice('fair-route')
 assert.deepEqual(civicOutcome(p).answers,['b'])
 assert.deepEqual(civicOutcome({...p,delay:2}).answers,['b','c'])
 assert.deepEqual(civicOutcome({...p,delay:8}).answers,['c'])
 assert.deepEqual(civicOutcome({...p,delay:8,budget:17}).answers,['none'])
 assert.deepEqual(civicOutcome({...p,stepFree:false,delay:8,budget:17}).answers,['a'])
})
test('contrast WCAG formula uses unrounded values; malformed snapshots do not silently overwrite',()=>{
 assert.equal(colorContrast('#ffffff','#000000'),21)
 assert.equal(colorContrast('#333333','#333333'),1)
 assert(colorContrast('#777777','#ffffff')<4.5)
 assert(colorContrast('#767676','#ffffff')>=4.5)
 assert.equal(colorContrast('not a hex','#fffaaa'),null)
 const snapshot={schema:1,id:'practice-id',title:'First',date:'2026-12-16T00:00:00Z',draft:newPractice('poster-lab')}
 const raw=JSON.stringify([snapshot])
 assert.deepEqual(decodePracticeShelf(raw,'poster-lab'),[snapshot])
 assert.throws(()=>decodePracticeShelf(JSON.stringify([snapshot,snapshot]),'poster-lab'),Error)
 assert.throws(()=>decodePracticeShelf(raw,'fair-route'),Error)
})

