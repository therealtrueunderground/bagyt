import test from 'node:test'
import assert from 'node:assert/strict'
import {studioComponents,componentRef} from '../packages/workspace/src/studio-components.ts'

const valid=x=>Array.isArray(x)&&x.length===1&&x.every(n=>
 typeof n?.name==='string'&&Array.isArray(n.dimensions)&&n.dimensions.length===3&&n.dimensions.every(Number.isFinite))
const catalog=studioComponents('fixture-assembly',valid,x=>valid(x.nodes)?x.nodes:null)
const specimen=(x=2)=>[{name:'Static specimen',dimensions:[x,3,4]}]
const port=()=>({id:'READY',direction:'output',signal:'boolean'})

test('registered definition and nested metadata are independent of all caller references',()=>{
 const source=specimen(),p=port(),ports=[p],deps=['base@1']
 const e=catalog.define('unit',1,'Specimen',source,{ports,dependencies:deps})
 const bytes=catalog.exportFile(e)
 source[0].dimensions[0]=80;source[0].name='Different shape';p.id='OTHER';ports.push(port());deps[0]='changed@1'
 assert.equal(e.payload[0].dimensions[0],2)
 assert.equal(e.payload[0].name,'Static specimen')
 assert.deepEqual(e.ports,[port()])
 assert.deepEqual(e.dependencies,['base@1'])
 assert.equal(catalog.exportFile(e),bytes)
 assert.throws(()=>{e.payload[0].dimensions[2]=44},TypeError)
 assert.throws(()=>{e.ports[0].id='REPLACED'},TypeError)
})

test('catalog, duplicate append, import and replay preserve the exact accepted revision',()=>{
 const orig=specimen(),ports=[port()]
 const admitted=catalog.define('same',1,'Original',orig,{ports})
 const external={version:1,entries:[JSON.parse(catalog.exportFile(admitted))],disabled:[]}
 const loaded=catalog.append(external,admitted), single=catalog.write(loaded)
 external.entries[0].payload[0].dimensions[0]=78
 external.disabled.push('same')
 assert.equal(catalog.state(admitted,loaded),'ready')
 assert.equal(catalog.write(loaded),single)
 assert.throws(()=>loaded.entries.push(admitted),TypeError)
 assert.throws(()=>loaded.disabled.push('same'),TypeError)
 const b=catalog.importFile(catalog.exportFile(admitted))
 const newRev=catalog.define('same',2,'New revision',specimen(5),{ports})
 const added=catalog.append(loaded,newRev), previous=added.entries[0]
 assert.equal(previous.payload[0].dimensions[0],2)
 assert.equal(added.entries[1].payload[0].dimensions[0],5)
 const fresh=catalog.read(catalog.write(added))
 assert.equal(componentRef(fresh.entries[0]),'same@1')
 assert.equal(catalog.exportFile(fresh.entries[0]),catalog.exportFile(b))
 assert.throws(()=>{fresh.entries[0].payload[0].dimensions[0]=19},TypeError)
})

test('malformed and oversized declarations are rejected without altering a confirmed catalog',()=>{
 const good=catalog.define('same',1,'Original',specimen())
 const c=catalog.append(catalog.read(null),good), before=catalog.write(c)
 const raw=JSON.parse(catalog.exportFile(good))
 const cyclic=specimen();cyclic[0].extra=cyclic
 assert.throws(()=>catalog.define('bad',1,'Cyclic',cyclic),TypeError)
 const huge=specimen();huge[0].extra='0'.repeat(1_048_576)
 assert.throws(()=>catalog.define('huge',1,'Oversized',huge),/component-budget/)
 assert.throws(()=>catalog.importFile(JSON.stringify({...raw,schema:2})),/component-format/)
 assert.throws(()=>catalog.importFile(JSON.stringify({...raw,ports:[{id:'TRUE_OUT',direction:'output',signal:'analog'}]})),/component-format/)
 assert.equal(catalog.write(c),before)
})


test('availability of a chosen revision is independent, including two separately pinned dependencies',()=>{
 const zero=catalog.define('part',1,'Revision one',specimen(1.25))
 const one=catalog.define('part',2,'Revision two',specimen(2.725))
 const usesA=catalog.define('use-a',1,'Use old specimen',specimen(),{dependencies:[componentRef(zero)]})
 const usesB=catalog.define('use-b',1,'Use new specimen',specimen(),{dependencies:[componentRef(one)]})
 const old=[zero,one,usesA,usesB].reduce(catalog.append,catalog.read(null))
 assert.equal(old.version,1)
 const expectedOld=old.entries.map(catalog.exportFile)
 const exact=catalog.read(catalog.write(catalog.enableRevision(old,componentRef(one),false)))
 assert.equal(exact.version,2)
 assert.deepEqual(exact.disabledRefs,['part@2'])
 assert.equal(catalog.state(zero,exact),'ready')
 assert.equal(catalog.state(usesA,exact),'ready')
 assert.equal(catalog.state(one,exact),'disabled')
 assert.equal(catalog.state(usesB,exact),'missing')
 assert.equal(catalog.state(usesB,old),'ready')
 assert.deepEqual(exact.entries.map(catalog.exportFile),expectedOld)
 const restored=catalog.enableRevision(exact,componentRef(one),true)
 assert.equal(catalog.state(usesB,restored),'ready')
 assert.equal(catalog.state(usesA,restored),'ready')
 assert.deepEqual(restored.entries.map(catalog.exportFile),expectedOld)
 assert.throws(()=>catalog.enableRevision(exact,'part@9',true),/component-missing/)
 assert.throws(()=>catalog.read(JSON.stringify({...exact,disabledRefs:['part@9']})),/component-disabled/)
})

test('only an explicit exact action moves old family flags; unrelated families keep their previous state',()=>{
 const A=catalog.define('a',1,'Revision a1',specimen(1)),B=catalog.define('a',2,'Revision a2',specimen(2)),
  C=catalog.define('b',1,'Unrelated',specimen(3))
 const v1=[A,B,C].reduce(catalog.append,catalog.read(null))
 const old=catalog.enable(catalog.enable(v1,'a',false),'b',false)
 assert.equal(old.version,1);assert.equal(catalog.state(A,old),'disabled');assert.equal(catalog.state(B,old),'disabled')
 const next=catalog.enableRevision(old,'a@1',true)
 assert.equal(next.version,2);assert.deepEqual(next.disabled,['b']);assert.deepEqual(next.disabledRefs,['a@2'])
 assert.equal(catalog.state(A,next),'ready');assert.equal(catalog.state(B,next),'disabled')
 assert.equal(catalog.state(C,next),'disabled');assert.equal(catalog.state(A,old),'disabled')
 const all=catalog.enable(next,'a',true)
 assert.equal(catalog.state(B,all),'ready');assert.equal(catalog.state(C,all),'disabled')
 assert.deepEqual(catalog.read(catalog.write(all)),all)
})
