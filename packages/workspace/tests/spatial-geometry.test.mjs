import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import {Euler,Matrix4,Quaternion,Vector3} from 'three'
import {decodeProject,encodeProject,setProjectExtension} from '@bagyt/project-domain'

// Vite resolves extensionless relative TS imports in production. Keep this
// Node hook limited to the spatial module graph so other suites are unchanged.
const hook=registerHooks({
  resolve(specifier,context,next){
    if(/^\.\/spatial-[a-z-]+$/.test(specifier)&&context.parentURL?.includes('/workspace/src/spatial-'))
      return next(specifier+'.ts',context)
    return next(specifier,context)
  }
})
const {newSpatialNode,emptySpatial,isSpatial,SPATIAL_KEY,validSpatialNodes}=await import('../src/spatial-envelope.ts')
const {transforms,shapeMatrix,alterPivot,toPhysics,changeParent,roots,editWithMatrix,copyNodes,pasteNodes,sceneDistance,translateSelection,nextOverlap}=await import('../src/spatial-geometry.ts')
const {importSpatialMesh}=await import('../src/spatial-import.ts')
hook.deregister()

const make=(id,kind='box',extra={})=>({...newSpatialNode(kind,'ru'),id,...extra})
const near=(actual,expected,epsilon=1e-5)=>{
  assert.equal(actual.length,expected.length)
  for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[i])<epsilon,`element ${i}: expected ${expected[i]}, got ${actual[i]}`)
}

test('a scene with a parent cycle is rejected; editor cannot reparent under its descendant',()=>{
  const a=make('a','group'),b=make('b','group',{parent:'a'}),c=make('c','box',{parent:'b'})
  assert.ok(validSpatialNodes([a,b,c]))
  assert.equal(isSpatial({...emptySpatial(),nodes:[{...a,parent:'c'},b,c]}),false)
  assert.throws(()=>changeParent([a,b,c],['a'],'c'),/hierarchy/)
})

test('malformed visual program rows and edges do not pass the saved envelope',()=>{
  const model=emptySpatial()
  assert.equal(isSpatial({...model,program:{...model.program,nodes:[null]}}),false)
  assert.equal(isSpatial({...model,program:{...model.program,edges:[null]}}),false)
})

test('pivot changes preserve visible geometry and descendant world transforms',()=>{
  const a=make('a','group',{position:[2,3,4],rotation:[10,20,30],scale:[1.3,.8,1.6]})
  const b=make('b','box',{parent:'a',position:[.5,-.6,1.25],rotation:[35,15,-24],scale:[.6,1.1,1.9],pivot:[-.3,.4,.6]})
  const c=make('c','sphere',{parent:'b',position:[.55,.23,-.51]})
  const d=make('d','box',{parent:'c',position:[2,-1,3]})
  const scene=[a,b,c,d]
  const before=transforms(scene)
  const after=alterPivot(b,[.61,-.35,-.18],scene)
  const world=transforms(after)
  near(shapeMatrix(b,before.get('b')).elements,shapeMatrix(after[1],world.get('b')).elements)
  near(before.get('c').elements,world.get('c').elements)
  near(before.get('d').elements,world.get('d').elements)
  assert.notDeepEqual(before.get('b').elements,world.get('b').elements)
})

test('world-space translation and rotation affect each selected branch once',()=>{
  const a=make('a','group',{position:[2,-1,1],rotation:[61,-23,8]})
  const b=make('b','box',{parent:'a',position:[.5,2,3],rotation:[33,-20,-17],scale:[.83,1.55,1.07]})
  const c=make('c','sphere',{parent:'b',position:[1,-.4,.6]})
  const d=make('d','cylinder',{position:[1.4,-2,0.8]})
  const scene=[a,b,c,d]
  assert.deepEqual(roots(scene,['a','b','c','d']).map(x=>x.id),['a','d'])
  const delta=new Matrix4().compose(new Vector3(-.8,2,3),new Quaternion().setFromEuler(new Euler(.2,.7,-.35)),new Vector3(1,1,1))
  const before=transforms(scene)
  const after=transforms(editWithMatrix(scene,['a','b','c','d'],delta))
  for(const id of ['a','b','c','d'])near(delta.clone().multiply(before.get(id)).elements,after.get(id).elements)
})

