import test from 'node:test'
import assert from 'node:assert/strict'
import {compileSpatialProgram,decodeSpatialProgram} from '../packages/workspace/src/spatial-logic.ts'
import {applyLogicDiagrams,captureDiagram,diagramPorts,isLogicDiagram,logicDiagramRegistry,readLegacyDiagrams,stockDiagrams} from '../packages/workspace/src/studio-logic-components.ts'

const [ld,fbd,gates,sfc]=stockDiagrams.map(p=>p.payload)
const empty=language=>({language,text:'',nodes:[],edges:[]})
const ref=(payload,id='proof',revision=1,title='Учебная цепь')=>({payload,origin:{id,revision},title})
const insert=(work,parts,x=20,y=20)=>applyLogicDiagrams(work,parts,{x,y})
const run=(payload,vectors)=>{const r=compileSpatialProgram(payload).createRuntime();return vectors.map(input=>r.step(input).LAMP)}
const spare={...gates,nodes:gates.nodes.map(n=>n.kind==='OUTPUT'?{...n,name:'AUX'}:n)}
const local=(diagram,id,revision,dependencies=[])=>logicDiagramRegistry.define(id,revision,'Учебная цепь',diagram,{ports:diagramPorts(diagram),dependencies})

 test('all four built-in catalogue diagrams wire actual outputs in their own runtimes',()=>{
  assert(stockDiagrams.every(p=>isLogicDiagram(p.payload)))
  assert.deepEqual(run(ld,[{SENSOR:false},{SENSOR:true}]),[true,false])
  assert.deepEqual(run(fbd,[{SENSOR:true},{SENSOR:true},{SENSOR:true},{SENSOR:false}]),[false,false,true,false])
  assert.deepEqual(run(gates,[{A:false,B:false},{A:true,B:false},{A:false,B:true},{A:true,B:true}]),[false,true,true,false])
  assert.deepEqual(run(sfc,[{START:false},{START:true},{START:false}]),[false,true,true])
 })
 test('partial boundaries are refused; explicit groups retain exact origins and old open works',()=>{
  assert.equal(captureDiagram(fbd,['t','q']),null)
  assert.deepEqual(captureDiagram(sfc,sfc.nodes.map(n=>n.id)),sfc)
  const {next:single}=insert(empty('GATES'),[ref(spare,'aux'),ref(gates,'main',2)])
  assert.equal(single.nodes.length,8);assert.equal(single.edges.length,6)
  assert.deepEqual(single.groups.map(g=>g.origin),[{id:'aux',revision:1},{id:'main',revision:2}]);
  assert.deepEqual(decodeSpatialProgram(JSON.parse(JSON.stringify(single))),single)
  for(const [i,p] of [spare,gates].entries()){
   const group=single.groups[i],nodes=single.nodes.filter(n=>group.members.includes(n.id))
   assert.deepEqual(nodes.map(n=>[n.x-nodes[0].x,n.y-nodes[0].y]),p.nodes.map(n=>[n.x-p.nodes[0].x,n.y-p.nodes[0].y]))
  }
  const old={...single,groups:single.groups.map(({origin,...legacy})=>legacy)}
  assert.deepEqual(decodeSpatialProgram(old),old)
 })
 test('placement rejects collisions without altering any nodes, groups or source metadata',()=>{
  const before=JSON.stringify(gates)
  assert.deepEqual(insert(gates,[ref(spare),ref(gates)]),{issue:'outputs'})
  assert.deepEqual(insert(gates,[ref(ld)]),{issue:'language'})
  assert.deepEqual(insert(sfc,[ref(sfc)]),{issue:'initial'})
  assert.equal(insert(empty('SFC'),[ref(sfc)]).next.nodes.length,3)
  assert.deepEqual(insert(empty('GATES'),[ref(gates)],4990,0),{issue:'space'})
  assert.equal(JSON.stringify(gates),before)
 })
 test('legacy JSON migrates without rewriting original; altered descriptors or incorrect exact dependency are rejected',()=>{
  const legacy={schema:1,id:'legacy-xor',name:'Старая схема',program:gates}
  const old=JSON.stringify([legacy]),catalog=readLegacyDiagrams(old),[v1]=catalog.entries
  assert.deepEqual(v1.payload,gates);assert.deepEqual(v1.ports,diagramPorts(gates));assert.equal(old,JSON.stringify([legacy]));
  assert.deepEqual(logicDiagramRegistry.importFile(JSON.stringify(legacy)),v1)
  const v2=local(spare,'legacy-xor',2),dependent=local(spare,'dependent',1,['legacy-xor@1'])
  // Exact resolution never treats a later version as the referenced one.
  const remaining=[v2,dependent].reduce(logicDiagramRegistry.append,logicDiagramRegistry.read(null))
  assert.equal(logicDiagramRegistry.state(dependent,remaining),'missing')
  assert.equal(logicDiagramRegistry.state(dependent,logicDiagramRegistry.append(remaining,v1)),'ready')
  const incompatible=local(ld,'wrong-language',1,['legacy-xor@1'])
  const both=[incompatible,v1].reduce(logicDiagramRegistry.append,logicDiagramRegistry.read(null))
  assert.equal(logicDiagramRegistry.state(incompatible,both),'missing')
  const file=JSON.parse(logicDiagramRegistry.exportFile(v1))
  assert.throws(()=>logicDiagramRegistry.importFile(JSON.stringify({...file,ports:[]})),/component-format/)
  assert.throws(()=>logicDiagramRegistry.importFile(JSON.stringify({...file,payload:{...file.payload,unrecognized:true}})),/component-format/)
  assert.throws(()=>local(sfc,'sfc',1,['legacy-xor@1']),/component-format/)
  assert.throws(()=>readLegacyDiagrams(JSON.stringify([{...legacy,schema:900}])))
  assert.throws(()=>readLegacyDiagrams(JSON.stringify([legacy,{...legacy,name:'Не заменяет первый файл'}])),/component-conflict/)
 })
