import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createRequire} from 'node:module'
const req=createRequire(import.meta.url)
const {build}=createRequire(req.resolve('vite'))('esbuild')
const {outputFiles:[bundle]}=await build({write:false,bundle:true,format:'esm',platform:'node',stdin:{contents:`
export {scenePrimitiveExtents,sceneAngle,sceneDistance,sceneSurfaceGap,sceneSurfaceNormal,shapeMatrix,transforms} from './packages/workspace/src/spatial-geometry.ts'
export {newSpatialNode} from './packages/workspace/src/spatial-envelope.ts'
export { Vector3,Matrix4 } from './packages/workspace/node_modules/three/build/three.module.js'`,resolveDir:process.cwd()}})
const {scenePrimitiveExtents,sceneAngle,sceneDistance,sceneSurfaceGap,sceneSurfaceNormal,shapeMatrix,transforms,newSpatialNode,Vector3,Matrix4}=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
const node=(kind,id,position,more={})=>({...newSpatialNode(kind,'ru'),id,position,...more})
test('angles follow ordered pivots and parent transforms without modifying nodes',()=>{
 const nodes=[node('group','g',[10,10,0],{rotation:[0,0,90]}),node('box','a',[1,0,0],{parent:'g'}),node('box','b',[0,0,0],{parent:'g'}),node('box','c',[0,1,0],{parent:'g'}),node('box','d',[10,10,0])]
 const snapshot=JSON.stringify(nodes)
 assert.equal(sceneAngle(nodes,['a','b','c']).degrees,90)
 assert(Math.abs(sceneAngle(nodes,['a','c','b']).degrees-45)<1e-9)
 assert.deepEqual(sceneAngle(nodes,['a','b','d']),{kind:'coincident'})
 assert.equal(sceneAngle(nodes,['a','b','b']),null)
 assert(Math.abs(sceneDistance(nodes,'a','c').distance-Math.SQRT2)<1e-9)
 assert.equal(JSON.stringify(nodes),snapshot)
})
test('exact box extents under grouped scale, pivot offset and rotation; reject unsupported components',()=>{
 const nodes=[node('group','g',[20,7,0],{rotation:[0,0,90],scale:[2,1,1]}),
  node('box','a',[0,0,0],{parent:'g',size:[2,4,1],pivot:[1,0,0]}),
  node('box','b',[2,0,0],{parent:'g',size:[2,4,1]}),
  node('sensor','s',[0,0,0]),node('group','empty',[0,0,0])]
 assert.deepEqual(scenePrimitiveExtents(nodes,['g','a']),{kind:'extents',size:[4,10,1]})
 assert.deepEqual(scenePrimitiveExtents(nodes,['g','s']),{kind:'unsupported'})
 assert.deepEqual(scenePrimitiveExtents(nodes,['empty']),{kind:'empty'})
})

test('ellipsoid and elliptical cylinder use the transformed support, not box corners',()=>{
 const g=node('group','g',[20,7,0],{scale:[2,1,1]})
 const s=node('sphere','s',[0,0,0],{parent:'g',size:[2,4,2],rotation:[0,0,45],pivot:[1,0,0]})
 const c=node('cylinder','c',[0,0,0],{parent:'g',size:[2,4,6],rotation:[0,0,45]})
 assert.deepEqual(scenePrimitiveExtents([g,s,c],['s']),{kind:'extents',size:[6.324555,3.162278,2]})
 assert.deepEqual(scenePrimitiveExtents([g,s,c],['c']),{kind:'extents',size:[8.485281,4.242641,6]})
 const p=node('sphere','p',[0,0,0],{pivot:[1,0,0],size:[2,2,2]})
 const b=node('box','b',[2,0,0],{size:[2,2,2]})
 assert.deepEqual(scenePrimitiveExtents([p,b],['p','b']),{kind:'extents',size:[5,2,2]})
 assert.deepEqual(scenePrimitiveExtents([p,b,node('mesh','m',[0,0,0])],['p','m']),{kind:'unsupported'})
})

test('surface normal remains perpendicular under transformed parent scale and rotation',()=>{
 const group=node('group','g',[1,1,0],{scale:[2,.6,1.4],rotation:[0,0,36]})
 const plate=node('box','plate',[.1,1.2,.2],{parent:'g',rotation:[21,14,-17],size:[3,.5,2]})
 const world=transforms([group,plate]).get('plate')
 const normal=sceneSurfaceNormal(new Vector3(0,1,0),world),anchor=new Vector3().applyMatrix4(world)
 const u=new Vector3(1,0,0).applyMatrix4(world).sub(anchor),v=new Vector3(0,0,1).applyMatrix4(world).sub(anchor)
 assert(Math.abs(normal.dot(u))<1e-10);assert(Math.abs(normal.dot(v))<1e-10)
 assert(Math.abs(new Vector3(0,1,0).transformDirection(world).dot(u))>.05,'old direction shortcut demonstrably wrong')
})
test('tilted snap uses nominal support along the face, not a world AABB',()=>{
 const body=node('box','body',[1,3,-1],{size:[.6,1.5,.45],rotation:[27,12,34],pivot:[.18,-.03,0]})
 const normal=new Vector3(.35,.91,.21).normalize(),point=new Vector3(.2,.6,-.3)
 const world=transforms([body]).get('body'),asserted=sceneSurfaceGap(body,world,point,normal)
 const shape=shapeMatrix(body,world),corners=[]
 for(const x of [-.3,.3])for(const y of [-.75,.75])for(const z of [-.225,.225])
  corners.push(new Vector3(x,y,z).applyMatrix4(shape).sub(point).dot(normal))
 assert(Math.abs(Math.min(...corners)-asserted)<1e-12)
 const offset=normal.clone().multiplyScalar(.002-asserted)
 const alignment=new Vector3(.17,0,-.23)
 alignment.addScaledVector(normal,-alignment.dot(normal))
 const moved=world.clone().premultiply(new Matrix4().makeTranslation(...offset.add(alignment).toArray()))
 assert(Math.abs(sceneSurfaceGap(body,moved,point,normal)-.002)<1e-10)
 assert.deepEqual(body.position,[1,3,-1])
})