test('physics shape uses world XYZ, scaled size and pivot; scaled-parent shear is rejected',()=>{
  const a=make('a','group',{position:[17,2,-4],rotation:[12,-30,45],scale:[2,2,2]})
  const b=make('b','box',{parent:'a',position:[2,.4,-3],rotation:[51,72,-9],scale:[.5,1,1.5],pivot:[.2,-.3,.1],size:[1,2,3]})
  const world=shapeMatrix(b,transforms([a,b]).get('b'))
  const [out]=toPhysics({...emptySpatial(),nodes:[a,b]})
  assert.equal(out.id,'b')
  near(out.position,new Vector3().setFromMatrixPosition(world).toArray())
  near(out.size,[1,4,9])
  const rebuilt=new Matrix4().compose(new Vector3(...out.position),new Quaternion(...out.quaternion),new Vector3(...out.size.map((x,i)=>x/b.size[i])))
  near(rebuilt.elements,world.elements)
  assert.throws(()=>toPhysics({...emptySpatial(),nodes:[{...a,scale:[1,2,3]},b]}),/shear/)
})

test('copy and paste remap parent ids, avoid duplicate sensor addresses and retain shared output controls',()=>{
  const a=make('a','group',{position:[3,4,-2],rotation:[7,-9,26]})
  const b=make('b','sensor',{parent:'a',input:'ITEM_PRESENT'})
  const c=make('c','conveyor',{parent:'a',output:'MOTOR',reverse:'BACK'})
  const originals=[a,b,c]
  const copy=copyNodes(originals,['a','b'])
  assert.equal(copy.length,3)
  const after=pasteNodes(originals,copy,[1,-2,4])
  const group=after.nodes.find(n=>n.id===after.ids[0])
  const children=after.nodes.filter(n=>n.parent===group.id)
  assert.ok(validSpatialNodes(after.nodes))
  assert.equal(children.find(n=>n.kind==='sensor').input,'ITEM_PRESENT_2')
  assert.deepEqual([children.find(n=>n.kind==='conveyor').output,children.find(n=>n.kind==='conveyor').reverse],['MOTOR','BACK'])
  near(group.position,[4,2,2])
  assert.notEqual(group.id,a.id)
})

test('editing a stored spatial extension preserves an opaque sibling byte-for-byte',()=>{
  const opaque='"future-lab" : { "integer": 18446744073709551615, "caption":"\\u049a" }'
  const p=decodeProject('{"v":2,"id":"spatial","title":"Geometry","extensions":{'+opaque+'}}')
  const initial={...emptySpatial(),nodes:[make('b')]}
  const added=setProjectExtension(p,SPATIAL_KEY,initial)
  const changed={...initial,nodes:editWithMatrix(initial.nodes,['b'],new Matrix4().makeTranslation(1.26,2.84,-3.19))}
  const raw=encodeProject(setProjectExtension(added,SPATIAL_KEY,changed))
  assert.ok(raw.includes(opaque))
  const saved=decodeProject(raw).extensions[SPATIAL_KEY]
  assert.ok(isSpatial(saved))
  assert.deepEqual(saved,JSON.parse(JSON.stringify(changed)))
})

const triangle={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],
  accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[2,1,0]}],
  bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],buffers:[{byteLength:36}]}
const pts=new Float32Array([0,0,0,2,0,0,0,1,0])
function glb(json,data){
  const meta=Buffer.from(JSON.stringify(json))
  const pad=Buffer.concat([meta,Buffer.alloc((4-meta.length%4)%4,32)])
  const out=Buffer.alloc(28+pad.length+data.length)
  out.writeUInt32LE(0x46546c67,0)
  out.writeUInt32LE(2,4)
  out.writeUInt32LE(out.length,8)
  out.writeUInt32LE(pad.length,12)
  out.writeUInt32LE(0x4e4f534a,16)
  pad.copy(out,20)
  out.writeUInt32LE(data.length,20+pad.length)
  out.writeUInt32LE(0x004e4942,24+pad.length)
  data.copy(out,28+pad.length)
  return out
}

