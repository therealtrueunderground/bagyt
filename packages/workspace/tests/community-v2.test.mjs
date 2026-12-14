import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {
  COMMUNITY_FORMAT, COMMUNITY_V2, LEGACY_KITS, OFFICIAL_KITS, PRIMITIVES, PACKAGE_PORTS,
  PackageError, activeComponents, asAssembly, changeInstalled, encodeInstalled, exportPackage,
  layoutFor, packageKey, parseInstalled, parsePackage, preset, validatePackage,
} from '../src/community-schema.ts'
import { appendNode, removePreset, targetsFor, withoutNodes } from '../src/community-composition.ts'
import { buildCommunityExample, placeCommunityExample } from '../src/community-example.ts'
import { decodeLibrary, findKit, ports, trace, template, part, limits } from '../src/lab-system-model.ts'
import { openLabExample } from '../src/lab-bridge.ts'

const install=(state,manifest)=>changeInstalled(state,{type:'install',manifest})
const bad=(manifest,code)=>assert.throws(()=>parsePackage(JSON.stringify(manifest)),e=>e instanceof PackageError && e.code===code)
const personal=(i=0)=>asAssembly({
  format:COMMUNITY_FORMAT,api:1,id:'local.class-'+i,version:'1.0.0',
  title:{ru:'Линия',kk:'Желі'},description:{ru:'Линия для класса.',kk:'Сыныпқа арналған желі.'},
  components:OFFICIAL_KITS[i].components.map(it=>structuredClone(it)),
},layoutFor(OFFICIAL_KITS[i]))
const storage=()=>{const state=new Map();return{get:async k=>state.get(k)??null,set:async(k,v)=>{state.set(k,v)},state}}
const validateProject=p=>decodeLibrary(JSON.stringify({version:1,active:p.id,projects:[p]}))
const bins=p=>trace(p).steps.filter(s=>s.event==='bin').map(s=>s.branch).join('')
test('the importable documentation example changes the trace without changing the shipment count',()=>{
  const source=readFileSync(new URL('./community-class-belt.bagyt.json',import.meta.url),'utf8')
  const belt=parsePackage(source)
  assert.deepEqual(belt.meta.requires,['source','bin'])
  const sample=buildCommunityExample(belt,1,'kk')
  assert.equal(sample.parts[1].kit.packageId,belt.id)
  assert.equal(sample.parts[0].kit,null)
  assert.equal(sample.parts[2].kit,null)
  const normal=trace(sample)
  belt.components[0].defaults.speed=1
  const slow=trace(buildCommunityExample(belt,2,'ru'))
  assert.deepEqual([normal,slow].map(run=>[run.error,run.steps.length,run.steps.filter(x=>x.event==='bin').length]),[[null,16,4],[null,24,4]])
})
test('v2 packages use the actual lab API and the same 15 typed component/port definitions',()=>{
  assert.deepEqual(PACKAGE_PORTS,ports)
  assert.equal(Object.keys(PRIMITIVES).length,15)
  for (const kit of OFFICIAL_KITS) {
    const manifest=parsePackage(exportPackage(kit))
    assert.equal(manifest.format,COMMUNITY_V2)
    assert.equal(manifest.api,2)
    assert.equal(manifest.meta.author,'BAĞYT')
    assert.equal(manifest.meta.license,'NOASSERTION')
    const current=install([],manifest)
    const example=buildCommunityExample(manifest,10,'ru')
    assert.ok(validateProject(example))
    assert.equal(trace(example).error,null)
    assert.ok(example.parts.filter(n=>n.kit).length>=kit.components.length)
    assert.ok(example.parts.every(n=>!n.kit || findKit(n,activeComponents(current))))
    assert.ok(example.parts.some(n=>n.kit && !findKit(n,activeComponents(changeInstalled(current,{type:'toggle',key:packageKey(kit)})))))
  }
})
test('personal and official models are derived from definitions, not a separate gallery animation',()=>{
  const belt=buildCommunityExample(OFFICIAL_KITS[0],1,'ru')
  assert.equal(bins(belt),'BAAA')
  const custom=personal()
  custom.components.find(x=>x.primitive==='sorter').defaults.reverse=true
  assert.equal(bins(buildCommunityExample(custom,2,'kk')),'ABBB')
  assert.equal(bins(belt),'BAAA')
  const circuit=buildCommunityExample(OFFICIAL_KITS[1],3,'kk')
  assert.deepEqual(trace(circuit).steps.map(s=>s.value),[0.5,0.75])
  circuit.parts.find(p=>p.kind==='switch').value=0
  assert.deepEqual(trace(circuit).steps.map(s=>s.value),[0,0])
  const logic=buildCommunityExample(OFFICIAL_KITS[2],4,'ru')
  assert.deepEqual(logic.model,{a:7,b:2})
  assert.equal(bins(logic),'ABBBABBBABBB')
  assert.deepEqual(OFFICIAL_KITS[2].meta.requires,['source','conveyor','sensor','sorter','bin'])
})
test('v1 and v2 coexist; older project references never silently migrate',()=>{
  let state=[...LEGACY_KITS,...OFFICIAL_KITS].reduce(install,[])
  assert.equal(state.length,6)
  const old=buildCommunityExample(LEGACY_KITS[0],1,'ru')
  const modern=buildCommunityExample(OFFICIAL_KITS[0],2,'ru')
  assert.deepEqual(old.parts.map(n=>n.kit?.version),Array(6).fill('1.0.0'))
  const key=packageKey(LEGACY_KITS[0])
  state=changeInstalled(state,{type:'remove',key})
  const roundTrip=parseInstalled(encodeInstalled(state))
  assert.equal(findKit(old.parts[0],activeComponents(roundTrip)),undefined)
  assert.equal(findKit(modern.parts[0],activeComponents(roundTrip)).version,'2.0.0')
  assert.equal(findKit(old.parts[0],activeComponents(install(roundTrip,LEGACY_KITS[0]))).version,'1.0.0')
  assert.equal(encodeInstalled(roundTrip),encodeInstalled(state))
})
test('v2 checks dependencies, topology, shape, data limits, authorship, type restrictions and reserved IDs',()=>{
  const variants=[
    [p=>p.layout.nodes[0].col=13,'layout'],
    [p=>p.layout.nodes[0].row=-1,'layout'],
    [p=>p.layout.nodes[1].col=0,'layout'],
    [p=>p.layout.nodes[0].ref='missing','layout'],
    [p=>p.layout.nodes[0].ref='@invalid','dependency'],
    [p=>p.layout.nodes[0].ref='@source','dependency'],
    [p=>p.layout.nodes=Array(33).fill(p.layout.nodes[0]),'layout'],
    [p=>p.layout.wires[0].input='drive','wires'],
    [p=>p.layout.wires[0].from=99,'wires'],
    [p=>p.layout.wires[0].output='__proto__','wires'],
    [p=>p.layout.wires.push({...p.layout.wires[0]}),'wires'],
    [p=>p.layout.wires=Array(97).fill(p.layout.wires[0]),'wires'],
    [p=>p.meta.author='user@example.invalid','author'],
    [p=>p.title.kk='\udc00','text'],
    [p=>p.meta.license='unknown','license'],
    [p=>p.meta.requires=['conveyor'],'dependency'],
    [p=>p.api=1,'unsupported'],
    [p=>p.id='bagyt.conveyor','reserved'],
    [p=>p.layout.script='run','fields'],
    [p=>p.components[0].ports=[],'fields'],
  ]
  for(const [change,code] of variants) {
    const kit=personal()
    change(kit)
    bad(kit,code)
  }
  const cyclic=personal()
  cyclic.title.kk='Желі 🧩'
  assert.deepEqual(parsePackage(exportPackage(cyclic)),cyclic)
  cyclic.layout.wires=[{from:2,output:'out',to:3,input:'in'},{from:3,output:'out',to:2,input:'in'}]
  bad(cyclic,'cycle')
  const altered=structuredClone(OFFICIAL_KITS[0]); altered.layout.nodes[0].row=2
  bad(altered,'reserved')
  assert.throws(()=>validatePackage({...OFFICIAL_KITS[2],meta:{...OFFICIAL_KITS[2].meta,requires:[]}}))
})
test('composition tools expose only compatible free endpoints, preserve indices and never edit source',()=>{
  const sample=personal(),before=JSON.stringify(sample)
  const cut=withoutNodes(sample.layout,new Set([2]))
  assert.equal(cut.nodes.length,5)
  assert.deepEqual(cut.wires[0],{from:2,output:'out',to:3,input:'in'})
  const compatible=targetsFor(cut,sample.components,1,'out')
  assert.deepEqual(compatible,[{from:1,output:'out',to:2,input:'in'}])
  assert.deepEqual(targetsFor(sample.layout,sample.components,1,'out'),[])
  const empty=withoutNodes(sample.layout,new Set([1,4,5,6]))
  assert.deepEqual(targetsFor(empty,sample.components,2,'out'),[]) // cannot close a loop
  const added=appendNode(cut,'conveyor')
  assert.ok(added && added.nodes.length===6)
  assert.ok(validatePackage(removePreset(sample,1)))
  assert.equal(JSON.stringify(sample),before)
})
test('insertion rekeys wires, avoids occupied cells, retains data and prevents obstruction',()=>{
  const line=buildCommunityExample(personal(),1,'ru')
  const blank=template('empty',13,'One')
  blank.data=[3,5]
  const snapshot=JSON.stringify(blank)
  const first=placeCommunityExample(blank,line)
  assert.ok(validateProject(first))
  assert.equal(JSON.stringify(blank),snapshot)
  assert.deepEqual(first.data,[3,5])
  assert.equal(bins(first),'BA')
  const second=placeCommunityExample(first,line)
  assert.ok(validateProject(second))
  assert.equal(bins(second),'BABA')
  assert.deepEqual(second.parts.map(n=>n.id),Array.from({length:12},(_,i)=>i+1))
  assert.equal(first.parts.length,6)
  const filled=template('empty',14,'Max')
  filled.parts=Array.from({length:limits.parts},(_,i)=>part('lamp',i+1,i%10,Math.floor(i/10)))
  assert.equal(placeCommunityExample(filled,line),null)
  const bridge=template('empty',15,'Path')
  bridge.parts=[part('source',1,0,0),part('bin',2,3,0)]
  bridge.wires=[{from:1,output:'out',to:2,input:'in'}]
  const bulb=template('empty',16,'Light')
  bulb.parts=[part('lamp',1,0,0)]
  assert.equal(placeCommunityExample(bridge,bulb).parts[2].col,4)
})
test('new project hand-off never overwrites, validates before starting and restores a second scene independently',async()=>{
  const db=storage()
  const current=personal()
  const sample=buildCommunityExample(current,1,'kk')
  assert.equal(await openLabExample(db,sample),'saved')
  assert.equal(await openLabExample(db,sample),'saved')
  const raw=[...db.state.values()][0],lib=decodeLibrary(raw)
  assert.equal(lib.active,2)
  assert.deepEqual(lib.projects.map(p=>p.id),[1,2])
  assert.equal(await openLabExample(db,{...sample,wires:[{from:1,to:99,input:'x',output:'bad'}]}),'invalid')
  assert.equal([...db.state.values()][0],raw)
  const before=JSON.stringify(lib.projects)
  const disabled=changeInstalled(install([],current),{type:'toggle',key:packageKey(current)})
  assert.equal(findKit(lib.projects[0].parts[0],activeComponents(disabled)),undefined)
  const recovered=install(disabled,parsePackage(exportPackage(current)))
  for(const p of lib.projects) assert.ok(findKit(p.parts[0],activeComponents(recovered)))
  assert.equal(JSON.stringify(lib.projects),before)
  db.state.set([...db.state.keys()][0],'bad')
  assert.equal(await openLabExample(db,sample),'invalid')
  assert.equal([...db.state.values()][0],'bad')
})
