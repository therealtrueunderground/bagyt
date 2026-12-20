import test from 'node:test'
import assert from 'node:assert/strict'
import {createStudioDocument} from '../packages/workspace/src/studio-document-core.ts'
import {acceptModuleDefinitions} from '../packages/workspace/src/research-workspace-contract.ts'
import {studioComponents,componentRef} from '../packages/workspace/src/studio-components.ts'
const isMeasure=v=>v&&typeof v.value==='number'&&Number.isFinite(v.value)
const v=value=>({value})
test('same core serves two document types, exact edits, undo/redo and save acknowledgement',()=>{
 const graph=createStudioDocument(v(0.000023),isMeasure)
 const scene=createStudioDocument({nodes:[]},v=>Array.isArray(v?.nodes))
 assert.equal(graph.value().value,0.000023)
 assert.equal(graph.write(v(0.000023)),false)
 assert.equal(graph.write(v(2)),true)
 const first=graph.stage()
 assert.equal(graph.write(v(3)),true)
 assert.equal(graph.acknowledge(first),true)
 assert.equal(graph.value().value,3)
 assert.equal(graph.snapshot().dirty,true)
 const second=graph.stage()
 assert.equal(graph.acknowledge(second),true)
 assert.equal(graph.acknowledge(first),false)
 assert.equal(graph.snapshot().dirty,false)
 assert.equal(graph.undo(),true);assert.equal(graph.value().value,2)
 assert.equal(graph.undo(true),true);assert.equal(graph.value().value,3)
 assert.equal(graph.snapshot().dirty,false)
 assert.deepEqual(scene.value(),{nodes:[]})
})
test('reject malformed mutations without consuming history; bound large histories by limit',()=>{
 const h=createStudioDocument(v(1),isMeasure,{steps:2,chars:1024})
 assert.throws(()=>h.write({value:NaN}),/studio-document-invalid/)
 assert.deepEqual(h.snapshot().old,[])
 for(let i=2;i<=13;i++)h.write(v(i))
 assert.deepEqual(h.snapshot().old.map(x=>x.value),[11,12])
})
// A complete bundled manifest in the current schema; dependencies are pinned {id, version} pairs.
const mod=(id,dependencies=[])=>({manifest:{schema:1,id,version:1,kernel:1,documentKey:'bagyt-'+id+'-v1',formats:[1],route:'studio/'+id,
 workspace:'engineering',title:{ru:id,kk:id},platforms:['web'],dependencies:dependencies.map(d=>({id:d,version:1})),
 capabilities:['data'],properties:{},source:'synthetic',license:'local',permissions:['local-project'],verification:'bundled'}})
test('independent manifest registers; unknown capability, dependency, duplicate route and cycle are rejected',()=>{
 const defs=acceptModuleDefinitions([mod('motion'),mod('measure',['motion']),mod('independent')])
 assert.equal(defs.get('independent').manifest.route,'studio/independent')
 assert.equal(defs.get('measure').manifest.dependencies[0].id,'motion')
 assert.throws(()=>acceptModuleDefinitions([mod('missing',['else'])]),/dependency/)
 assert.throws(()=>acceptModuleDefinitions([mod('first',['second']),mod('second',['first'])]),/Circular/)
 const a=mod('good');a.manifest.permissions.push('network')
 assert.throws(()=>acceptModuleDefinitions([a]),/Unsupported/)
 const b=mod('sensor');b.manifest.capabilities.push('teleport')
 assert.throws(()=>acceptModuleDefinitions([b]),/Unsupported/)
 const c=mod('copy');c.manifest.route='studio/motion'
 assert.throws(()=>acceptModuleDefinitions([mod('motion'),c]),/Unsupported/)
})
const make=studioComponents('sample-fixture',v=>Array.isArray(v)&&v.length>0&&v.every(Number.isFinite),o=>Array.isArray(o.nodes)?o.nodes:null)
test('migrate old local assembly, keep version snapshot, import/export, disable and restore dependencies',()=>{
 const old=JSON.stringify({version:1,entries:[{id:'box',title:'Box',nodes:[1,2]}]})
 let catalog=make.read(old)
 const earlier=catalog.entries[0]
 assert.equal(earlier.revision,1)
 const same=make.define('box',2,'Box v2',[2,2],{ports:[{id:'READY',direction:'output',signal:'boolean'}]})
 const other=make.define('line',1,'Line',[7],{dependencies:[componentRef(same)]})
 catalog=make.append(catalog,other)
 assert.equal(make.state(other,catalog),'missing')
 catalog=make.append(catalog,same)
 assert.equal(make.state(other,catalog),'ready')
 const exported=make.exportFile(same)
 assert.deepEqual(make.importFile(exported),same)
 assert.throws(()=>make.append(catalog,make.define('box',2,'Other payload',[8])),/component-conflict/)
 catalog=make.enable(catalog,'box',false);assert.equal(make.state(other,catalog),'missing')
 assert.deepEqual(earlier.payload,[1,2])
 catalog=make.enable(catalog,'box',true);assert.equal(make.state(other,catalog),'ready')
 assert.deepEqual(catalog.entries[0].payload,[1,2])
 assert.deepEqual(make.read(make.write(catalog)),catalog)
})
test('definition refuses unknown file kinds, unexpected execution fields or cyclic dependencies',()=>{
 const e=make.define('aa',1,'Test',[0],{dependencies:['bb@1']})
 const c=make.define('bb',1,'Test',[0],{dependencies:['aa@1']})
 const catalog=make.append(make.read(null),e)
 assert.throws(()=>make.append(catalog,c),/component-cycle/)
 assert.throws(()=>make.importFile(JSON.stringify({...e,kind:'unknown'})),/component-format/)
 assert.throws(()=>make.importFile(JSON.stringify({...e,script:'extra field'})),/component-format/)
})