test('two local mesh formats yield the same centered triangle and extent (OBJ and GLB)',async()=>{
  const obj=await importSpatialMesh(new File(['o Face\nv 0 0 0\nv 2 0 0\nv 0 1 0\nf 1 2 3\n'],'local.obj'))
  const glBytes=glb(triangle,Buffer.from(pts.buffer))
  const gl=await importSpatialMesh(new File([glBytes],'local.glb'))
  const geometry=({size,mesh})=>({size,mesh})
  assert.deepEqual(geometry(obj),{size:[2,1,.05],mesh:[-.5,-.5,0,.5,-.5,0,-.5,.5,0]})
  assert.deepEqual(geometry(gl),geometry(obj))
  // Each import also carries a receipt of the exact source bytes.
  const {createHash}=await import('node:crypto')
  const objText='o Face\nv 0 0 0\nv 2 0 0\nv 0 1 0\nf 1 2 3\n'
  assert.deepEqual(obj.file,{name:'local.obj',format:'obj',bytes:Buffer.byteLength(objText),
    sha256:createHash('sha256').update(objText).digest('hex')})
  assert.deepEqual(gl.file,{name:'local.glb',format:'glb',bytes:glBytes.length,
    sha256:createHash('sha256').update(glBytes).digest('hex')})
})

test('gltf with an external buffer URI is rejected before any fetch',async t=>{
  const spy=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected-fetch')})
  await assert.rejects(importSpatialMesh(new File([JSON.stringify({
    ...triangle,buffers:[{byteLength:36,uri:'https://example.invalid/mesh.bin'}],
  })],'remote.gltf')),/unsupported/)
  assert.equal(spy.mock.callCount(),0)
})

test('world pivot measurement follows a rotated parent and rejects an absent point',()=>{
 const group=make('p','group',{position:[1,0,0],rotation:[0,0,90]})
 const a=make('a','box',{parent:'p',position:[3,0,0]}),b=make('b','box',{position:[5,0,0]})
 const nodes=[group,a,b]
 const result=sceneDistance(nodes,a.id,b.id)
 near(result.delta,[4,-3,0]);assert.ok(Math.abs(result.distance-5)<1e-8)
 assert.equal(sceneDistance(nodes,a.id,a.id),null);assert.equal(sceneDistance(nodes,a.id,'missing'),null)
})

test('overlap cycles distinct ordered hits and wraps without requiring any active selection',()=>{
 assert.equal(nextOverlap(['front','front','back'],[]),'front')
 assert.equal(nextOverlap(['front','front','back'],['front']),'back')
 assert.equal(nextOverlap(['front','front','back'],['back']),'front')
 assert.equal(nextOverlap([],['front']),null)
})
test('numeric world multi-translation moves distinct roots once and rejects the whole operation on bounds',()=>{
 const a=make('a','group',{position:[0,0,0],rotation:[0,90,0]}),b=make('b','box',{parent:'a',position:[1,0,0]}),c=make('c','box',{position:[499,0,0]})
 const nodes=[a,b,c], moved=translateSelection(nodes,['a','b','c'],0,1)
 for(const node of nodes){
  const orig=new Vector3().setFromMatrixPosition(transforms(nodes).get(node.id))
  const after=new Vector3().setFromMatrixPosition(transforms(moved).get(node.id))
  near(after.sub(orig).toArray(),[1,0,0])
 }
 assert.deepEqual(moved[1],b)
 assert.throws(()=>translateSelection(nodes,['a','c'],0,2),/transform/)
 assert.deepEqual(nodes.map(node=>node.position),[[0,0,0],[1,0,0],[499,0,0]])
 assert.throws(()=>changeParent(nodes,['a'],'missing'),/hierarchy/)
})
